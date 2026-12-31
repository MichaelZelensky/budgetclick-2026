import { beforeEach, describe, expect, it, vi } from "vitest";

import config from "@/../public/config.json";
import settings from "@/../public/settings.json";
import { initializeApplication } from "@/init";
import { getState, initializeState } from "@/state/state";
import { initializeDatabase } from "@/database";
import { initializeOfflineSync } from "@/offline-sync";
import { initializeStorageData } from "@/init-storage";
import { sendPing } from "@/ping";

vi.mock("@/database", () => ({
  initializeDatabase: vi.fn(),
}));

vi.mock("@/offline-sync", () => ({
  initializeOfflineSync: vi.fn(),
  refreshUnsavedChangesIndicator: vi.fn(),
}));

vi.mock("@/init-storage", () => ({
  initializeStorageData: vi.fn(),
}));

vi.mock("@/ping", () => ({
  sendPing: vi.fn(),
}));

const mockedInitializeDatabase = vi.mocked(initializeDatabase);
const mockedInitializeOfflineSync = vi.mocked(initializeOfflineSync);
const mockedInitializeStorageData = vi.mocked(initializeStorageData);
const mockedSendPing = vi.mocked(sendPing);

describe("application initialization", () => {
  beforeEach(() => {
    initializeState();
    localStorage.clear();

    mockedInitializeDatabase.mockReset();
    mockedInitializeOfflineSync.mockReset();
    mockedInitializeStorageData.mockReset();
    mockedSendPing.mockReset().mockResolvedValue(undefined);

    vi.stubGlobal(
      "fetch",
      vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => structuredClone(config),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => structuredClone(settings),
        }),
    );
  });

  it("initializes config and settings", async () => {
    await initializeApplication();

    expect(getState().config).toEqual(config);
    expect(getState().settings).toEqual(settings);
    expect(getState().manifest).toBeNull();
  });

  it("initializes the database", async () => {
    await initializeApplication();

    expect(mockedInitializeDatabase).toHaveBeenCalledOnce();
  });

  it("initializes offline sync after the database", async () => {
    await initializeApplication();

    expect(mockedInitializeOfflineSync).toHaveBeenCalledOnce();
    expect(mockedInitializeDatabase.mock.invocationCallOrder[0])
      .toBeLessThan(mockedInitializeOfflineSync.mock.invocationCallOrder[0]);
  });

  it("initializes storage data after offline sync", async () => {
    await initializeApplication();

    expect(mockedInitializeStorageData).toHaveBeenCalledOnce();
    expect(mockedInitializeOfflineSync.mock.invocationCallOrder[0])
      .toBeLessThan(mockedInitializeStorageData.mock.invocationCallOrder[0]);
  });

  it("propagates storage initialization errors", async () => {
    mockedInitializeStorageData.mockRejectedValue(new Error("boom"));

    await expect(initializeApplication()).rejects.toThrow("boom");
    expect(mockedSendPing).not.toHaveBeenCalled();
  });

  it("sends a ping after storage data is initialized", async () => {
    await initializeApplication();

    expect(mockedSendPing).toHaveBeenCalledOnce();
    expect(mockedInitializeStorageData.mock.invocationCallOrder[0])
      .toBeLessThan(mockedSendPing.mock.invocationCallOrder[0]);
  });

  it("ignores ping errors", async () => {
    mockedSendPing.mockRejectedValue(new Error("offline"));

    await expect(initializeApplication()).resolves.toBeUndefined();
  });

  it("does not wait for the ping", async () => {
    mockedSendPing.mockReturnValue(new Promise(() => {}));

    await expect(initializeApplication()).resolves.toBeUndefined();
  });
});