import { beforeEach, describe, expect, it, vi } from "vitest";
import { getRawFile, headRawFile, listRawFiles, putRawFile, removeRawFile } from "@/storage";
import { logger } from "@/logger";
import { dbDeleteObject, dbGetObject, dbListObjectKeys, dbSaveObject } from "@/repository/client-only-object";

const { getSettings } = vi.hoisted(() => ({ getSettings: vi.fn() }));

vi.mock("@/state/settings", () => ({ getSettings }));
vi.mock("@/encryption/encryption", () => ({ encryptData: vi.fn(), decryptData: vi.fn() }));
vi.mock("@/logger", () => ({ logger: { debug: vi.fn(), warn: vi.fn() } }));
vi.mock("@/repository/client-only-object", () => ({
  dbGetObject: vi.fn(),
  dbSaveObject: vi.fn(),
  dbListObjectKeys: vi.fn(),
  dbDeleteObject: vi.fn(),
}));

describe("client-only storage", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", fetchMock);
    getSettings.mockReturnValue({ clientOnly: true, storage: "local" });
  });

  it("saves under the bare key", async () => {
    await putRawFile("A1bC9xY2", new Uint8Array([1, 2, 3]));

    expect(dbSaveObject).toHaveBeenCalledWith("A1bC9xY2", expect.anything());
    const body = vi.mocked(dbSaveObject).mock.calls[0]![1];
    expect(Array.from(new Uint8Array(body))).toEqual([1, 2, 3]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("saves a file over the soft size limit with a warning", async () => {
    await putRawFile("big", new Uint8Array(5 * 1024 * 1024 + 1));

    expect(logger.warn).toHaveBeenCalled();
    expect(dbSaveObject).toHaveBeenCalledWith("big", expect.anything());
  });

  it("reads, checks, lists and deletes locally", async () => {
    const body = new ArrayBuffer(1);
    vi.mocked(dbGetObject).mockResolvedValue(body);
    vi.mocked(dbListObjectKeys).mockResolvedValue(["manifest", "salt"]);

    expect(await getRawFile("salt")).toBe(body);
    expect(await headRawFile("salt")).toBe(true);
    expect(await listRawFiles()).toEqual(["manifest", "salt"]);
    await removeRawFile("salt");

    expect(dbDeleteObject).toHaveBeenCalledWith("salt");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports a missing object", async () => {
    vi.mocked(dbGetObject).mockResolvedValue(null);

    expect(await getRawFile("missing")).toBeNull();
    expect(await headRawFile("missing")).toBe(false);
  });

  it("does not use local objects in bucket mode", async () => {
    getSettings.mockReturnValue({ storage: "https://bucket.example/" });
    fetchMock.mockResolvedValue({ status: 404, ok: false });

    expect(await getRawFile("manifest")).toBeNull();

    expect(fetchMock).toHaveBeenCalled();
    expect(dbGetObject).not.toHaveBeenCalled();
  });
});