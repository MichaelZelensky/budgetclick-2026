import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import ClientId from "@/gui/views/setup/ClientId.vue";
import Storage from "@/gui/views/setup/Storage.vue";
import PassphraseCreate from "@/gui/views/setup/PassphraseCreate.vue";
import PassphraseUnlock from "@/gui/views/setup/PassphraseUnlock.vue";
import CreateAccount from "@/gui/views/setup/CreateAccount.vue";
import Complete from "@/gui/views/setup/Complete.vue";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  initializeEncryptionKey: vi.fn(),
  initializeManifest: vi.fn(),
  getManifest: vi.fn(),
  getRawManifest: vi.fn(),
  loadSalt: vi.fn(),
  migrateStorage: vi.fn(),
  importRemoteData: vi.fn(),
  saveInitialStorageObjects: vi.fn(),
  ensureBalanceData: vi.fn(),
  updateSettings: vi.fn(),
  saveSettings: vi.fn(),
}));

const setupState = {
  storageMode: null,
  remoteSalt: null,
  remoteManifest: null,
  recoveryPassphrase: null,
  recoverySalt: null,
};

const state = {
  manifest: null,
  referenceData: {
    accounts: {
      accounts: [],
    },
  },
};

vi.mock("vue-router", () => ({
  useRouter: () => ({
    push: mocks.push,
  }),
}));

vi.mock("@/state/settings", () => ({
  getSettings: () => ({
    schemaVersion: 2,
    clientId: "client-123",
    storage: "test-storage",
    defaultCurrency: "-",
  }),
  updateSettings: mocks.updateSettings,
}));

vi.mock("@/settings", () => ({
  saveSettings: mocks.saveSettings,
}));

vi.mock("@/state/error", () => ({
  showError: vi.fn(),
}));

vi.mock("@/encryption/salt", () => ({
  generateSalt: vi.fn(() => new Uint8Array([1, 2, 3])),
  encodeBytes: vi.fn(() => "AQID"),
  saveSalt: vi.fn(),
  loadSalt: mocks.loadSalt,
}));

vi.mock("@/encryption/key", () => ({
  initializeEncryptionKey: mocks.initializeEncryptionKey,
}));

vi.mock("@/manifest", () => ({
  initializeNewManifest: vi.fn(),
  initializeManifest: mocks.initializeManifest,
  getManifest: mocks.getManifest,
  getRawManifest: mocks.getRawManifest,
}));

vi.mock("@/migrations/migrate", () => ({
  migrateStorage: mocks.migrateStorage,
}));

vi.mock("@/repository/data", () => ({
  initializeData: vi.fn(),
}));

vi.mock("@/balance", () => ({
  ensureBalanceData: mocks.ensureBalanceData,
}));

vi.mock("@/state/setup", () => ({
  getSetupState: () => setupState,
}));

vi.mock("@/state/loading", () => ({
  setLoadingOn: vi.fn(() => "loading"),
  setLoadingOff: vi.fn(),
}));

vi.mock("@/setup", () => ({
  saveInitialStorageObjects: mocks.saveInitialStorageObjects,
}));

vi.mock("@/state/state", () => ({
  getState: () => state,
}));

vi.mock("@/sync", () => ({
  importRemoteData: mocks.importRemoteData,
}));

vi.mock("@/data-flow", () => ({
  saveReferenceData: vi.fn(),
}));

vi.mock("@/utils/entity", () => ({
  generateEntityId: vi.fn(() => "a-test"),
}));

vi.mock("@/client-id", () => ({
  generateClientId: vi.fn(() => "generated-client-id"),
}));

const findInput = (
  wrapper: ReturnType<typeof mount>,
  index = 0,
) => wrapper.findAll("input")[index];

describe("setup UI", () => {
  beforeEach(() => {
    mocks.push.mockReset();
    mocks.initializeEncryptionKey.mockReset();
    mocks.initializeManifest.mockReset();
    mocks.getManifest.mockReset();
    mocks.getRawManifest.mockReset();
    mocks.loadSalt.mockReset();
    mocks.migrateStorage.mockReset();
    mocks.importRemoteData.mockReset();
    mocks.saveInitialStorageObjects.mockReset();
    mocks.ensureBalanceData.mockReset();
    mocks.updateSettings.mockReset();
    mocks.saveSettings.mockReset();

    setupState.storageMode = null;
    setupState.remoteSalt = null;
    setupState.remoteManifest = null;
    setupState.recoveryPassphrase = null;
    setupState.recoverySalt = null;

    state.manifest = null;
    state.referenceData.accounts.accounts = [
      {
        id: "a-1",
        name: "Cash",
        description: "",
        currency: "USD",
        currentBalance: 100,
        createdAt: "2026-09-01T00:00:00.000Z",
        updatedAt: "2026-09-01T00:00:00.000Z",
        isDeleted: false,
      },
    ];
  });

  describe("ClientId", () => {
    it("continues to storage without entering a client ID", async () => {
      const wrapper = mount(ClientId);

      await wrapper.find("button").trigger("click");

      expect(mocks.push).toHaveBeenCalledWith("/setup/storage");
    });

    it("continues to storage with a valid client ID", async () => {
      const wrapper = mount(ClientId);

      await findInput(wrapper).setValue("client-123");
      await wrapper.find("button").trigger("click");

      expect(mocks.push).toHaveBeenCalledWith("/setup/storage");
    });
  });

  describe("Storage", () => {
    it("continues to passphrase unlock", async () => {
      mocks.loadSalt.mockResolvedValue(new Uint8Array([1, 2, 3]));
      mocks.getRawManifest.mockResolvedValue(new ArrayBuffer(8));

      const wrapper = mount(Storage);

      await wrapper.find("button").trigger("click");
      await flushPromises();

      expect(mocks.loadSalt).toHaveBeenCalledOnce();
      expect(mocks.getRawManifest).toHaveBeenCalledOnce();
      expect(setupState.storageMode).toBe("existing");
      expect(mocks.push).toHaveBeenCalledWith("/setup/passphrase-unlock");
    });
  });

  describe("PassphraseCreate", () => {
    it("requires passphrase", async () => {
      const { showError } = await import("@/state/error");

      const wrapper = mount(PassphraseCreate);

      await wrapper.find("button").trigger("click");

      expect(showError).toHaveBeenCalledWith("Passphrase is required");
    });

    it("requires matching confirmation", async () => {
      const { showError } = await import("@/state/error");

      const wrapper = mount(PassphraseCreate);

      await findInput(wrapper, 0).setValue("secret");
      await findInput(wrapper, 1).setValue("different");

      await wrapper.find("button").trigger("click");

      expect(showError).toHaveBeenCalledWith("Passphrases do not match");
    });

    it("opens warning modal for a valid passphrase", async () => {
      const wrapper = mount(PassphraseCreate);

      await findInput(wrapper, 0).setValue("secret");
      await findInput(wrapper, 1).setValue("secret");

      await wrapper.find("button").trigger("click");

      expect(wrapper.text()).toContain("Remember your passphrase");
      expect(wrapper.text()).toContain("This is the point of no return");
      expect(wrapper.text()).toContain("Print recovery sheet");
    });

    it("prints the recovery sheet", async () => {
      const print = vi
        .spyOn(window, "print")
        .mockImplementation(() => undefined);

      const wrapper = mount(PassphraseCreate);

      await findInput(wrapper, 0).setValue("secret");
      await findInput(wrapper, 1).setValue("secret");
      await wrapper.find("button").trigger("click");

      const printButton = wrapper
        .findAll("a")
        .find(link => link.text() === "Print recovery sheet");

      expect(printButton).toBeDefined();

      await printButton!.trigger("click");

      expect(print).toHaveBeenCalledOnce();

      print.mockRestore();
    });

    it("initializes statistics and balances before saving initial storage objects", async () => {
      mocks.ensureBalanceData.mockResolvedValue(undefined);
      mocks.saveInitialStorageObjects.mockResolvedValue(undefined);

      const wrapper = mount(PassphraseCreate);

      await findInput(wrapper, 0).setValue("secret");
      await findInput(wrapper, 1).setValue("secret");
      await wrapper.find("button").trigger("click");

      const okButton = wrapper
        .findAll("button")
        .find(button => button.text() === "OK");

      await okButton!.trigger("click");
      await flushPromises();

      expect(mocks.ensureBalanceData).toHaveBeenCalledOnce();
      expect(mocks.saveInitialStorageObjects).toHaveBeenCalledOnce();
      expect(mocks.ensureBalanceData.mock.invocationCallOrder[0])
        .toBeLessThan(mocks.saveInitialStorageObjects.mock.invocationCallOrder[0]);
      expect(mocks.push).toHaveBeenCalledWith("/setup/account");
    });
  });

  describe("PassphraseUnlock", () => {
    it("requires passphrase", async () => {
      const wrapper = mount(PassphraseUnlock);

      await wrapper.find("button").trigger("click");

      expect(wrapper.text()).toContain("Passphrase is required");
    });

    it("requires checked storage data", async () => {
      const wrapper = mount(PassphraseUnlock);

      await findInput(wrapper).setValue("secret");
      await wrapper.find("button").trigger("click");

      expect(wrapper.text()).toContain("Storage has not been checked");
      expect(mocks.initializeEncryptionKey).not.toHaveBeenCalled();
      expect(mocks.migrateStorage).not.toHaveBeenCalled();
      expect(mocks.initializeManifest).not.toHaveBeenCalled();
      expect(mocks.importRemoteData).not.toHaveBeenCalled();
      expect(mocks.push).not.toHaveBeenCalled();
    });

    it("imports remote data, initializes default currency, and completes setup", async () => {
      const remoteSalt = new Uint8Array([1, 2, 3]);
      const remoteManifest = new ArrayBuffer(8);
      const manifest = {
        schemaVersion: 1,
        version: 1,
        createdAt: "2026-09-01T00:00:00.000Z",
        updatedAt: "2026-09-01T00:00:00.000Z",
        updatedBy: "client-123",
        references: {
          accounts: {
            objectKey: "accounts",
            version: 1,
          },
          categories: {
            objectKey: "categories",
            version: 1,
          },
          contractors: {
            objectKey: "contractors",
            version: 1,
          },
        },
        chunks: {},
        attachments: {
          root: "attachments",
        },
        migration: {
          version: 1,
          state: "idle",
        },
      };

      setupState.remoteSalt = remoteSalt;
      setupState.remoteManifest = remoteManifest;

      mocks.initializeEncryptionKey.mockResolvedValue(undefined);
      mocks.migrateStorage.mockResolvedValue(undefined);
      mocks.initializeManifest.mockImplementation(async () => {
        state.manifest = manifest;
        return true;
      });
      mocks.getManifest.mockReturnValue(manifest);
      mocks.importRemoteData.mockResolvedValue(undefined);

      const wrapper = mount(PassphraseUnlock);

      await findInput(wrapper).setValue("secret");
      await wrapper.find("button").trigger("click");
      await flushPromises();

      expect(mocks.initializeEncryptionKey).toHaveBeenCalledWith(
        "secret",
        remoteSalt,
      );
      expect(mocks.migrateStorage).toHaveBeenCalledOnce();
      expect(mocks.initializeManifest).toHaveBeenCalledOnce();
      expect(mocks.getManifest).toHaveBeenCalledOnce();
      expect(mocks.importRemoteData).toHaveBeenCalledWith(manifest);
      expect(state.manifest).toStrictEqual(manifest);
      expect(mocks.updateSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          defaultCurrency: "USD",
        }),
      );
      expect(mocks.saveSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          defaultCurrency: "USD",
        }),
      );
      expect(mocks.push).toHaveBeenCalledWith("/setup/complete");

      expect(mocks.initializeEncryptionKey.mock.invocationCallOrder[0])
        .toBeLessThan(mocks.migrateStorage.mock.invocationCallOrder[0]);

      expect(mocks.migrateStorage.mock.invocationCallOrder[0])
        .toBeLessThan(mocks.initializeManifest.mock.invocationCallOrder[0]);
    });
  });

  describe("CreateAccount", () => {
    it("creates an account and continues to setup completion", async () => {
      const wrapper = mount(CreateAccount);

      await findInput(wrapper, 0).setValue("Cash");
      await findInput(wrapper, 1).setValue("Cash account");
      await findInput(wrapper, 2).setValue("USD");
      await findInput(wrapper, 3).setValue("100");

      await wrapper.find("button").trigger("click");

      expect(mocks.push).toHaveBeenCalledWith("/setup/complete");
    });
  });

  describe("Complete", () => {
    it("provides dashboard, help, and print actions", async () => {
      const print = vi
        .spyOn(window, "print")
        .mockImplementation(() => undefined);

      const wrapper = mount(Complete);

      const buttons = wrapper.findAll("button");
      const links = wrapper.findAll("a");

      expect(wrapper.text()).toContain("Setup complete");
      expect(wrapper.text()).toContain("Dashboard");
      expect(wrapper.text()).toContain("Help");
      expect(wrapper.text()).toContain("Print recovery sheet");

      await buttons[0].trigger("click");
      expect(mocks.push).toHaveBeenCalledWith("/");

      await links
        .find(link => link.text() === "Help")!
        .trigger("click");
      expect(mocks.push).toHaveBeenCalledWith("/help");

      await links
        .find(link => link.text() === "Print recovery sheet")!
        .trigger("click");
      expect(print).toHaveBeenCalledOnce();

      print.mockRestore();
    });
  });
});