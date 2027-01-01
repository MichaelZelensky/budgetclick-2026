import { ref } from "vue";
import { logger } from "@/logger";
import { commitManifest, getManifest, saveManifest } from "@/manifest";
import { hasPendingObject } from "@/offline-sync";
import { releaseNotes } from "@/release-notes";
import { dbGetOfflineSync } from "@/repository/offline-sync";
import { saveSettings } from "@/settings";
import { currentTermsVersion } from "@/terms";
import { showError } from "@/state/error";
import { setLoadingOff, setLoadingOn } from "@/state/loading";
import { NotificationVariant, showNotification } from "@/state/notification";
import { getSettings, updateSettings } from "@/state/settings";
import { getState } from "@/state/state";
import { isStorageUnavailableError } from "@/storage";
import { checkRemoteChanges, createRemoteChangesError, isRemoteChangesError, notifyRemoteChanges } from "@/sync";
import type { ReleaseNote } from "@/types/ReleaseNote";

const termsReleaseNoteVersion = Math.max(...releaseNotes.filter(x => x.updatesTerms).map(x => x.version));
const openedReleaseNotes = ref<ReleaseNote[]>([]);

const isTermsAcceptanceRequired = (releaseNote: ReleaseNote) => releaseNote.version === termsReleaseNoteVersion && getSettings().termsVersion !== currentTermsVersion;

const getUnreadReleaseNotes = () => {
  const manifest = getState().manifest;
  if (manifest === null) {
    return [];
  }
  return releaseNotes.filter(x => x.version > (manifest.releaseNotesVersion ?? 0) || isTermsAcceptanceRequired(x)).sort((a, b) => b.version - a.version);
};

const openReleaseNotes = () => {
  openedReleaseNotes.value = getUnreadReleaseNotes();
};

export const getOpenedReleaseNotes = () => {
  return openedReleaseNotes;
};

export const hasTermsToAccept = () => {
  return openedReleaseNotes.value.some(isTermsAcceptanceRequired);
};

const acceptTerms = () => {
  const settings = { ...getSettings(), termsVersion: currentTermsVersion, termsAcceptedAt: new Date().toISOString() };
  updateSettings(settings);
  saveSettings(settings);
};

const saveReleaseNotesVersion = async (version: number) => {
  if (await checkRemoteChanges({ withCooldown: false })) {
    throw createRemoteChangesError();
  }
  const manifest = getManifest();
  const updatedManifest = {
    ...manifest,
    releaseNotesVersion: Math.max(version, manifest.releaseNotesVersion ?? 0),
    version: manifest.version + 1,
    updatedAt: new Date().toISOString(),
    updatedBy: getState().settings?.clientId ?? "-",
  };
  if (hasPendingObject(await dbGetOfflineSync())) {
    await saveManifest(updatedManifest);
    return;
  }
  await commitManifest(updatedManifest);
};

export const notifyReleaseNotes = () => {
  const count = getUnreadReleaseNotes().length;
  if (count === 0) {
    return;
  }
  showNotification({
    title: "What's new",
    message: `Unread updates: ${count}`,
    isBlocking: false,
    isPermanent: true,
    variant: NotificationVariant.Info,
    actions: [{ label: "Read", handler: openReleaseNotes }],
  });
};

export const postponeReleaseNotes = () => {
  openedReleaseNotes.value = [];
  notifyReleaseNotes();
};

export const acceptReleaseNotes = async () => {
  const version = Math.max(...openedReleaseNotes.value.map(x => x.version));
  if (hasTermsToAccept()) {
    acceptTerms();
  }
  openedReleaseNotes.value = [];
  if (version <= (getState().manifest?.releaseNotesVersion ?? 0)) {
    return;
  }
  const loadingId = setLoadingOn();
  try {
    await saveReleaseNotesVersion(version);
  } catch (error) {
    if (isStorageUnavailableError(error)) {
      logger.warn("Storage unavailable; read updates stay pending", error);
      return;
    }
    if (isRemoteChangesError(error)) {
      notifyRemoteChanges(true);
    } else {
      logger.error("Failed to save read updates", error);
      showError("Failed to save read updates");
    }
    notifyReleaseNotes();
  } finally {
    setLoadingOff(loadingId);
  }
};