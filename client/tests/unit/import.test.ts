import { beforeEach, describe, expect, it, vi } from "vitest";
import { strToU8, zipSync } from "fflate";
import { importData } from "@/import";
import { getManifest, saveManifest } from "@/manifest";
import { dbSaveAccounts } from "@/repository/account";
import { dbSaveCategories } from "@/repository/category";
import { dbSaveContractors } from "@/repository/contractor";
import { dbSaveRates } from "@/repository/rates";
import { dbSaveRecurrences } from "@/repository/recurrence";
import { dbSaveChunk } from "@/repository/transaction";
import { dbSaveOfflineSync } from "@/repository/offline-sync";
import { clearData } from "@/repository/data";
import { getState, resetStateData } from "@/state/state";
import { setLoadingOff, setLoadingOn } from "@/state/loading";
import { rebuildBalances } from "@/balance";
import { rebuildStatistics } from "@/stats";
import { listRawFiles, putFile, removeRawFile } from "@/storage";
import { encodeData } from "@/utils/data";
import { generateObjectKey } from "@/utils/key";
import { createMetadata } from "@/utils/metadata";
import { migrateExportData } from "@/migrations/import";

const mocks = vi.hoisted(() => ({
  getManifest: vi.fn(),
  saveManifest: vi.fn(),
  dbSaveAccounts: vi.fn(),
  dbSaveCategories: vi.fn(),
  dbSaveContractors: vi.fn(),
  dbSaveRates: vi.fn(),
  dbSaveRecurrences: vi.fn(),
  dbSaveChunk: vi.fn(),
  dbSaveOfflineSync: vi.fn(),
  clearData: vi.fn(),
  getState: vi.fn(),
  resetStateData: vi.fn(),
  updateChunksState: vi.fn(),
  updateReferenceDataState: vi.fn(),
  setLoadingOff: vi.fn(),
  setLoadingOn: vi.fn(),
  rebuildBalances: vi.fn(),
  rebuildStatistics: vi.fn(),
  listRawFiles: vi.fn(),
  putFile: vi.fn(),
  removeRawFile: vi.fn(),
  encodeData: vi.fn(),
  generateObjectKey: vi.fn(),
  createMetadata: vi.fn(),
  migrateExportData: vi.fn(),
  getSettings: vi.fn(),
  updateSettings: vi.fn(),
  saveSettings: vi.fn(),
}));

vi.mock("@/manifest", () => ({
  getManifest: mocks.getManifest,
  saveManifest: mocks.saveManifest,
}));

vi.mock("@/repository/account", () => ({
  dbSaveAccounts: mocks.dbSaveAccounts,
}));

vi.mock("@/repository/category", () => ({
  dbSaveCategories: mocks.dbSaveCategories,
}));

vi.mock("@/repository/contractor", () => ({
  dbSaveContractors: mocks.dbSaveContractors,
}));

vi.mock("@/repository/rates", () => ({
  dbSaveRates: mocks.dbSaveRates,
}));

vi.mock("@/repository/recurrence", () => ({
  dbSaveRecurrences: mocks.dbSaveRecurrences,
}));

vi.mock("@/repository/transaction", () => ({
  dbSaveChunk: mocks.dbSaveChunk,
}));

vi.mock("@/repository/offline-sync", () => ({
  dbSaveOfflineSync: mocks.dbSaveOfflineSync,
}));

vi.mock("@/repository/data", () => ({
  clearData: mocks.clearData,
}));

vi.mock("@/state/state", () => ({
  getState: mocks.getState,
  resetStateData: mocks.resetStateData,
  updateChunksState: mocks.updateChunksState,
  updateReferenceDataState: mocks.updateReferenceDataState,
}));

vi.mock("@/state/loading", () => ({
  setLoadingOff: mocks.setLoadingOff,
  setLoadingOn: mocks.setLoadingOn,
}));

vi.mock("@/balance", () => ({
  rebuildBalances: mocks.rebuildBalances,
}));

vi.mock("@/stats", () => ({
  rebuildStatistics: mocks.rebuildStatistics,
}));

vi.mock("@/storage", () => ({
  isFileTooLargeError: vi.fn(() => false),
  listRawFiles: mocks.listRawFiles,
  putFile: mocks.putFile,
  removeRawFile: mocks.removeRawFile,
}));

vi.mock("@/utils/data", () => ({
  encodeBlob: vi.fn(() => "encoded-blob"),
  encodeData: mocks.encodeData,
}));

vi.mock("@/utils/key", () => ({
  generateObjectKey: mocks.generateObjectKey,
}));

vi.mock("@/state/settings", () => ({
  getSettings: mocks.getSettings,
  updateSettings: mocks.updateSettings,
}));

vi.mock("@/settings", () => ({
  saveSettings: mocks.saveSettings,
}));

vi.mock("@/utils/metadata", () => ({
  createMetadata: mocks.createMetadata,
}));

vi.mock("@/migrations/import", () => ({
  migrateExportData: mocks.migrateExportData,
}));

vi.mock("@/validators/default/ExportData.js", () => ({
  default: vi.fn(() => true),
}));

const mockedGetManifest = vi.mocked(getManifest);
const mockedSaveManifest = vi.mocked(saveManifest);
const mockedDbSaveAccounts = vi.mocked(dbSaveAccounts);
const mockedDbSaveCategories = vi.mocked(dbSaveCategories);
const mockedDbSaveContractors = vi.mocked(dbSaveContractors);
const mockedDbSaveRates = vi.mocked(dbSaveRates);
const mockedDbSaveRecurrences = vi.mocked(dbSaveRecurrences);
const mockedDbSaveChunk = vi.mocked(dbSaveChunk);
const mockedDbSaveOfflineSync = vi.mocked(dbSaveOfflineSync);
const mockedClearData = vi.mocked(clearData);
const mockedGetState = vi.mocked(getState);
const mockedResetStateData = vi.mocked(resetStateData);
const mockedSetLoadingOff = vi.mocked(setLoadingOff);
const mockedSetLoadingOn = vi.mocked(setLoadingOn);
const mockedRebuildBalances = vi.mocked(rebuildBalances);
const mockedRebuildStatistics = vi.mocked(rebuildStatistics);
const mockedListRawFiles = vi.mocked(listRawFiles);
const mockedPutFile = vi.mocked(putFile);
const mockedRemoveRawFile = vi.mocked(removeRawFile);
const mockedEncodeData = vi.mocked(encodeData);
const mockedGenerateObjectKey = vi.mocked(generateObjectKey);
const mockedCreateMetadata = vi.mocked(createMetadata);
const mockedMigrateExportData = vi.mocked(migrateExportData);

const createManifest = () => ({
  schemaVersion: 1,
  migrationVersion: 9,
  version: 1,
  createdAt: "2026-09-01T00:00:00.000Z",
  updatedAt: "2026-09-01T00:00:00.000Z",
  updatedBy: "client-123",
  references: {
    accounts: { objectKey: "old-accounts", version: 1 },
    categories: { objectKey: "old-categories", version: 1 },
    contractors: { objectKey: "old-contractors", version: 1 },
    rates: { objectKey: "old-rates", version: 1 },
    recurrences: { objectKey: "old-recurrences", version: 1 },
  },
  chunks: {},
  balances: { objectKey: "old-balances", version: 1 },
  statistics: { objectKey: "old-statistics", version: 1 },
  attachments: { root: "attachments" },
  migration: { version: 1, state: "idle" as const },
});

const createExportData = () => ({
  formatVersion: 9,
  exportedAt: "2026-09-01T00:00:00.000Z",
  accounts: [{ id: "account-1", currency: "USD" }],
  categories: [],
  contractors: [],
  rates: [],
  recurrences: [],
  transactions: [
    { id: "transaction-1", datetime: "2026-09-15T12:00:00.000Z" },
  ],
  attachments: {},
});

const createImportFile = (data: unknown): File => {
  const archive = zipSync({
    "data.json": strToU8(JSON.stringify(data)),
  });

  return {
    name: "export.zip",
    type: "application/zip",
    arrayBuffer: async () => archive.slice().buffer as ArrayBuffer,
  } as File;
};

describe("importData", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockedGetManifest.mockReturnValue(createManifest() as ReturnType<typeof getManifest>);
    mockedGetState.mockReturnValue({ settings: undefined } as ReturnType<typeof getState>);
    mockedSaveManifest.mockResolvedValue();
    mockedDbSaveAccounts.mockResolvedValue();
    mockedDbSaveCategories.mockResolvedValue();
    mockedDbSaveContractors.mockResolvedValue();
    mockedDbSaveRates.mockResolvedValue();
    mockedDbSaveRecurrences.mockResolvedValue();
    mockedDbSaveChunk.mockResolvedValue();
    mockedDbSaveOfflineSync.mockResolvedValue();
    mockedClearData.mockResolvedValue();
    mockedSetLoadingOn.mockReturnValue("loading-id");
    mockedSetLoadingOff.mockReturnValue();
    mockedRebuildBalances.mockResolvedValue();
    mockedRebuildStatistics.mockResolvedValue();
    mockedListRawFiles.mockResolvedValue([]);
    mockedPutFile.mockResolvedValue();
    mockedRemoveRawFile.mockResolvedValue();
    mockedEncodeData.mockImplementation(value =>
      new TextEncoder().encode(JSON.stringify(value)).buffer,
    );
    mockedGenerateObjectKey.mockImplementation(
      () => `object-${mockedGenerateObjectKey.mock.calls.length}`,
    );
    mockedCreateMetadata.mockImplementation((version, clientId) => ({
      schemaVersion: 1,
      version,
      createdAt: "2026-09-01T00:00:00.000Z",
      updatedAt: "2026-09-01T00:00:00.000Z",
      updatedBy: clientId,
    }));
    mockedMigrateExportData.mockImplementation(
      data => data as ReturnType<typeof createExportData>,
    );
  });

  it("replaces local and remote data and sets the manifest reset timestamp", async () => {
    const result = await importData(createImportFile(createExportData()));

    expect(result).toBeNull();
    expect(mockedClearData).toHaveBeenCalledOnce();
    expect(mockedResetStateData).toHaveBeenCalledOnce();
    expect(mockedDbSaveOfflineSync).toHaveBeenCalledOnce();
    expect(mockedDbSaveAccounts).toHaveBeenCalledOnce();
    expect(mockedDbSaveCategories).toHaveBeenCalledOnce();
    expect(mockedDbSaveContractors).toHaveBeenCalledOnce();
    expect(mockedDbSaveRates).toHaveBeenCalledOnce();
    expect(mockedDbSaveRecurrences).toHaveBeenCalledOnce();
    expect(mockedDbSaveChunk).toHaveBeenCalledWith(
      "2026-09",
      expect.objectContaining({
        transactions: expect.arrayContaining([
          expect.objectContaining({ id: "transaction-1" }),
        ]),
      }),
    );
    expect(mockedSaveManifest).toHaveBeenCalledWith(
      expect.objectContaining({
        resetAt: expect.any(String),
        version: 2,
        updatedBy: "-",
      }),
    );
    expect(mockedRebuildStatistics).toHaveBeenCalledOnce();
    expect(mockedRebuildBalances).toHaveBeenCalledOnce();
    expect(mockedSetLoadingOff).toHaveBeenCalledWith("loading-id");
  });

  it("removes existing remote data but preserves the manifest and salt", async () => {
    mockedListRawFiles.mockResolvedValue([
      "manifest",
      "salt",
      "accounts-old",
      "chunk-old",
      "attachment-old",
    ]);

    await importData(createImportFile(createExportData()));

    expect(mockedRemoveRawFile).toHaveBeenCalledTimes(3);
    expect(mockedRemoveRawFile).toHaveBeenCalledWith("accounts-old");
    expect(mockedRemoveRawFile).toHaveBeenCalledWith("chunk-old");
    expect(mockedRemoveRawFile).toHaveBeenCalledWith("attachment-old");
    expect(mockedRemoveRawFile).not.toHaveBeenCalledWith("manifest");
    expect(mockedRemoveRawFile).not.toHaveBeenCalledWith("salt");
  });

  it("rejects an archive without data.json and always stops loading", async () => {
    const archive = zipSync({
      "other.json": strToU8("{}"),
    });
    const file = {
      name: "export.zip",
      type: "application/zip",
      arrayBuffer: async () => archive.slice().buffer as ArrayBuffer,
    } as File;

    await expect(importData(file)).rejects.toThrow(
      "Import file does not contain data.json",
    );

    expect(mockedSetLoadingOff).toHaveBeenCalledWith("loading-id");
    expect(mockedClearData).not.toHaveBeenCalled();
    expect(mockedSaveManifest).not.toHaveBeenCalled();
  });

  it("rejects invalid transaction dates before replacing local data", async () => {
    const data = {
      ...createExportData(),
      transactions: [{ id: "transaction-1", datetime: "invalid-date" }],
    };

    await expect(importData(createImportFile(data))).rejects.toThrow(
      "Invalid transaction date",
    );

    expect(mockedClearData).not.toHaveBeenCalled();
    expect(mockedSaveManifest).not.toHaveBeenCalled();
  });

  it("rejects an import with a missing attachment before replacing local data", async () => {
    const data = {
      ...createExportData(),
      attachments: {
        "attachment-1": {
          name: "receipt.png",
          type: "image/png",
        },
      },
    };

    await expect(importData(createImportFile(data))).rejects.toThrow(
      "Missing attachment: receipt.png",
    );

    expect(mockedClearData).not.toHaveBeenCalled();
    expect(mockedSaveManifest).not.toHaveBeenCalled();
  });

  it("rebuilds statistics and balances after importing empty transaction data", async () => {
    const data = {
      ...createExportData(),
      accounts: [],
      transactions: [],
    };

    await importData(createImportFile(data));

    expect(mockedDbSaveChunk).not.toHaveBeenCalled();
    expect(mockedRebuildStatistics).toHaveBeenCalledOnce();
    expect(mockedRebuildBalances).toHaveBeenCalledOnce();
  });

  it("updates the default currency from the first imported account", async () => {
    await importData(createImportFile(createExportData()));

    expect(mocks.updateSettings).toHaveBeenCalledWith(
      expect.objectContaining({ defaultCurrency: "USD" }),
    );
    expect(mocks.saveSettings).toHaveBeenCalledWith(
      expect.objectContaining({ defaultCurrency: "USD" }),
    );
  });
});