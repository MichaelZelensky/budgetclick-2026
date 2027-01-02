import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { defineComponent, h, type PropType } from "vue";
import { getState, initializeState } from "@/state/state";
import EditRecord from "@/gui/views/dashboard/record/EditRecord.vue";
import RecordAttachments from "@/gui/views/dashboard/record/RecordAttachments.vue";
import type { Transaction } from "@/types/data/Transaction";
import type { Manifest } from "@/types/storage/Manifest";

const mocks = vi.hoisted(() => ({
  saveChunkData: vi.fn(),
  saveAttachment: vi.fn(),
  getAttachment: vi.fn(),
  dbGetAttachment: vi.fn(),
  updateBalance: vi.fn(),
  updateStatistics: vi.fn(),
  createTransaction: vi.fn(),
  deleteTransaction: vi.fn(),
  blockUnloadedMonth: vi.fn(),
}));

vi.mock("@/data-flow", () => ({
  saveChunkData: mocks.saveChunkData,
  saveAttachment: mocks.saveAttachment,
  getAttachment: mocks.getAttachment,
  deleteAttachment: vi.fn(),
}));

vi.mock("@/repository/attachment", () => ({
  dbGetAttachment: mocks.dbGetAttachment,
}));

vi.mock("@/balance", () => ({
  updateBalance: mocks.updateBalance,
}));

vi.mock("@/stats", () => ({
  updateStatistics: mocks.updateStatistics,
}));

vi.mock("@/transaction", () => ({
  commentMaxLength: 1000,
  descriptionMaxLength: 500,
  createTransaction: mocks.createTransaction,
  deleteTransaction: mocks.deleteTransaction,
  blockUnloadedMonth: mocks.blockUnloadedMonth,
}));

const metadata = {
  schemaVersion: 1,
  version: 1,
  createdAt: "2026-08-01T00:00:00.000Z",
  updatedAt: "2026-08-01T00:00:00.000Z",
  updatedBy: "client-123",
};

const createAccountFixture = (id: string, name: string) => ({
  id,
  name,
  description: "",
  currency: "USD",
  currentBalance: 0,
  createdAt: metadata.createdAt,
  updatedAt: metadata.updatedAt,
  isDeleted: false,
});

const createTransactionFixture = (
  overrides: Partial<Transaction> = {},
): Transaction => ({
  id: "transaction-1",
  createdAt: metadata.createdAt,
  updatedAt: metadata.updatedAt,
  isDeleted: false,
  direction: "out",
  amount: 12.5,
  accountId: "account-1",
  description: "Coffee",
  datetime: "2026-08-01T12:30:00.000Z",
  attachments: [],
  isActual: true,
  ...overrides,
});

const LiteInputFieldStub = defineComponent({
  name: "LiteInputField",
  props: {
    modelValue: { type: [String, Number], default: "" },
    type: { type: String, default: "text" },
    placeholder: { type: String, default: "" },
  },
  emits: ["update:modelValue"],
  setup: (props, { emit }) => () => h("input", {
    type: props.type,
    placeholder: props.placeholder,
    value: props.modelValue,
    onInput: (event: Event) => {
      const value = (event.target as HTMLInputElement).value;

      emit("update:modelValue", props.type === "number" ? Number(value) : value);
    },
  }),
});

const LiteSelectStub = defineComponent({
  name: "LiteSelect",
  props: {
    modelValue: { type: String, default: "" },
    title: { type: String, default: "" },
    options: {
      type: Array as PropType<{ value: string; text: string }[]>,
      default: () => [],
    },
  },
  emits: ["update:modelValue"],
  setup: (props, { emit }) => () => h(
    "select",
    {
      title: props.title,
      value: props.modelValue,
      onChange: (event: Event) =>
        emit("update:modelValue", (event.target as HTMLSelectElement).value),
    },
    props.options.map(option => h("option", { value: option.value }, option.text)),
  ),
});

const LiteButtonStub = defineComponent({
  name: "LiteButton",
  emits: ["click"],
  setup: (_, { emit, slots }) => () =>
    h("button", { onClick: () => emit("click") }, slots.default?.()),
});

const ModalStub = defineComponent({
  name: "Modal",
  props: {
    title: { type: String, default: "" },
    secondaryButtonLabel: { type: String, default: "" },
  },
  emits: ["close", "ok", "cancel"],
  setup: (props, { emit, slots }) => () =>
    h("div", { role: "dialog" }, [
      h("h2", props.title),
      slots.default?.(),
      h("button", { onClick: () => emit("ok") }, "OK"),
      ...(props.secondaryButtonLabel
        ? [h("button", { onClick: () => emit("cancel") }, props.secondaryButtonLabel)]
        : []),
    ]),
});

const createGlobalStubs = () => ({
  LiteInputField: LiteInputFieldStub,
  LiteButton: LiteButtonStub,
  Modal: ModalStub,
  LiteSelect: LiteSelectStub,
  LiteToggle: true,
  LiteTextarea: true,
  RecordTabs: true,
  ButtonGroup: true,
  DashboardWidget: {
    template: "<div><slot /></div>",
  },
});

const mountEditRecord = (
  transaction = createTransactionFixture(),
  errorHandler?: (error: unknown) => void,
) => {
  getState().chunks["2026-08"] = {
    metadata,
    transactions: [transaction],
  };

  return mount(EditRecord, {
    props: { transaction },
    global: {
      stubs: createGlobalStubs(),
      config: errorHandler ? { errorHandler } : {},
    },
  });
};

const findButton = (wrapper: ReturnType<typeof mount>, text: string) =>
  wrapper.findAll("button").find(button => button.text() === text);

const changeDatetime = async (
  wrapper: ReturnType<typeof mount>,
  datetime: string,
) => {
  await wrapper.find('input[type="datetime-local"]').setValue(datetime);
};

const changeAccount = async (
  wrapper: ReturnType<typeof mount>,
  accountId: string,
) => {
  await wrapper.find('select[title="Account"]').setValue(accountId);
};

const clickButton = async (wrapper: ReturnType<typeof mount>, text: string) => {
  await findButton(wrapper, text)!.trigger("click");
  await flushPromises();
};

describe("EditRecord change confirmation", () => {
  beforeEach(() => {
    initializeState();

    getState().settings = {
      schemaVersion: 1,
      storage: "-",
      clientId: "client-123",
    };

    getState().referenceData.accounts = {
      metadata,
      accounts: [
        createAccountFixture("account-1", "Cash"),
        createAccountFixture("account-2", "Card"),
      ],
    };

    vi.clearAllMocks();

    mocks.saveChunkData.mockResolvedValue(undefined);
    mocks.saveAttachment.mockResolvedValue(undefined);
    mocks.getAttachment.mockResolvedValue(null);
    mocks.dbGetAttachment.mockResolvedValue(null);
    mocks.updateBalance.mockResolvedValue(undefined);
    mocks.updateStatistics.mockResolvedValue(undefined);
    mocks.createTransaction.mockResolvedValue(undefined);
    mocks.deleteTransaction.mockResolvedValue(undefined);
    mocks.blockUnloadedMonth.mockReturnValue(false);
  });

  it("asks for confirmation when the transaction date changes within the same month", async () => {
    const wrapper = mountEditRecord();

    await changeDatetime(wrapper, "2026-08-15T12:30");
    await clickButton(wrapper, "Save");

    expect(wrapper.find('[role="dialog"]').text()).toContain("Confirm Changes");
    expect(mocks.saveChunkData).not.toHaveBeenCalled();
    expect(mocks.createTransaction).not.toHaveBeenCalled();
    expect(mocks.deleteTransaction).not.toHaveBeenCalled();
    expect(mocks.updateBalance).not.toHaveBeenCalled();
    expect(mocks.updateStatistics).not.toHaveBeenCalled();
  });

  it("does not ask for confirmation when only the time changes", async () => {
    const wrapper = mountEditRecord();

    await changeDatetime(wrapper, "2026-08-01T14:30");
    await clickButton(wrapper, "Save");

    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    expect(mocks.saveChunkData).toHaveBeenCalledOnce();
  });

  it("does not ask for confirmation when only the description changes", async () => {
    const wrapper = mountEditRecord();

    await wrapper.find('input[placeholder="Description"]').setValue("Updated description");
    await clickButton(wrapper, "Save");

    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    expect(mocks.saveChunkData).toHaveBeenCalledOnce();
  });

  it("does not save when the date-change confirmation is cancelled", async () => {
    const wrapper = mountEditRecord();

    await changeDatetime(wrapper, "2026-08-15T12:30");
    await clickButton(wrapper, "Save");

    expect(wrapper.find('[role="dialog"]').exists()).toBe(true);

    await clickButton(wrapper, "Cancel");

    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    expect(mocks.saveChunkData).not.toHaveBeenCalled();
    expect(mocks.createTransaction).not.toHaveBeenCalled();
    expect(mocks.deleteTransaction).not.toHaveBeenCalled();
  });

  it("saves after the date change is confirmed", async () => {
    const wrapper = mountEditRecord();

    await changeDatetime(wrapper, "2026-08-15T12:30");
    await clickButton(wrapper, "Save");

    expect(wrapper.find('[role="dialog"]').exists()).toBe(true);

    await clickButton(wrapper, "OK");

    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    expect(mocks.saveChunkData).toHaveBeenCalledOnce();
    expect(mocks.updateBalance).toHaveBeenCalled();
    expect(mocks.updateStatistics).toHaveBeenCalled();
  });

  it("asks for confirmation when the transaction moves to another month", async () => {
    const wrapper = mountEditRecord();

    await changeDatetime(wrapper, "2026-09-01T12:30");
    await clickButton(wrapper, "Save");

    expect(wrapper.find('[role="dialog"]').text()).toContain("Confirm Changes");
    expect(mocks.saveChunkData).not.toHaveBeenCalled();
    expect(mocks.createTransaction).not.toHaveBeenCalled();
    expect(mocks.deleteTransaction).not.toHaveBeenCalled();
  });

  it("blocks moving the transaction to an unloaded month", async () => {
    mocks.blockUnloadedMonth.mockReturnValue(true);
    const wrapper = mountEditRecord();

    await changeDatetime(wrapper, "2026-09-01T12:30");
    await clickButton(wrapper, "Save");

    expect(mocks.blockUnloadedMonth).toHaveBeenCalledWith("2026-09", expect.any(String));
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    expect(mocks.saveChunkData).not.toHaveBeenCalled();
    expect(mocks.saveAttachment).not.toHaveBeenCalled();
    expect(mocks.createTransaction).not.toHaveBeenCalled();
    expect(mocks.deleteTransaction).not.toHaveBeenCalled();
    expect(mocks.updateBalance).not.toHaveBeenCalled();
    expect(mocks.updateStatistics).not.toHaveBeenCalled();
  });

  it("does not check for an unloaded month when the month is unchanged", async () => {
    mocks.blockUnloadedMonth.mockReturnValue(true);
    const wrapper = mountEditRecord();

    await changeDatetime(wrapper, "2026-08-01T14:30");
    await clickButton(wrapper, "Save");

    expect(mocks.blockUnloadedMonth).not.toHaveBeenCalled();
    expect(mocks.saveChunkData).toHaveBeenCalledOnce();
  });

  it("creates the moved transaction before deleting the original", async () => {
    const wrapper = mountEditRecord();

    await changeDatetime(wrapper, "2026-09-01T12:30");
    await clickButton(wrapper, "Save");
    await clickButton(wrapper, "OK");

    expect(mocks.createTransaction).toHaveBeenCalledOnce();
    expect(mocks.deleteTransaction).toHaveBeenCalledOnce();
    expect(mocks.createTransaction.mock.invocationCallOrder[0])
      .toBeLessThan(mocks.deleteTransaction.mock.invocationCallOrder[0]);
  });

  it("keeps the original transaction when creating the moved one fails", async () => {
    const error = new Error("Create failed");
    const errorHandler = vi.fn();
    mocks.createTransaction.mockRejectedValue(error);
    const wrapper = mountEditRecord(createTransactionFixture(), errorHandler);

    await changeDatetime(wrapper, "2026-09-01T12:30");
    await clickButton(wrapper, "Save");
    await clickButton(wrapper, "OK");

    expect(mocks.deleteTransaction).not.toHaveBeenCalled();
    expect(errorHandler).toHaveBeenCalledWith(error, expect.anything(), expect.anything());
  });

  it("does not upload an attachment again after it is opened", async () => {
    // jsdom does not implement object URLs
    URL.createObjectURL = vi.fn(() => "blob:attachment");
    URL.revokeObjectURL = vi.fn();
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    mocks.getAttachment.mockResolvedValue({ name: "note.txt", type: "text/plain", data: btoa("text") });
    const wrapper = mountEditRecord(createTransactionFixture({ attachments: [{ id: "attachment-1" }] }));
    await flushPromises();

    const attachments = wrapper.findComponent(RecordAttachments);
    attachments.vm.$emit("open", attachments.props("attachments")[0], { preventDefault: vi.fn() });
    await flushPromises();
    await wrapper.find('input[placeholder="Description"]').setValue("Updated description");
    await clickButton(wrapper, "Save");

    expect(mocks.getAttachment).toHaveBeenCalledWith("attachment-1");
    expect(mocks.saveChunkData).toHaveBeenCalledOnce();
    expect(mocks.saveAttachment).not.toHaveBeenCalled();
    open.mockRestore();
  });

  it("asks for confirmation when the account changes", async () => {
    const wrapper = mountEditRecord();

    await changeAccount(wrapper, "account-2");
    await clickButton(wrapper, "Save");

    const dialog = wrapper.find('[role="dialog"]').text();
    expect(dialog).toContain("Confirm Changes");
    expect(dialog).toContain("Cash");
    expect(dialog).toContain("Card");
    expect(mocks.saveChunkData).not.toHaveBeenCalled();
    expect(mocks.updateBalance).not.toHaveBeenCalled();
    expect(mocks.updateStatistics).not.toHaveBeenCalled();
  });

  it("does not save when the account-change confirmation is cancelled", async () => {
    const wrapper = mountEditRecord();

    await changeAccount(wrapper, "account-2");
    await clickButton(wrapper, "Save");
    await clickButton(wrapper, "Cancel");

    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    expect(mocks.saveChunkData).not.toHaveBeenCalled();
    expect(mocks.updateBalance).not.toHaveBeenCalled();
    expect(mocks.updateStatistics).not.toHaveBeenCalled();
  });

  it("moves totals to the new account after confirmation", async () => {
    const wrapper = mountEditRecord();

    await changeAccount(wrapper, "account-2");
    await clickButton(wrapper, "Save");
    await clickButton(wrapper, "OK");

    expect(mocks.saveChunkData).toHaveBeenCalledOnce();
    expect(mocks.updateBalance.mock.calls).toEqual([
      ["2026-08", "account-1", 12.5],
      ["2026-08", "account-2", -12.5],
    ]);
    // -0 is intentional: it is the reversed income of an expense
    expect(mocks.updateStatistics.mock.calls).toEqual([
      ["2026-08", "account-1", -0, -12.5],
      ["2026-08", "account-2", 0, 12.5],
    ]);
  });

  it("uses the new account when both account and month change", async () => {
    const wrapper = mountEditRecord();

    await changeDatetime(wrapper, "2026-09-01T12:30");
    await changeAccount(wrapper, "account-2");
    await clickButton(wrapper, "Save");
    await clickButton(wrapper, "OK");

    expect(mocks.deleteTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ accountId: "account-1" }),
      false,
    );
    expect(mocks.createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ accountId: "account-2" }),
      false,
    );
  });

  it("displays the location when present", () => {
    const wrapper = mountEditRecord(createTransactionFixture({ geoLocation: { lat: 43.238949, lng: 76.889709 } }));

    expect(wrapper.text()).toContain("Location: 43.238949, 76.889709");
  });

  it("does not display the location when missing", () => {
    const wrapper = mountEditRecord();

    expect(wrapper.text()).not.toContain("Location:");
  });

  it("keeps the location when the transaction moves to another month", async () => {
    const geoLocation = { lat: 43.238949, lng: 76.889709 };
    const wrapper = mountEditRecord(createTransactionFixture({ geoLocation }));

    await changeDatetime(wrapper, "2026-09-01T12:30");
    await clickButton(wrapper, "Save");
    await clickButton(wrapper, "OK");

    expect(mocks.createTransaction).toHaveBeenCalledWith(expect.objectContaining({ geoLocation }), false);
  });
});

describe("unloaded month guard", () => {
  const importTransaction = () => vi.importActual<typeof import("@/transaction")>("@/transaction");

  const setStoredMonth = (version: number) => {
    getState().manifest = {
      chunks: { "2026-09": { objectKey: "chunk-key", version } },
    } as unknown as Manifest;
  };

  beforeEach(() => {
    initializeState();
    vi.clearAllMocks();
  });

  it("blocks a stored month that is not loaded", async () => {
    const { blockUnloadedMonth } = await importTransaction();
    setStoredMonth(1);

    expect(blockUnloadedMonth("2026-09", "Blocked")).toBe(true);
  });

  it("allows a loaded month", async () => {
    const { blockUnloadedMonth } = await importTransaction();
    setStoredMonth(1);
    getState().chunks["2026-09"] = { metadata, transactions: [] };

    expect(blockUnloadedMonth("2026-09", "Blocked")).toBe(false);
  });

  it("allows a month without stored data", async () => {
    const { blockUnloadedMonth } = await importTransaction();
    setStoredMonth(0);

    expect(blockUnloadedMonth("2026-09", "Blocked")).toBe(false);
    expect(blockUnloadedMonth("2026-10", "Blocked")).toBe(false);
  });

  it("does not create a transaction in an unloaded month", async () => {
    const { createTransaction } = await importTransaction();
    setStoredMonth(1);

    await expect(createTransaction({
      direction: "out",
      amount: 1,
      accountId: "account-1",
      description: "Coffee",
      datetime: "2026-09-01T12:30",
    }, false)).rejects.toThrow();
    expect(mocks.saveChunkData).not.toHaveBeenCalled();
  });
});