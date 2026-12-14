import { getDatabase } from "@/database";

const objectStoreName = "clientOnlyObjects";

const run = async <T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> => {
  const database = await getDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(objectStoreName, mode);
    const request = operation(transaction.objectStore(objectStoreName));
    const fail = () => reject(transaction.error ?? new Error("Local storage operation failed"));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = fail;
    transaction.onabort = fail;
  });
};

export const dbGetObject = async (key: string): Promise<ArrayBuffer | null> => {
  return (await run<ArrayBuffer | undefined>("readonly", store => store.get(key))) ?? null;
};

export const dbSaveObject = async (key: string, body: ArrayBuffer): Promise<void> => {
  await run("readwrite", store => store.put(body, key));
};

export const dbListObjectKeys = async (): Promise<string[]> => {
  return (await run("readonly", store => store.getAllKeys())) as string[];
};

export const dbDeleteObject = async (key: string): Promise<void> => {
  await run("readwrite", store => store.delete(key));
};
