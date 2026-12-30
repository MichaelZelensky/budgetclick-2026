import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { commentMaxLength, createPhotoTransaction, createTransaction, deleteTransaction, descriptionMaxLength, saveLastUsedAccount } from "@/transaction";
import { deleteAttachment, saveAttachment, saveChunkData, saveReferenceData } from "@/data-flow";
import { updateBalance } from "@/balance";
import { updateStatistics } from "@/stats";
import { getGeoLocation } from "@/utils/geo-location";
import { getState, initializeState } from "@/state/state";
import { ReferenceDataKey } from "@/types/AppState";
import type { Transaction } from "@/types/data/Transaction";

vi.mock("@/data-flow", () => ({
  deleteAttachment: vi.fn(),
  saveAttachment: vi.fn(),
  saveChunkData: vi.fn(),
  saveReferenceData: vi.fn(),
}));

vi.mock("@/balance", () => ({
  updateBalance: vi.fn(),
}));

vi.mock("@/stats", () => ({
  updateStatistics: vi.fn(),
}));

vi.mock("@/utils/geo-location", () => ({
  getGeoLocation: vi.fn(),
}));

const accountMetadata = {
  schemaVersion: 1,
  version: 1,
  createdAt: "2026-08-01T00:00:00.000Z",
  updatedAt: "2026-08-01T00:00:00.000Z",
  updatedBy: "client-123",
};

const createAccount = (id: string, lastUsed = false) => ({
  id,
  name: id,
  description: "",
  currency: "USD",
  currentBalance: 0,
  createdAt: accountMetadata.createdAt,
  updatedAt: accountMetadata.updatedAt,
  isDeleted: false,
  lastUsed,
});

const setAccounts = (accounts: ReturnType<typeof createAccount>[]) => {
  getState().referenceData.accounts = { metadata: accountMetadata, accounts };
};

describe("createTransaction", () => {
  beforeEach(() => {
    initializeState();
    getState().settings = {
      schemaVersion: 1,
      storage: "-",
      clientId: "client-123",
    };
    vi.clearAllMocks();
    vi.mocked(saveChunkData).mockResolvedValue();
    vi.mocked(updateBalance).mockResolvedValue();
    vi.mocked(updateStatistics).mockResolvedValue();
  });

  it("saves the transaction and updates statistics and balances", async () => {
    getState().chunks["2026-08"] = {
      metadata: {
        schemaVersion: 1,
        version: 2,
        createdAt: "2026-08-01T00:00:00.000Z",
        updatedAt: "2026-08-01T00:00:00.000Z",
        updatedBy: "client-123",
      },
      transactions: [],
    };

    await createTransaction({
      direction: "out",
      amount: 12.5,
      accountId: "account-1",
      description: "Coffee",
      datetime: "2026-08-25T10:30:00.000Z",
    });

    expect(saveChunkData).toHaveBeenCalledOnce();

    const call = vi.mocked(saveChunkData).mock.calls[0][0];

    expect(call.key).toBe("2026-08");
    expect(call.data.metadata.version).toBe(2);
    expect(call.data.transactions).toHaveLength(1);
    expect(call.data.transactions[0]).toMatchObject({
      direction: "out",
      amount: 12.5,
      accountId: "account-1",
      description: "Coffee",
      isDeleted: false,
    });

    expect(updateStatistics).toHaveBeenCalledWith(
      "2026-08",
      "account-1",
      0,
      12.5,
    );
    expect(updateBalance).toHaveBeenCalledWith(
      "2026-08",
      "account-1",
      -12.5,
    );
  });

  it("allows zero transaction amounts", async () => {
    await createTransaction({
      direction: "in",
      amount: 0,
      accountId: "account-1",
      description: "File: receipt.pdf",
      datetime: "2026-08-25T10:30:00.000Z",
    });

    expect(saveChunkData).toHaveBeenCalledOnce();

    const call = vi.mocked(saveChunkData).mock.calls[0][0];

    expect(call.data.transactions[0]).toMatchObject({
      amount: 0,
      description: "File: receipt.pdf",
    });
  });

  it("rejects negative and non-finite transaction amounts", async () => {
    for (const amount of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
      await expect(createTransaction({
        direction: "in",
        amount,
        accountId: "account-1",
        description: "Invalid",
        datetime: "2026-08-25T10:30:00.000Z",
      })).rejects.toThrow("Transaction amount must be a positive number");
    }

    expect(saveChunkData).not.toHaveBeenCalled();
  });

  it("cuts description and comment to their maximum lengths", async () => {
    await createTransaction({
      direction: "out",
      amount: 1,
      accountId: "account-1",
      description: "d".repeat(descriptionMaxLength + 50),
      datetime: "2026-08-25T10:30:00.000Z",
      comment: "c".repeat(commentMaxLength + 50),
    });

    const call = vi.mocked(saveChunkData).mock.calls[0][0];

    expect(call.data.transactions[0].description).toHaveLength(descriptionMaxLength);
    expect(call.data.transactions[0].comment).toHaveLength(commentMaxLength);
  });

  const location = { lat: 43.238949, lng: 76.889709 };
  const input = {
    direction: "out" as const,
    amount: 1,
    accountId: "account-1",
    description: "Coffee",
    datetime: "2026-08-25T10:30:00.000Z",
  };
  const getSavedTransaction = () => vi.mocked(saveChunkData).mock.calls[0][0].data.transactions[0];

  it("does not capture the location by default", async () => {
    await createTransaction(input);

    expect(getGeoLocation).not.toHaveBeenCalled();
    expect(getSavedTransaction().geoLocation).toBeUndefined();
  });

  it("captures the location when enabled", async () => {
    getState().settings!.captureGeoLocation = true;
    vi.mocked(getGeoLocation).mockResolvedValue(location);

    await createTransaction(input);

    expect(getGeoLocation).toHaveBeenCalledOnce();
    expect(getSavedTransaction().geoLocation).toEqual(location);
  });

  it("saves the transaction when the location is unavailable", async () => {
    getState().settings!.captureGeoLocation = true;
    vi.mocked(getGeoLocation).mockResolvedValue(undefined);

    await createTransaction(input);

    expect(saveChunkData).toHaveBeenCalledOnce();
    expect(getSavedTransaction().geoLocation).toBeUndefined();
  });

  it("keeps the provided location when capture is skipped", async () => {
    getState().settings!.captureGeoLocation = true;

    await createTransaction({ ...input, geoLocation: location }, false);

    expect(getGeoLocation).not.toHaveBeenCalled();
    expect(getSavedTransaction().geoLocation).toEqual(location);
  });

  it("does not add a location when capture is skipped", async () => {
    getState().settings!.captureGeoLocation = true;

    await createTransaction(input, false);

    expect(getGeoLocation).not.toHaveBeenCalled();
    expect(getSavedTransaction().geoLocation).toBeUndefined();
  });
});

describe("createPhotoTransaction", () => {
  const photo = {
    name: "image.jpg",
    type: "image/jpeg",
    arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
  } as unknown as File;

  beforeEach(() => {
    initializeState();
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-08-25T10:30:00.000Z"));
    vi.mocked(saveAttachment).mockResolvedValue();
    vi.mocked(saveChunkData).mockResolvedValue();
    vi.mocked(saveReferenceData).mockResolvedValue();
    vi.mocked(updateBalance).mockResolvedValue();
    vi.mocked(updateStatistics).mockResolvedValue();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("creates an actual zero-amount record with the photo on the last used account", async () => {
    setAccounts([createAccount("account-1"), createAccount("account-2", true)]);

    const id = await createPhotoTransaction(photo);

    const attachmentId = vi.mocked(saveAttachment).mock.calls[0][0];
    const call = vi.mocked(saveChunkData).mock.calls[0][0];

    expect(saveAttachment).toHaveBeenCalledWith(attachmentId, { name: "image.jpg", type: "image/jpeg", data: expect.anything() });
    expect(call.data.transactions[0]).toMatchObject({
      id,
      direction: "out",
      amount: 0,
      accountId: "account-2",
      description: "File: image.jpg",
      datetime: "2026-08-25T10:30:00.000Z",
      attachments: [{ id: attachmentId }],
      isActual: true,
    });
  });

  it("throws without saving when there is no account", async () => {
    await expect(createPhotoTransaction(photo)).rejects.toThrow("Required fields are missing");

    expect(saveAttachment).not.toHaveBeenCalled();
    expect(saveChunkData).not.toHaveBeenCalled();
  });
});

describe("saveLastUsedAccount", () => {
  beforeEach(() => {
    initializeState();
    vi.clearAllMocks();
    vi.mocked(saveReferenceData).mockResolvedValue();
  });

  it("marks the account as last used", async () => {
    setAccounts([createAccount("account-1", true), createAccount("account-2")]);

    await saveLastUsedAccount("account-2");

    expect(saveReferenceData).toHaveBeenCalledWith({
      key: ReferenceDataKey.Accounts,
      data: expect.objectContaining({
        accounts: expect.arrayContaining([expect.objectContaining({ id: "account-2", lastUsed: true })]),
      }),
    });
  });

  it("does not save when the account is already last used", async () => {
    setAccounts([createAccount("account-1", true)]);

    await saveLastUsedAccount("account-1");

    expect(saveReferenceData).not.toHaveBeenCalled();
  });
});

describe("deleteTransaction", () => {
  const createTestTransaction = (overrides: Partial<Transaction>): Transaction => ({
    id: "transaction-1",
    createdAt: "2026-08-01T00:00:00.000Z",
    updatedAt: "2026-08-01T00:00:00.000Z",
    isDeleted: false,
    direction: "out",
    amount: 12.5,
    accountId: "account-1",
    description: "Coffee",
    datetime: "2026-08-25T10:30:00.000Z",
    attachments: [],
    isActual: true,
    ...overrides,
  });

  const setChunk = (transactions: Transaction[]) => {
    getState().chunks["2026-08"] = {
      metadata: {
        schemaVersion: 1,
        version: 2,
        createdAt: "2026-08-01T00:00:00.000Z",
        updatedAt: "2026-08-01T00:00:00.000Z",
        updatedBy: "client-123",
      },
      transactions,
    };
  };

  beforeEach(() => {
    initializeState();
    getState().settings = {
      schemaVersion: 1,
      storage: "-",
      clientId: "client-123",
    };
    vi.clearAllMocks();
    vi.mocked(saveChunkData).mockResolvedValue();
    vi.mocked(deleteAttachment).mockResolvedValue();
    vi.mocked(updateBalance).mockResolvedValue();
    vi.mocked(updateStatistics).mockResolvedValue();
  });

  it("soft deletes an actual transaction and keeps its attachments", async () => {
    const transaction = createTestTransaction({ attachments: [{ id: "attachment-1" }] });
    const other = createTestTransaction({ id: "transaction-2" });
    setChunk([transaction, other]);

    await deleteTransaction(transaction);

    const call = vi.mocked(saveChunkData).mock.calls[0][0];

    expect(call.key).toBe("2026-08");
    expect(call.data.transactions).toHaveLength(2);
    expect(call.data.transactions[0]).toMatchObject({
      id: "transaction-1",
      isDeleted: true,
    });
    expect(call.data.transactions[0].updatedAt).not.toBe(transaction.updatedAt);
    expect(call.data.transactions[1]).toEqual(other);
    expect(deleteAttachment).not.toHaveBeenCalled();
    expect(updateStatistics).toHaveBeenCalledWith("2026-08", "account-1", 0, -12.5);
    expect(updateBalance).toHaveBeenCalledWith("2026-08", "account-1", 12.5);
  });

  it("hard deletes a planned transaction together with its attachments", async () => {
    const transaction = createTestTransaction({
      direction: "in",
      isActual: false,
      attachments: [{ id: "attachment-1" }, { id: "attachment-2" }],
    });
    const other = createTestTransaction({ id: "transaction-2" });
    setChunk([transaction, other]);

    await deleteTransaction(transaction);

    const call = vi.mocked(saveChunkData).mock.calls[0][0];

    expect(call.data.transactions).toEqual([other]);
    expect(deleteAttachment).toHaveBeenCalledTimes(2);
    expect(deleteAttachment).toHaveBeenCalledWith("attachment-1");
    expect(deleteAttachment).toHaveBeenCalledWith("attachment-2");
    expect(updateStatistics).toHaveBeenCalledWith("2026-08", "account-1", -12.5, 0);
    expect(updateBalance).toHaveBeenCalledWith("2026-08", "account-1", -12.5);
  });

  it("throws when the chunk is not found", async () => {
    await expect(deleteTransaction(createTestTransaction({}))).rejects.toThrow("Chunk not found: 2026-08");

    expect(saveChunkData).not.toHaveBeenCalled();
  });
});
