import { getState } from "@/state/state";
import { NotificationVariant, showNotification } from "@/state/notification";
import { deleteAttachment, saveAttachment, saveChunkData, saveReferenceData } from "@/data-flow";
import { updateStatistics } from "@/stats";
import { updateBalance } from "@/balance";
import type { GeoLocation, Transaction, TransactionDirection } from "@/types/data/Transaction";
import type { ChunkStorage } from "@/types/storage/ChunkStorage";
import { generateEntityId } from "@/utils/entity";
import { getLocalDatetime, getLocalMonth } from "@/utils/date";
import { findInitialAccount, markLastUsed } from "@/utils/account";
import { encodeBlob } from "@/utils/data";
import { getGeoLocation } from "@/utils/geo-location";
import { ReferenceDataKey } from "@/types/AppState";

export const descriptionMaxLength = 200;
export const commentMaxLength = 2000;

type CreateTransactionInput = {
  direction: TransactionDirection;
  amount: number;
  accountId: string;
  description: string;
  datetime: string;
  attachments?: Transaction["attachments"];
  categoryId?: string;
  contractorId?: string;
  isActual?: boolean;
  comment?: string;
  geoLocation?: GeoLocation;
};

export const captureGeoLocation = async () => getState().settings?.captureGeoLocation ? getGeoLocation() : undefined;

export const blockUnloadedMonth = (month: string, message: string) => {
  const version = getState().manifest?.chunks[month]?.version ?? 0;
  if (version === 0 || getState().chunks[month] !== undefined) {
    return false;
  }

  showNotification({
    title: "Month is not loaded",
    message,
    isBlocking: true,
    variant: NotificationVariant.Warning,
    actions: [{ label: "OK" }],
  });
  return true;
};

export const assertMonthLoaded = (month: string) => {
  const message = `Creating transaction in unloaded month ${month} is not possible during offline mode. Load the month data when online.`;
  if (blockUnloadedMonth(month, message)) {
    throw new Error(message);
  }
};

export const createTransaction = async (
  input: CreateTransactionInput,
  captureLocation = true,
) => {
  const transactionDatetime = new Date(input.datetime);

  if (Number.isNaN(transactionDatetime.getTime())) {
    throw new Error("Datetime must be valid");
  }

  if (!Number.isFinite(input.amount) || input.amount < 0) {
    throw new Error("Transaction amount must be a positive number");
  }

  assertMonthLoaded(getLocalMonth(input.datetime));
  const geoLocation = captureLocation ? await captureGeoLocation() : input.geoLocation;
  const now = transactionDatetime.toISOString();
  const month = getLocalMonth(input.datetime);
  const existingChunk = getState().chunks[month];

  const transaction: Transaction = {
    id: generateEntityId("t"),
    createdAt: now,
    updatedAt: now,
    isDeleted: false,
    direction: input.direction,
    amount: input.amount,
    accountId: input.accountId,
    description: input.description.trim().slice(0, descriptionMaxLength),
    datetime: now,
    attachments: input.attachments ?? [],
    categoryId: input.categoryId ?? "",
    contractorId: input.contractorId ?? "",
    isActual: input.isActual ?? true,
    comment: (input.comment ?? "").slice(0, commentMaxLength),
    geoLocation,
  };

  const chunk: ChunkStorage = existingChunk ?? {
    metadata: {
      schemaVersion: 1,
      version: 0,
      createdAt: now,
      updatedAt: now,
      updatedBy: getState().settings?.clientId ?? "-",
    },
    transactions: [],
  };

  await saveChunkData({
    key: month,
    data: {
      ...chunk,
      transactions: [...chunk.transactions, transaction],
    },
  });

  await updateStatistics(
    month,
    transaction.accountId,
    transaction.direction === "in" ? transaction.amount : 0,
    transaction.direction === "out" ? transaction.amount : 0,
  );

  await updateBalance(
    month,
    transaction.accountId,
    transaction.direction === "in" ? transaction.amount : -transaction.amount,
  );
  return transaction.id;
};

export const saveLastUsedAccount = async (accountId: string) => {
  const accountsStorage = getState().referenceData.accounts;
  if (accountsStorage === null || accountsStorage.accounts.some(x => x.id === accountId && x.lastUsed)) {
    return;
  }
  await saveReferenceData({
    key: ReferenceDataKey.Accounts,
    data: { ...accountsStorage, accounts: markLastUsed(accountsStorage.accounts, accountId) },
  });
};

export const createPhotoTransaction = async (photo: File) => {
  const accountId = findInitialAccount(getState().referenceData.accounts?.accounts ?? [])?.id;
  if (accountId === undefined) {
    throw new Error("Required fields are missing");
  }
  assertMonthLoaded(getLocalMonth(new Date().toISOString()));
  const geoLocation = await captureGeoLocation();
  const attachmentId = generateEntityId("f").slice(2);
  await saveAttachment(attachmentId, { name: photo.name, type: photo.type, data: encodeBlob(await photo.arrayBuffer()) });
  const transactionId = await createTransaction({
    direction: "out",
    amount: 0,
    accountId,
    description: `File: ${photo.name}`,
    datetime: getLocalDatetime(new Date().toISOString()),
    attachments: [{ id: attachmentId }],
    geoLocation,
  }, false);
  await saveLastUsedAccount(accountId);
  return transactionId;
};

/**
 * 
 * @param deleteAttachments - used for moving transactions, where attachments are not deleted
 */
export const deleteTransaction = async (
  transaction: Transaction,
  deleteAttachments = true,
) => {
  const month = getLocalMonth(transaction.datetime);
  const chunk = getState().chunks[month];

  if (!chunk) {
    throw new Error(`Chunk not found: ${month}`);
  }

  await saveChunkData({
    key: month,
    data: {
      ...chunk,
      transactions: transaction.isActual
        ? chunk.transactions.map(x =>
          x.id === transaction.id
            ? { ...x, isDeleted: true, updatedAt: new Date().toISOString() }
            : x
        )
        : chunk.transactions.filter(x => x.id !== transaction.id),
    },
  });

  if (!transaction.isActual && deleteAttachments) {
    for (const attachment of transaction.attachments) {
      await deleteAttachment(attachment.id);
    }
  }

  await updateStatistics(
    month,
    transaction.accountId,
    transaction.direction === "in" ? -transaction.amount : 0,
    transaction.direction === "out" ? -transaction.amount : 0,
  );

  await updateBalance(
    month,
    transaction.accountId,
    transaction.direction === "in" ? -transaction.amount : transaction.amount,
  );
};