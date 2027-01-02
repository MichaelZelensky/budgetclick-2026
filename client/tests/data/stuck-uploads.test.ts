import { beforeEach, describe, expect, it, vi } from "vitest";
import { completeManifestUpload, synchronizeOfflineData } from "@/offline-sync";

const mocks = vi.hoisted(() => ({
  offlineSync: {} as any,
  putFile: vi.fn(),
  clearManifestPending: vi.fn(),
}));

const manifest = {
  references: {
    accounts: { objectKey: "accounts", version: 1 },
    categories: { objectKey: "categories", version: 1 },
    contractors: { objectKey: "contractors", version: 1 },
    rates: { objectKey: "rates", version: 1 },
    recurrences: { objectKey: "recurrences", version: 1 },
  },
  chunks: { "2026-09": { objectKey: "chunk", version: 2 } },
  statistics: { objectKey: "statistics", version: 1 },
  balances: { objectKey: "balances", version: 1 },
};

const chunk = { metadata: { version: 2 }, transactions: [] };

vi.mock("@/repository/offline-sync", () => ({
  dbGetOfflineSync: async () => structuredClone(mocks.offlineSync),
  dbSaveOfflineSync: async (value: unknown) => {
    mocks.offlineSync = value;
  },
}));
vi.mock("@/storage", () => ({ putFile: mocks.putFile, headRawFile: vi.fn() }));
vi.mock("@/manifest", () => ({
  manifestKey: "manifest",
  getManifest: () => manifest,
  clearManifestPending: mocks.clearManifestPending,
}));
vi.mock("@/state/state", () => {
  const state = { isOnline: true, isSaveReminderShown: false };
  return { getState: () => state };
});
vi.mock("@/state/settings", () => ({ isManualSaveMode: () => false, getSettings: () => ({}) }));
vi.mock("@/repository/transaction", () => ({ dbGetChunks: async () => ({ "2026-09": chunk }) }));
vi.mock("@/repository/attachment", () => ({ dbGetAttachment: async () => ({ name: "a", type: "t", data: "" }) }));
vi.mock("@/repository/statistics", () => ({ dbGetStatistics: async () => null }));
vi.mock("@/repository/balance", () => ({ dbGetBalances: async () => null }));
vi.mock("@/repository/account", () => ({ dbGetAccounts: async () => null }));
vi.mock("@/repository/category", () => ({ dbGetCategories: async () => null }));
vi.mock("@/repository/contractor", () => ({ dbGetContractors: async () => null }));
vi.mock("@/repository/rates", () => ({ dbGetRates: async () => null }));
vi.mock("@/repository/recurrence", () => ({ dbGetRecurrences: async () => null }));

const createOfflineSync = (pending: object, pendingManifest: unknown = null) => ({
  manifest: pendingManifest,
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
    ...pending,
  },
});

const uploadedKeys = () => mocks.putFile.mock.calls.map(call => call[0]);

describe("stuck uploads", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.putFile.mockResolvedValue(undefined);
  });

  it("clears the pending manifest when nothing else is pending", async () => {
    mocks.offlineSync = createOfflineSync({ attachments: { file: true } }, manifest);

    await completeManifestUpload();

    expect(mocks.clearManifestPending).toHaveBeenCalledOnce();
  });

  it("retries an earlier failed upload", async () => {
    mocks.offlineSync = createOfflineSync({ chunks: { "2026-09": true } }, manifest);

    await completeManifestUpload();

    expect(uploadedKeys()).toContain("chunk");
    expect(mocks.offlineSync.objects.chunks["2026-09"]).toBe(false);
    expect(mocks.offlineSync.manifest).toBeNull();
  });

  it("keeps the pending manifest when the retry fails", async () => {
    mocks.putFile.mockRejectedValue(new Error("Storage error"));
    mocks.offlineSync = createOfflineSync({ chunks: { "2026-09": true } }, manifest);

    await completeManifestUpload();

    expect(mocks.clearManifestPending).not.toHaveBeenCalled();
    expect(mocks.offlineSync.manifest).not.toBeNull();
  });

  it("uploads an attachment without a pending manifest", async () => {
    mocks.offlineSync = createOfflineSync({ attachments: { file: true } });

    await synchronizeOfflineData();

    expect(uploadedKeys()).toEqual(["file"]);
    expect(mocks.offlineSync.objects.attachments.file).toBe(false);
  });

  it("uploads an already stuck chunk without replacing the manifest", async () => {
    mocks.offlineSync = createOfflineSync({ chunks: { "2026-09": true } });

    await synchronizeOfflineData();

    expect(uploadedKeys()).toEqual(["chunk"]);
    expect(mocks.offlineSync.objects.chunks["2026-09"]).toBe(false);
  });
});