<template>
  <Onboarding v-if="transactions.length === 0" @create="emit('create')" />

  <Datagrid
    v-else
    :data="transactions"
    :columns="columns"
    :options="{
      sortable: false,
      filterable: true,
      paginate: true,
      showTotalRows: false,
      fixedColumnWidths: {
        actual: 40
      }
    }"
    :single-row-selection="true"
    :clear-selection="(props.clearSelection ?? 0) + clearSelectionVersion"
    @selection-change="onSelectionChange"
    class="md:tw-pt-2 md:tw-px-2 sm:tw-px-0 sm:tw-pt-0"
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
        {{ item.date }}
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

    <template #customBottomControls>
      <div class="tw-flex tw-items-center tw-space-x-2">
        <span>Load more:</span>
        <button
          type="button"
          class="tw-btn"
          :disabled="!canLoadEarlier || loadingEarlier"
          @click="loadEarlier"
        >
          Earlier
        </button>
        <button
          type="button"
          class="tw-btn"
          :disabled="!canLoadLater || loadingLater"
          @click="loadLater"
        >
          Later
        </button>
      </div>
    </template>
  </Datagrid>
</template>

<script setup lang="ts">
import Big from "big.js";
import { computed, ref } from "vue";
import Datagrid from "@/gui/ui/datagrid/Datagrid.vue";
import { DatagridColumnType } from "@/gui/ui/datagrid/Datagrid.types";
import Paperclip from "@/gui/ui/icons/Paperclip.vue";
import Recurrence from "@/gui/ui/icons/ArrowRepeat.vue";
import Onboarding from "@/gui/views/dashboard/Onboarding.vue";
import { getManifest } from "@/manifest";
import { loadMoreTransactionChunks } from "@/load";
import { getState } from "@/state/state";
import type { Transaction } from "@/types/data/Transaction";
import { formatNumber } from "@/utils/number";

const emit = defineEmits<{
  selectionChange: [transaction: Transaction | null];
  create: [];
}>();

const props = defineProps<{
  clearSelection?: number;
}>();

type SpreadsheetRow = {
  id: string;
  actual: boolean;
  direction: "in" | "out";
  date: string;
  amount: string;
  account: string;
  description: string;
  balance: string;
  balanceValue?: number | null;
  hasAttachments: boolean;
  recurrenceId?: string | null;
};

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

const currentDate = getLocalDate(new Date().toISOString());
const state = getState();
const earlierTransactions = ref<Transaction[]>([]);
const laterTransactions = ref<Transaction[]>([]);
const loadingEarlier = ref(false);
const loadingLater = ref(false);
const clearSelectionVersion = ref(0);
const selectedRecurrenceId = ref<string | null>(null);

const selectedTransactions = computed<Transaction[]>(() => {
  const currentDate = new Date();
  const currentDateString = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}-${String(currentDate.getDate()).padStart(2, "0")}`;
  const cachedTransactions = Object.values(state.chunks)
    .flatMap(chunk => chunk.transactions);
  const cachedTransactionsById = new Map(
    cachedTransactions.map(transaction => [transaction.id, transaction]),
  );

  const currentAndFutureTransactions = cachedTransactions
    .filter(transaction => !transaction.isDeleted && getLocalDate(transaction.datetime) >= currentDateString)
    .sort((a, b) => a.datetime.localeCompare(b.datetime));

  const initialTransactions = currentAndFutureTransactions.length > 0
    ? currentAndFutureTransactions.slice(0, 20)
    : cachedTransactions
        .filter(transaction => !transaction.isDeleted && getLocalDate(transaction.datetime) < currentDateString)
        .sort((a, b) => b.datetime.localeCompare(a.datetime))
        .slice(0, 20);

  const initialTransactionIds = new Set(initialTransactions.map(transaction => transaction.id));

  return [
    ...initialTransactions,
    ...earlierTransactions.value
      .map(transaction => cachedTransactionsById.get(transaction.id))
      .filter((transaction): transaction is Transaction =>
        transaction !== undefined && !transaction.isDeleted && !initialTransactionIds.has(transaction.id)
      ),
    ...laterTransactions.value
      .map(transaction => cachedTransactionsById.get(transaction.id))
      .filter((transaction): transaction is Transaction =>
        transaction !== undefined && !transaction.isDeleted && !initialTransactionIds.has(transaction.id)
      ),
  ];
});

const transactions = computed<SpreadsheetRow[]>(() => {
  const accounts = state.referenceData.accounts?.accounts ?? [];
  const allTransactions = [...selectedTransactions.value].sort((a, b) =>
    a.datetime.localeCompare(b.datetime),
  );
  const transactionBalances = new Map<string, number | string>();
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
        transactionBalances.set(transaction.id, "");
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
    transactionBalances.set(transaction.id, balance.toNumber());
  }
  return allTransactions
    .map(transaction => {
      const account = accounts.find(x => x.id === transaction.accountId);
      const balance = transactionBalances.get(transaction.id);
      return {
        id: transaction.id,
        actual: transaction.isActual,
        direction: transaction.direction,
        date: getLocalDate(transaction.datetime),
        amount: formatNumber(transaction.amount, account?.decimals),
        account: `${account?.currency ?? ""} (${account?.name ?? ""})`,
        description: transaction.description,
        balance: typeof balance === "number" ? formatNumber(balance, account?.decimals) : "",
        balanceValue: typeof balance === "number" ? balance : null,
        hasAttachments: transaction.attachments.some(attachment => !attachment.isDeleted),
        recurrenceId: transaction.recurrenceId ?? null,
      };
    });
});

const columns = [
  { key: "actual", label: "", filterable: false, type: DatagridColumnType.BOOLEAN },
  { key: "date", label: "Date", filterable: true },
  { key: "amount", label: "Amount", filterable: true, align: "right" as const },
  { key: "description", label: "Description", filterable: true },
  { key: "balance", label: "Balance", filterable: false, align: "right" as const },
  { key: "account", label: "Account", filterable: true },
];

const displayedTransactions = computed(() => {
  return selectedTransactions.value;
});

const earliestDisplayedTransaction = computed(() => {
  return displayedTransactions.value
    .slice()
    .sort((a, b) => a.datetime.localeCompare(b.datetime))[0];
});

const latestDisplayedTransaction = computed(() => {
  return displayedTransactions.value
    .slice()
    .sort((a, b) => b.datetime.localeCompare(a.datetime))[0];
});

const canLoadEarlier = computed(() => {
  const earliestTransaction = earliestDisplayedTransaction.value;

  if (earliestTransaction === undefined) {
    return false;
  }

  const month = getLocalMonth(earliestTransaction.datetime);
  const chunk = state.chunks[month];

  return chunk?.transactions.some(
    transaction => !transaction.isDeleted && transaction.datetime < earliestTransaction.datetime,
  ) || Object.keys(getManifest().chunks).some(item => item < month);
});

const canLoadLater = computed(() => {
  const latestTransaction = latestDisplayedTransaction.value;

  if (latestTransaction === undefined) {
    return false;
  }

  const month = getLocalMonth(latestTransaction.datetime);
  const chunk = state.chunks[month];

  return chunk?.transactions.some(
    transaction => !transaction.isDeleted && transaction.datetime > latestTransaction.datetime,
  ) || Object.keys(getManifest().chunks).some(item => item > month);
});

const loadEarlier = async (): Promise<void> => {
  if (loadingEarlier.value || !canLoadEarlier.value) {
    return;
  }

  clearSelectionVersion.value++;
  selectedRecurrenceId.value = null;
  emit("selectionChange", null);

  const manifest = getManifest();
  const earliestTransaction = earliestDisplayedTransaction.value;

  if (earliestTransaction === undefined) {
    return;
  }

  const earliestMonth = getLocalMonth(earliestTransaction.datetime);
  const sameMonthTransactions = (state.chunks[earliestMonth]?.transactions ?? [])
    .filter(transaction => !transaction.isDeleted && transaction.datetime < earliestTransaction.datetime)
    .sort((a, b) => b.datetime.localeCompare(a.datetime));

  const existingIds = new Set(selectedTransactions.value.map(transaction => transaction.id));
  const newTransactions = sameMonthTransactions
    .filter(transaction => !existingIds.has(transaction.id))
    .slice(0, 50);

  loadingEarlier.value = true;
  try {
    if (newTransactions.length < 50) {
      const months = Object.keys(manifest.chunks)
        .sort()
        .filter(month => month < earliestMonth)
        .reverse();

      await loadMoreTransactionChunks(manifest, months, 50 - newTransactions.length);

      const loadedTransactions = months
        .flatMap(month => state.chunks[month]?.transactions ?? [])
        .filter(transaction => !transaction.isDeleted)
        .sort((a, b) => b.datetime.localeCompare(a.datetime));

      newTransactions.push(
        ...loadedTransactions
          .filter(transaction => !existingIds.has(transaction.id))
          .slice(0, 50 - newTransactions.length),
      );
    }

    earlierTransactions.value.unshift(...newTransactions);
  } finally {
    loadingEarlier.value = false;
  }
};

const loadLater = async (): Promise<void> => {
  if (loadingLater.value || !canLoadLater.value) {
    return;
  }

  clearSelectionVersion.value++;
  selectedRecurrenceId.value = null;
  emit("selectionChange", null);

  const manifest = getManifest();
  const latestTransaction = latestDisplayedTransaction.value;

  if (latestTransaction === undefined) {
    return;
  }

  const latestMonth = getLocalMonth(latestTransaction.datetime);
  const sameMonthTransactions = (state.chunks[latestMonth]?.transactions ?? [])
    .filter(transaction => !transaction.isDeleted && transaction.datetime > latestTransaction.datetime)
    .sort((a, b) => a.datetime.localeCompare(b.datetime));

  const existingIds = new Set(selectedTransactions.value.map(transaction => transaction.id));
  const newTransactions = sameMonthTransactions
    .filter(transaction => !existingIds.has(transaction.id))
    .slice(0, 50);

  loadingLater.value = true;
  try {
    if (newTransactions.length < 50) {
      const months = Object.keys(manifest.chunks)
        .sort()
        .filter(month => month > latestMonth);

      await loadMoreTransactionChunks(manifest, months, 50 - newTransactions.length);

      const loadedTransactions = months
        .flatMap(month => state.chunks[month]?.transactions ?? [])
        .filter(transaction => !transaction.isDeleted)
        .sort((a, b) => a.datetime.localeCompare(b.datetime));

      newTransactions.push(
        ...loadedTransactions
          .filter(transaction => !existingIds.has(transaction.id))
          .slice(0, 50 - newTransactions.length),
      );
    }

    laterTransactions.value.push(...newTransactions);
  } finally {
    loadingLater.value = false;
  }
};

const onSelectionChange = (ids: string[]): void => {
  const selectedId = ids[0];

  const transaction = selectedId
    ? Object.values(state.chunks)
        .flatMap(chunk => chunk.transactions)
        .find(item => item.id === selectedId && !item.isDeleted) ?? null
    : null;

  selectedRecurrenceId.value = transaction?.recurrenceId ?? null;
  emit("selectionChange", transaction);
};
</script>