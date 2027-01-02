import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { defineComponent, h, nextTick, type PropType } from "vue";
import { useTransactionFilter } from "@/gui/composables/useTransactionFilter";
import { maxAttachmentSize } from "@/gui/composables/useRecordAttachments";
import { getState, initializeState } from "@/state/state";
import { setCreatedTransactionId } from "@/state/created-transaction";
import Modal from "@/gui/ui/Modal.vue";
import Onboarding from "@/gui/views/dashboard/spreadsheet/Onboarding.vue";
import Spreadsheet from "@/gui/views/dashboard/spreadsheet/Spreadsheet.vue";
import FilterModal from "@/gui/views/dashboard/spreadsheet/FilterModal.vue";
import MonthPickerModal from "@/gui/views/dashboard/spreadsheet/MonthPickerModal.vue";
import SpreadsheetActionBar from "@/gui/views/dashboard/spreadsheet/SpreadsheetActionBar.vue";
import { formatNumber } from "@/utils/number";
import type { Transaction } from "@/types/data/Transaction";

const mocks = vi.hoisted(() => ({
  getManifest: vi.fn(),
  loadMoreTransactionChunks: vi.fn(),
  loadAllChunks: vi.fn(),
  dbGetChunks: vi.fn(),
  scrollToRow: vi.fn(),
  createPhotoTransaction: vi.fn(),
  compressImage: vi.fn(),
}));

vi.mock("@/manifest", () => ({
  getManifest: mocks.getManifest,
}));

vi.mock("@/load", () => ({
  loadMoreTransactionChunks: mocks.loadMoreTransactionChunks,
  loadAllChunks: mocks.loadAllChunks,
}));

vi.mock("@/repository/transaction", () => ({
  dbGetChunks: mocks.dbGetChunks,
}));

vi.mock("@/sample-data", () => ({
  importSampleData: vi.fn(),
}));

vi.mock("@/transaction", async importOriginal => ({
  ...await importOriginal<typeof import("@/transaction")>(),
  createPhotoTransaction: mocks.createPhotoTransaction,
}));

vi.mock("@/gui/composables/useRecordAttachments", async importOriginal => ({
  ...await importOriginal<typeof import("@/gui/composables/useRecordAttachments")>(),
  compressImage: mocks.compressImage,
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
  name: "VirtualDatagrid",
  props: {
    selectedId: { type: String, default: null },
    earlierNotice: { type: String, default: undefined },
    laterNotice: { type: String, default: undefined },
    rows: {
      type: Array as PropType<{
        id: string;
        actual: boolean;
        hasAttachments: boolean;
        recurrenceId?: string | null;
      }[]>,
      default: () => [],
    },
  },
  emits: ["select", "visible-change"],
  setup: (props, { slots, expose }) => {
    expose({ scrollToRow: mocks.scrollToRow });
    return () => h("div", [
      ...props.rows.map(item =>
        h("div", { key: item.id }, slots.actual?.({ item })),
      ),
    ]);
  },
});

const wrappers: ReturnType<typeof mount>[] = [];

const findButton = (wrapper: ReturnType<typeof mount>, text: string) =>
  wrapper.findAll("button").find(button => button.text() === text);

const mountWithStubs = () => {
  const wrapper = mount(Spreadsheet, {
    global: {
      stubs: {
        VirtualDatagrid: DatagridStub,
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

const takePhoto = async (wrapper: ReturnType<typeof mount>, files: File[]) => {
  const input = wrapper.find('input[type="file"]');
  Object.defineProperty(input.element, "files", { value: files, configurable: true });
  await input.trigger("change");
  await flushPromises();
};

describe("Spreadsheet UI", () => {
  beforeEach(() => {
    initializeState();
    mocks.getManifest.mockReset();
    mocks.getManifest.mockReturnValue({ chunks: {} });
    mocks.loadMoreTransactionChunks.mockReset();
    mocks.loadMoreTransactionChunks.mockResolvedValue(undefined);
    mocks.loadAllChunks.mockReset();
    mocks.loadAllChunks.mockResolvedValue({});
    mocks.dbGetChunks.mockReset();
    mocks.dbGetChunks.mockResolvedValue({});
    mocks.createPhotoTransaction.mockReset();
    mocks.createPhotoTransaction.mockResolvedValue("t_60");
    mocks.compressImage.mockReset();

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
    useTransactionFilter().clearFilter();
  });

  it("clears selection when a date is selected", async () => {
    const { wrapper, transactions } = mountSpreadsheet("later");
    const datagrid = wrapper.findComponent(DatagridStub);

    datagrid.vm.$emit("select", transactions[50].id);

    expect(wrapper.emitted("selectionChange")?.[0]).toEqual([transactions[50]]);

    wrapper.findComponent(SpreadsheetActionBar).vm.$emit("selectDate");
    await nextTick();
    wrapper.findComponent(MonthPickerModal).vm.$emit("select", "2027-01-01");
    await flushPromises();

    const selectionEvents = wrapper.emitted("selectionChange") ?? [];

    expect(selectionEvents[selectionEvents.length - 1]).toEqual([null]);
    expect(datagrid.props("selectedId")).toBe(null);
    expect(mocks.scrollToRow).toHaveBeenLastCalledWith(transactions[0].id);
  });

  it("scrolls to the selected and new transactions from their links", async () => {
    const { wrapper, transactions } = mountSpreadsheet("later");

    wrapper.findComponent(DatagridStub).vm.$emit("select", transactions[50].id);
    setCreatedTransactionId(transactions[60].id);
    await flushPromises();
    const links = wrapper.findAll("a");

    const label = `-${formatNumber(100)} USD`;
    expect(links[0].text()).toContain(label);
    expect(links[1].text()).toContain(label);

    await links[1].trigger("click");
    await flushPromises();

    expect(mocks.scrollToRow).toHaveBeenLastCalledWith(transactions[60].id);
  });

  it("opens the camera from the add photo button", async () => {
    const { wrapper } = mountSpreadsheet("later");
    const input = wrapper.find('input[type="file"]');
    const click = vi.spyOn(input.element as HTMLInputElement, "click");

    await wrapper.find('a[aria-label="Add photo"]').trigger("click");

    expect(input.attributes("accept")).toBe("image/*");
    expect(input.attributes("capture")).toBe("environment");
    expect(click).toHaveBeenCalledOnce();
  });

  it("creates a record from a taken photo and links to it", async () => {
    const { wrapper, transactions } = mountSpreadsheet("later");
    const photo = new File(["photo"], "image.jpg", { type: "image/jpeg" });

    await takePhoto(wrapper, [photo]);

    expect(mocks.createPhotoTransaction).toHaveBeenCalledWith(photo);
    expect(mocks.compressImage).not.toHaveBeenCalled();

    mocks.scrollToRow.mockReset();
    await wrapper.findAll("a")[0].trigger("click");
    await flushPromises();

    expect(mocks.scrollToRow).toHaveBeenLastCalledWith(transactions[60].id);
  });

  it("compresses an oversized photo before creating the record", async () => {
    const compressed = new File(["small"], "image.jpg", { type: "image/jpeg" });
    mocks.compressImage.mockResolvedValue(compressed);
    const { wrapper } = mountSpreadsheet("later");
    const photo = new File(["photo"], "image.jpg", { type: "image/jpeg" });
    Object.defineProperty(photo, "size", { value: maxAttachmentSize + 1 });

    await takePhoto(wrapper, [photo]);

    expect(mocks.compressImage).toHaveBeenCalledWith(photo);
    expect(mocks.createPhotoTransaction).toHaveBeenCalledWith(compressed);
  });

  it.each([
    ["ok", 1],
    ["cancel", 0],
  ])("asks before uploading a photo that stays too big: %s", async (answer, calls) => {
    const photo = new File(["photo"], "image.jpg", { type: "image/jpeg" });
    Object.defineProperty(photo, "size", { value: maxAttachmentSize + 1 });
    mocks.compressImage.mockResolvedValue(photo);
    const { wrapper } = mountSpreadsheet("later");

    await takePhoto(wrapper, [photo]);

    expect(mocks.createPhotoTransaction).not.toHaveBeenCalled();
    const modal = wrapper.findComponent(SpreadsheetActionBar).findComponent(Modal);

    modal.vm.$emit(answer);
    await flushPromises();

    expect(mocks.createPhotoTransaction).toHaveBeenCalledTimes(calls);
    expect(wrapper.findComponent(SpreadsheetActionBar).findComponent(Modal).exists()).toBe(false);
  });

  it("shows an offline message instead of onboarding when data cannot be loaded", async () => {
    mocks.getManifest.mockReturnValue({ chunks: { "2027-01": { version: 1 } } });
    getState().manifest = mocks.getManifest();
    getState().isOnline = false;
    mocks.loadMoreTransactionChunks.mockRejectedValue(new Error("offline"));

    const wrapper = mountWithStubs();
    await flushPromises();

    const datagrid = wrapper.findComponent(DatagridStub);
    expect(wrapper.findComponent(Onboarding).exists()).toBe(false);
    expect(datagrid.props("earlierNotice")).toBe("Data cannot be loaded in offline");
    expect(datagrid.props("laterNotice")).toBeUndefined();
  });

  it("creates nothing when taking a photo is cancelled", async () => {
    const { wrapper } = mountSpreadsheet("later");

    await takePhoto(wrapper, []);

    expect(mocks.createPhotoTransaction).not.toHaveBeenCalled();
  });

  it("goes to the selected date, not the start of its month", async () => {
    const { wrapper, transactions } = mountSpreadsheet("later");
    wrapper.findComponent(SpreadsheetActionBar).vm.$emit("selectDate");
    await nextTick();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(transactions[50].datetime));

    wrapper.findComponent(MonthPickerModal).vm.$emit("select", new Date().toLocaleDateString("sv"));
    vi.useRealTimers();
    await flushPromises();

    const today = new Date(transactions[50].datetime).toLocaleDateString("sv");
    const firstOfToday = transactions.find(x => new Date(x.datetime).toLocaleDateString("sv") === today)!;
    expect(mocks.scrollToRow).toHaveBeenLastCalledWith(firstOfToday.id);
    expect(wrapper.findComponent(MonthPickerModal).exists()).toBe(false);
  });

  it("preloads the previous and next months", async () => {
    mocks.getManifest.mockReturnValue({
      chunks: Object.fromEntries(["2026-10", "2026-11", "2027-01", "2027-02", "2027-03"].map(x => [x, { version: 1 }])),
    });
    getState().manifest = mocks.getManifest();
    mocks.loadMoreTransactionChunks.mockImplementation(async (_, months: string[]) => {
      months.forEach(month => {
        getState().chunks[month] = { metadata, transactions: [{ ...createTransactions("later")[0], id: month, datetime: `${month}-15T00:00:00.000Z` }] };
      });
    });
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-10T00:00:00.000Z"));
    const wrapper = mountWithStubs();
    await flushPromises();
    vi.useRealTimers();

    expect(wrapper.findComponent(DatagridStub).props("rows").map(x => x.id)).toEqual(["2026-11", "2027-01", "2027-02"]);
  });

  it("reuses rows of unchanged months and updates edited rows with their balances", async () => {
    getState().balances = { metadata, balances: [{ account: "a_1", month: "2027-01", startingBalance: 1000 }] } as never;
    const { wrapper } = mountSpreadsheet("later");
    const getRows = () => wrapper.findComponent(DatagridStub).props("rows") as unknown as { amount: string; balanceValue: number }[];
    const before = getRows();

    getState().chunks["2027-02"] = { metadata, transactions: [{ ...createTransactions("later")[0], id: "next", datetime: "2027-02-15T00:00:00.000Z" }] };
    await flushPromises();

    expect(getRows()[0]).toBe(before[0]);

    const next = getRows()[101];
    getState().chunks["2027-01"].transactions[50].amount = 200;
    await flushPromises();

    expect(getRows()[101]).toBe(next);
    expect(getRows()[50]).toMatchObject({ amount: formatNumber(200), balanceValue: before[50].balanceValue - 100 });
    expect(getRows()[100].balanceValue).toBe(before[100].balanceValue - 100);
  });

  it.each([["cached", 0], ["all", 1]] as const)("filters rows with %s scope", async (scope, loadAllCalls) => {
    const { wrapper } = mountSpreadsheet("later");

    wrapper.findComponent(SpreadsheetActionBar).vm.$emit("openFilter");
    await nextTick();
    wrapper.findComponent(FilterModal).vm.$emit("apply", {
      scope,
      conditions: [{ field: "description", operator: "contains", value: "transaction 100" }],
    });
    await flushPromises();

    expect(wrapper.findComponent(DatagridStub).props("rows")).toHaveLength(1);
    expect(mocks.loadAllChunks).toHaveBeenCalledTimes(loadAllCalls);
  });

  it("keeps the filter modal open when loading all records fails", async () => {
    mocks.loadAllChunks.mockRejectedValue(new Error("Storage is unavailable"));
    const { wrapper } = mountSpreadsheet("later");

    wrapper.findComponent(SpreadsheetActionBar).vm.$emit("openFilter");
    await nextTick();
    wrapper.findComponent(FilterModal).vm.$emit("apply", { scope: "all", conditions: [] });
    await flushPromises();

    expect(wrapper.findComponent(FilterModal).text()).toContain("Storage is unavailable");
  });

  it("highlights recurrence icons for transactions in the selected recurrence family", async () => {
    const { wrapper, transactions } = mountSpreadsheet("later", {
      0: "r_1",
      1: "r_1",
      2: "r_2",
    });
    const datagrid = wrapper.findComponent(DatagridStub);

    expect(wrapper.findAll(".tw-text-sky-600")).toHaveLength(0);

    datagrid.vm.$emit("select", transactions[0].id);
    await nextTick();

    expect(wrapper.findAll(".tw-text-sky-600")).toHaveLength(2);
  });

  it("removes recurrence family highlighting when selection is cleared", async () => {
    const { wrapper, transactions } = mountSpreadsheet("later", {
      0: "r_1",
      1: "r_1",
    });
    const datagrid = wrapper.findComponent(DatagridStub);

    datagrid.vm.$emit("select", transactions[0].id);
    await nextTick();

    expect(wrapper.findAll(".tw-text-sky-600")).toHaveLength(2);

    datagrid.vm.$emit("select", transactions[0].id);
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