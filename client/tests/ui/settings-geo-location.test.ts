import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { defineComponent, h } from "vue";
import Settings from "@/gui/views/Settings.vue";
import { saveSettings } from "@/settings";
import { initializeState } from "@/state/state";

const mocks = vi.hoisted(() => ({
  getSettings: vi.fn(),
  updateSettings: vi.fn(),
}));

vi.mock("vue-router", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/settings", () => ({ saveSettings: vi.fn() }));
vi.mock("@/state/settings", () => ({ getSettings: mocks.getSettings, isManualSaveMode: vi.fn(() => false), updateSettings: mocks.updateSettings }));
vi.mock("@/offline-sync", () => ({ refreshUnsavedChangesIndicator: vi.fn(), saveUnsavedChanges: vi.fn() }));
vi.mock("@/validators/default/Settings.js", () => ({ default: vi.fn(() => true) }));
vi.mock("@/repository/data", () => ({ deleteDatabase: vi.fn() }));
vi.mock("@/manifest", () => ({ getManifest: vi.fn(), manifestKey: "manifest", removeCachedManifest: vi.fn() }));
vi.mock("@/storage", () => ({ putFile: vi.fn() }));
vi.mock("@/export", () => ({ exportData: vi.fn() }));
vi.mock("@/import", () => ({ importData: vi.fn() }));
vi.mock("@/migrations/migrate", () => ({ storageVersion: 10 }));
vi.mock("@/client-id", () => ({ generateClientId: vi.fn() }));
vi.mock("@/error", () => ({ validationError: vi.fn() }));
vi.mock("@/utils/account", () => ({ getDefaultCurrency: vi.fn() }));

const LiteToggleStub = defineComponent({
  name: "LiteToggle",
  props: { modelValue: { type: Boolean, default: false } },
  emits: ["update:modelValue"],
  setup: (props, { emit }) => () => h("input", {
    type: "checkbox",
    checked: props.modelValue,
    onChange: (event: Event) => emit("update:modelValue", (event.target as HTMLInputElement).checked),
  }),
});

const LiteButtonStub = defineComponent({
  name: "LiteButton",
  emits: ["click"],
  setup: (_, { emit, slots }) => () => h("button", { onClick: () => emit("click") }, slots.default?.()),
});

const settings = {
  schemaVersion: 3,
  storage: "local",
  clientId: "client-123",
  termsVersion: "1",
  termsAcceptedAt: "2026-08-01T00:00:00.000Z",
};

const mountSettings = () => mount(Settings, {
  global: {
    stubs: {
      LiteToggle: LiteToggleStub,
      LiteButton: LiteButtonStub,
      LiteInputField: true,
      InlineAlert: true,
      ButtonGroup: { template: "<div><slot /></div>" },
      Modal: true,
      RouterLink: true,
    },
  },
});

const saveToggle = async (wrapper: ReturnType<typeof mountSettings>, value: boolean) => {
  await wrapper.find('input[type="checkbox"]').setValue(value);
  await wrapper.findAll("button").find(x => x.text() === "Save")!.trigger("click");
};

describe("Settings location capture", () => {
  beforeEach(() => {
    initializeState();
    vi.clearAllMocks();
    mocks.getSettings.mockReturnValue(settings);
  });

  it("is off by default", () => {
    const wrapper = mountSettings();

    expect((wrapper.find('input[type="checkbox"]').element as HTMLInputElement).checked).toBe(false);
  });

  it("saves the setting when enabled", async () => {
    await saveToggle(mountSettings(), true);

    expect(saveSettings).toHaveBeenCalledWith(expect.objectContaining({ captureGeoLocation: true }));
    expect(mocks.updateSettings).toHaveBeenCalledWith(expect.objectContaining({ captureGeoLocation: true }));
  });

  it("unsets the setting when disabled", async () => {
    mocks.getSettings.mockReturnValue({ ...settings, captureGeoLocation: true });

    await saveToggle(mountSettings(), false);

    expect(vi.mocked(saveSettings).mock.calls[0][0].captureGeoLocation).toBeUndefined();
  });
});
