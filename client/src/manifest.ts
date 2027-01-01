import type { Manifest } from "@/types/storage/Manifest";
import validateManifest from "@/validators/default/Manifest.js";
import { getState } from "@/state/state";
import { isManualSaveMode } from "@/state/settings";
import { getFile, getRawFile, isFileNotFoundError, isStorageUnavailableError, putFile } from "@/storage";
import { dbGetOfflineSync, dbSaveOfflineSync } from "@/repository/offline-sync";
import { decodeData, encodeData } from "@/utils/data";
import { generateObjectKey } from "@/utils/key";
import { storageVersion } from "@/migrations/migrate";
import { releaseNotesVersion } from "@/release-notes";

export const manifestKey = "manifest";

const cachedManifestKey = "budgetclick.manifest";

const validateManifestData = (value: unknown): Manifest => {
  if (!validateManifest(value)) {
    const errors = validateManifest.errors
      ?.map(x => `${x.instancePath || "/"}: ${x.message}`)
      .join("\n");
    throw new Error(`Invalid manifest\n${errors}`);
  }
  return value;
};

const getCachedManifest = (): Manifest | null => {
  const cachedManifest = localStorage.getItem(cachedManifestKey);
  if (cachedManifest === null) {
    return null;
  }
  try {
    return validateManifestData(JSON.parse(cachedManifest));
  } catch {
    return null;
  }
};

export const removeCachedManifest = (): void => {
  localStorage.removeItem(cachedManifestKey);
};

export const applyManifest = (manifest: Manifest): void => {
  localStorage.setItem(cachedManifestKey, JSON.stringify(manifest));
  getState().manifest = structuredClone(manifest);
};

export const createManifest = (clientId: string): Manifest => {
  const now = new Date().toISOString();

  return {
    schemaVersion: 2,
    migrationVersion: storageVersion,
    version: 1,
    createdAt: now,
    updatedAt: now,
    updatedBy: clientId,
    releaseNotesVersion,
    references: {
      accounts: {
        objectKey: generateObjectKey(),
        version: 0,
      },
      categories: {
        objectKey: generateObjectKey(),
        version: 0,
      },
      contractors: {
        objectKey: generateObjectKey(),
        version: 0,
      },
      rates: {
        objectKey: generateObjectKey(),
        version: 0,
      },
      recurrences: {
        objectKey: generateObjectKey(),
        version: 1,
      },
    },
    chunks: {},
    statistics: {
      objectKey: generateObjectKey(),
      version: 0,
    },
    balances: {
      objectKey: generateObjectKey(),
      version: 0,
    },
    attachments: {
      root: generateObjectKey(),
    },
    migration: {
      version: 1,
      state: "idle",
    },
  };
};

export const getRawManifest = (): Promise<ArrayBuffer | null> => {
  return getRawFile(manifestKey);
};

// Not validated: migrations read manifests of older shapes.
export const findManifest = async (): Promise<Manifest | null> => {
  try {
    return decodeData<Manifest>(await getFile(manifestKey));
  } catch (error) {
    if (isFileNotFoundError(error)) {
      return null;
    }
    throw error;
  }
};

export const fetchManifest = async (): Promise<Manifest> => {
  return validateManifestData(decodeData<Manifest>(await getFile(manifestKey)));
};

export const initializeManifest = async (): Promise<boolean> => {
  try {
    const remoteManifest = await fetchManifest();
    const { manifest: pendingManifest } = await dbGetOfflineSync();
    applyManifest(isManualSaveMode() && pendingManifest !== null ? pendingManifest : remoteManifest);
    return true;
  } catch (error) {
    if (isFileNotFoundError(error)) {
      getState().manifest = null;
      return false;
    }
    if (isStorageUnavailableError(error)) {
      const manifest = getCachedManifest();
      if (manifest !== null) {
        getState().manifest = structuredClone(manifest);
        return true;
      }
    }
    throw error;
  }
};

export const getManifest = (): Readonly<Manifest> => {
  const manifest = getState().manifest;
  if (manifest === null) {
    throw new Error("Manifest has not been initialized");
  }
  return manifest;
};

export const saveManifest = async (manifest: Manifest): Promise<void> => {
  const plainManifest = JSON.parse(JSON.stringify(manifest)) as Manifest;
  const validatedManifest = validateManifestData(plainManifest);
  const offlineSync = await dbGetOfflineSync();
  await dbSaveOfflineSync({
    ...offlineSync,
    manifest: validatedManifest,
  });
  applyManifest(validatedManifest);
};

export const clearManifestPending = async (): Promise<void> => {
  const offlineSync = await dbGetOfflineSync();
  await dbSaveOfflineSync({
    ...offlineSync,
    manifest: null,
  });
};

export const commitManifest = async (manifest: Manifest): Promise<void> => {
  await saveManifest(manifest);
  await putFile(manifestKey, encodeData(manifest));
  await clearManifestPending();
};

export const initializeNewManifest = async (clientId: string): Promise<void> => {
  await commitManifest(createManifest(clientId));
};