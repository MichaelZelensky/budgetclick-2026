import { beforeEach, describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import { matchesConditions } from "@/gui/composables/useTransactionFilter";
import LiteSelect from "@/gui/ui/lite-select/LiteSelect.vue";
import LiteInputField from "@/gui/ui/LiteInputField.vue";
import LiteToggle from "@/gui/ui/LiteToggle.vue";
import Modal from "@/gui/ui/Modal.vue";
import FilterModal from "@/gui/views/dashboard/spreadsheet/FilterModal.vue";
import type { SpreadsheetRow } from "@/gui/views/dashboard/spreadsheet/Spreadsheet.types";
import type { FilterCondition, TransactionFilter } from "@/gui/views/dashboard/spreadsheet/TransactionFilter.types";
import { getState, initializeState } from "@/state/state";

const metadata = {
  schemaVersion: 1,
  version: 1,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  updatedBy: "client-123",
};
const entity = { createdAt: metadata.createdAt, updatedAt: metadata.updatedAt, isDeleted: false };
const row: SpreadsheetRow = {
  id: "t_1",
  actual: true,
  direction: "out",
  date: "2026-05-15",
  amount: "100.00",
  account: "USD (Cash)",
  accountId: "a_1",
  categoryId: "c_1",
  description: "Coffee",
  balance: "900.00",
  hasAttachments: true,
};
const conditions: FilterCondition[] = [
  { field: "date", operator: "from", value: "2026-05-01" },
  { field: "date", operator: "to", value: "2026-05-31" },
  { field: "accountId", operator: "equals", value: "a_1" },
  { field: "categoryId", operator: "equals", value: "c_1" },
  { field: "hasAttachments", operator: "equals", value: "true" },
];

const mountModal = (filter: TransactionFilter) => mount(FilterModal, { props: { filter, loading: false, error: "" } });

describe("Spreadsheet filter", () => {
  beforeEach(() => {
    initializeState();
    getState().referenceData.accounts = {
      metadata,
      accounts: [{ ...entity, id: "a_1", name: "Cash", description: "", currency: "USD", currentBalance: 0 }],
    };
    getState().referenceData.categories = {
      metadata,
      categories: [{ ...entity, id: "c_1", name: "Food" }],
    };
  });

  it("matches a row that meets all conditions", () => {
    expect(matchesConditions(row, conditions)).toBe(true);
  });

  it("includes both ends of the date range", () => {
    expect(matchesConditions({ ...row, date: "2026-05-01" }, conditions)).toBe(true);
    expect(matchesConditions({ ...row, date: "2026-05-31" }, conditions)).toBe(true);
  });

  it.each([
    { date: "2026-04-30" },
    { date: "2026-06-01" },
    { accountId: "a_2" },
    { categoryId: "" },
    { hasAttachments: false },
  ])("rejects a row with %o", change => {
    expect(matchesConditions({ ...row, ...change }, conditions)).toBe(false);
  });

  it("offers accounts and categories", () => {
    const options = mountModal({ scope: "cached", conditions: [] }).findAllComponents(LiteSelect).map(x => x.props("options"));

    expect(options[1]).toEqual([{ text: "All", value: "" }, { text: "Cash (USD)", value: "a_1" }]);
    expect(options[2]).toEqual([{ text: "All", value: "" }, { text: "Food", value: "c_1" }]);
  });

  it("applies the selected values", async () => {
    const wrapper = mountModal({ scope: "cached", conditions: [] });
    const [, account, category] = wrapper.findAllComponents(LiteSelect);
    const [from, to] = wrapper.findAllComponents(LiteInputField);
    const [loadAll, withAttachments] = wrapper.findAllComponents(LiteToggle);

    from.vm.$emit("update:modelValue", "2026-05-01");
    to.vm.$emit("update:modelValue", "2026-05-31");
    account.vm.$emit("update:modelValue", "a_1");
    category.vm.$emit("update:modelValue", "c_1");
    loadAll.vm.$emit("update:modelValue", true);
    withAttachments.vm.$emit("update:modelValue", true);
    wrapper.findComponent(Modal).vm.$emit("ok");

    expect(wrapper.emitted("apply")?.[0]).toEqual([{ scope: "all", conditions }]);
  });

  it("restores the applied filter", () => {
    const wrapper = mountModal({ scope: "all", conditions });
    wrapper.findComponent(Modal).vm.$emit("ok");

    expect(wrapper.emitted("apply")?.[0]).toEqual([{ scope: "all", conditions }]);
  });
});