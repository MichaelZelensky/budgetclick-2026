import type { Manifest } from "@/types/storage/Manifest";
import type { AccountsStorage } from "@/types/storage/AccountsStorage";
import { getState } from "@/state/state";
import { dbSaveAccounts } from "@/repository/account";
import { decodeData, encodeData } from "@/utils/data";
import { generateObjectKey } from "@/utils/key";
import { getFile, putFile, isFileNotFoundError } from "@/storage";
import { manifestKey } from "@/manifest";
import validateManifest from "@/validators/default/Manifest.js";

const defaultDecimals = 2;

export const migrate = async (): Promise<void> => {
  const manifest = await (async (): Promise<Manifest | null> => {
    try {
      return decodeData<Manifest>(await getFile(manifestKey));
    } catch (error) {
      if (isFileNotFoundError(error)) {
        return null;
      }
      throw error;
    }
  })();

  if (manifest === null) {
    return;
  }

  const accounts = decodeData<AccountsStorage>(await getFile(manifest.references.accounts.objectKey));
  const migratedAccounts: AccountsStorage = {
    ...accounts,
    metadata: {
      ...accounts.metadata,
      version: accounts.metadata.version + 1,
    },
    accounts: accounts.accounts.map(x => ({
      ...x,
      decimals: x.decimals ?? defaultDecimals,
    })),
  };

  const migratedManifest: Manifest = {
    ...manifest,
    migrationVersion: 8,
    version: manifest.version + 1,
    updatedAt: new Date().toISOString(),
    updatedBy: getState().settings?.clientId ?? "-",
    references: {
      ...manifest.references,
      accounts: {
        objectKey: generateObjectKey(),
        version: migratedAccounts.metadata.version,
      },
    },
  };

  if (!validateManifest(migratedManifest)) {
    throw new Error("Invalid manifest during migration 8");
  }

  await dbSaveAccounts(migratedAccounts);
  await putFile(
    migratedManifest.references.accounts.objectKey,
    encodeData(migratedAccounts),
  );
  await putFile(manifestKey, encodeData(migratedManifest));
};