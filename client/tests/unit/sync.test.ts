
import { beforeEach, describe, expect, it, vi } from "vitest";
import { dbGetAccounts, dbSaveAccounts } from "@/repository/account";
import { dbGetBalances, dbSaveBalances } from "@/repository/balance";
import { dbGetCategories, dbSaveCategories } from "@/repository/category";
import { dbGetContractors, dbSaveContractors } from "@/repository/contractor";
import { dbGetRates, dbSaveRates } from "@/repository/rates";
import { dbGetRecurrences, dbSaveRecurrences } from "@/repository/recurrence";
import { dbGetChunks, dbSaveChunk } from "@/repository/transaction";
import { dbGetStatistics, dbSaveStatistics } from "@/repository/statistics";
import { getManifest, fetchManifest, applyManifest } from "@/manifest";
import { getFile } from "@/storage";
import { getState, initializeState, resetStateData } from "@/state/state";
import {
  importRemoteData,
  synchronizeRemoteData,
  syncRemoteChanges,
} from "@/sync";
import { clearData } from "@/repository/data";
import type { Manifest } from "@/types/storage/Manifest";

const referenceDataMocks = vi.hoisted(() => ({
  dbGetAccounts: vi.fn(),
  dbSaveAccounts: vi.fn(),
  dbGetCategories: vi.fn(),
  dbSaveCategories: vi.fn(),
  dbGetContractors: vi.fn(),
  dbSaveContractors: vi.fn(),
  dbGetRates: vi.fn(),
  dbSaveRates: vi.fn(),
  dbGetRecurrences: vi.fn(),
  dbSaveRecurrences: vi.fn(),
}));

const balancesMocks = vi.hoisted(() => ({
  dbGetBalances: vi.fn(),
  dbSaveBalances: vi.fn(),
}));

vi.mock("@/repository/account", () => ({
  dbGetAccounts: referenceDataMocks.dbGetAccounts,
  dbSaveAccounts: referenceDataMocks.dbSaveAccounts,
}));

vi.mock("@/repository/balance", () => balancesMocks);

vi.mock("@/repository/category", () => ({
  dbGetCategories: referenceDataMocks.dbGetCategories,
  dbSaveCategories: referenceDataMocks.dbSaveCategories,
}));

vi.mock("@/repository/contractor", () => ({
  dbGetContractors: referenceDataMocks.dbGetContractors,
  dbSaveContractors: referenceDataMocks.dbSaveContractors,
}));

vi.mock("@/repository/rates", () => ({
  dbGetRates: referenceDataMocks.dbGetRates,
  dbSaveRates: referenceDataMocks.dbSaveRates,
}));

vi.mock("@/repository/recurrence", () => ({
  dbGetRecurrences: referenceDataMocks.dbGetRecurrences,
  dbSaveRecurrences: referenceDataMocks.dbSaveRecurrences,
}));

vi.mock("@/repository/transaction", () => ({
  dbGetChunks: vi.fn(),
  dbSaveChunk: vi.fn(),
}));

vi.mock("@/repository/statistics", () => ({
  dbGetStatistics: vi.fn(),
  dbSaveStatistics: vi.fn(),
}));

vi.mock("@/manifest", () => ({
  getManifest: vi.fn(),
  fetchManifest: vi.fn(),
  applyManifest: vi.fn(),
}));

vi.mock("@/storage", () => ({
  getFile: vi.fn(),
}));

vi.mock("@/repository/data", () => ({
  clearData: vi.fn(),
  referenceDataGetters: {
    accounts: referenceDataMocks.dbGetAccounts,
    categories: referenceDataMocks.dbGetCategories,
    contractors: referenceDataMocks.dbGetContractors,
    rates: referenceDataMocks.dbGetRates,
    recurrences: referenceDataMocks.dbGetRecurrences,
  },
  referenceDataSavers: {
    accounts: referenceDataMocks.dbSaveAccounts,
    categories: referenceDataMocks.dbSaveCategories,
    contractors: referenceDataMocks.dbSaveContractors,
    rates: referenceDataMocks.dbSaveRates,
    recurrences: referenceDataMocks.dbSaveRecurrences,
  },
}));

vi.mock("@/state/state", async importOriginal => {
  const actual = await importOriginal<typeof import("@/state/state")>();

  return {
    ...actual,
    resetStateData: vi.fn(),
  };
});

vi.mock("@/state/loading", () => ({
  setLoadingOn: vi.fn(() => 1),
  setLoadingOff: vi.fn(),
}));

vi.mock("@/state/error", () => ({
  showError: vi.fn(),
}));

vi.mock("@/state/notification", () => ({
  closeNotification: vi.fn(),
  getNotifications: vi.fn(() => []),
  showNotification: vi.fn(),
}));

vi.mock("@/validators/default/AccountsStorage.js", () => ({
  default: vi.fn(() => true),
}));

vi.mock("@/validators/default/CategoriesStorage.js", () => ({
  default: vi.fn(() => true),
}));

vi.mock("@/validators/default/ContractorsStorage.js", () => ({
  default: vi.fn(() => true),
}));

vi.mock("@/validators/default/CurrencyRatesStorage.js", () => ({
  default: vi.fn(() => true),
}));

vi.mock("@/validators/default/RecurrencesStorage.js", () => ({
  default: vi.fn(() => true),
}));

vi.mock("@/validators/default/ChunkStorage.js", () => ({
  default: vi.fn(() => true),
}));

vi.mock("@/validators/default/StatisticsStorage.js", () => ({
  default: vi.fn(() => true),
}));

vi.mock("@/validators/default/BalanceStorage.js", () => ({
  default: vi.fn(() => true),
}));

const mockedDbGetAccounts = vi.mocked(dbGetAccounts);
const mockedDbSaveAccounts = vi.mocked(dbSaveAccounts);
const mockedDbGetBalances = vi.mocked(balancesMocks.dbGetBalances);
const mockedDbSaveBalances = vi.mocked(balancesMocks.dbSaveBalances);
const mockedDbGetCategories = vi.mocked(dbGetCategories);
const mockedDbSaveCategories = vi.mocked(dbSaveCategories);
const mockedDbGetContractors = vi.mocked(dbGetContractors);
const mockedDbSaveContractors = vi.mocked(dbSaveContractors);
const mockedDbGetRates = vi.mocked(dbGetRates);
const mockedDbSaveRates = vi.mocked(dbSaveRates);
const mockedDbGetRecurrences = vi.mocked(dbGetRecurrences);
const mockedDbSaveRecurrences = vi.mocked(dbSaveRecurrences);
const mockedDbGetChunks = vi.mocked(dbGetChunks);
const mockedDbSaveChunk = vi.mocked(dbSaveChunk);
const mockedDbGetStatistics = vi.mocked(dbGetStatistics);
const mockedDbSaveStatistics = vi.mocked(dbSaveStatistics);
const mockedGetManifest = vi.mocked(getManifest);
const mockedGetFile = vi.mocked(getFile);
const mockedClearData = vi.mocked(clearData);
const mockedFetchManifest = vi.mocked(fetchManifest);
const mockedApplyManifest = vi.mocked(applyManifest);
const mockedResetStateData = vi.mocked(resetStateData);

const getCurrentMonth = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};

const createManifest = (): Manifest => ({
  schemaVersion: 1,
  version: 1,
  createdAt: "2026-09-01T00:00:00.000Z",
  updatedAt: "2026-09-01T00:00:00.000Z",
  updatedBy: "client-123",
  references: {
    accounts: { objectKey: "accounts-key", version: 2 },
    categories: { objectKey: "categories-key", version: 2 },
    contractors: { objectKey: "contractors-key", version: 2 },
    rates: { objectKey: "rates-key", version: 2 },
    recurrences: { objectKey: "recurrences-key", version: 2 },
  },
  chunks: {
    "2026-09": { objectKey: "chunk-2026-09", version: 2 },
  },
  balances: { objectKey: "balances-key", version: 2 },
  statistics: { objectKey: "statistics-key", version: 2 },
  attachments: { root: "attachments" },
  migration: { version: 1, state: "idle" },
});

const createAccounts = (version: number) => ({
  metadata: {
    schemaVersion: 1,
    version,
    createdAt: "2026-09-01T00:00:00.000Z",
    updatedAt: "2026-09-01T00:00:00.000Z",
    updatedBy: "client-123",
  },
  accounts: [],
});

const createBalances = (version: number) => ({
  metadata: {
    schemaVersion: 1,
    version,
    createdAt: "2026-09-01T00:00:00.000Z",
    updatedAt: "2026-09-01T00:00:00.000Z",
    updatedBy: "client-123",
  },
  balances: {},
});

const createCategories = (version: number) => ({
  metadata: {
    schemaVersion: 1,
    version,
    createdAt: "2026-09-01T00:00:00.000Z",
    updatedAt: "2026-09-01T00:00:00.000Z",
    updatedBy: "client-123",
  },
  categories: [],
});

const createContractors = (version: number) => ({
  metadata: {
    schemaVersion: 1,
    version,
    createdAt: "2026-09-01T00:00:00.000Z",
    updatedAt: "2026-09-01T00:00:00.000Z",
    updatedBy: "client-123",
  },
  contractors: [],
});

const createRates = (version: number) => ({
  metadata: {
    schemaVersion: 1,
    version,
    createdAt: "2026-09-01T00:00:00.000Z",
    updatedAt: "2026-09-01T00:00:00.000Z",
    updatedBy: "client-123",
  },
  rates: [],
});

const createRecurrences = (version: number) => ({
  metadata: {
    schemaVersion: 1,
    version,
    createdAt: "2026-09-01T00:00:00.000Z",
    updatedAt: "2026-09-01T00:00:00.000Z",
    updatedBy: "client-123",
  },
  recurrences: [],
});

const createChunk = (version: number, transactions = [{}]) => ({
  metadata: {
    schemaVersion: 1,
    version,
    createdAt: "2026-09-01T00:00:00.000Z",
    updatedAt: "2026-09-01T00:00:00.000Z",
    updatedBy: "client-123",
  },
  transactions,
});

const createStatistics = (version: number) => ({
  metadata: {
    schemaVersion: 1,
    version,
    createdAt: "2026-09-01T00:00:00.000Z",
    updatedAt: "2026-09-01T00:00:00.000Z",
    updatedBy: "client-123",
  },
  statistics: {},
});

const encode = (value: unknown): ArrayBuffer => {
  return new TextEncoder().encode(JSON.stringify(value)).buffer;
};

describe("sync", () => {
  beforeEach(() => {
    initializeState();

    mockedDbGetAccounts.mockReset();
    mockedDbSaveAccounts.mockReset();
    mockedDbGetBalances.mockReset();
    mockedDbSaveBalances.mockReset();
    mockedDbGetCategories.mockReset();
    mockedDbSaveCategories.mockReset();
    mockedDbGetContractors.mockReset();
    mockedDbSaveContractors.mockReset();
    mockedDbGetRates.mockReset();
    mockedDbSaveRates.mockReset();
    mockedDbGetRecurrences.mockReset();
    mockedDbSaveRecurrences.mockReset();
    mockedDbGetChunks.mockReset();
    mockedDbSaveChunk.mockReset();
    mockedDbGetStatistics.mockReset();
    mockedDbSaveStatistics.mockReset();
    mockedGetManifest.mockReset();
    mockedGetFile.mockReset();
    mockedClearData.mockReset();
    mockedFetchManifest.mockReset();
    mockedApplyManifest.mockReset();
    mockedResetStateData.mockReset();

    mockedDbSaveAccounts.mockResolvedValue();
    mockedDbSaveBalances.mockResolvedValue();
    mockedDbSaveCategories.mockResolvedValue();
    mockedDbSaveContractors.mockResolvedValue();
    mockedDbSaveRates.mockResolvedValue();
    mockedDbSaveRecurrences.mockResolvedValue();
    mockedDbSaveChunk.mockResolvedValue();
    mockedDbSaveStatistics.mockResolvedValue();
    mockedClearData.mockResolvedValue();
  });

  describe("importRemoteData", () => {
    it("imports reference data and transaction chunks", async () => {
      const currentMonth = getCurrentMonth();
      const manifest = createManifest();

      manifest.chunks = {
        [currentMonth]: {
          objectKey: `chunk-${currentMonth}`,
          version: 2,
        },
      };

      const accounts = createAccounts(2);
      const categories = createCategories(2);
      const contractors = createContractors(2);
      const rates = createRates(2);
      const recurrences = createRecurrences(2);
      const balances = createBalances(2);
      const chunk = createChunk(2);
      const statistics = createStatistics(2);

      chunk.transactions = chunk.transactions.map((transaction, index) => ({
        ...transaction,
        datetime: `2026-10-0${index + 1}T00:00:00`,
      }));

      mockedDbGetChunks.mockResolvedValue({});

      mockedGetFile.mockImplementation(async key => {
        const values: Record<string, ArrayBuffer> = {
          "accounts-key": encode(accounts),
          "categories-key": encode(categories),
          "contractors-key": encode(contractors),
          "rates-key": encode(rates),
          "recurrences-key": encode(recurrences),
          "balances-key": encode(balances),
          [`chunk-${currentMonth}`]: encode(chunk),
          "statistics-key": encode(statistics),
        };

        return values[key];
      });

      await importRemoteData(manifest);

      expect(mockedDbSaveAccounts).toHaveBeenCalledWith(accounts);
      expect(mockedDbSaveCategories).toHaveBeenCalledWith(categories);
      expect(mockedDbSaveContractors).toHaveBeenCalledWith(contractors);
      expect(mockedDbSaveRates).toHaveBeenCalledWith(rates);
      expect(mockedDbSaveRecurrences).toHaveBeenCalledWith(recurrences);
      expect(mockedDbSaveBalances).toHaveBeenCalledWith(balances);
      expect(mockedDbSaveChunk).toHaveBeenCalledWith(currentMonth, chunk);
      expect(mockedDbSaveStatistics).toHaveBeenCalledWith(statistics);

      expect(getState().referenceData.accounts).toStrictEqual(accounts);
      expect(getState().referenceData.categories).toStrictEqual(categories);
      expect(getState().referenceData.contractors).toStrictEqual(contractors);
      expect(getState().referenceData.rates).toStrictEqual(rates);
      expect(getState().referenceData.recurrences).toStrictEqual(recurrences);
      expect(getState().chunks[currentMonth]).toStrictEqual(chunk);
      expect(getState().balances).toStrictEqual(balances);
      expect(getState().statistics).toStrictEqual(statistics);
    });
  });

  describe("synchronizeRemoteData", () => {
    it("downloads remote objects with newer versions", async () => {
      const manifest = createManifest();
      const accounts = createAccounts(2);
      const categories = createCategories(2);
      const contractors = createContractors(2);
      const rates = createRates(2);
      const recurrences = createRecurrences(2);
      const balances = createBalances(2);
      const chunk = createChunk(2);
      const statistics = createStatistics(2);

      mockedGetManifest.mockReturnValue(manifest);
      mockedDbGetAccounts.mockResolvedValue(createAccounts(1));
      mockedDbGetBalances.mockResolvedValue(createBalances(1));
      mockedDbGetCategories.mockResolvedValue(createCategories(1));
      mockedDbGetContractors.mockResolvedValue(createContractors(1));
      mockedDbGetRates.mockResolvedValue(createRates(1));
      mockedDbGetRecurrences.mockResolvedValue(createRecurrences(1));
      mockedDbGetChunks.mockResolvedValue({ "2026-09": createChunk(1) });
      mockedDbGetStatistics.mockResolvedValue(createStatistics(1));

      mockedGetFile.mockImplementation(async key => {
        const values: Record<string, ArrayBuffer> = {
          "accounts-key": encode(accounts),
          "categories-key": encode(categories),
          "contractors-key": encode(contractors),
          "rates-key": encode(rates),
          "recurrences-key": encode(recurrences),
          "balances-key": encode(balances),
          "chunk-2026-09": encode(chunk),
          "statistics-key": encode(statistics),
        };

        return values[key];
      });

      await synchronizeRemoteData();

      expect(mockedGetManifest).toHaveBeenCalledOnce();
      expect(mockedDbSaveAccounts).toHaveBeenCalledWith(accounts);
      expect(mockedDbSaveCategories).toHaveBeenCalledWith(categories);
      expect(mockedDbSaveContractors).toHaveBeenCalledWith(contractors);
      expect(mockedDbSaveRates).toHaveBeenCalledWith(rates);
      expect(mockedDbSaveRecurrences).toHaveBeenCalledWith(recurrences);
      expect(mockedDbSaveBalances).toHaveBeenCalledWith(balances);
      expect(mockedDbSaveChunk).toHaveBeenCalledWith("2026-09", chunk);
      expect(mockedDbSaveStatistics).toHaveBeenCalledWith(statistics);
      expect(mockedGetFile).toHaveBeenCalledTimes(9);
      expect(getState().referenceData.accounts).toStrictEqual(accounts);
      expect(getState().referenceData.categories).toStrictEqual(categories);
      expect(getState().referenceData.contractors).toStrictEqual(contractors);
      expect(getState().referenceData.rates).toStrictEqual(rates);
      expect(getState().referenceData.recurrences).toStrictEqual(recurrences);
      expect(getState().chunks["2026-09"]).toStrictEqual(chunk);
      expect(getState().balances).toStrictEqual(balances);
      expect(getState().statistics).toStrictEqual(statistics);
    });

    it("does not download objects when local versions are current", async () => {
      const manifest = createManifest();

      mockedGetManifest.mockReturnValue(manifest);
      mockedDbGetAccounts.mockResolvedValue(createAccounts(2));
      mockedDbGetBalances.mockResolvedValue(createBalances(2));
      mockedDbGetCategories.mockResolvedValue(createCategories(2));
      mockedDbGetContractors.mockResolvedValue(createContractors(2));
      mockedDbGetRates.mockResolvedValue(createRates(2));
      mockedDbGetRecurrences.mockResolvedValue(createRecurrences(2));
      mockedDbGetChunks.mockResolvedValue({ "2026-09": createChunk(2) });
      mockedDbGetStatistics.mockResolvedValue(createStatistics(2));

      await synchronizeRemoteData();

      expect(mockedGetFile).not.toHaveBeenCalled();
      expect(mockedDbSaveAccounts).not.toHaveBeenCalled();
      expect(mockedDbSaveBalances).not.toHaveBeenCalled();
      expect(mockedDbSaveCategories).not.toHaveBeenCalled();
      expect(mockedDbSaveContractors).not.toHaveBeenCalled();
      expect(mockedDbSaveRates).not.toHaveBeenCalled();
      expect(mockedDbSaveRecurrences).not.toHaveBeenCalled();
      expect(mockedDbSaveChunk).not.toHaveBeenCalled();
      expect(mockedDbSaveStatistics).not.toHaveBeenCalled();
    });

    it("downloads remote objects when local objects are missing", async () => {
      const manifest = createManifest();
      const accounts = createAccounts(2);
      const categories = createCategories(2);
      const contractors = createContractors(2);
      const rates = createRates(2);
      const recurrences = createRecurrences(2);
      const balances = createBalances(2);
      const chunk = createChunk(2);
      const statistics = createStatistics(2);

      mockedGetManifest.mockReturnValue(manifest);
      mockedDbGetAccounts.mockResolvedValue(null);
      mockedDbGetBalances.mockResolvedValue(null);
      mockedDbGetCategories.mockResolvedValue(null);
      mockedDbGetContractors.mockResolvedValue(null);
      mockedDbGetRates.mockResolvedValue(null);
      mockedDbGetRecurrences.mockResolvedValue(null);
      mockedDbGetChunks.mockResolvedValue({});
      mockedDbGetStatistics.mockResolvedValue(null);

      mockedGetFile.mockImplementation(async key => {
        const values: Record<string, ArrayBuffer> = {
          "accounts-key": encode(accounts),
          "categories-key": encode(categories),
          "contractors-key": encode(contractors),
          "rates-key": encode(rates),
          "recurrences-key": encode(recurrences),
          "balances-key": encode(balances),
          "chunk-2026-09": encode(chunk),
          "statistics-key": encode(statistics),
        };

        return values[key];
      });

      await synchronizeRemoteData();

      expect(mockedDbSaveAccounts).toHaveBeenCalledWith(accounts);
      expect(mockedDbSaveCategories).toHaveBeenCalledWith(categories);
      expect(mockedDbSaveContractors).toHaveBeenCalledWith(contractors);
      expect(mockedDbSaveRates).toHaveBeenCalledWith(rates);
      expect(mockedDbSaveRecurrences).toHaveBeenCalledWith(recurrences);
      expect(mockedDbSaveBalances).toHaveBeenCalledWith(balances);
      expect(mockedDbSaveChunk).toHaveBeenCalledWith("2026-09", chunk);
      expect(mockedDbSaveStatistics).toHaveBeenCalledWith(statistics);
    });

    it("rejects a remote object when its metadata version does not match the manifest", async () => {
      const manifest = createManifest();

      mockedGetManifest.mockReturnValue(manifest);
      mockedDbGetAccounts.mockResolvedValue(createAccounts(1));
      mockedDbGetBalances.mockResolvedValue(createBalances(2));
      mockedDbGetCategories.mockResolvedValue(createCategories(2));
      mockedDbGetContractors.mockResolvedValue(createContractors(2));
      mockedDbGetRates.mockResolvedValue(createRates(2));
      mockedDbGetRecurrences.mockResolvedValue(createRecurrences(2));
      mockedDbGetChunks.mockResolvedValue({ "2026-09": createChunk(2) });
      mockedDbGetStatistics.mockResolvedValue(createStatistics(2));
      mockedGetFile.mockResolvedValue(encode(createAccounts(1)));

      await expect(synchronizeRemoteData()).rejects.toThrow(
        "Remote accounts version mismatch",
      );
    });

    it("rejects rates when their metadata version does not match the manifest", async () => {
      const manifest = createManifest();

      mockedGetManifest.mockReturnValue(manifest);
      mockedDbGetAccounts.mockResolvedValue(createAccounts(2));
      mockedDbGetBalances.mockResolvedValue(createBalances(2));
      mockedDbGetCategories.mockResolvedValue(createCategories(2));
      mockedDbGetContractors.mockResolvedValue(createContractors(2));
      mockedDbGetRates.mockResolvedValue(createRates(1));
      mockedDbGetRecurrences.mockResolvedValue(createRecurrences(2));
      mockedDbGetChunks.mockResolvedValue({ "2026-09": createChunk(2) });
      mockedDbGetStatistics.mockResolvedValue(createStatistics(2));

      mockedGetFile.mockImplementation(async key => {
        if (key === "rates-key") {
          return encode(createRates(1));
        }

        return encode({});
      });

      await expect(synchronizeRemoteData()).rejects.toThrow(
        "Remote currency rates version mismatch",
      );
    });
  });

  describe("syncRemoteChanges", () => {
    it("clears local data and imports remote data when resetAt is newer", async () => {
      const localManifest = createManifest();
      const remoteManifest = createManifest();
      const currentMonth = getCurrentMonth();
      const chunk = createChunk(1, [{ datetime: `${currentMonth}-01T00:00:00` }]);

      localManifest.resetAt = "2026-12-12T10:00:00.000Z";
      remoteManifest.resetAt = "2026-12-13T10:00:00.000Z";
      remoteManifest.references = {
        accounts: { objectKey: "accounts-key", version: 1 },
        categories: { objectKey: "categories-key", version: 1 },
        contractors: { objectKey: "contractors-key", version: 1 },
        rates: { objectKey: "rates-key", version: 1 },
        recurrences: { objectKey: "recurrences-key", version: 1 },
      };
      remoteManifest.balances.version = 1;
      remoteManifest.statistics.version = 1;
      remoteManifest.chunks = {
        [currentMonth]: {
          objectKey: `chunk-${currentMonth}`,
          version: 1,
        },
      };

      mockedGetManifest.mockReturnValue(localManifest);
      mockedFetchManifest.mockResolvedValue(remoteManifest);
      mockedDbGetChunks.mockResolvedValue({});

      mockedGetFile.mockImplementation(async key => {
        const values: Record<string, ArrayBuffer> = {
          "accounts-key": encode(createAccounts(1)),
          "categories-key": encode(createCategories(1)),
          "contractors-key": encode(createContractors(1)),
          "rates-key": encode(createRates(1)),
          "recurrences-key": encode(createRecurrences(1)),
          "balances-key": encode(createBalances(1)),
          [`chunk-${currentMonth}`]: encode(chunk),
          "statistics-key": encode(createStatistics(1)),
        };

        return values[key];
      });

      await syncRemoteChanges();

      expect(mockedClearData).toHaveBeenCalledOnce();
      expect(mockedResetStateData).toHaveBeenCalledOnce();
      expect(mockedGetFile).toHaveBeenCalledTimes(8);
      expect(mockedDbSaveAccounts).toHaveBeenCalledWith(createAccounts(1));
      expect(mockedDbSaveCategories).toHaveBeenCalledWith(createCategories(1));
      expect(mockedDbSaveContractors).toHaveBeenCalledWith(createContractors(1));
      expect(mockedDbSaveRates).toHaveBeenCalledWith(createRates(1));
      expect(mockedDbSaveRecurrences).toHaveBeenCalledWith(createRecurrences(1));
      expect(mockedDbSaveBalances).toHaveBeenCalledWith(createBalances(1));
      expect(mockedDbSaveStatistics).toHaveBeenCalledWith(createStatistics(1));
      expect(mockedDbSaveChunk).toHaveBeenCalledWith(currentMonth, chunk);
      expect(mockedApplyManifest).toHaveBeenCalledWith(remoteManifest);
    });

    it("does not clear local data when resetAt is unchanged", async () => {
      const manifest = createManifest();

      manifest.resetAt = "2026-12-13T10:00:00.000Z";

      mockedGetManifest.mockReturnValue(manifest);
      mockedFetchManifest.mockResolvedValue(manifest);

      mockedDbGetAccounts.mockResolvedValue(createAccounts(2));
      mockedDbGetBalances.mockResolvedValue(createBalances(2));
      mockedDbGetCategories.mockResolvedValue(createCategories(2));
      mockedDbGetContractors.mockResolvedValue(createContractors(2));
      mockedDbGetRates.mockResolvedValue(createRates(2));
      mockedDbGetRecurrences.mockResolvedValue(createRecurrences(2));
      mockedDbGetChunks.mockResolvedValue({ "2026-09": createChunk(2) });
      mockedDbGetStatistics.mockResolvedValue(createStatistics(2));

      await syncRemoteChanges();

      expect(mockedClearData).not.toHaveBeenCalled();
      expect(mockedResetStateData).not.toHaveBeenCalled();
    });
  });
});