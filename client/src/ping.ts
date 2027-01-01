import { getStoredSalt } from "@/encryption/key";
import { saveSettings } from "@/settings";
import { getSettings, updateSettings } from "@/state/settings";

const pingUrl = "/ping.txt";
const storageIdPrefix = "tracking:";

export const trackUsage = () => void sendPing().catch(() => undefined);

const getInstallationId = () => {
  const settings = getSettings();
  if (settings.installationId !== undefined) {
    return settings.installationId;
  }
  const installationId = crypto.randomUUID().slice(0, 8);
  updateSettings({ ...settings, installationId });
  saveSettings(getSettings());
  return installationId;
};

const getStorageId = async () => {
  const salt = await getStoredSalt();
  if (salt === undefined) {
    return undefined;
  }
  const data = new Uint8Array([...new TextEncoder().encode(storageIdPrefix), ...new Uint8Array(salt)]);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash), x => x.toString(16).padStart(2, "0")).join("").slice(0, 16);
};

export const sendPing = async () => {
  const settings = getSettings();
  if (!import.meta.env.PROD || settings.clientId === "-" || settings.storage === "-") {
    return;
  }
  const parameters = new URLSearchParams({ i: getInstallationId() });
  const storageId = settings.clientOnly ? undefined : await getStorageId();
  if (storageId !== undefined) {
    parameters.set("s", storageId);
  }
  await fetch(`${pingUrl}?${parameters}`, { cache: "no-store" });
};