export const migrate = (database: IDBDatabase): void => {
  if (!database.objectStoreNames.contains("clientOnlyObjects")) {
    database.createObjectStore("clientOnlyObjects");
  }
};
