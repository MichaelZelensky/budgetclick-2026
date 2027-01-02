<template>
  <Onboarding v-if="isEmpty" @create="emit('create')" />

  <div v-else class="tw-flex tw-h-full tw-min-h-0 tw-flex-col md:tw-pt-2 md:tw-px-2 sm:tw-px-0 sm:tw-pt-0">
    <VirtualDatagrid
      ref="datagrid"
      :rows="rows"
      :columns="columns"
      :fixed-column-widths="{ actual: 40 }"
      :selected-id="blinkId ?? selectedId"
      :loading-earlier="!isFiltering && isLoadingEarlier"
      :loading-later="!isFiltering && isLoadingLater"
      :earlier-notice="earlierNotice"
      :later-notice="laterNotice"
      @select="toggleSelection"
      @visible-change="onVisibleChange"
    >
      <template #actual="{ item }">
        <div class="tw-flex tw-h-5 tw-items-center tw-leading-5">
          <span class="tw-flex tw-w-3 tw-shrink-0 tw-items-center tw-justify-center">
            <span v-if="item.actual" class="tw-text-green-500 tw-text-[10px]">✓</span>
          </span>
          <span class="tw-flex tw-w-3 tw-shrink-0 tw-items-center tw-justify-center">
            <Paperclip v-if="item.hasAttachments" class="tw-h-3 tw-w-3" />
          </span>
          <span
            class="tw-flex tw-w-3 tw-shrink-0 tw-items-center tw-justify-center"
            :class="{ 'tw-text-sky-600': selectedRecurrenceId && item.recurrenceId === selectedRecurrenceId }"
          >
            <Recurrence v-if="item.recurrenceId" class="tw-h-3 tw-w-3" />
          </span>
        </div>
      </template>

      <template #date="{ item }">
        <span
          class="tw-text-xs"
          :class="{
            'tw-italic': !item.actual && (!item.date || item.date >= currentDate),
            'tw-italic tw-text-red-600': !item.actual && !!item.date && item.date < currentDate,
          }"
        >
          {{ item.date === currentDate ? 'Today' : item.date }}
        </span>
      </template>

      <template #amount="{ item }">
        <span
          class="tw-block tw-w-full tw-text-right tw-font-mono !tw-text-xs"
          :class="{
            'tw-text-green-700': item.direction === 'in' && item.actual,
            'tw-text-green-700 tw-italic': item.direction === 'in' && !item.actual,
            'tw-italic': !item.actual,
          }"
        >
          {{ item.amount }}
        </span>
      </template>

      <template #description="{ item }">
        <span
          class="tw-block tw-w-full !tw-text-xs"
          :class="{ 'tw-italic': !item.actual }"
        >
          {{ item.description }}
        </span>
      </template>

      <template #account="{ item }">
        <span
          class="tw-block tw-w-full !tw-text-xs"
          :class="{ 'tw-italic': !item.actual }"
        >
          {{ item.account }}
        </span>
      </template>

      <template #balance="{ item }">
        <div class="tw-flex tw-w-full tw-items-center">
          <span
            class="tw-ml-auto tw-text-right tw-font-mono !tw-text-xs"
            :class="{
              'tw-text-zinc-400': item.actual && typeof item.balanceValue === 'number' && item.balanceValue >= 0,
              'tw-text-red-600': item.actual && typeof item.balanceValue === 'number' && item.balanceValue < 0,
              'tw-text-red-600 tw-italic': !item.actual && typeof item.balanceValue === 'number' && item.balanceValue < 0,
              'tw-italic': !item.actual,
            }"
          >
            {{ !item.actual && !!item.date && item.date < currentDate ? '' : item.balance }}
          </span>
        </div>
      </template>
    </VirtualDatagrid>

    <SpreadsheetActionBar
      :filtering="isFiltering"
      :selected="selectedLink"
      :created="createdLink"
      @show="showTransaction"
      @select-date="isMonthPickerOpen = true"
      @open-filter="openFilter"
    />

    <MonthPickerModal
      v-if="isMonthPickerOpen"
      :months="months"
      :initial-month="visibleMonth"
      @select="selectDate"
      @close="isMonthPickerOpen = false"
    />

    <FilterModal
      v-if="isFilterOpen"
      :filter="filter"
      :error="filterError"
      @apply="onApplyFilter"
      @clear="onClearFilter"
      @close="isFilterOpen = false"
    />
  </div>
</template>

<script setup lang="ts">
import Big from "big.js";
import { computed, nextTick, onMounted, ref, watch, type ComputedRef } from "vue";
import VirtualDatagrid from "@/gui/ui/virtual-datagrid/VirtualDatagrid.vue";
import Paperclip from "@/gui/ui/icons/Paperclip.vue";
import Recurrence from "@/gui/ui/icons/ArrowRepeat.vue";
import Onboarding from "@/gui/views/dashboard/spreadsheet/Onboarding.vue";
import FilterModal from "@/gui/views/dashboard/spreadsheet/FilterModal.vue";
import MonthPickerModal from "@/gui/views/dashboard/spreadsheet/MonthPickerModal.vue";
import SpreadsheetActionBar from "@/gui/views/dashboard/spreadsheet/SpreadsheetActionBar.vue";
import { useMonthWindow } from "@/gui/composables/useMonthWindow";
import { useRowJump } from "@/gui/composables/useRowJump";
import { matchesConditions, useTransactionFilter } from "@/gui/composables/useTransactionFilter";
import { findTransaction, useTransactionLink } from "@/gui/composables/useTransactionLink";
import { clearCreatedTransactionId, getCreatedTransactionId } from "@/state/created-transaction";
import { withLoading } from "@/state/loading";
import { getState } from "@/state/state";
import type { Transaction } from "@/types/data/Transaction";
import type { SpreadsheetRow } from "@/gui/views/dashboard/spreadsheet/Spreadsheet.types";
import type { TransactionFilter } from "@/gui/views/dashboard/spreadsheet/TransactionFilter.types";
import type { VirtualDatagridColumn } from "@/gui/ui/virtual-datagrid/VirtualDatagrid.types";
import { formatNumber } from "@/utils/number";

type MonthRow = Omit<SpreadsheetRow, "balance" | "balanceValue"> & { decimals?: number };

const emit = defineEmits<{
  selectionChange: [transaction: Transaction | null];
  create: [];
}>();

const props = defineProps<{
  clearSelection?: number;
}>();

const getLocalDate = (datetime: string): string => {
  const date = new Date(datetime);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const getLocalMonth = (datetime: string): string => {
  const date = new Date(datetime);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");

  return `${year}-${month}`;
};

const offlineNotice = "Cannot load more in offline";
const currentDate = getLocalDate(new Date().toISOString());
const state = getState();
const selectedRecurrenceId = ref<string | null>(null);
const selectedId = ref<string | null>(null);
const datagrid = ref<{ scrollToRow: (id: string) => void } | null>(null);
const isMonthPickerOpen = ref(false);
const isFilterOpen = ref(false);
const filterError = ref("");
const visibleMonth = ref(currentDate.slice(0, 7));
const {
  months,
  rangeMonths,
  isLoading,
  isLoadingEarlier,
  isLoadingLater,
  isUnavailableEarlier,
  isUnavailableLater,
  ensureLoaded,
  showRecords,
  jumpToMonth,
} = useMonthWindow();
const { filter, isFiltering, applyFilter, clearFilter } = useTransactionFilter();
const selectedLink = useTransactionLink(() => selectedId.value);
const createdLink = useTransactionLink(getCreatedTransactionId);

const monthRows = new Map<string, ComputedRef<MonthRow[]>>();
const rowCache = new WeakMap<MonthRow, SpreadsheetRow>();

const shownMonths = computed(() => isFiltering.value ? Object.keys(state.chunks).sort() : rangeMonths.value);

const transactionBalances = computed(() => {
  const result = new Map<string, number | string>();
  const balances = new Map<string, Big>();
  const chunkTransactions = Object.values(state.chunks)
    .flatMap(chunk => chunk.transactions)
    .filter(transaction => !transaction.isDeleted)
    .sort((a, b) => a.datetime.localeCompare(b.datetime));

  const currentDateTime = new Date().toISOString();
  for (const transaction of chunkTransactions) {
    const month = getLocalMonth(transaction.datetime);
    const balanceKey = `${transaction.accountId}:${month}`;
    if (!balances.has(balanceKey)) {
      const startingBalance = state.balances?.balances.find(
        x => x.month === month && x.account === transaction.accountId,
      )?.startingBalance;
      if (startingBalance === undefined) {
        result.set(transaction.id, "");
        continue;
      }
      balances.set(balanceKey, new Big(String(startingBalance)));
    }
    const isPastOrPresent = transaction.datetime <= currentDateTime;
    if (isPastOrPresent && !transaction.isActual) {
      continue;
    }
    const balance = balances.get(balanceKey)!.plus(
      transaction.direction === "in"
        ? new Big(String(transaction.amount))
        : new Big(String(transaction.amount)).neg(),
    );
    balances.set(balanceKey, balance);
    result.set(transaction.id, balance.toNumber());
  }
  return result;
});

const createMonthRows = (month: string): MonthRow[] => {
  const accounts = state.referenceData.accounts?.accounts ?? [];
  return (state.chunks[month]?.transactions ?? [])
    .filter(transaction => !transaction.isDeleted)
    .sort((a, b) => a.datetime.localeCompare(b.datetime))
    .map(transaction => {
      const account = accounts.find(x => x.id === transaction.accountId);
      return {
        id: transaction.id,
        actual: transaction.isActual,
        direction: transaction.direction,
        date: getLocalDate(transaction.datetime),
        amount: formatNumber(transaction.amount, account?.decimals),
        account: `${account?.currency ?? ""} (${account?.name ?? ""})`,
        accountId: transaction.accountId,
        categoryId: transaction.categoryId ?? "",
        description: transaction.description,
        decimals: account?.decimals,
        hasAttachments: transaction.attachments.some(attachment => !attachment.isDeleted),
        recurrenceId: transaction.recurrenceId ?? null,
      };
    });
};

const getMonthRows = (month: string) => {
  let result = monthRows.get(month);
  if (!result) {
    result = computed(() => createMonthRows(month));
    monthRows.set(month, result);
  }
  return result.value;
};

const getRow = (monthRow: MonthRow) => {
  const balance = transactionBalances.value.get(monthRow.id);
  const balanceValue = typeof balance === "number" ? balance : null;
  const cached = rowCache.get(monthRow);
  if (cached && cached.balanceValue === balanceValue) {
    return cached;
  }
  const row: SpreadsheetRow = {
    ...monthRow,
    balance: balanceValue === null ? "" : formatNumber(balanceValue, monthRow.decimals),
    balanceValue,
  };
  rowCache.set(monthRow, row);
  return row;
};

const transactions = computed(() => shownMonths.value.flatMap(getMonthRows).map(getRow));

const columns: VirtualDatagridColumn[] = [
  { key: "actual", label: "" },
  { key: "date", label: "Date" },
  { key: "amount", label: "Amount", align: "right" },
  { key: "description", label: "Description" },
  { key: "balance", label: "Balance", align: "right" },
  { key: "account", label: "Account" },
];

const rows = computed(() => transactions.value.filter(x => matchesConditions(x, filter.value.conditions)));
const hasRecords = computed(() =>
  Object.values(state.chunks).some(chunk => chunk.transactions.some(x => !x.isDeleted))
);
const isUnavailable = computed(() => isUnavailableEarlier.value || isUnavailableLater.value);
// Data that could not be loaded is not the same as having no data
const isEmpty = computed(() => !isLoading.value && !isUnavailable.value && !hasRecords.value);

const earlierNotice = computed(() => {
  if (isFiltering.value) {
    return undefined;
  }
  if (!hasRecords.value && isUnavailable.value) {
    return "Data cannot be loaded in offline";
  }
  return isUnavailableEarlier.value ? offlineNotice : undefined;
});
const laterNotice = computed(() =>
  !isFiltering.value && hasRecords.value && isUnavailableLater.value ? offlineNotice : undefined
);

const { blinkId, stopBlink, setVisibleRange, jumpToRow } = useRowJump(() => rows.value, id => datagrid.value?.scrollToRow(id));

const applySelection = (id: string | null) => {
  stopBlink();
  const transaction = findTransaction(id);
  selectedId.value = transaction?.id ?? null;
  selectedRecurrenceId.value = transaction?.recurrenceId ?? null;
  if (id) {
    clearCreatedTransactionId();
  }
  emit("selectionChange", transaction);
};

const toggleSelection = (id: string) => applySelection(id === selectedId.value ? null : id);

const findRowByDate = (date: string) => rows.value.find(x => x.date >= date) ?? rows.value[rows.value.length - 1];

const scrollToDate = async (date: string) => {
  await nextTick();
  const row = findRowByDate(date);
  if (row) {
    datagrid.value?.scrollToRow(row.id);
  }
};

const jumpToDate = async (date: string) => {
  await nextTick();
  const row = findRowByDate(date);
  if (row) {
    jumpToRow(row.id);
  }
};

const showTransaction = async (id: string) => {
  const transaction = findTransaction(id);
  if (!transaction) {
    return;
  }
  if (!rows.value.some(x => x.id === id)) {
    clearFilter();
    await jumpToMonth(getLocalMonth(transaction.datetime));
  }
  await nextTick();
  jumpToRow(id);
};

const onVisibleChange = (first: SpreadsheetRow, last: SpreadsheetRow) => {
  visibleMonth.value = first.date.slice(0, 7);
  setVisibleRange(first.id, last.id);
  if (!isFiltering.value) {
    void showRecords(first.date, last.date);
  }
};

const selectDate = async (date: string) => {
  isMonthPickerOpen.value = false;
  applySelection(null);
  if (!isFiltering.value) {
    await jumpToMonth(date.slice(0, 7));
  }
  await jumpToDate(date);
};

const openFilter = () => {
  filterError.value = "";
  isFilterOpen.value = true;
};

const onApplyFilter = async (next: TransactionFilter) => {
  filterError.value = "";
  try {
    await withLoading(() => applyFilter(next));
    applySelection(null);
    isFilterOpen.value = false;
  } catch (error) {
    filterError.value = error instanceof Error ? error.message : String(error);
  }
};

const onClearFilter = async () => {
  clearFilter();
  applySelection(null);
  isFilterOpen.value = false;
  await scrollToDate(currentDate);
};

watch(() => props.clearSelection, () => applySelection(null));

onMounted(async () => {
  await ensureLoaded();
  await jumpToDate(currentDate);
});
</script>