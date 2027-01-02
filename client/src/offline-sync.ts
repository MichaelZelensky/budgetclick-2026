import { watch } from "vue";
import { getState } from "@/state/state";
import { dbGetOfflineSync, dbSaveOfflineSync } from "@/repository/offline-sync";
import { ReferenceDataKey } from "@/types/AppState";
import type { OfflineSync } from "@/types/data/OfflineSync";
import { headRawFile, putFile } from "@/storage";
import { encodeData } from "@/utils/data";
import { clearManifestPending, getManifest, manifestKey } from "@/manifest";
import { dbGetChunks } from "@/repository/transaction";
import { dbGetAttachment } from "@/repository/attachment";
import { dbGetStatistics } from "@/repository/statistics";
import { dbGetBalances } from "@/repository/balance";
import { dbGetAccounts } from "@/repository/account";
import { dbGetCategories } from "@/repository/category";
import { dbGetContractors } from "@/repository/contractor";
import { dbGetRates } from "@/repository/rates";
import { dbGetRecurrences } from "@/repository/recurrence";
import { setLoadingOff, setLoadingOn } from "@/state/loading";
import { logger } from "@/logger";
import { getSettings, isManualSaveMode } from "@/state/settings";
import { closeNotification, NotificationVariant, showNotification } from "@/state/notification";
import { showError } from "@/state/error";

let synchronizing = false;
let probing = false;
let listenersRegistered = false;
let probeTimer: number | null = null;
let reminderTimer: number | null = null;
let unsavedChangesNotificationId: number | null = null;
let offlineNotificationId: number | null = null;

const probeMinDelayMs = 30_000;
const probeMaxDelayMs = 300_000;
const reminderIntervalMs = 300_000;
export const reminderCooldownMs = 15_000;

let probeDelay = probeMinDelayMs;

const updatePending = async (
  update: (objects: OfflineSync["objects"]) => OfflineSync["objects"],
): Promise<void> => {
  const offlineSync = await dbGetOfflineSync();
  await dbSaveOfflineSync({
    ...offlineSync,
    objects: update(offlineSync.objects),
  });
  await refreshUnsavedChangesIndicator();
};

export const hasPendingObject = (offlineSync: OfflineSync): boolean => {
  return (
    Object.values(offlineSync.objects.attachments).some(Boolean) ||
    Object.values(offlineSync.objects.chunks).some(Boolean) ||
    offlineSync.objects.accounts ||
    offlineSync.objects.categories ||
    offlineSync.objects.contractors ||
    offlineSync.objects.rates ||
    offlineSync.objects.recurrences ||
    offlineSync.objects.statistics ||
    offlineSync.objects.balances
  );
};

const hasPendingData = (offlineSync: OfflineSync): boolean => {
  return offlineSync.manifest !== null || hasPendingObject(offlineSync);
};

// Attachments are not listed in the manifest.
const hasPendingManifestObject = (offlineSync: OfflineSync): boolean => {
  return Boolean(hasPendingObject({ ...offlineSync, objects: { ...offlineSync.objects, attachments: {} } }));
};

const requestSave = () => void saveUnsavedChanges();

const formatSaveCountdown = (remainingMs: number) => {
  const minutes = Math.max(Math.ceil((remainingMs - reminderCooldownMs) / 60_000), 1);
  return `Will save in ${minutes} ${minutes === 1 ? "min" : "mins"}`;
};

const closeUnsavedChangesNotification = () => {
  if (unsavedChangesNotificationId !== null) {
    closeNotification(unsavedChangesNotificationId);
  }
};

const stopReminder = () => {
  if (reminderTimer !== null) {
    window.clearTimeout(reminderTimer);
    reminderTimer = null;
  }
  getState().isSaveReminderShown = false;
  closeUnsavedChangesNotification();
};

const closeOfflineNotification = () => {
  if (offlineNotificationId !== null) {
    closeNotification(offlineNotificationId);
    offlineNotificationId = null;
  }
};

const showOfflineNotification = () => {
  if (offlineNotificationId === null) {
    offlineNotificationId = showNotification({
      title: "Unsaved changes",
      message: "Will be saved when back online",
      isBlocking: false,
      isPermanent: true,
      variant: NotificationVariant.Offline,
      actions: [],
    });
  }
};

const showReminder = () => {
  reminderTimer = null;
  if (getState().isOnline) {
    getState().isSaveReminderShown = true;
  } else {
    void refreshUnsavedChangesIndicator();
  }
};

const scheduleReminder = () => {
  stopReminder();
  const duration = reminderIntervalMs + reminderCooldownMs;
  reminderTimer = window.setTimeout(showReminder, reminderIntervalMs);
  unsavedChangesNotificationId = showNotification({
    title: "Unsaved changes",
    message: "Changes are not saved to the storage yet",
    isBlocking: false,
    isPermanent: true,
    variant: NotificationVariant.Warning,
    cooldown: { duration, endsAt: Date.now() + duration, label: formatSaveCountdown },
    actions: [{ label: "Save now", handler: requestSave }],
  });
};

export const refreshUnsavedChangesIndicator = async () => {
  const hasUnsavedChanges = isManualSaveMode() && hasPendingData(await dbGetOfflineSync());
  if (synchronizing) {
    return;
  }
  if (!hasUnsavedChanges) {
    stopReminder();
    closeOfflineNotification();
    return;
  }
  if (!getState().isOnline) {
    stopReminder();
    showOfflineNotification();
    return;
  }
  closeOfflineNotification();
  if (reminderTimer === null && !getState().isSaveReminderShown) {
    scheduleReminder();
  }
};

const handleConnectionChange = async () => {
  if (getState().isOnline && offlineNotificationId !== null) {
    showNotification({
      message: "Back online",
      isBlocking: false,
      variant: NotificationVariant.Success,
      actions: [],
    });
  }
  await refreshUnsavedChangesIndicator();
};

export const postponeSave = () => {
  if (getState().isSaveReminderShown) {
    scheduleReminder();
  }
};

export const saveUnsavedChanges = async () => {
  stopReminder();
  if (getState().isOnline && hasPendingData(await dbGetOfflineSync())) {
    await synchronizeOfflineData(true);
    if (!hasPendingData(await dbGetOfflineSync())) {
      showNotification({
        message: "Data is saved to storage",
        isBlocking: false,
        variant: NotificationVariant.Success,
        actions: [],
      });
    } else if (getState().isOnline) {
      showError("Failed to save changes");
    }
  }
  await refreshUnsavedChangesIndicator();
};

const getSyncManifest = async () => (await dbGetOfflineSync()).manifest ?? getManifest();

const isPageVisible = (): boolean => {
  return document.visibilityState === "visible";
};

const clearProbeTimer = (): void => {
  if (probeTimer !== null) {
    window.clearTimeout(probeTimer);
    probeTimer = null;
  }
};

const scheduleProbe = (): void => {
  if (probeTimer !== null || getState().isOnline || !isPageVisible()) {
    return;
  }
  probeTimer = window.setTimeout(() => {
    probeTimer = null;
    void probeStorage();
  }, probeDelay);
};

const probeStorage = async (): Promise<void> => {
  if (getState().isOnline || probing) {
    return;
  }
  clearProbeTimer();
  probing = true;
  try {
    await headRawFile(manifestKey);
    probeDelay = probeMinDelayMs;
    if (getState().isOnline) {
      await synchronizeOfflineData();
    }
  } catch {
    // Still unreachable; storage.ts keeps isOnline false.
    probeDelay = Math.min(probeDelay * 2, probeMaxDelayMs);
  } finally {
    probing = false;
    scheduleProbe();
  }
};

export const initializeOfflineSync = (): void => {
  getState().isOnline = getSettings().clientOnly || navigator.onLine;
  if (listenersRegistered) {
    return;
  }
  listenersRegistered = true;
  window.addEventListener("online", handleOnline);
  window.addEventListener("offline", handleOffline);
  document.addEventListener("visibilitychange", handleVisibilityChange);
  watch(
    () => getState().isOnline,
    (isOnline) => {
      if (isOnline) {
        clearProbeTimer();
        probeDelay = probeMinDelayMs;
      } else {
        scheduleProbe();
      }
      void handleConnectionChange();
    },
  );
  scheduleProbe();
};

const handleOnline = (): void => {
  probeDelay = probeMinDelayMs;
  void probeStorage();
};

const handleOffline = (): void => {
  if (getSettings().clientOnly) {
    return;
  }
  getState().isOnline = false;
};

const handleVisibilityChange = (): void => {
  if (isPageVisible()) {
    probeDelay = probeMinDelayMs;
    void probeStorage();
  } else {
    clearProbeTimer();
  }
};

export const setReferenceDataPending = (key: ReferenceDataKey): Promise<void> => {
  return updatePending(objects => ({
    ...objects,
    [key]: true,
  }));
};

export const clearReferenceDataPending = (key: ReferenceDataKey): Promise<void> => {
  return updatePending(objects => ({
    ...objects,
    [key]: false,
  }));
};

export const setAttachmentPending = (id: string): Promise<void> => {
  return updatePending(objects => ({
    ...objects,
    attachments: {
      ...objects.attachments,
      [id]: true,
    },
  }));
};

export const clearAttachmentPending = (id: string): Promise<void> => {
  return updatePending(objects => ({
    ...objects,
    attachments: {
      ...objects.attachments,
      [id]: false,
    },
  }));
};

export const setChunkPending = (key: string): Promise<void> => {
  return updatePending(objects => ({
    ...objects,
    chunks: {
      ...objects.chunks,
      [key]: true,
    },
  }));
};

export const clearChunkPending = (key: string): Promise<void> => {
  return updatePending(objects => ({
    ...objects,
    chunks: {
      ...objects.chunks,
      [key]: false,
    },
  }));
};

export const setObjectPending = (key: "statistics" | "balances", pending: boolean): Promise<void> => {
  return updatePending(objects => ({
    ...objects,
    [key]: pending,
  }));
};

const saveObject = async (
  entry: { objectKey: string; version: number },
  data: { metadata: { version: number } },
): Promise<void> => {
  const { manifest } = await dbGetOfflineSync();
  // Without a pending manifest, a later save has already uploaded one that lists this object.
  if (manifest === null && data.metadata.version !== entry.version) {
    throw new Error(`Pending object version does not match the manifest: ${entry.objectKey}`);
  }
  logger.debug(`Saving object: ${entry.objectKey}`, data);
  await putFile(entry.objectKey, encodeData(data));
  if (manifest !== null) {
    await putFile(manifestKey, encodeData(manifest));
  }
};

const synchronizeReferenceData = async (): Promise<void> => {
  const offlineSync = await dbGetOfflineSync();
  const manifest = await getSyncManifest();

  const referenceData = {
    accounts: {
      data: await dbGetAccounts(),
      entry: manifest.references.accounts,
    },
    categories: {
      data: await dbGetCategories(),
      entry: manifest.references.categories,
    },
    contractors: {
      data: await dbGetContractors(),
      entry: manifest.references.contractors,
    },
    rates: {
      data: await dbGetRates(),
      entry: manifest.references.rates,
    },
    recurrences: {
      data: await dbGetRecurrences(),
      entry: manifest.references.recurrences,
    },
  };

  for (const key of Object.values(ReferenceDataKey)) {
    if (!offlineSync.objects[key]) {
      logger.debug(`Skip: ${key}`);
      continue;
    }
    logger.debug(`Synchronizing reference data: ${key}`);
    const value = referenceData[key];
    try {
      if (value.data === null) {
        throw new Error(`Reference data not found: ${key}`);
      }
      await saveObject(value.entry, value.data);
      await clearReferenceDataPending(key);
    } catch (error) {
      logger.error(`Failed to synchronize reference data: ${key}`, error);
    }
  }
};

const synchronizeAttachments = async (): Promise<void> => {
  const offlineSync = await dbGetOfflineSync();
  for (const [id, pending] of Object.entries(offlineSync.objects.attachments)) {
    if (!pending) {
      continue;
    }
    logger.debug(`Synchronizing attachment: ${id}`);
    try {
      const attachment = await dbGetAttachment(id);
      if (attachment === null) {
        throw new Error(`Attachment not found: ${id}`);
      }
      await putFile(id, encodeData(attachment));
      await clearAttachmentPending(id);
    } catch (error) {
      logger.error(`Failed to synchronize attachment: ${id}`, error);
    }
  }
};

const synchronizeChunks = async (): Promise<void> => {
  const offlineSync = await dbGetOfflineSync();
  const manifest = await getSyncManifest();
  const chunks = await dbGetChunks();

  for (const [month, pending] of Object.entries(offlineSync.objects.chunks)) {
    if (!pending) {
      continue;
    }
    const chunk = chunks[month];
    const entry = manifest.chunks[month];
    try {
      if (chunk === undefined || entry === undefined) {
        throw new Error(`Chunk not found: ${month}`);
      }
      await saveObject(entry, chunk);
      await clearChunkPending(month);
    } catch (error) {
      logger.error(`Failed to synchronize chunk: ${month}`, error);
    }
  }
};

const synchronizeStatistics = async (): Promise<void> => {
  const offlineSync = await dbGetOfflineSync();
  if (!offlineSync.objects.statistics) {
    return;
  }
  const statistics = await dbGetStatistics();
  if (statistics === null) {
    throw new Error("Statistics not found");
  }
  const manifest = await getSyncManifest();
  try {
    await saveObject(manifest.statistics, statistics);
    await setObjectPending("statistics", false);
  } catch (error) {
    logger.error("Failed to synchronize statistics", error);
  }
};

const synchronizeBalances = async (): Promise<void> => {
  const offlineSync = await dbGetOfflineSync();
  if (!offlineSync.objects.balances) {
    return;
  }
  const balances = await dbGetBalances();
  if (balances === null) {
    throw new Error("Balances not found");
  }
  const manifest = await getSyncManifest();
  try {
    await saveObject(manifest.balances, balances);
    await setObjectPending("balances", false);
  } catch (error) {
    logger.error("Failed to synchronize balances", error);
  }
};

export const synchronizeOfflineData = async (isRequestedByUser = false): Promise<void> => {
  if (!getState().isOnline || synchronizing || (isManualSaveMode() && !isRequestedByUser)) {
    return;
  }
  const offlineSync = await dbGetOfflineSync();
  logger.info("Offline sync state:", offlineSync);
  if (!hasPendingData(offlineSync)) {
    return;
  }
  synchronizing = true;
  const loadingId = setLoadingOn();
  logger.info("Synchronizing offline data... +");
  try {
    await synchronizeReferenceData();
    await synchronizeAttachments();
    await synchronizeChunks();
    await synchronizeStatistics();
    await synchronizeBalances();
    const updatedOfflineSync = await dbGetOfflineSync();
    if (!hasPendingManifestObject(updatedOfflineSync) && updatedOfflineSync.manifest !== null) {
      if (!hasPendingManifestObject(offlineSync)) {
        await putFile(manifestKey, encodeData(updatedOfflineSync.manifest));
      }
      await dbSaveOfflineSync({
        ...updatedOfflineSync,
        manifest: null,
      });
    }
  } catch {
    logger.error("Error occurred during offline data synchronization. Please check your internet connection and try again.");
  } finally {
    setLoadingOff(loadingId);
    logger.info("Offline data synchronization completed.");
    synchronizing = false;
  }
};

// Called after a successful direct upload: the manifest stays pending while earlier uploads are.
export const completeManifestUpload = async (): Promise<void> => {
  if (hasPendingManifestObject(await dbGetOfflineSync())) {
    await synchronizeOfflineData();
  } else {
    await clearManifestPending();
  }
};