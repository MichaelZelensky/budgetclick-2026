import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { createMemoryHistory, createRouter } from "vue-router";
import Settings from "@/gui/views/Settings.vue";
import LiteToggle from "@/gui/ui/LiteToggle.vue";
import { refreshUnsavedChangesIndicator, saveUnsavedChanges } from "@/offline-sync";
import { saveSettings } from "@/settings";
import { currentTermsVersion } from "@/setup";
import { initializeState, getState } from "@/state/state";
import { initializeSettings, isManualSaveMode } from "@/state/settings";
import { SettingsSaveMode } from "@/types/Settings";

vi.mock("@/settings", () => ({
  loadSettings: vi.fn(),
  saveSettings: vi.fn(),
}));

vi.mock("@/offline-sync", () => ({
  refreshUnsavedChangesIndicator: vi.fn(),
  saveUnsavedChanges: vi.fn(),
}));

const createTestRouter = () => createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: "/", component: { template: "<div>Home</div>" } },
    { path: "/settings", component: Settings },
    { path: "/help", component: { template: "<div>Help</div>" } },
  ],
});

const mountSettings = async () => {
  const router = createTestRouter();

  await router.push("/settings");
  await router.isReady();

  return mount(Settings, {
    global: {
      plugins: [router],
      stubs: {
        LiteInputField: {
          props: ["modelValue", "disabled"],
          emits: ["update:modelValue"],
          template: `
            <input
              :value="modelValue"
              :disabled="disabled"
              @input="$emit('update:modelValue', $event.target.value)"
            />
          `,
        },
        LiteButton: {
          props: ["type"],
          emits: ["click"],
          template: "<button @click=\"$emit('click')\"><slot /></button>",
        },
        ButtonGroup: {
          template: "<div data-test=\"button-group\"><slot /></div>",
        },
        InlineAlert: {
          template: "<div data-test=\"error\"><slot /></div>",
        },
        Modal: {
          props: ["title", "primaryButtonLabel", "secondaryButtonLabel"],
          emits: ["ok", "cancel", "close"],
          template: `
            <div data-test="modal">
              <div data-test="modal-title">{{ title }}</div>
              <div data-test="modal-content"><slot /></div>
              <button data-test="modal-yes" @click="$emit('ok')">
                {{ primaryButtonLabel }}
              </button>
              <button data-test="modal-no" @click="$emit('cancel')">
                {{ secondaryButtonLabel }}
              </button>
            </div>
          `,
        },
      },
    },
  });
};

const clickSave = async (wrapper: ReturnType<typeof mount>) => {
  const saveButton = wrapper
    .findAll("button")
    .find((button) => button.text() === "Save");

  expect(saveButton).toBeDefined();
  await saveButton!.trigger("click");
};

const findSaveModeToggle = (wrapper: ReturnType<typeof mount>) => wrapper
  .findAllComponents(LiteToggle)
  .find(x => x.text() === "Save changes manually");

describe("settings", () => {
  beforeEach(() => {
    initializeState();

    const settings = {
      schemaVersion: 3,
      termsVersion: currentTermsVersion,
      termsAcceptedAt: "2026-08-23T00:00:00.000Z",
      storage: "test-storage",
      clientId: "client-123",
    };

    initializeSettings(settings);

    getState().referenceData.accounts = {
      accounts: [
        {
          id: "account-123",
          name: "Cash",
          description: "Cash account",
          currency: "USD",
          currentBalance: 1000,
          defaultCurrency: true,
          createdAt: "2026-08-23T00:00:00.000Z",
          updatedAt: "2026-08-23T00:00:00.000Z",
          isDeleted: false,
        },
      ],
    };

    vi.clearAllMocks();
  });

  it("saves settings", async () => {
    const wrapper = await mountSettings();

    const clientIdInput = wrapper.findAll("input")[1];
    await clientIdInput.setValue("client-456");
    await clickSave(wrapper);

    expect(wrapper.find("[data-test='modal']").exists()).toBe(true);

    await wrapper.find("[data-test='modal-yes']").trigger("click");

    expect(saveSettings).toHaveBeenCalledWith({
      schemaVersion: 3,
      termsVersion: currentTermsVersion,
      termsAcceptedAt: "2026-08-23T00:00:00.000Z",
      storage: "test-storage",
      clientId: "client-456",
    });
  });

  it("does not show client ID confirmation when unchanged", async () => {
    const wrapper = await mountSettings();

    await clickSave(wrapper);

    expect(wrapper.find("[data-test='modal']").exists()).toBe(false);
    expect(saveSettings).toHaveBeenCalledWith({
      schemaVersion: 3,
      termsVersion: currentTermsVersion,
      termsAcceptedAt: "2026-08-23T00:00:00.000Z",
      storage: "test-storage",
      clientId: "client-123",
    });
  });

  it("keeps storage unchanged", async () => {
    const wrapper = await mountSettings();

    const storageInput = wrapper.findAll("input")[0];

    expect((storageInput.element as HTMLInputElement).value).toBe("test-storage");
    expect((storageInput.element as HTMLInputElement).disabled).toBe(true);
  });

  it("treats a missing save mode as instant", () => {
    expect(isManualSaveMode()).toBe(false);
  });

  it("saves manual save mode", async () => {
    const wrapper = await mountSettings();

    findSaveModeToggle(wrapper)!.vm.$emit("update:modelValue", true);
    await clickSave(wrapper);

    expect(saveSettings).toHaveBeenCalledWith(expect.objectContaining({ saveMode: SettingsSaveMode.Manual }));
    expect(isManualSaveMode()).toBe(true);
    expect(refreshUnsavedChangesIndicator).toHaveBeenCalledOnce();
    expect(saveUnsavedChanges).not.toHaveBeenCalled();
  });

  it("saves unsaved changes when switching to instant mode", async () => {
    getState().settings!.saveMode = SettingsSaveMode.Manual;
    const wrapper = await mountSettings();

    findSaveModeToggle(wrapper)!.vm.$emit("update:modelValue", false);
    await clickSave(wrapper);

    expect(saveSettings).toHaveBeenCalledWith(expect.objectContaining({ saveMode: SettingsSaveMode.Instant }));
    expect(saveUnsavedChanges).toHaveBeenCalledOnce();
  });

  it("hides the save mode toggle in client-only mode", async () => {
    getState().settings!.clientOnly = true;
    const wrapper = await mountSettings();

    expect(findSaveModeToggle(wrapper)).toBeUndefined();
  });
});
