import { ReferenceDataKey } from "@/types/AppState";
import type { AccountsStorage } from "@/types/storage/AccountsStorage";

const defaultDecimals = 2;

export const migrate = (database: IDBDatabase, transaction: IDBTransaction): void => {
  if (!database.objectStoreNames.contains(ReferenceDataKey.Accounts)) {
    return;
  }
  const accountsStore = transaction.objectStore(ReferenceDataKey.Accounts);
  const request = accountsStore.get("current");
  request.onsuccess = () => {
    const accounts: AccountsStorage | undefined = request.result;
    if (accounts === undefined) {
      return;
    }
    accountsStore.put({
      ...accounts,
      accounts: accounts.accounts.map(x => ({
        ...x,
        decimals: x.decimals ?? defaultDecimals,
      })),
    }, "current");
  };
};