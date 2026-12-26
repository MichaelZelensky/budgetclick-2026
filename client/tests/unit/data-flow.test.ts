import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  deleteAttachment,
  getAttachment,
  saveAttachment,
  saveBalancesData,
  saveChunkData,
  saveReferenceData,
  saveStatisticsData,
} from "@/data-flow";

const m = vi.hoisted(() => ({
  getState: vi.fn(),
  updateReferenceDataState: vi.fn(),
  updateChunksState: vi.fn(),
  updateState: vi.fn(),
  getManifest: vi.fn(),
  saveManifest: vi.fn(),
  clearManifestPending: vi.fn(),
  deleteFile: vi.fn(),
  getFile: vi.fn(),
  putFile: vi.fn(),
  saveAccounts: vi.fn(),
  dbSaveChunk: vi.fn(),
  dbDeleteAttachment: vi.fn(),
  dbGetAttachment: vi.fn(),
  dbSaveAttachment: vi.fn(),
  dbSaveStatistics: vi.fn(),
  dbSaveBalances: vi.fn(),
  setLoadingOn: vi.fn(),
  setLoadingOff: vi.fn(),
  showError: vi.fn(),
  encodeData: vi.fn(),
  decodeData: vi.fn(),
  clearAttachmentPending: vi.fn(),
  clearChunkPending: vi.fn(),
  clearReferenceDataPending: vi.fn(),
  setAttachmentPending: vi.fn(),
  setChunkPending: vi.fn(),
  setReferenceDataPending: vi.fn(),
  setObjectPending: vi.fn(),
  checkRemoteChanges: vi.fn(),
  createRemoteChangesError: vi.fn(),
  isRemoteChangesError: vi.fn(),
  notifyRemoteChanges: vi.fn(),
  generateObjectKey: vi.fn(),
  warn: vi.fn(),
}));

vi.mock("@/state/state", () => m);
vi.mock("@/manifest", () => ({ ...m, manifestKey: "manifest-key" }));
vi.mock("@/storage", () => m);
vi.mock("@/repository/data", () => ({ referenceDataSavers: { accounts: m.saveAccounts } }));
vi.mock("@/repository/transaction", () => m);
vi.mock("@/repository/attachment", () => m);
vi.mock("@/repository/statistics", () => m);
vi.mock("@/repository/balance", () => m);
vi.mock("@/state/loading", () => m);
vi.mock("@/state/error", () => m);
vi.mock("@/utils/data", () => m);
vi.mock("@/offline-sync", () => m);
vi.mock("@/sync", () => m);
vi.mock("@/utils/key", () => m);
vi.mock("@/logger", () => ({ logger: { warn: m.warn } }));

const remoteError = new Error("remote changes");

const metadata = (version: number) => ({ version, updatedAt: "2026-01-01T00:00:00.000Z", updatedBy: "other" });

const manifest = () => ({
  version: 10,
  updatedAt: "2026-01-01T00:00:00.000Z",
  updatedBy: "other",
  references: { accounts: { objectKey: "accounts-key", version: 1 } },
  chunks: { "2026-01": { objectKey: "chunk-key", version: 2 } },
  statistics: { objectKey: "stats-key", version: 3 },
  balances: { objectKey: "balances-key", version: 4 },
});

const setOnline = (isOnline: boolean) => m.getState.mockReturnValue({ isOnline, settings: { clientId: "client-1" } });

const order = (mock: ReturnType<typeof vi.fn>, call = 0) => mock.mock.invocationCallOrder[call]!;

const saveAccountsData = (accounts: unknown[] = []) =>
  saveReferenceData({ key: "accounts", data: { metadata: metadata(1), accounts } as never });

const saveChunk = (key = "2026-01") => saveChunkData({ key, data: { metadata: metadata(2) } as never });

beforeEach(() => {
  vi.resetAllMocks();
  setOnline(true);
  m.getManifest.mockReturnValue(manifest());
  m.setLoadingOn.mockReturnValue("loading-id");
  m.encodeData.mockImplementation((data: unknown) => data);
  m.decodeData.mockImplementation((data: unknown) => data);
  m.checkRemoteChanges.mockResolvedValue(false);
  m.createRemoteChangesError.mockReturnValue(remoteError);
  m.isRemoteChangesError.mockImplementation((error: unknown) => error === remoteError);
  m.generateObjectKey.mockReturnValue("new-key");
});

describe("saveReferenceData", () => {
  it("saves locally, then pushes object and manifest", async () => {
    await saveAccountsData();

    const updated = expect.objectContaining({ metadata: expect.objectContaining({ version: 2, updatedBy: "client-1" }) });
    const updatedManifest = expect.objectContaining({
      version: 11,
      references: { accounts: { objectKey: "accounts-key", version: 2 } },
    });
    expect(m.checkRemoteChanges).toHaveBeenCalledWith({ withCooldown: false });
    expect(m.saveAccounts).toHaveBeenCalledWith(updated);
    expect(m.updateReferenceDataState).toHaveBeenCalledWith("accounts", updated);
    expect(m.saveManifest).toHaveBeenCalledWith(updatedManifest);
    expect(m.putFile).toHaveBeenNthCalledWith(1, "accounts-key", updated);
    expect(m.putFile).toHaveBeenNthCalledWith(2, "manifest-key", updatedManifest);
    expect(m.clearReferenceDataPending).toHaveBeenCalledWith("accounts");
    expect(m.clearManifestPending).toHaveBeenCalled();
  });

  it("keeps the order: local write, pending, manifest, remote", async () => {
    await saveAccountsData();

    expect(order(m.checkRemoteChanges)).toBeLessThan(order(m.saveAccounts));
    expect(order(m.saveAccounts)).toBeLessThan(order(m.setReferenceDataPending));
    expect(order(m.setReferenceDataPending)).toBeLessThan(order(m.saveManifest));
    expect(order(m.saveManifest)).toBeLessThan(order(m.putFile));
    expect(order(m.putFile, 1)).toBeLessThan(order(m.clearReferenceDataPending));
  });

  it("fails without writing when no account has the default currency", async () => {
    await expect(saveAccountsData([{ currency: "USD" }])).rejects.toThrow("Invalid default currency accounts");

    expect(m.saveAccounts).not.toHaveBeenCalled();
    expect(m.showError).toHaveBeenCalledWith("Invalid default currency accounts");
  });

  it("fails without writing when manifest entry is missing", async () => {
    m.getManifest.mockReturnValue({ ...manifest(), references: {} });

    await expect(saveAccountsData()).rejects.toThrow("Manifest reference not found");

    expect(m.saveAccounts).not.toHaveBeenCalled();
    expect(m.showError).toHaveBeenCalledWith("Manifest reference not found");
    expect(m.setLoadingOff).toHaveBeenCalledWith("loading-id");
  });
});

describe("saveChunkData", () => {
  it("reuses the existing object key", async () => {
    await saveChunk();

    expect(m.generateObjectKey).not.toHaveBeenCalled();
    expect(m.putFile).toHaveBeenNthCalledWith(1, "chunk-key", expect.anything());
    expect(m.clearChunkPending).toHaveBeenCalledWith("2026-01");
  });

  it("generates an object key for a new chunk", async () => {
    await saveChunk("2026-02");

    expect(m.saveManifest).toHaveBeenCalledWith(
      expect.objectContaining({
        chunks: {
          "2026-01": { objectKey: "chunk-key", version: 2 },
          "2026-02": { objectKey: "new-key", version: 3 },
        },
      }),
    );
  });

  it("builds the manifest from its state after the local write", async () => {
    m.dbSaveChunk.mockImplementation(async () => {
      m.getManifest.mockReturnValue({ ...manifest(), version: 20 });
    });

    await saveChunk();

    expect(m.saveManifest).toHaveBeenCalledWith(expect.objectContaining({ version: 21 }));
  });

  it("does not touch the remote or clear pending when offline", async () => {
    setOnline(false);

    await saveChunk();

    expect(m.dbSaveChunk).toHaveBeenCalled();
    expect(m.setChunkPending).toHaveBeenCalledWith("2026-01");
    expect(m.putFile).not.toHaveBeenCalled();
    expect(m.clearChunkPending).not.toHaveBeenCalled();
    expect(m.clearManifestPending).not.toHaveBeenCalled();
  });

  it.each([
    ["object", 0],
    ["manifest", 1],
  ])("stays pending when the %s upload fails", async (_, successfulUploads) => {
    for (let i = 0; i < successfulUploads; i++) {
      m.putFile.mockResolvedValueOnce(undefined);
    }
    m.putFile.mockRejectedValueOnce(new Error("network"));

    await expect(saveChunk()).resolves.toBeUndefined();

    expect(m.warn).toHaveBeenCalled();
    expect(m.clearChunkPending).not.toHaveBeenCalled();
    expect(m.clearManifestPending).not.toHaveBeenCalled();
    expect(m.showError).not.toHaveBeenCalled();
  });

  it("reports a local write failure", async () => {
    m.dbSaveChunk.mockRejectedValue(new Error("quota"));

    await expect(saveChunk()).rejects.toThrow("quota");

    expect(m.showError).toHaveBeenCalledWith("quota");
    expect(m.saveManifest).not.toHaveBeenCalled();
    expect(m.setLoadingOff).toHaveBeenCalledWith("loading-id");
  });
});

describe("remote changes", () => {
  it.each([
    ["reference data", () => saveAccountsData()],
    ["chunk", () => saveChunk()],
  ])("blocks saving %s", async (_, save) => {
    m.checkRemoteChanges.mockResolvedValue(true);

    await expect(save()).rejects.toBe(remoteError);

    expect(m.notifyRemoteChanges).toHaveBeenCalledWith(true);
    expect(m.showError).not.toHaveBeenCalled();
    expect(m.saveAccounts).not.toHaveBeenCalled();
    expect(m.dbSaveChunk).not.toHaveBeenCalled();
    expect(m.saveManifest).not.toHaveBeenCalled();
    expect(m.setLoadingOff).toHaveBeenCalledWith("loading-id");
  });
});

describe.each([
  ["statistics", saveStatisticsData, m.dbSaveStatistics, "stats-key"],
  ["balances", saveBalancesData, m.dbSaveBalances, "balances-key"],
] as const)("save %s", (name, save, dbSave, objectKey) => {
  const data = { metadata: metadata(7) } as never;

  it("saves as given, without a remote check", async () => {
    await save(data);

    expect(m.checkRemoteChanges).not.toHaveBeenCalled();
    expect(dbSave).toHaveBeenCalledWith(data);
    expect(m.updateState).toHaveBeenCalledWith(name, data);
    expect(m.saveManifest).toHaveBeenCalledWith(
      expect.objectContaining({ version: 11, [name]: { objectKey, version: 7 } }),
    );
    expect(m.putFile).toHaveBeenNthCalledWith(1, objectKey, data);
    expect(m.setObjectPending.mock.calls).toEqual([[name, true], [name, false]]);
  });

  it("stays pending when offline", async () => {
    setOnline(false);

    await save(data);

    expect(m.putFile).not.toHaveBeenCalled();
    expect(m.setObjectPending.mock.calls).toEqual([[name, true]]);
  });
});

describe("attachments", () => {
  const attachment = { name: "receipt" } as never;

  it("saves locally and uploads", async () => {
    await saveAttachment("id-1", attachment);

    expect(m.dbSaveAttachment).toHaveBeenCalledWith("id-1", attachment);
    expect(m.putFile).toHaveBeenCalledWith("id-1", attachment);
    expect(m.clearAttachmentPending).toHaveBeenCalledWith("id-1");
  });

  it("stays pending when upload fails", async () => {
    m.putFile.mockRejectedValue(new Error("network"));

    await saveAttachment("id-1", attachment);

    expect(m.setAttachmentPending).toHaveBeenCalledWith("id-1");
    expect(m.clearAttachmentPending).not.toHaveBeenCalled();
  });

  it("deletes locally and remotely", async () => {
    await deleteAttachment("id-1");

    expect(m.dbDeleteAttachment).toHaveBeenCalledWith("id-1");
    expect(m.clearAttachmentPending).toHaveBeenCalledWith("id-1");
    expect(m.deleteFile).toHaveBeenCalledWith("id-1");
  });

  it("deletes only locally when offline", async () => {
    setOnline(false);

    await deleteAttachment("id-1");

    expect(m.dbDeleteAttachment).toHaveBeenCalledWith("id-1");
    expect(m.deleteFile).not.toHaveBeenCalled();
  });

  it("returns the cached attachment", async () => {
    m.dbGetAttachment.mockResolvedValue(attachment);

    expect(await getAttachment("id-1")).toBe(attachment);
    expect(m.getFile).not.toHaveBeenCalled();
  });

  it("downloads and caches a missing attachment", async () => {
    m.getFile.mockResolvedValue(attachment);

    expect(await getAttachment("id-1")).toBe(attachment);
    expect(m.dbSaveAttachment).toHaveBeenCalledWith("id-1", attachment);
  });
});