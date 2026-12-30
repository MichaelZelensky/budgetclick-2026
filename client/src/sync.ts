import { dbGetBalances, dbSaveBalances } from "@/repository/balance";
import { dbGetChunks, dbSaveChunk } from "@/repository/transaction";
import { dbGetOfflineSync } from "@/repository/offline-sync";
import { clearData, referenceDataGetters, referenceDataSavers } from "@/repository/data";
import { applyManifest, fetchManifest, getManifest } from "@/manifest";
import { loadInitialTransactionChunks, loadRemoteChunk, loadRemoteObject, loadRemoteReference } from "@/load";
import { getState, resetStateData, updateChunksState, updateReferenceDataState, updateState } from "@/state/state";
import { setLoadingOff, setLoadingOn } from "@/state/loading";
import { showError } from "@/state/error";
import { closeNotification, getNotifications, NotificationVariant, showNotification } from "@/state/notification";
import { logger } from "@/logger";
import { ReferenceDataKey, ReferenceDataTypes } from "@/types/AppState";
import type { BalanceStorage } from "@/types/storage/BalanceStorage";
import type { Manifest } from "@/types/storage/Manifest";
import validateStatisticsStorage from "@/validators/default/StatisticsStorage.js";
import validateBalanceStorage from "@/validators/default/BalanceStorage.js";
import { dbGetStatistics, dbSaveStatistics } from "@/repository/statistics";
import type { StatisticsStorage } from "@/types/storage/StatisticsStorage";

const syncIntervalMs = 300000;
const syncFollowUpDelayMs = 10000;
let lastCheckedAt = 0;
let pendingCheck: Promise<void> | null = null;
let remoteChangesNotificationId: number | null = null;
let syncIntervalId: number | null = null;

type CheckRemoteChangesOptions = {
  withCooldown: boolean;
};

export type RemoteChangesError = Error & { name: "RemoteChangesError" };

export const createRemoteChangesError = (): RemoteChangesError => {
  const error = new Error("Data changed on another device") as RemoteChangesError;
  error.name = "RemoteChangesError";
  return error;
};

export const isRemoteChangesError = (error: unknown): error is RemoteChangesError => {
  return error instanceof Error && error.name === "RemoteChangesError";
};

const saveReference = async <K extends ReferenceDataKey>(key: K, data: ReferenceDataTypes[K] | null): Promise<void> => {
  if (data !== null) {
    await referenceDataSavers[key](data);
  }
  updateReferenceDataState(key, data);
};

export const importRemoteData = async (manifest: Manifest): Promise<void> => {
  const [accounts, categories, contractors, rates, recurrences, chunks, balances, statistics] = await Promise.all([
    loadRemoteReference(manifest, ReferenceDataKey.Accounts),
    loadRemoteReference(manifest, ReferenceDataKey.Categories),
    loadRemoteReference(manifest, ReferenceDataKey.Contractors),
    loadRemoteReference(manifest, ReferenceDataKey.Rates),
    loadRemoteReference(manifest, ReferenceDataKey.Recurrences),
    loadInitialTransactionChunks(manifest),
    loadRemoteObject<BalanceStorage>(
      manifest.balances,
      validateBalanceStorage,
      "balances",
    ),
    loadRemoteObject<StatisticsStorage>(
      manifest.statistics,
      validateStatisticsStorage,
      "statistics",
    ),
  ]);
  await saveReference(ReferenceDataKey.Accounts, accounts);
  await saveReference(ReferenceDataKey.Categories, categories);
  await saveReference(ReferenceDataKey.Contractors, contractors);
  await saveReference(ReferenceDataKey.Rates, rates);
  await saveReference(ReferenceDataKey.Recurrences, recurrences);
  if (balances !== null) {
    await dbSaveBalances(balances);
  }
  if (statistics !== null) {
    await dbSaveStatistics(statistics);
  }
  for (const [month, chunk] of Object.entries(chunks)) {
    await dbSaveChunk(month, chunk);
    updateChunksState(month, chunk);
  }
  updateState("balances", balances);
  updateState("statistics", statistics);
};

const synchronizeReferenceItem = async <K extends ReferenceDataKey>(manifest: Manifest, key: K): Promise<void> => {
  const local = await referenceDataGetters[key]();
  if (manifest.references[key].version <= (local?.metadata.version ?? 0)) {
    return;
  }
  const remote = await loadRemoteReference(manifest, key);
  if (remote !== null) {
    await saveReference(key, remote);
  }
};

const synchronizeReferenceData = async (manifest: Manifest): Promise<void> => {
  await Promise.all(Object.values(ReferenceDataKey).map(x => synchronizeReferenceItem(manifest, x)));
};

const synchronizeChunks = async (manifest: Manifest): Promise<void> => {
  const chunks = await dbGetChunks();
  for (const [month, entry] of Object.entries(manifest.chunks)) {
    const localChunk = chunks[month];
    if (localChunk === undefined || entry.version <= (localChunk.metadata.version ?? 0)) {
      continue;
    }
    const remoteChunk = await loadRemoteChunk(entry, month);
    if (remoteChunk === null) {
      continue;
    }
    await dbSaveChunk(month, remoteChunk);
    updateChunksState(month, remoteChunk);
  }
};

export const synchronizeRemoteData = async (manifest = getManifest()): Promise<void> => {
  await Promise.all([
    synchronizeReferenceData(manifest),
    synchronizeChunks(manifest),
    synchronizeStatistics(manifest),
    synchronizeBalances(manifest),
  ]);
  await loadInitialTransactionChunks(manifest);
};

const synchronizeStatistics = async (manifest: Manifest): Promise<void> => {
  const localStatistics = await dbGetStatistics();
  if (manifest.statistics.version <= (localStatistics?.metadata.version ?? 0)) {
    return;
  }
  const remoteStatistics = await loadRemoteObject<StatisticsStorage>(
    manifest.statistics,
    validateStatisticsStorage,
    "statistics",
  );
  if (remoteStatistics === null) {
    return;
  }
  await dbSaveStatistics(remoteStatistics);
  updateState("statistics", remoteStatistics);
};

const synchronizeBalances = async (manifest: Manifest): Promise<void> => {
  const localBalances = await dbGetBalances();
  if (manifest.balances.version <= (localBalances?.metadata.version ?? 0)) {
    return;
  }
  const remoteBalances = await loadRemoteObject<BalanceStorage>(
    manifest.balances,
    validateBalanceStorage,
    "balances",
  );
  if (remoteBalances === null) {
    return;
  }
  await dbSaveBalances(remoteBalances);
  updateState("balances", remoteBalances);
};

const compareRemoteManifest = async (): Promise<void> => {
  if ((await dbGetOfflineSync()).manifest !== null) {
    return;
  }
  logger.debug("Checking sync");
  const remoteManifest = await fetchManifest();
  lastCheckedAt = Date.now();
  if (remoteManifest.version > getManifest().version) {
    getState().sync.hasRemoteChanges = true;
  }
};

export const checkRemoteChanges = async ({ withCooldown }: CheckRemoteChangesOptions): Promise<boolean> => {
  const state = getState();
  if (state.sync.hasRemoteChanges) {
    return true;
  }
  if (!state.isOnline || state.manifest === null) {
    return false;
  }
  if (withCooldown && Date.now() - lastCheckedAt < (state.config?.syncCooldownMs ?? 0)) {
    return false;
  }
  if (pendingCheck === null) {
    pendingCheck = compareRemoteManifest()
      .catch(x => logger.warn("Remote changes check failed", x))
      .finally(() => {
        pendingCheck = null;
      });
  }
  await pendingCheck;
  return state.sync.hasRemoteChanges;
};

export const syncRemoteChanges = async (): Promise<void> => {
  const loadingId = setLoadingOn();
  try {
    const remoteManifest = await fetchManifest();
    const localManifest = getManifest();
    if (remoteManifest.resetAt !== undefined && remoteManifest.resetAt !== localManifest.resetAt) {
      await clearData();
      resetStateData();
      await importRemoteData(remoteManifest);
    } else {
      await synchronizeRemoteData(remoteManifest);
    }
    applyManifest(remoteManifest);
    const state = getState();
    state.sync.hasRemoteChanges = false;
    state.sync.isFormDirty = false;
    state.sync.syncVersion++;
    if (remoteChangesNotificationId !== null) {
      closeNotification(remoteChangesNotificationId);
      window.setTimeout(() => void handleInterval(), syncFollowUpDelayMs);
    }
  } catch (error) {
    showError(error instanceof Error ? error.message : "Failed to synchronize data");
  } finally {
    setLoadingOff(loadingId);
  }
};

export const requestSync = (): void => {
  if (!getState().sync.isFormDirty) {
    void syncRemoteChanges();
    return;
  }
  showNotification({
    title: "Unsaved changes",
    message: "Unsaved changes will be lost. Sync anyway?",
    isBlocking: true,
    variant: NotificationVariant.Warning,
    actions: [{ label: "Sync", handler: syncRemoteChanges }, { label: "Cancel" }],
  });
};

export const notifyRemoteChanges = (isBlocking: boolean, hasUnsavedChanges = getState().sync.isFormDirty): void => {
  if (remoteChangesNotificationId !== null) {
    closeNotification(remoteChangesNotificationId);
    window.setTimeout(() => void handleInterval(), syncFollowUpDelayMs);
  }
  remoteChangesNotificationId = showNotification({
    title: "Data changed on another device",
    message: hasUnsavedChanges ? "Saving is unavailable until you sync. Unsaved changes will be lost." : "Sync to load the latest data.",
    isBlocking,
    variant: hasUnsavedChanges ? NotificationVariant.Warning : NotificationVariant.Info,
    actions: isBlocking && hasUnsavedChanges
      ? [{ label: "Sync", handler: syncRemoteChanges }, { label: "Cancel", handler: () => notifyRemoteChanges(false) }]
      : [{ label: "Sync", handler: requestSync }],
  });
};

const isRemoteChangesNotified = (): boolean => {
  return remoteChangesNotificationId !== null && getNotifications().some(x => x.id === remoteChangesNotificationId);
};

export const blockOnRemoteChanges = async (options: CheckRemoteChangesOptions): Promise<void> => {
  if (await checkRemoteChanges(options)) {
    notifyRemoteChanges(true);
  }
};

const handleInterval = async (): Promise<void> => {
  if (document.visibilityState !== "visible") {
    return;
  }
  if ((await checkRemoteChanges({ withCooldown: false })) && !isRemoteChangesNotified()) {
    notifyRemoteChanges(false);
  }
};

const handleVisibilityChange = async (): Promise<void> => {
  if (document.visibilityState !== "visible" || !(await checkRemoteChanges({ withCooldown: false }))) {
    return;
  }
  if (!getState().sync.isFormDirty) {
    await syncRemoteChanges();
    return;
  }
  if (!isRemoteChangesNotified()) {
    notifyRemoteChanges(false);
  }
};

export const startSyncTriggers = (): void => {
  if (syncIntervalId !== null) {
    return;
  }
  syncIntervalId = window.setInterval(() => void handleInterval(), syncIntervalMs);
  document.addEventListener("visibilitychange", () => void handleVisibilityChange());
};