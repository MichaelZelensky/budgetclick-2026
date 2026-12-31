import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { initializeOfflineSync, refreshUnsavedChangesIndicator, saveUnsavedChanges } from "@/offline-sync";
import { dbGetAccounts } from "@/repository/account";
import { dbGetOfflineSync } from "@/repository/offline-sync";
import { showError } from "@/state/error";
import { closeNotification, getNotifications } from "@/state/notification";
import { getState, initializeState } from "@/state/state";

vi.mock("@/repository/offline-sync", () => ({ dbGetOfflineSync: vi.fn(), dbSaveOfflineSync: vi.fn() }));
vi.mock("@/repository/transaction", () => ({ dbGetChunks: vi.fn() }));
vi.mock("@/repository/attachment", () => ({ dbGetAttachment: vi.fn() }));
vi.mock("@/repository/statistics", () => ({ dbGetStatistics: vi.fn() }));
vi.mock("@/repository/balance", () => ({ dbGetBalances: vi.fn() }));
vi.mock("@/repository/account", () => ({ dbGetAccounts: vi.fn() }));
vi.mock("@/repository/category", () => ({ dbGetCategories: vi.fn() }));
vi.mock("@/repository/contractor", () => ({ dbGetContractors: vi.fn() }));
vi.mock("@/repository/rates", () => ({ dbGetRates: vi.fn() }));
vi.mock("@/repository/recurrence", () => ({ dbGetRecurrences: vi.fn() }));
vi.mock("@/storage", () => ({ headRawFile: vi.fn(), putFile: vi.fn() }));
vi.mock("@/manifest", () => ({ manifestKey: "manifest" }));
vi.mock("@/logger", () => ({ logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock("@/state/error", () => ({ showError: vi.fn() }));
vi.mock("@/state/settings", () => ({ getSettings: vi.fn(() => ({})), isManualSaveMode: vi.fn(() => true) }));

const createOfflineSync = (accounts: boolean) => ({
  manifest: null,
  objects: { chunks: {}, attachments: {}, statistics: false, balances: false, accounts, categories: false, contractors: false, rates: false, recurrences: false },
});

const getMessages = () => getNotifications().map(x => x.message);

const setOnline = async (isOnline: boolean) => {
  getState().isOnline = isOnline;
  await vi.advanceTimersByTimeAsync(0);
};

describe("unsaved changes notifications", () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    initializeState();
    initializeOfflineSync();
    vi.mocked(dbGetOfflineSync).mockResolvedValue(createOfflineSync(false));
    await refreshUnsavedChangesIndicator();
    [...getNotifications()].forEach(x => closeNotification(x.id));
    vi.mocked(dbGetOfflineSync).mockResolvedValue(createOfflineSync(true));
    await refreshUnsavedChangesIndicator();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows only the offline notification while offline", async () => {
    await setOnline(false);
    await vi.advanceTimersByTimeAsync(600_000);

    expect(getMessages()).toEqual(["Will be saved when back online"]);
    expect(getState().isSaveReminderShown).toBe(false);
  });

  it("restores the countdown when back online", async () => {
    await setOnline(false);
    await setOnline(true);

    expect(getMessages()).toEqual(["Back online", "Changes are not saved to the storage yet"]);
    await vi.advanceTimersByTimeAsync(5000);
    expect(getMessages()).toEqual(["Changes are not saved to the storage yet"]);
  });

  it("counts down from 5 minutes", () => {
    const { cooldown } = getNotifications()[0];

    expect(cooldown!.label(cooldown!.duration)).toBe("Will save in 5 mins");
    expect(cooldown!.label(75_000)).toBe("Will save in 1 min");
  });

  it("shows no unsaved notification while saving", async () => {
    let finishLoading = () => {};
    vi.mocked(dbGetAccounts).mockReturnValue(new Promise<never>((_, reject) => {
      finishLoading = () => reject(new Error("Failed to load accounts"));
    }));
    vi.mocked(dbGetOfflineSync).mockResolvedValue({
      ...createOfflineSync(true),
      manifest: { references: { accounts: {}, categories: {}, contractors: {}, rates: {}, recurrences: {} } } as never,
    });
    const saving = saveUnsavedChanges();
    await vi.advanceTimersByTimeAsync(0);
    await refreshUnsavedChangesIndicator();

    expect(getMessages()).toEqual([]);
    finishLoading();
    await saving;
  });

  it("does not attempt to save while offline", async () => {
    await setOnline(false);
    await saveUnsavedChanges();

    expect(showError).not.toHaveBeenCalled();
    expect(getMessages()).toEqual(["Will be saved when back online"]);
  });
});