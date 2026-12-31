import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import UnsavedChangesOverlay from "@/gui/ui/overlays/UnsavedChangesOverlay.vue";
import { postponeSave, saveUnsavedChanges } from "@/offline-sync";
import { getState, initializeState } from "@/state/state";

vi.mock("@/offline-sync", () => ({
  postponeSave: vi.fn(),
  reminderCooldownMs: 15_000,
  saveUnsavedChanges: vi.fn(),
}));

const mountOverlay = () => mount(UnsavedChangesOverlay, {
  global: {
    stubs: {
      Modal: {
        emits: ["ok", "cancel", "close"],
        template: "<div data-test=\"modal\"><slot /><button data-test=\"save\" @click=\"$emit('ok')\" /><button data-test=\"later\" @click=\"$emit('cancel')\" /></div>",
      },
    },
  },
});

describe("unsaved changes overlay", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    initializeState();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is hidden by default", () => {
    expect(mountOverlay().find("[data-test='modal']").exists()).toBe(false);
  });

  it("saves on confirmation", async () => {
    getState().isSaveReminderShown = true;

    await mountOverlay().find("[data-test='save']").trigger("click");
    expect(saveUnsavedChanges).toHaveBeenCalledOnce();
  });

  it("postpones on later", async () => {
    getState().isSaveReminderShown = true;

    await mountOverlay().find("[data-test='later']").trigger("click");
    expect(postponeSave).toHaveBeenCalledOnce();
    expect(saveUnsavedChanges).not.toHaveBeenCalled();
  });

  it("saves automatically after the cooldown", () => {
    getState().isSaveReminderShown = true;
    mountOverlay();

    vi.advanceTimersByTime(15_000);
    expect(saveUnsavedChanges).toHaveBeenCalledOnce();
  });
});
