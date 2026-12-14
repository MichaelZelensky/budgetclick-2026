import "fake-indexeddb/auto";
import { describe, expect, it, vi } from "vitest";
import { getDatabase } from "@/database";
import { clearData } from "@/repository/data";
import { dbDeleteObject, dbGetObject, dbListObjectKeys, dbSaveObject } from "@/repository/client-only-object";
import { migrate } from "@/migrations/009/migrateDatabase";

vi.mock("@/state/loading", () => ({
  setLoadingOn: vi.fn(() => "loading-id"),
  setLoadingOff: vi.fn(),
}));

vi.mock("@/migrations/migrate", async () => {
  const migration = await import("@/migrations/009/migrateDatabase");
  return {
    migrateDatabase: vi.fn((database: IDBDatabase) => {
      database.createObjectStore("accounts");
      migration.migrate(database);
    }),
  };
});

describe("client-only database", () => {
  it("saves, reads, lists and deletes objects", async () => {
    await dbSaveObject("key-1", new Uint8Array([7]).buffer);

    expect(new Uint8Array((await dbGetObject("key-1"))!)[0]).toBe(7);
    expect(await dbListObjectKeys()).toEqual(["key-1"]);

    await dbDeleteObject("key-1");

    expect(await dbGetObject("key-1")).toBeNull();
  });

  it("keeps client-only objects when data is cleared", async () => {
    await dbSaveObject("manifest", new ArrayBuffer(1));
    const database = await getDatabase();
    await new Promise<void>(resolve => {
      const transaction = database.transaction("accounts", "readwrite");
      transaction.objectStore("accounts").put({}, "current");
      transaction.oncomplete = () => resolve();
    });

    await clearData();

    expect(await dbListObjectKeys()).toEqual(["manifest"]);
    const count = await new Promise<number>(resolve => {
      const request = database.transaction("accounts").objectStore("accounts").count();
      request.onsuccess = () => resolve(request.result);
    });
    expect(count).toBe(0);
  });
});

describe("migration 009", () => {
  it.each([
    [false, 1],
    [true, 0],
  ])("when the store exists=%s creates it %i times", (exists, calls) => {
    const createObjectStore = vi.fn();

    migrate({ objectStoreNames: { contains: () => exists }, createObjectStore } as unknown as IDBDatabase);

    expect(createObjectStore).toHaveBeenCalledTimes(calls);
  });
});
