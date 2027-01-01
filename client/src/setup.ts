import { getState } from "@/state/state";
import { getSetupState } from "@/state/setup";
import { getManifest } from "@/manifest";
import { putFile } from "@/storage";
import { ReferenceDataKey } from "@/types/AppState";
import { encodeData } from "@/utils/data";
import { currentTermsVersion } from "@/terms";

const setupSteps = ["/setup/before-you-start", "/setup/client-id", "/setup/storage"];

export const saveInitialStorageObjects = async (): Promise<void> => {
  const state = getState();
  const manifest = getManifest();
  for (const key of Object.values(ReferenceDataKey)) {
    const data = state.referenceData[key];
    if (data === null) {
      throw new Error(`${key} have not been initialized`);
    }
    const entry = manifest.references[key];
    if (entry === undefined) {
      throw new Error("Manifest reference not found");
    }
    await putFile(entry.objectKey, encodeData(data));
  }
  if (state.statistics === null) {
    throw new Error("Statistics have not been initialized");
  }
  await putFile(manifest.statistics.objectKey, encodeData(state.statistics));
  if (state.balances === null) {
    throw new Error("Balances have not been initialized");
  }
  await putFile(manifest.balances.objectKey, encodeData(state.balances));
};

export const getRequiredSetupRoute = async (): Promise<string | null> => {
  const state = getState();
  const settings = state.settings;
  if (settings === null) {
    return null;
  }
  const isStorageConfigured = settings.clientId !== "-" && settings.storage !== "-";
  if (settings.termsVersion !== currentTermsVersion && !isStorageConfigured) {
    return "/setup/before-you-start";
  }
  if (settings.clientId === "-") {
    return "/setup/client-id";
  }
  if (settings.storage === "-") {
    return "/setup/storage";
  }
  const setupState = getSetupState();
  if (state.manifest === null) {
    if (setupState.storageMode === "new") {
      return "/setup/passphrase-create";
    }
    if (setupState.storageMode === "existing") {
      return "/setup/passphrase-unlock";
    }
    return "/setup/storage";
  }
  if ((state.referenceData.accounts?.accounts.length ?? 0) === 0) {
    return "/setup/account";
  }
  return null;
};

export const canReturnToSetupRoute = (path: string, requiredRoute: string | null) => {
  if (requiredRoute === null) {
    return false;
  }
  if (requiredRoute.startsWith("/setup/passphrase-")) {
    const steps = getState().settings?.clientOnly ? setupSteps.slice(0, 1) : setupSteps;
    return steps.includes(path);
  }
  return setupSteps.slice(0, Math.max(setupSteps.indexOf(requiredRoute), 0)).includes(path);
};