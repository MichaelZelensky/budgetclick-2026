import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { defineComponent, h, nextTick, type PropType } from "vue";
import { getState, initializeState } from "@/state/state";
import Onboarding from "@/gui/views/dashboard/Onboarding.vue";
import Spreadsheet from "@/gui/views/dashboard/Spreadsheet.vue";
import type { Transaction } from "@/types/data/Transaction";

const mocks = vi.hoisted(() => ({
  getManifest: vi.fn(),
  loadMoreTransactionChunks: vi.fn(),
}));

vi.mock("@/manifest", () => ({
  getManifest: mocks.getManifest,
}));

vi.mock("@/load", () => ({
  loadMoreTransactionChunks: mocks.loadMoreTransactionChunks,
}));

vi.mock("@/sample-data", () => ({
  importSampleData: vi.fn(),
}));

const metadata = {
  schemaVersion: 1,
  version: 1,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  updatedBy: "client-123",
};

const createTransactions = (direction: "earlier" | "later"): Transaction[] =>
  Array.from({ length: 101 }, (_, index) => ({
    id: `t_${index}`,
    createdAt: metadata.createdAt,
    updatedAt: metadata.updatedAt,
    isDeleted: false,
    direction: "out" as const,
    amount: 100,
    accountId: "a_1",
    description: `Transaction ${index}`,
    datetime: new Date(Date.UTC(direction === "earlier" ? 2026 : 2027, 0, 1, index)).toISOString(),
    attachments: [],
    isActual: true,
  }));

const DatagridStub = defineComponent({
  name: "Datagrid",
  props: {
    clearSelection: { type: Number, default: 0 },
    data: {
      type: Array as PropType<{
        id: string;
        actual: boolean;
        hasAttachments: boolean;
        recurrenceId?: string | null;
      }[]>,
      default: () => [],
    },
  },
  emits: ["selection-change"],
  setup: (props, { slots }) => () => h("div", [
    ...props.data.map(item =>
      h("div", { key: item.id }, slots.actual?.({ item })),
    ),
    slots.customBottomControls?.(),
  ]),
});

const wrappers: ReturnType<typeof mount>[] = [];

const findButton = (wrapper: ReturnType<typeof mount>, text: string) =>
  wrapper.findAll("button").find(button => button.text() === text);

const mountWithStubs = () => {
  const wrapper = mount(Spreadsheet, {
    global: {
      stubs: {
        Datagrid: DatagridStub,
        RouterLink: true,
      },
    },
  });
  wrappers.push(wrapper);

  return wrapper;
};

const mountSpreadsheet = (
  direction: "earlier" | "later",
  recurrenceIds: Record<number, string> = {},
) => {
  const transactions = createTransactions(direction);
  const month = transactions[0].datetime.slice(0, 7);

  for (const [index, recurrenceId] of Object.entries(recurrenceIds)) {
    transactions[Number(index)].recurrenceId = recurrenceId;
  }

  getState().chunks = {
    [month]: { metadata, transactions },
  };

  return { wrapper: mountWithStubs(), transactions };
};

describe("Spreadsheet UI", () => {
  beforeEach(() => {
    initializeState();
    mocks.getManifest.mockReset();
    mocks.getManifest.mockReturnValue({ chunks: {} });
    mocks.loadMoreTransactionChunks.mockReset();
    mocks.loadMoreTransactionChunks.mockResolvedValue(undefined);

    getState().referenceData.accounts = {
      metadata,
      accounts: [
        {
          id: "a_1",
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
  });

  afterEach(() => {
    wrappers.splice(0).forEach(x => x.unmount());
  });

  it.each(["earlier", "later"] as const)(
    "clears selection when loading %s transactions",
    async direction => {
      const { wrapper, transactions } = mountSpreadsheet(direction);
      const datagrid = wrapper.findComponent(DatagridStub);

      datagrid.vm.$emit("selection-change", [transactions[50].id]);

      expect(wrapper.emitted("selectionChange")?.[0]).toEqual([transactions[50]]);
      expect(datagrid.props("clearSelection")).toBe(0);

      await findButton(wrapper, direction === "earlier" ? "Earlier" : "Later")!.trigger("click");
      await flushPromises();

      const selectionEvents = wrapper.emitted("selectionChange") ?? [];

      expect(selectionEvents[selectionEvents.length - 1]).toEqual([null]);
      expect(datagrid.props("clearSelection")).toBe(1);
    },
  );

  it("highlights recurrence icons for transactions in the selected recurrence family", async () => {
    const { wrapper, transactions } = mountSpreadsheet("later", {
      0: "r_1",
      1: "r_1",
      2: "r_2",
    });
    const datagrid = wrapper.findComponent(DatagridStub);

    expect(wrapper.findAll(".tw-text-sky-600")).toHaveLength(0);

    datagrid.vm.$emit("selection-change", [transactions[0].id]);
    await nextTick();

    expect(wrapper.findAll(".tw-text-sky-600")).toHaveLength(2);
  });

  it("removes recurrence family highlighting when selection is cleared", async () => {
    const { wrapper, transactions } = mountSpreadsheet("later", {
      0: "r_1",
      1: "r_1",
    });
    const datagrid = wrapper.findComponent(DatagridStub);

    datagrid.vm.$emit("selection-change", [transactions[0].id]);
    await nextTick();

    expect(wrapper.findAll(".tw-text-sky-600")).toHaveLength(2);

    datagrid.vm.$emit("selection-change", []);
    await nextTick();

    expect(wrapper.findAll(".tw-text-sky-600")).toHaveLength(0);
  });

  it("shows the datagrid and no onboarding when there are records", () => {
    const { wrapper } = mountSpreadsheet("later");

    expect(wrapper.findComponent(DatagridStub).exists()).toBe(true);
    expect(wrapper.findComponent(Onboarding).exists()).toBe(false);
  });

  it("shows onboarding instead of the datagrid when there are no records", () => {
    const wrapper = mountWithStubs();

    expect(wrapper.findComponent(Onboarding).exists()).toBe(true);
    expect(wrapper.findComponent(DatagridStub).exists()).toBe(false);
  });

  it("shows onboarding when all records are deleted", () => {
    const transactions = createTransactions("later").map(x => ({ ...x, isDeleted: true }));
    getState().chunks = {
      [transactions[0].datetime.slice(0, 7)]: { metadata, transactions },
    };
    const wrapper = mountWithStubs();

    expect(wrapper.findComponent(Onboarding).exists()).toBe(true);
  });

  it("emits create when Create a record is clicked in onboarding", async () => {
    const wrapper = mountWithStubs();

    await findButton(wrapper, "Create a record")!.trigger("click");

    expect(wrapper.emitted("create")).toHaveLength(1);
  });

  it("replaces onboarding with the datagrid when records appear", async () => {
    const wrapper = mountWithStubs();

    expect(wrapper.findComponent(Onboarding).exists()).toBe(true);

    const transactions = createTransactions("later");
    getState().chunks = {
      [transactions[0].datetime.slice(0, 7)]: { metadata, transactions },
    };
    await nextTick();

    expect(wrapper.findComponent(Onboarding).exists()).toBe(false);
    expect(wrapper.findComponent(DatagridStub).exists()).toBe(true);
  });
});