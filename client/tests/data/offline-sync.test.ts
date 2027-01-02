import { describe, expect, it, vi } from "vitest";
import { dbGetOfflineSync } from "@/repository/offline-sync";

const mocks = vi.hoisted(() => ({
  record: undefined as unknown,
}));

vi.mock("@/database", () => ({
  getDatabase: async () => ({
    transaction: () => ({
      objectStore: () => ({
        get: () => {
          const request = { result: mocks.record, onsuccess: () => {} };
          queueMicrotask(() => request.onsuccess());
          return request;
        },
      }),
    }),
  }),
}));

describe("dbGetOfflineSync", () => {
  it("returns an empty state when the record was cleared", async () => {
    mocks.record = undefined;

    await expect(dbGetOfflineSync()).resolves.toEqual({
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
  });

  it("returns the stored state", async () => {
    mocks.record = { manifest: null, objects: { chunks: { "2026-09": true } } };

    await expect(dbGetOfflineSync()).resolves.toBe(mocks.record);
  });
});