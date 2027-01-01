import { beforeEach, describe, expect, it, vi } from "vitest";
import { commitManifest, getManifest, saveManifest } from "@/manifest";
import { hasPendingObject } from "@/offline-sync";
import { releaseNotes, releaseNotesVersion } from "@/release-notes";
import { saveSettings } from "@/settings";
import { showError } from "@/state/error";
import { showNotification } from "@/state/notification";
import { acceptReleaseNotes, getOpenedReleaseNotes, hasTermsToAccept, notifyReleaseNotes, postponeReleaseNotes } from "@/state/release-notes";
import { getSettings, initializeSettings } from "@/state/settings";
import { getState, initializeState } from "@/state/state";
import { checkRemoteChanges, notifyRemoteChanges } from "@/sync";
import { currentTermsVersion } from "@/terms";

vi.mock("@/logger", () => ({
  logger: { warn: vi.fn(), error: vi.fn() },
}));

vi.mock("@/manifest", () => ({
  commitManifest: vi.fn(),
  getManifest: vi.fn(),
  saveManifest: vi.fn(),
}));

vi.mock("@/offline-sync", () => ({
  hasPendingObject: vi.fn(),
}));

vi.mock("@/repository/offline-sync", () => ({
  dbGetOfflineSync: vi.fn(),
}));

vi.mock("@/settings", () => ({
  saveSettings: vi.fn(),
}));

vi.mock("@/state/error", () => ({
  showError: vi.fn(),
}));

vi.mock("@/state/loading", () => ({
  setLoadingOn: vi.fn(() => "loading-id"),
  setLoadingOff: vi.fn(),
}));

vi.mock("@/state/notification", () => ({
  NotificationVariant: { Info: "info" },
  showNotification: vi.fn(),
}));

vi.mock("@/storage", () => ({
  isStorageUnavailableError: (error: Error) => error.name === "StorageUnavailableError",
}));

vi.mock("@/sync", () => ({
  checkRemoteChanges: vi.fn(),
  createRemoteChangesError: () => Object.assign(new Error("Data changed on another device"), { name: "RemoteChangesError" }),
  isRemoteChangesError: (error: Error) => error.name === "RemoteChangesError",
  notifyRemoteChanges: vi.fn(),
}));

const termsReleaseNoteVersion = Math.max(...releaseNotes.filter(x => x.updatesTerms).map(x => x.version));

const setManifest = (readVersion?: number) => {
  getState().manifest = { version: 5, releaseNotesVersion: readVersion } as never;
  vi.mocked(getManifest).mockReturnValue(getState().manifest!);
};

const setTermsVersion = (termsVersion: string) => {
  initializeSettings({ schemaVersion: 3, storage: "test-storage", clientId: "client-123", termsVersion, termsAcceptedAt: "2026-08-23T00:00:00.000Z" });
};

const openNotification = () => {
  notifyReleaseNotes();
  vi.mocked(showNotification).mock.lastCall![0].actions[0].handler!();
  vi.mocked(showNotification).mockClear();
};

const getOpenedVersions = () => getOpenedReleaseNotes().value.map(x => x.version);

describe("release notes data", () => {
  it("has unique increasing versions", () => {
    const versions = releaseNotes.map(x => x.version);

    expect(versions).toEqual([...new Set(versions)].sort((a, b) => a - b));
    expect(releaseNotesVersion).toBe(versions[versions.length - 1]);
  });
});

describe("release notes notification", () => {
  beforeEach(() => {
    initializeState();
    setTermsVersion(currentTermsVersion);
    getOpenedReleaseNotes().value = [];
    vi.clearAllMocks();
    vi.mocked(checkRemoteChanges).mockResolvedValue(false);
    vi.mocked(hasPendingObject).mockReturnValue(false);
    vi.mocked(commitManifest).mockResolvedValue(undefined);
  });

  it("does not notify without a manifest", () => {
    notifyReleaseNotes();

    expect(showNotification).not.toHaveBeenCalled();
  });

  it("does not notify when everything is read", () => {
    setManifest(releaseNotesVersion);

    notifyReleaseNotes();

    expect(showNotification).not.toHaveBeenCalled();
  });

  it("shows a permanent notification with the unread count", () => {
    setManifest();

    notifyReleaseNotes();

    expect(showNotification).toHaveBeenCalledWith(expect.objectContaining({
      message: `Unread updates: ${releaseNotes.length}`,
      isBlocking: false,
      isPermanent: true,
    }));
  });

  it("opens unread notes newest first", () => {
    setManifest();

    openNotification();

    expect(getOpenedVersions()).toEqual(releaseNotes.map(x => x.version).reverse());
  });

  it("restores the notification and saves nothing when postponed", () => {
    setManifest();
    openNotification();

    postponeReleaseNotes();

    expect(getOpenedVersions()).toEqual([]);
    expect(showNotification).toHaveBeenCalledOnce();
    expect(commitManifest).not.toHaveBeenCalled();
    expect(saveSettings).not.toHaveBeenCalled();
  });

  it("saves the read version to the manifest", async () => {
    setManifest();
    openNotification();

    await acceptReleaseNotes();

    expect(commitManifest).toHaveBeenCalledWith(expect.objectContaining({ releaseNotesVersion, version: 6 }));
    expect(saveSettings).not.toHaveBeenCalled();
  });

  it("records terms acceptance when the terms are outdated", async () => {
    setTermsVersion("0.0.0");
    setManifest();
    openNotification();
    expect(hasTermsToAccept()).toBe(true);

    await acceptReleaseNotes();

    expect(getSettings().termsVersion).toBe(currentTermsVersion);
    expect(getSettings().termsAcceptedAt).not.toBe("2026-08-23T00:00:00.000Z");
    expect(saveSettings).toHaveBeenCalledWith(expect.objectContaining({ termsVersion: currentTermsVersion }));
  });

  it("shows outdated terms even when read on another device", async () => {
    setTermsVersion("0.0.0");
    setManifest(releaseNotesVersion);
    openNotification();
    expect(getOpenedVersions()).toEqual([termsReleaseNoteVersion]);

    await acceptReleaseNotes();

    expect(saveSettings).toHaveBeenCalledOnce();
    expect(commitManifest).not.toHaveBeenCalled();
  });

  it("only marks the change pending while other data is unsaved", async () => {
    vi.mocked(hasPendingObject).mockReturnValue(true);
    setManifest();
    openNotification();

    await acceptReleaseNotes();

    expect(saveManifest).toHaveBeenCalledWith(expect.objectContaining({ releaseNotesVersion }));
    expect(commitManifest).not.toHaveBeenCalled();
  });

  it("asks to sync when the remote data changed", async () => {
    vi.mocked(checkRemoteChanges).mockResolvedValue(true);
    setManifest();
    openNotification();

    await acceptReleaseNotes();

    expect(commitManifest).not.toHaveBeenCalled();
    expect(notifyRemoteChanges).toHaveBeenCalledWith(true);
    expect(showNotification).toHaveBeenCalledOnce();
    expect(showError).not.toHaveBeenCalled();
  });

  it("stays quiet when storage is unavailable", async () => {
    vi.mocked(commitManifest).mockRejectedValue(Object.assign(new Error("Offline"), { name: "StorageUnavailableError" }));
    setManifest();
    openNotification();

    await acceptReleaseNotes();

    expect(showError).not.toHaveBeenCalled();
    expect(showNotification).not.toHaveBeenCalled();
  });

  it("reports other save errors and restores the notification", async () => {
    vi.mocked(commitManifest).mockRejectedValue(new Error("boom"));
    setManifest();
    openNotification();

    await acceptReleaseNotes();

    expect(showError).toHaveBeenCalledWith("Failed to save read updates");
    expect(showNotification).toHaveBeenCalledOnce();
  });
});