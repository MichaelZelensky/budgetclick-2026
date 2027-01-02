import { toRaw } from "vue";
import { getState, updateReferenceDataState, updateChunksState, updateState } from "@/state/state";
import { isManualSaveMode } from "@/state/settings";
import { getManifest, saveManifest, manifestKey } from "@/manifest";
import { deleteFile, getFile, putFile } from "@/storage";
import { referenceDataSavers } from "@/repository/data";
import { dbSaveChunk } from "@/repository/transaction";
import { dbDeleteAttachment, dbGetAttachment, dbSaveAttachment } from "@/repository/attachment";
import { dbSaveStatistics } from "@/repository/statistics";
import { dbSaveBalances } from "@/repository/balance";
import type { ChunkStorage } from "@/types/storage/ChunkStorage";
import type { Attachment } from "@/types/data/Attachment";
import type { StatisticsStorage } from "@/types/storage/StatisticsStorage";
import type { BalanceStorage } from "@/types/storage/BalanceStorage";
import type { AccountsStorage } from "@/types/storage/AccountsStorage";
import { ReferenceDataKey, ReferenceDataTypes } from "@/types/AppState";
import { setLoadingOff, setLoadingOn } from "@/state/loading";
import { showError } from "@/state/error";
import { encodeData, decodeData } from "@/utils/data";
import {
  clearAttachmentPending,
  clearChunkPending,
  clearReferenceDataPending,
  completeManifestUpload,
  setAttachmentPending,
  setChunkPending,
  setReferenceDataPending,
  setObjectPending,
} from "@/offline-sync";
import { checkRemoteChanges, createRemoteChangesError, isRemoteChangesError, notifyRemoteChanges } from "@/sync";
import { generateObjectKey } from "@/utils/key";
import { logger } from "@/logger";
import { assertDefaultCurrency } from "@/utils/account";

type Manifest = ReturnType<typeof getManifest>;
type Metadata = { version: number; updatedAt: string; updatedBy: string };

// ---------- Public API ----------

export const saveReferenceData = <K extends ReferenceDataKey>({ key, data }: { key: K; data: ReferenceDataTypes[K] }): Promise<void> =>
  withLoading(async () => {
    if (key === ReferenceDataKey.Accounts) {
      assertDefaultCurrency((data as AccountsStorage).accounts);
    }
    await assertRemoteUnchanged();
    const updated = touch(toPlain(data));
    const entry = getManifest().references[key];
    if (entry === undefined) {
      throw new Error("Manifest reference not found");
    }

    await commit({
      label: `reference data ${key}`,
      objectKey: entry.objectKey,
      data: updated,
      writeLocal: async () => {
        await referenceDataSavers[key](updated);
        updateReferenceDataState(key, updated);
      },
      markPending: () => setReferenceDataPending(key),
      clearPending: () => clearReferenceDataPending(key),
      patchManifest: (m) => ({ references: { ...m.references, [key]: { ...entry, version: updated.metadata.version } } }),
    });
  });

export const saveChunkData = ({ key, data }: { key: string; data: ChunkStorage }): Promise<void> =>
  withLoading(async () => {
    await assertRemoteUnchanged();
    const updated = touch(toPlain(data));
    const objectKey = getManifest().chunks[key]?.objectKey ?? generateObjectKey();

    await commit({
      label: `chunk ${key}`,
      objectKey,
      data: updated,
      writeLocal: async () => {
        await dbSaveChunk(key, updated);
        updateChunksState(key, updated);
      },
      markPending: () => setChunkPending(key),
      clearPending: () => clearChunkPending(key),
      patchManifest: (m) => ({ chunks: { ...m.chunks, [key]: { objectKey, version: updated.metadata.version } } }),
    });
  });

export const saveStatisticsData = (data: StatisticsStorage): Promise<void> =>
  saveDerivedData("statistics", data, async (plain) => {
    await dbSaveStatistics(plain);
    updateState("statistics", plain);
  });

export const saveBalancesData = (data: BalanceStorage): Promise<void> =>
  saveDerivedData("balances", data, async (plain) => {
    await dbSaveBalances(plain);
    updateState("balances", plain);
  });

export const saveAttachment = (id: string, data: Attachment): Promise<void> =>
  withLoading(async () => {
    await dbSaveAttachment(id, data);
    await setAttachmentPending(id);
    await whenOnline(`Remote save failed; attachment stays pending: ${id}`, async () => {
      await putFile(id, encodeData(data));
      await clearAttachmentPending(id);
    });
  });

export const deleteAttachment = (id: string): Promise<void> =>
  withLoading(async () => {
    await dbDeleteAttachment(id);
    await clearAttachmentPending(id);
    await whenOnline(`Remote delete failed: ${id}`, async () => {
      await deleteFile(id);
    });
  });

export const getAttachment = async (id: string): Promise<Attachment> => {
  const cached = await dbGetAttachment(id);
  if (cached) {
    return cached;
  }

  const data = decodeData<Attachment>(await getFile(id));
  await dbSaveAttachment(id, data);
  return data;
};

// ---------- Save pipeline ----------

type Commit = {
  label: string;
  objectKey: string;
  data: unknown;
  writeLocal: () => Promise<void>;
  markPending: () => Promise<unknown>;
  clearPending: () => Promise<unknown>;
  patchManifest: (manifest: Manifest) => Partial<Manifest>;
};

// Order matters: local write -> mark pending -> local manifest -> remote.
const commit = async ({ label, objectKey, data, writeLocal, markPending, clearPending, patchManifest }: Commit): Promise<void> => {
  await writeLocal();
  await markPending();
  const manifest = bumpManifest(patchManifest);
  await saveManifest(manifest);

  await whenOnline(`Remote save failed; ${label} stays pending`, async () => {
    await putFile(objectKey, encodeData(data));
    await putFile(manifestKey, encodeData(manifest));
    await clearPending();
    await completeManifestUpload();
  });
};

// Statistics and balances arrive already versioned and do no remote-change check.
const saveDerivedData = <T extends { metadata: { version: number } }>(
  key: "statistics" | "balances",
  data: T,
  writeLocal: (plain: T) => Promise<void>,
): Promise<void> =>
  withLoading(async () => {
    const plain = toPlain(data);

    await commit({
      label: key,
      objectKey: getManifest()[key].objectKey,
      data: plain,
      writeLocal: () => writeLocal(plain),
      markPending: () => setObjectPending(key, true),
      clearPending: () => setObjectPending(key, false),
      patchManifest: (m) => ({ [key]: { ...m[key], version: plain.metadata.version } }),
    });
  });

// ---------- Helpers ----------

const withLoading = async (task: () => Promise<void>): Promise<void> => {
  const loadingId = setLoadingOn();
  try {
    await task();
  } catch (error) {
    handleSaveError(error);
    throw error;
  } finally {
    setLoadingOff(loadingId);
  }
};

// Remote failures are logged, not thrown: the pending flag stays set.
const whenOnline = async (failureMessage: string, task: () => Promise<void>): Promise<void> => {
  if (!getState().isOnline || isManualSaveMode()) {
    return;
  }
  try {
    await task();
  } catch (error) {
    logger.warn(failureMessage, error);
  }
};

const assertRemoteUnchanged = async (): Promise<void> => {
  if (await checkRemoteChanges({ withCooldown: false })) {
    throw createRemoteChangesError();
  }
};

const handleSaveError = (error: unknown): void => {
  if (isRemoteChangesError(error)) {
    notifyRemoteChanges(true);
    return;
  }
  showError(error instanceof Error ? error.message : "Failed to save data");
};

const toPlain = <T>(data: T): T => JSON.parse(JSON.stringify(toRaw(data)));

const stamp = () => ({
  updatedAt: new Date().toISOString(),
  updatedBy: getState().settings?.clientId ?? "-",
});

const touch = <T extends { metadata: Metadata }>(data: T): T => ({
  ...data,
  metadata: { ...data.metadata, ...stamp(), version: data.metadata.version + 1 },
});

const bumpManifest = (patch: (manifest: Manifest) => Partial<Manifest>): Manifest => {
  const manifest = getManifest();
  return { ...manifest, ...patch(manifest), ...stamp(), version: manifest.version + 1 };
};