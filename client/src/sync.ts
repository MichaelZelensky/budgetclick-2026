import { dbGetBalances, dbSaveBalances } from "@/repository/balance";
import { dbGetChunks, dbSaveChunk } from "@/repository/transaction";
import { referenceDataGetters, referenceDataSavers } from "@/repository/data";
import { getManifest } from "@/manifest";
import { getFile } from "@/storage";
import { loadInitialTransactionChunks } from "@/load";
import { updateChunksState, updateReferenceDataState, updateState } from "@/state/state";
import { ReferenceDataKey, ReferenceDataTypes } from "@/types/AppState";
import type { BalanceStorage } from "@/types/storage/BalanceStorage";
import type { ChunkStorage } from "@/types/storage/ChunkStorage";
import type { Manifest, ManifestEntry } from "@/types/storage/Manifest";
import validateAccountsStorage from "@/validators/default/AccountsStorage.js";
import validateCategoriesStorage from "@/validators/default/CategoriesStorage.js";
import validateContractorsStorage from "@/validators/default/ContractorsStorage.js";
import validateCurrencyRatesStorage from "@/validators/default/CurrencyRatesStorage.js";
import validateRecurrencesStorage from "@/validators/default/RecurrencesStorage.js";
import validateChunkStorage from "@/validators/default/ChunkStorage.js";
import validateStatisticsStorage from "@/validators/default/StatisticsStorage.js";
import validateBalanceStorage from "@/validators/default/BalanceStorage.js";
import { dbGetStatistics, dbSaveStatistics } from "@/repository/statistics";
import { StatisticsStorage } from "@/types/storage/StatisticsStorage";
import { decodeData } from "@/utils/data";

const referenceDataValidators: { [K in ReferenceDataKey]: { validator: (value: unknown) => boolean; name: string } } = {
  [ReferenceDataKey.Accounts]: { validator: validateAccountsStorage, name: "accounts" },
  [ReferenceDataKey.Categories]: { validator: validateCategoriesStorage, name: "categories" },
  [ReferenceDataKey.Contractors]: { validator: validateContractorsStorage, name: "contractors" },
  [ReferenceDataKey.Rates]: { validator: validateCurrencyRatesStorage, name: "currency rates" },
  [ReferenceDataKey.Recurrences]: { validator: validateRecurrencesStorage, name: "recurrences" },
};

const loadRemoteObject = async <T>(
  entry: ManifestEntry,
  validator: (value: unknown) => boolean,
  name: string,
): Promise<T | null> => {
  if (entry.version === 0) {
    return null;
  }
  const body = await getFile(entry.objectKey);
  const value = decodeData<unknown>(body);
  if (!validator(value)) {
    throw new Error(`Invalid ${name}`);
  }
  const data = value as T & { metadata: { version: number } };
  if (data.metadata.version !== entry.version) {
    throw new Error(`Remote ${name} version mismatch`);
  }
  return data;
};

const loadRemoteReference = <K extends ReferenceDataKey>(manifest: Manifest, key: K) => {
  const { validator, name } = referenceDataValidators[key];
  return loadRemoteObject<ReferenceDataTypes[K]>(manifest.references[key], validator, name);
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
    const remoteChunk = await loadRemoteObject<ChunkStorage>(
      entry,
      validateChunkStorage,
      "transaction chunk",
    );
    if (remoteChunk === null) {
      continue;
    }
    await dbSaveChunk(month, remoteChunk);
    updateChunksState(month, remoteChunk);
  }
};

export const loadAllChunks = async (
  manifest: Manifest,
): Promise<Record<string, ChunkStorage>> => {
  const localChunks = await dbGetChunks();
  const chunks: Record<string, ChunkStorage> = {};
  for (const [month, entry] of Object.entries(manifest.chunks)) {
    if (entry.version === 0) {
      continue;
    }
    const localChunk = localChunks[month];
    if (localChunk?.metadata.version === entry.version) {
      chunks[month] = localChunk;
      continue;
    }
    const remoteChunk = await loadRemoteObject<ChunkStorage>(
      entry,
      validateChunkStorage,
      "transaction chunk",
    );
    if (remoteChunk === null) {
      continue;
    }
    await dbSaveChunk(month, remoteChunk);
    updateChunksState(month, remoteChunk);
    chunks[month] = remoteChunk;
  }
  return chunks;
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