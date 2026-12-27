import type { Manifest } from "@/types/storage/Manifest";
import type { AccountsStorage } from "@/types/storage/AccountsStorage";
import { ensureDefaultCurrency, ensureLastUsed } from "@/utils/account";
import { getLegacyDefaultCurrency } from "@/settings";
import { getState } from "@/state/state";
import { dbSaveAccounts } from "@/repository/account";
import { decodeData, encodeData } from "@/utils/data";
import { generateObjectKey } from "@/utils/key";
import { getFile, putFile } from "@/storage";
import { findManifest, manifestKey } from "@/manifest";
import validateManifest from "@/validators/default/Manifest.js";

export const migrate = async (): Promise<void> => {
  const manifest = await findManifest();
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
    accounts: ensureLastUsed(ensureDefaultCurrency(accounts.accounts, getLegacyDefaultCurrency())),
  };

  const migratedManifest: Manifest = {
    ...manifest,
    migrationVersion: 10,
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
    throw new Error("Invalid manifest during migration 10");
  }

  await dbSaveAccounts(migratedAccounts);
  await putFile(
    migratedManifest.references.accounts.objectKey,
    encodeData(migratedAccounts),
  );
  await putFile(manifestKey, encodeData(migratedManifest));
};