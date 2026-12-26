import { getDatabase } from "@/database";
import { dbGetAccounts, dbSaveAccounts } from "@/repository/account";
import { dbGetBalances } from "@/repository/balance";
import { dbGetCategories, dbSaveCategories } from "@/repository/category";
import { dbGetContractors, dbSaveContractors } from "@/repository/contractor";
import { dbGetChunks } from "@/repository/transaction";
import { dbGetStatistics } from "@/repository/statistics";
import { dbGetRates, dbSaveRates } from "@/repository/rates";
import { dbGetRecurrences, dbSaveRecurrences } from "@/repository/recurrence";
import { updateReferenceDataState, updateState } from "@/state/state";
import { ReferenceDataKey, ReferenceDataTypes } from "@/types/AppState";

const preservedStores = ["encryptionKeys", "clientOnlyObjects"];

export const referenceDataGetters: { [K in ReferenceDataKey]: () => Promise<ReferenceDataTypes[K] | null | undefined> } = {
  [ReferenceDataKey.Accounts]: dbGetAccounts,
  [ReferenceDataKey.Categories]: dbGetCategories,
  [ReferenceDataKey.Contractors]: dbGetContractors,
  [ReferenceDataKey.Rates]: dbGetRates,
  [ReferenceDataKey.Recurrences]: dbGetRecurrences,
};

export const referenceDataSavers: { [K in ReferenceDataKey]: (data: ReferenceDataTypes[K]) => Promise<void> } = {
  [ReferenceDataKey.Accounts]: dbSaveAccounts,
  [ReferenceDataKey.Categories]: dbSaveCategories,
  [ReferenceDataKey.Contractors]: dbSaveContractors,
  [ReferenceDataKey.Rates]: dbSaveRates,
  [ReferenceDataKey.Recurrences]: dbSaveRecurrences,
};

const initializeReferenceData = async <K extends ReferenceDataKey>(key: K): Promise<void> => {
  updateReferenceDataState(key, (await referenceDataGetters[key]()) ?? null);
};

export const initializeData = async (): Promise<void> => {
  await Promise.all(Object.values(ReferenceDataKey).map(x => initializeReferenceData(x)));
  const chunks = await dbGetChunks();
  const statistics = await dbGetStatistics();
  const balances = await dbGetBalances();
  updateState("chunks", chunks);
  updateState("statistics", statistics);
  updateState("balances", balances);
};

export const clearData = async (): Promise<void> => {
  const database = await getDatabase();
  const objectStoreNames = Array.from(database.objectStoreNames).filter(x => !preservedStores.includes(x));
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(objectStoreNames, "readwrite");
    objectStoreNames.forEach(objectStoreName => {
      transaction.objectStore(objectStoreName).clear();
    });
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Failed to clear data"));
  });
};

export const deleteDatabase = async (): Promise<void> => {
  const database = await getDatabase();
  database.close();
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(database.name);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error("Failed to delete data"));
    request.onblocked = () => reject(new Error("Close other app tabs and reload to finish the reset"));
  });
};