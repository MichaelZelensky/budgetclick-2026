import { getDatabase } from "@/database";
import type { OfflineSync } from "@/types/data/OfflineSync";

const objectStoreName = "offlineSync";
const recordKey = "offlineSync";

const createEmptyOfflineSync = (): OfflineSync => ({
  manifest: null,
  objects: {
    chunks: {},
    statistics: false,
    accounts: false,
    categories: false,
    contractors: false,
    rates: false,
    recurrences: false,
    balances: false,
    attachments: {},
  },
});

export const dbGetOfflineSync = async (): Promise<OfflineSync> => {
  const database = await getDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(objectStoreName, "readonly");
    const request = transaction.objectStore(objectStoreName).get(recordKey);
    // The record is absent after clearData(), which a reset sync runs.
    request.onsuccess = () => resolve((request.result as OfflineSync | undefined) ?? createEmptyOfflineSync());
    request.onerror = () => reject(request.error ?? new Error("Failed to get offline sync"));
  });
};

export const dbSaveOfflineSync = async (offlineSync: OfflineSync): Promise<void> => {
  const database = await getDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(objectStoreName, "readwrite");
    transaction.objectStore(objectStoreName).put(offlineSync, recordKey);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Failed to save offline sync"));
  });
};