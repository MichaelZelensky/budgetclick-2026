
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import CreateRecord from "@/gui/views/dashboard/record/CreateRecord.vue";
import EditRecord from "@/gui/views/dashboard/record/EditRecord.vue";
import { saveAttachment, saveChunkData } from "@/data-flow";
import { dbGetAttachment } from "@/repository/attachment";
import { getGeoLocation } from "@/utils/geo-location";
import { getState, initializeState } from "@/state/state";
import type { Transaction } from "@/types/data/Transaction";
import { nextTick } from "vue";

vi.mock("@/data-flow", () => ({
  deleteAttachment: vi.fn(),
  getAttachment: vi.fn(),
  saveAttachment: vi.fn(),
  saveChunkData: vi.fn(),
  saveReferenceData: vi.fn(),
}));

vi.mock("@/repository/attachment", () => ({
  dbGetAttachment: vi.fn(),
}));

vi.mock("@/balance", () => ({
  updateBalance: vi.fn(),
}));

vi.mock("@/utils/geo-location", () => ({
  getGeoLocation: vi.fn(),
}));

const createInputStub = () => ({
  props: ["modelValue", "type"],
  emits: ["update:modelValue"],
  template: `
    <input
      :value="modelValue"
      @input="$emit(
        'update:modelValue',
        type === 'number' ? $event.target.value : $event.target.value
      )"
    />
  `,
});

const createToggleStub = () => ({
  props: ["modelValue", "disabled"],
  emits: ["update:modelValue"],
  template: `
    <label>
      <span><slot /></span>
      <input
        type="checkbox"
        :checked="modelValue"
        :disabled="disabled"
        @change="$emit('update:modelValue', $event.target.checked)"
      />
    </label>
  `,
});

const createGlobalStubs = () => ({
  LiteInputField: createInputStub(),
  LiteSelect: {
    props: ["modelValue", "options", "title"],
    emits: ["update:modelValue"],
    template: "<div />",
  },
  LiteToggle: createToggleStub(),
  LiteTextarea: {
    props: ["modelValue"],
    emits: ["update:modelValue"],
    template: "<textarea :value=\"modelValue\" @input=\"$emit('update:modelValue', $event.target.value)\" />",
  },
  LiteButton: {
    emits: ["click"],
    template: `
      <button @click="$emit('click')">
        <slot />
      </button>
    `,
  },
  RecordTabs: {
    props: ["modelValue"],
    emits: ["update:modelValue"],
    template: "<div />",
  },
  Modal: {
    props: ["title", "secondaryButtonLabel"],
    emits: ["close", "ok", "cancel"],
    template: `
      <div role="dialog">
        <h2>{{ title }}</h2>
        <slot />
        <button @click="$emit('ok')">OK</button>
        <button v-if="secondaryButtonLabel" @click="$emit('cancel')">Cancel</button>
      </div>
    `,
  },
  ButtonGroup: {
    template: "<div><slot /></div>",
  },
  DashboardWidget: {
    template: "<div><slot /></div>",
  },
});

const mountCreateRecord = () => mount(CreateRecord, {
  global: {
    stubs: createGlobalStubs(),
  },
});

const mountEditRecord = (transaction: Transaction) => mount(EditRecord, {
  props: {
    transaction,
  },
  global: {
    stubs: createGlobalStubs(),
  },
});

const findToggle = (
  wrapper: ReturnType<typeof mountCreateRecord>,
  label: string,
) =>
  wrapper
    .findAll("label")
    .find(toggle => toggle.text() === label)
    ?.find("input");

const findSaveButton = (
  wrapper: ReturnType<typeof mountCreateRecord>,
) =>
  wrapper
    .findAll("button")
    .find(button => button.text() === "Save");

const account = {
  id: "account-1",
  name: "Cash",
  description: "Cash account",
  currency: "USD",
  currentBalance: 1000,
  createdAt: "2026-08-23T00:00:00.000Z",
  updatedAt: "2026-08-23T00:00:00.000Z",
  isDeleted: false,
};

describe("transactions CRUD", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.stubGlobal("URL", {
      createObjectURL: vi.fn(() => "blob:test"),
      revokeObjectURL: vi.fn(),
    });

    vi.stubGlobal("File", class extends Blob {
      name: string;

      constructor(
        bits: BlobPart[],
        name: string,
        options?: FilePropertyBag,
      ) {
        super(bits, options);
        this.name = name;
      }

      arrayBuffer = async (): Promise<ArrayBuffer> => new ArrayBuffer(0);
    });

    initializeState();

    getState().settings = {
      schemaVersion: 1,
      storage: "-",
      clientId: "client-123",
    };

    getState().referenceData.accounts = {
      metadata: {
        schemaVersion: 1,
        version: 1,
        createdAt: "2026-08-23T00:00:00.000Z",
        updatedAt: "2026-08-23T00:00:00.000Z",
        updatedBy: "client-123",
      },
      accounts: [account],
    };

    vi.clearAllMocks();
  });

  it("creates a new chunk when saving the first transaction for a month", async () => {
    const wrapper = mountCreateRecord();
    const inputs = wrapper.findAll("input");

    await inputs[0].setValue("42.5");
    await inputs[1].setValue("Groceries");
    await inputs[2].setValue("2026-08-25T10:30");

    await findSaveButton(wrapper)?.trigger("click");
    await flushPromises();

    expect(saveChunkData).toHaveBeenCalledOnce();

    const call = vi.mocked(saveChunkData).mock.calls[0][0];

    expect(call.key).toBe("2026-08");
    expect(call.data.metadata.version).toBe(0);
    expect(call.data.metadata.updatedBy).toBe("client-123");
    expect(call.data.transactions).toHaveLength(1);

    const transaction = call.data.transactions[0];

    expect(transaction).toMatchObject({
      direction: "out",
      amount: 42.5,
      accountId: account.id,
      description: "Groceries",
      attachments: [],
      isActual: true,
      isDeleted: false,
    });

    expect(transaction.id).toEqual(expect.any(String));
    expect(transaction.createdAt).toEqual(expect.any(String));
    expect(transaction.updatedAt).toBe(transaction.createdAt);
    expect(transaction.datetime).toBe(
      new Date("2026-08-25T10:30").toISOString(),
    );
  });

  it("creates a transaction with the selected actual and income values", async () => {
    const wrapper = mountCreateRecord();
    const inputs = wrapper.findAll("input");

    await inputs[0].setValue("2500");
    await inputs[1].setValue("Salary");
    await inputs[2].setValue("2026-08-25T10:30");

    const actualToggle = findToggle(wrapper, "Actual");

    expect(actualToggle).toBeDefined();
    expect((actualToggle?.element as HTMLInputElement).checked).toBe(true);

    await actualToggle?.setValue(false);

    const incomeToggle = findToggle(wrapper, "Income");

    expect(incomeToggle).toBeDefined();
    expect((incomeToggle?.element as HTMLInputElement).checked).toBe(false);

    await incomeToggle?.setValue(true);

    await findSaveButton(wrapper)?.trigger("click");
    await flushPromises();

    const call = vi.mocked(saveChunkData).mock.calls[0][0];
    const transaction = call.data.transactions[0];

    expect(transaction).toMatchObject({
      direction: "in",
      amount: 2500,
      accountId: account.id,
      description: "Salary",
      isActual: false,
    });
  });

  it("appends to an existing chunk for the same month", async () => {
    const existingTransaction = {
      id: "transaction-1",
      createdAt: "2026-08-01T00:00:00.000Z",
      updatedAt: "2026-08-01T00:00:00.000Z",
      isDeleted: false,
      direction: "in" as const,
      amount: 100,
      accountId: account.id,
      description: "Salary",
      datetime: "2026-08-01T00:00:00.000Z",
      attachments: [],
      isActual: true,
    };

    getState().chunks["2026-08"] = {
      metadata: {
        schemaVersion: 1,
        version: 3,
        createdAt: "2026-08-01T00:00:00.000Z",
        updatedAt: "2026-08-01T00:00:00.000Z",
        updatedBy: "client-123",
      },
      transactions: [existingTransaction],
    };

    const wrapper = mountCreateRecord();
    const inputs = wrapper.findAll("input");

    await inputs[0].setValue("5");
    await inputs[1].setValue("Coffee");
    await inputs[2].setValue("2026-08-25T09:00");

    await findSaveButton(wrapper)?.trigger("click");
    await flushPromises();

    const call = vi.mocked(saveChunkData).mock.calls[0][0];

    expect(call.key).toBe("2026-08");
    expect(call.data.metadata.version).toBe(3);
    expect(call.data.transactions).toHaveLength(2);
    expect(call.data.transactions[0]).toEqual(existingTransaction);
    expect(call.data.transactions[1]).toMatchObject({
      description: "Coffee",
      amount: 5,
      accountId: account.id,
    });
  });

  it("stores the captured location when enabled", async () => {
    const location = { lat: 43.238949, lng: 76.889709 };
    getState().settings!.captureGeoLocation = true;
    vi.mocked(getGeoLocation).mockResolvedValue(location);

    const wrapper = mountCreateRecord();
    const inputs = wrapper.findAll("input");

    await inputs[0].setValue("5");
    await inputs[1].setValue("Coffee");
    await inputs[2].setValue("2026-08-25T09:00");

    await findSaveButton(wrapper)?.trigger("click");
    await flushPromises();

    const call = vi.mocked(saveChunkData).mock.calls[0][0];

    expect(call.data.transactions[0].geoLocation).toEqual(location);
  });

  it("resets the form after saving", async () => {
    const wrapper = mountCreateRecord();
    const inputs = wrapper.findAll("input");

    await inputs[0].setValue("5");
    await inputs[1].setValue("Coffee");
    await inputs[2].setValue("2026-08-25T09:00");

    await findSaveButton(wrapper)?.trigger("click");
    await flushPromises();
    await nextTick();

    const updatedInputs = wrapper.findAll("input");

    expect(updatedInputs[0].element.value).toBe("");
    expect(updatedInputs[1].element.value).toBe("");
    expect(updatedInputs[2].element.value).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/,
    );
  });

  it("shows required-fields modal when saving an empty form", async () => {
    const wrapper = mountCreateRecord();

    await findSaveButton(wrapper)?.trigger("click");

    expect(wrapper.find('[role="dialog"]').text()).toContain("Required Fields");
    expect(saveChunkData).not.toHaveBeenCalled();
  });

  it("updates an existing transaction", async () => {
    const transaction: Transaction = {
      id: "transaction-1",
      createdAt: "2026-08-01T00:00:00.000Z",
      updatedAt: "2026-08-01T00:00:00.000Z",
      isDeleted: false,
      direction: "out",
      amount: 50,
      accountId: account.id,
      description: "Old description",
      datetime: "2026-08-01T10:00:00.000Z",
      attachments: [{ id: "attachment-1" }],
      isActual: true,
      geoLocation: { lat: 43.238949, lng: 76.889709 },
    };

    vi.mocked(dbGetAttachment).mockResolvedValue({
      id: "attachment-1",
      name: "attachment-1",
      type: "application/octet-stream",
      data: "",
    });

    getState().chunks["2026-08"] = {
      metadata: {
        schemaVersion: 1,
        version: 3,
        createdAt: "2026-08-01T00:00:00.000Z",
        updatedAt: "2026-08-01T00:00:00.000Z",
        updatedBy: "client-123",
      },
      transactions: [transaction],
    };

    const wrapper = mountEditRecord(transaction);
    await flushPromises();
    const inputs = wrapper.findAll("input");

    await inputs[0].setValue("75");
    await inputs[1].setValue("Updated description");
    await inputs[2].setValue("2026-08-15T12:30");

    const actualToggle = findToggle(wrapper, "Actual");

    expect(actualToggle).toBeDefined();
    await actualToggle?.setValue(false);

    const incomeToggle = findToggle(wrapper, "Income");

    expect(incomeToggle).toBeDefined();
    await incomeToggle?.setValue(true);

    await findSaveButton(wrapper)?.trigger("click");
    await flushPromises();

    const dialog = wrapper.find('[role="dialog"]');

    expect(dialog.exists()).toBe(true);
    expect(dialog.text()).toContain("Confirm Changes");
    expect(saveChunkData).not.toHaveBeenCalled();

    await dialog.findAll("button")[0].trigger("click");
    await flushPromises();

    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    expect(saveAttachment).not.toHaveBeenCalled();
    expect(saveChunkData).toHaveBeenCalledOnce();

    const call = vi.mocked(saveChunkData).mock.calls[0][0];

    expect(call.key).toBe("2026-08");
    expect(call.data.metadata).toEqual({
      schemaVersion: 1,
      version: 3,
      createdAt: "2026-08-01T00:00:00.000Z",
      updatedAt: "2026-08-01T00:00:00.000Z",
      updatedBy: "client-123",
    });

    expect(call.data.transactions).toHaveLength(1);
    expect(call.data.transactions[0]).toMatchObject({
      id: "transaction-1",
      createdAt: transaction.createdAt,
      isDeleted: false,
      direction: "in",
      amount: 75,
      accountId: account.id,
      description: "Updated description",
      datetime: new Date("2026-08-15T12:30").toISOString(),
      attachments: [{ id: "attachment-1" }],
      isActual: false,
      geoLocation: transaction.geoLocation,
    });

    expect(getGeoLocation).not.toHaveBeenCalled();
    expect(call.data.transactions[0].updatedAt).not.toBe(
      transaction.updatedAt,
    );
  });
});
