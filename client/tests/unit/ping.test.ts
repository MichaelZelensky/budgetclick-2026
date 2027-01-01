import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { sendPing } from "@/ping";
import { getStoredSalt } from "@/encryption/key";
import { saveSettings } from "@/settings";
import { getSettings, updateSettings } from "@/state/settings";

vi.mock("@/encryption/key", () => ({
  getStoredSalt: vi.fn(),
}));

vi.mock("@/settings", () => ({
  saveSettings: vi.fn(),
}));

vi.mock("@/state/settings", () => ({
  getSettings: vi.fn(),
  updateSettings: vi.fn(),
}));

const mockedGetStoredSalt = vi.mocked(getStoredSalt);
const mockedSaveSettings = vi.mocked(saveSettings);
const mockedGetSettings = vi.mocked(getSettings);
const mockedUpdateSettings = vi.mocked(updateSettings);
const mockedFetch = vi.fn();
const salt = Uint8Array.from({ length: 16 }, (_, index) => index + 1).buffer;

const useSettings = (overrides: Record<string, unknown> = {}) => {
  const settings = { clientId: "client", storage: "https://storage.example/", ...overrides } as unknown as ReturnType<typeof getSettings>;
  mockedGetSettings.mockReturnValue(settings);
  return settings;
};

const getPingParameters = () => new URL(mockedFetch.mock.calls[0][0], "https://budgetclick.com").searchParams;

describe("usage ping", () => {
  beforeEach(() => {
    mockedGetStoredSalt.mockReset().mockResolvedValue(salt);
    mockedSaveSettings.mockReset();
    mockedGetSettings.mockReset();
    mockedUpdateSettings.mockReset().mockImplementation(x => {
      Object.assign(mockedGetSettings(), x);
    });
    mockedFetch.mockReset().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", mockedFetch);
    vi.stubEnv("PROD", true);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("sends the installation and storage ids without caching", async () => {
    useSettings({ installationId: "abcd1234" });

    await sendPing();

    expect(mockedFetch).toHaveBeenCalledExactlyOnceWith("/ping.txt?i=abcd1234&s=eafb6c4b34d64e9c", { cache: "no-store" });
    expect(mockedSaveSettings).not.toHaveBeenCalled();
  });

  it("creates and saves a missing installation id", async () => {
    const settings = useSettings();

    await sendPing();

    expect(settings.installationId).toMatch(/^[0-9a-f]{8}$/);
    expect(mockedUpdateSettings).toHaveBeenCalledOnce();
    expect(mockedSaveSettings).toHaveBeenCalledExactlyOnceWith(settings);
    expect(getPingParameters().get("i")).toBe(settings.installationId);
  });

  it("omits the storage id in client-only mode", async () => {
    useSettings({ clientOnly: true, storage: "local" });

    await sendPing();

    expect(getPingParameters().has("s")).toBe(false);
    expect(mockedGetStoredSalt).not.toHaveBeenCalled();
  });

  it("omits the storage id when the salt is not stored", async () => {
    mockedGetStoredSalt.mockResolvedValue(undefined);
    useSettings();

    await sendPing();

    expect(getPingParameters().has("s")).toBe(false);
  });

  it.each([{ clientId: "-" }, { storage: "-" }])("does not ping unconfigured settings %o", async overrides => {
    useSettings(overrides);

    await sendPing();

    expect(mockedFetch).not.toHaveBeenCalled();
    expect(mockedSaveSettings).not.toHaveBeenCalled();
  });

  it("does not ping outside production", async () => {
    vi.stubEnv("PROD", false);
    useSettings();

    await sendPing();

    expect(mockedFetch).not.toHaveBeenCalled();
  });
});