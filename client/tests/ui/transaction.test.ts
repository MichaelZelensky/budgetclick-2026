
import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { defineComponent, h, type PropType } from "vue";
import { getState, initializeState } from "@/state/state";
import EditRecord from "@/gui/views/dashboard/record/EditRecord.vue";
import type { Transaction } from "@/types/data/Transaction";

const mocks = vi.hoisted(() => ({
  saveChunkData: vi.fn(),
  saveAttachment: vi.fn(),
  getAttachment: vi.fn(),
  dbGetAttachment: vi.fn(),
  updateBalance: vi.fn(),
  updateStatistics: vi.fn(),
  createTransaction: vi.fn(),
  deleteTransaction: vi.fn(),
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
}));

const metadata = {
  schemaVersion: 1,
  version: 1,
  createdAt: "2026-08-01T00:00:00.000Z",
  updatedAt: "2026-08-01T00:00:00.000Z",
  updatedBy: "client-123",
};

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
  LiteSelect: true,
  LiteToggle: true,
  LiteTextarea: true,
  RecordTabs: true,
  ButtonGroup: true,
  DashboardWidget: {
    template: "<div><slot /></div>",
  },
});

const mountEditRecord = (transaction = createTransactionFixture()) => {
  getState().chunks["2026-08"] = {
    metadata,
    transactions: [transaction],
  };

  return mount(EditRecord, {
    props: { transaction },
    global: {
      stubs: createGlobalStubs(),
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

describe("EditRecord date-change confirmation", () => {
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
        {
          id: "account-1",
          name: "Cash",
          description: "",
          currency: "USD",
          currentBalance: 0,
          createdAt: metadata.createdAt,
          updatedAt: metadata.updatedAt,
          isDeleted: false,
        },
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
  });

  it("asks for confirmation when the transaction date changes within the same month", async () => {
    const wrapper = mountEditRecord();

    await changeDatetime(wrapper, "2026-08-15T12:30");
    await findButton(wrapper, "Save")!.trigger("click");
    await flushPromises();

    expect(wrapper.find('[role="dialog"]').text()).toContain("Change Date?");
    expect(mocks.saveChunkData).not.toHaveBeenCalled();
    expect(mocks.createTransaction).not.toHaveBeenCalled();
    expect(mocks.deleteTransaction).not.toHaveBeenCalled();
    expect(mocks.updateBalance).not.toHaveBeenCalled();
    expect(mocks.updateStatistics).not.toHaveBeenCalled();
  });

  it("does not ask for confirmation when only the time changes", async () => {
    const wrapper = mountEditRecord();

    await changeDatetime(wrapper, "2026-08-01T14:30");
    await findButton(wrapper, "Save")!.trigger("click");
    await flushPromises();

    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    expect(mocks.saveChunkData).toHaveBeenCalledOnce();
  });

  it("does not ask for confirmation when only the description changes", async () => {
    const wrapper = mountEditRecord();

    const descriptionInput = wrapper.find('input[placeholder="Description"]');

    await descriptionInput.setValue("Updated description");
    await findButton(wrapper, "Save")!.trigger("click");
    await flushPromises();

    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    expect(mocks.saveChunkData).toHaveBeenCalledOnce();
  });

  it("does not save when the date-change confirmation is cancelled", async () => {
    const wrapper = mountEditRecord();

    await changeDatetime(wrapper, "2026-08-15T12:30");
    await findButton(wrapper, "Save")!.trigger("click");
    await flushPromises();

    expect(wrapper.find('[role="dialog"]').exists()).toBe(true);

    await findButton(wrapper, "Cancel")!.trigger("click");
    await flushPromises();

    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    expect(mocks.saveChunkData).not.toHaveBeenCalled();
    expect(mocks.createTransaction).not.toHaveBeenCalled();
    expect(mocks.deleteTransaction).not.toHaveBeenCalled();
  });

  it("saves after the date change is confirmed", async () => {
    const wrapper = mountEditRecord();

    await changeDatetime(wrapper, "2026-08-15T12:30");
    await findButton(wrapper, "Save")!.trigger("click");
    await flushPromises();

    expect(wrapper.find('[role="dialog"]').exists()).toBe(true);

    await findButton(wrapper, "OK")!.trigger("click");
    await flushPromises();

    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    expect(mocks.saveChunkData).toHaveBeenCalledOnce();
    expect(mocks.updateBalance).toHaveBeenCalled();
    expect(mocks.updateStatistics).toHaveBeenCalled();
  });

  it("asks for confirmation when the transaction moves to another month", async () => {
    const wrapper = mountEditRecord();

    await changeDatetime(wrapper, "2026-09-01T12:30");
    await findButton(wrapper, "Save")!.trigger("click");
    await flushPromises();

    expect(wrapper.find('[role="dialog"]').text()).toContain("Change Date?");
    expect(mocks.saveChunkData).not.toHaveBeenCalled();
    expect(mocks.createTransaction).not.toHaveBeenCalled();
    expect(mocks.deleteTransaction).not.toHaveBeenCalled();
  });
});
