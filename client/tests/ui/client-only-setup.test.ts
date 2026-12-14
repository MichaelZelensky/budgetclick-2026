import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { getState, initializeState } from "@/state/state";
import { getSetupState, resetSetupState } from "@/state/setup";
import { loadSalt } from "@/encryption/salt";
import { getRawManifest } from "@/manifest";
import BeforeYouStart from "@/gui/views/setup/BeforeYouStart.vue";
import SetupProgress from "@/gui/SetupProgress.vue";

const { push, saveSettings } = vi.hoisted(() => ({ push: vi.fn(), saveSettings: vi.fn() }));

vi.mock("vue-router", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/settings", () => ({ saveSettings }));
vi.mock("@/setup", () => ({ currentTermsVersion: "1" }));
vi.mock("@/client-id", () => ({ generateClientId: () => "generated-id" }));
vi.mock("@/utils/link", () => ({ siteLink: () => "https://example.com" }));
vi.mock("@/encryption/salt", () => ({ loadSalt: vi.fn() }));
vi.mock("@/manifest", () => ({ getRawManifest: vi.fn() }));

const useSettings = (values: object = {}) => {
  getState().settings = { schemaVersion: 2, clientId: "-", storage: "-", ...values } as never;
};

const start = async (mode: "local" | "bucket") => {
  const wrapper = mount(BeforeYouStart);
  await wrapper.get(`input[value="${mode}"]`).setValue();
  for (const checkbox of wrapper.findAll('input[type="checkbox"]')) {
    await checkbox.setValue(true);
  }
  await wrapper.get("button").trigger("click");
  await flushPromises();
};

describe("client-only setup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    initializeState();
    resetSetupState();
    useSettings();
    vi.mocked(loadSalt).mockResolvedValue(null);
    vi.mocked(getRawManifest).mockResolvedValue(null);
  });

  it("skips client ID and storage steps", async () => {
    await start("local");

    expect(saveSettings).toHaveBeenCalledWith(
      expect.objectContaining({ clientOnly: true, storage: "local", clientId: "generated-id" }),
    );
    expect(getSetupState().storageMode).toBe("new");
    expect(push).toHaveBeenCalledWith("/setup/passphrase-create");
  });

  it("unlocks existing local data", async () => {
    vi.mocked(loadSalt).mockResolvedValue(new Uint8Array(16));
    vi.mocked(getRawManifest).mockResolvedValue(new ArrayBuffer(1));

    await start("local");

    expect(push).toHaveBeenCalledWith("/setup/passphrase-unlock");
  });

  it("resets local values when switching to a bucket", async () => {
    useSettings({ clientOnly: true, storage: "local", clientId: "generated-id" });

    await start("bucket");

    expect(saveSettings).toHaveBeenCalledWith(
      expect.objectContaining({ clientOnly: false, storage: "-", clientId: "-" }),
    );
    expect(push).toHaveBeenCalledWith("/setup/client-id");
  });

  it.each([
    [true, 2],
    [false, 4],
  ])("lists the steps for clientOnly=%s", (clientOnly, count) => {
    useSettings({ clientOnly });

    const wrapper = mount(SetupProgress, { props: { step: 0 } });

    expect(wrapper.findAll("li")).toHaveLength(count);
  });
});
