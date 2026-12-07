import { dbGetChunks, dbSaveChunk } from "@/repository/transaction";
import { getFile } from "@/storage";
import { updateChunksState } from "@/state/state";
import { logger } from "@/logger";
import { ReferenceDataKey, ReferenceDataTypes } from "@/types/AppState";
import { decodeData } from "@/utils/data";
import type { ChunkStorage } from "@/types/storage/ChunkStorage";
import type { Manifest, ManifestEntry } from "@/types/storage/Manifest";
import validateAccountsStorage from "@/validators/default/AccountsStorage.js";
import validateCategoriesStorage from "@/validators/default/CategoriesStorage.js";
import validateContractorsStorage from "@/validators/default/ContractorsStorage.js";
import validateCurrencyRatesStorage from "@/validators/default/CurrencyRatesStorage.js";
import validateRecurrencesStorage from "@/validators/default/RecurrencesStorage.js";
import validateChunkStorage from "@/validators/default/ChunkStorage.js";

const referenceDataValidators: { [K in ReferenceDataKey]: { validator: (value: unknown) => boolean; name: string } } = {
  [ReferenceDataKey.Accounts]: { validator: validateAccountsStorage, name: "accounts" },
  [ReferenceDataKey.Categories]: { validator: validateCategoriesStorage, name: "categories" },
  [ReferenceDataKey.Contractors]: { validator: validateContractorsStorage, name: "contractors" },
  [ReferenceDataKey.Rates]: { validator: validateCurrencyRatesStorage, name: "currency rates" },
  [ReferenceDataKey.Recurrences]: { validator: validateRecurrencesStorage, name: "recurrences" },
};

export const loadRemoteObject = async <T>(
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

export const loadRemoteReference = <K extends ReferenceDataKey>(manifest: Manifest, key: K) => {
  const { validator, name } = referenceDataValidators[key];
  return loadRemoteObject<ReferenceDataTypes[K]>(manifest.references[key], validator, name);
};

export const loadRemoteChunk = async (
  entry: ManifestEntry,
  month: string,
): Promise<ChunkStorage | null> => {
  if (entry.version === 0) {
    return null;
  }
  const body = await getFile(entry.objectKey);
  const value = decodeData<unknown>(body);
  if (!validateChunkStorage(value)) {
    throw new Error("Invalid transaction chunk");
  }
  const chunk = value as ChunkStorage;
  if (chunk.metadata.version !== entry.version) {
    logger.debug(`Remote transaction chunk version mismatch: month=${month}, objectKey=${entry.objectKey}, manifestVersion=${entry.version}, chunkVersion=${chunk.metadata.version}, entry=${JSON.stringify(entry)}, metadata=${JSON.stringify(chunk.metadata)}`);
    throw new Error(`Remote transaction chunk version mismatch for month ${month}. Try to resave any record of this month without changes in any client that doesn't show this error to fix this mismatch`);
  }
  return chunk;
};

const loadChunks = async (
  manifest: Manifest,
  months: string[],
  limit: number,
  getTransactionCount = (chunk: ChunkStorage) => chunk.transactions.length,
): Promise<Record<string, ChunkStorage>> => {
  const localChunks = await dbGetChunks();
  const chunks: Record<string, ChunkStorage> = {};
  let transactionCount = 0;

  for (const month of months) {
    const entry = manifest.chunks[month];
    if (entry === undefined || entry.version === 0) {
      continue;
    }

    let chunk = localChunks[month];

    if (chunk?.metadata.version !== entry.version) {
      const remoteChunk = await loadRemoteChunk(entry, month);
      if (remoteChunk === null) {
        continue;
      }
      chunk = remoteChunk;
      await dbSaveChunk(month, chunk);
    }

    chunks[month] = chunk;
    updateChunksState(month, chunk);
    transactionCount += getTransactionCount(chunk);

    if (transactionCount >= limit) {
      break;
    }
  }

  return chunks;
};

export const loadAllChunks = (manifest: Manifest): Promise<Record<string, ChunkStorage>> => {
  return loadChunks(manifest, Object.keys(manifest.chunks), Infinity);
};

const getCurrentDate = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

export const loadInitialTransactionChunks = async (
  manifest: Manifest,
): Promise<Record<string, ChunkStorage>> => {
  const currentDate = getCurrentDate();
  const currentMonth = currentDate.slice(0, 7);
  const months = Object.keys(manifest.chunks).sort();
  const currentAndFutureMonths = months.filter(month => month >= currentMonth);
  const currentAndFutureChunks = await loadChunks(
    manifest,
    currentAndFutureMonths,
    100,
    chunk => chunk.transactions.filter(
      transaction => transaction.datetime.slice(0, 10) >= currentDate,
    ).length,
  );
  const currentAndFutureTransactionCount = Object.values(currentAndFutureChunks)
    .reduce(
      (count, chunk) => count + chunk.transactions.filter(
        transaction => transaction.datetime.slice(0, 10) >= currentDate,
      ).length,
      0,
    );

  if (currentAndFutureTransactionCount > 0) {
    return currentAndFutureChunks;
  }

  const cachedTransactionCount = Object.values(currentAndFutureChunks)
    .reduce((count, chunk) => count + chunk.transactions.length, 0);

  if (cachedTransactionCount >= 100) {
    return currentAndFutureChunks;
  }

  const pastMonths = months
    .filter(month => month < currentMonth)
    .sort()
    .reverse();
  const pastChunks = await loadChunks(
    manifest,
    pastMonths,
    100 - cachedTransactionCount,
  );

  return {
    ...pastChunks,
    ...currentAndFutureChunks,
  };
};

export const loadMoreTransactionChunks = async (
  manifest: Manifest,
  months: string[],
  limit: number,
): Promise<string[]> => {
  const chunks = await loadChunks(manifest, months, limit);
  return Object.keys(chunks);
};