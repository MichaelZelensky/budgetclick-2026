import { dbGetBalances, dbSaveBalances } from "@/repository/balance";
import { dbGetChunks, dbSaveChunk } from "@/repository/transaction";
import { referenceDataGetters, referenceDataSavers } from "@/repository/data";
import { getManifest } from "@/manifest";
import { loadInitialTransactionChunks, loadRemoteChunk, loadRemoteObject, loadRemoteReference } from "@/load";
import { updateChunksState, updateReferenceDataState, updateState } from "@/state/state";
import { ReferenceDataKey, ReferenceDataTypes } from "@/types/AppState";
import type { BalanceStorage } from "@/types/storage/BalanceStorage";
import type { Manifest } from "@/types/storage/Manifest";
import validateStatisticsStorage from "@/validators/default/StatisticsStorage.js";
import validateBalanceStorage from "@/validators/default/BalanceStorage.js";
import { dbGetStatistics, dbSaveStatistics } from "@/repository/statistics";
import { StatisticsStorage } from "@/types/storage/StatisticsStorage";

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

export const synchronizeRemoteData = async (): Promise<void> => {
  const manifest = getManifest();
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