import { beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick } from "vue";
import { useMonthWindow } from "@/gui/composables/useMonthWindow";
import { loadMoreTransactionChunks } from "@/load";
import { getState } from "@/state/state";

vi.mock("@/load", () => ({ loadMoreTransactionChunks: vi.fn() }));
vi.mock("@/manifest", () => ({
  getManifest: () => ({
    chunks: {
      "2026-07": { objectKey: "a", version: 1 },
      "2026-08": { objectKey: "b", version: 1 },
      "2026-09": { objectKey: "c", version: 1 },
    },
  }),
}));
vi.mock("@/state/state", async () => {
  const { reactive } = await import("vue");
  const state = reactive({ manifest: {}, chunks: {}, isOnline: false, sync: { syncVersion: 0 } });
  return { getState: () => state };
});

const load = vi.mocked(loadMoreTransactionChunks);
const createWindow = () => effectScope().run(useMonthWindow)!;

describe("useMonthWindow offline", () => {
  beforeEach(() => {
    getState().isOnline = false;
    load.mockReset();
    load.mockRejectedValue(new Error("offline"));
  });

  it("does not retry months that failed to load", async () => {
    const monthWindow = createWindow();

    await monthWindow.jumpToMonth("2026-08");
    await monthWindow.showRecords("2026-08-01", "2026-08-31");
    await monthWindow.showRecords("2026-08-01", "2026-08-31");

    expect(load).toHaveBeenCalledOnce();
    expect(monthWindow.isUnavailableEarlier.value).toBe(true);
    expect(monthWindow.isUnavailableLater.value).toBe(true);
  });

  it("retries when back online", async () => {
    const monthWindow = createWindow();
    await monthWindow.jumpToMonth("2026-08");
    load.mockResolvedValue([]);

    getState().isOnline = true;
    await nextTick();
    await monthWindow.ensureLoaded();

    expect(load.mock.calls.length).toBeGreaterThan(1);
    expect(monthWindow.isUnavailableLater.value).toBe(false);
  });

  it("reports other errors once", async () => {
    getState().isOnline = true;
    const monthWindow = createWindow();

    await expect(monthWindow.jumpToMonth("2026-08")).rejects.toThrow("offline");
    await monthWindow.showRecords("2026-08-01", "2026-08-31");

    expect(load).toHaveBeenCalledOnce();
  });
});