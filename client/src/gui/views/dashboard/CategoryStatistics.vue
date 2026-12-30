<template>
  <DashboardWidget>
    <div class="tw-flex tw-items-center tw-gap-2 tw-pb-4">
      <LiteSelect
        v-model="selectedMonth"
        :options="monthOptions"
        title="Month"
      />

      <LiteSelect
        v-model="selectedAccount"
        :options="accountOptions"
        title="Account"
      />

      <LiteSelect
        v-model="selectedDirection"
        :options="directionOptions"
        title="Direction"
      />
    </div>

    <div
      v-if="totals.length > 0"
      class="chart"
      :style="{ height: `${Math.max(10, totals.length * 1.75)}rem` }"
    >
      <Bar
        :data="chartData"
        :options="chartOptions"
      />
    </div>
    <p v-else class="tw-text-sm tw-text-zinc-400">No data</p>
  </DashboardWidget>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Bar } from "vue-chartjs";
import { ChartJS } from "@/gui/ui/ChartJS";
import DashboardWidget from "@/gui/views/dashboard/DashboardWidget.vue";
import LiteSelect from "@/gui/ui/lite-select/LiteSelect.vue";
import type { Option } from "@/gui/ui/lite-select/LiteSelect.types";
import { loadMoreTransactionChunks } from "@/load";
import { getManifest } from "@/manifest";
import { dbGetChunks } from "@/repository/transaction";
import { getState } from "@/state/state";
import { calculateCategoryTotals } from "@/stats";
import type { TransactionDirection } from "@/types/data/Transaction";
import type { ChunkStorage } from "@/types/storage/ChunkStorage";
import { getDefaultCurrency } from "@/utils/account";
import { getLocalMonth } from "@/utils/date";
import { formatCompactNumber } from "@/utils/number";
import { withLoading } from "@/state/loading";

const state = getState();
const currentMonth = getLocalMonth(new Date().toISOString());
const selectedMonth = ref("");
const selectedAccount = ref("total");
const selectedDirection = ref<TransactionDirection>("out");
const localChunks = ref<Record<string, ChunkStorage>>({});

const months = computed(() =>
  Object.entries(state.manifest?.chunks ?? {})
    .filter(([, entry]) => entry.version !== 0)
    .map(([month]) => month)
    .sort()
    .reverse()
);

const isAvailable = (month: string) =>
  state.isOnline || month in state.chunks || month in localChunks.value;

const monthOptions = computed<Option<string>[]>(() =>
  months.value.map(x => ({
    value: x,
    text: new Date(`${x}-01T00:00:00`).toLocaleDateString(undefined, { month: "short", year: "numeric" }),
    disabled: !isAvailable(x),
  }))
);

const accountOptions = computed<Option<string>[]>(() => [
  { value: "total", text: "Total" },
  ...(state.referenceData.accounts?.accounts ?? [])
    .filter(account => !account.isDeleted)
    .map(account => ({
      value: account.id,
      text: account.name,
    })),
]);

const directionOptions: Option<TransactionDirection>[] = [
  { value: "in", text: "In" },
  { value: "out", text: "Out" },
];

const isUncategorized = (name: string) => name === "Uncategorized";

const totals = computed(() => {
  const chunk = state.chunks[selectedMonth.value] ?? localChunks.value[selectedMonth.value];
  return chunk === undefined
    ? []
    : calculateCategoryTotals(chunk.transactions, selectedDirection.value, selectedAccount.value)
      .sort((a, b) => Number(isUncategorized(a.name)) - Number(isUncategorized(b.name)));
});

const account = computed(() =>
  state.referenceData.accounts?.accounts.find(x =>
    selectedAccount.value === "total" ? !x.isDeleted && x.defaultCurrency : x.id === selectedAccount.value
  )
);

const currency = computed(() =>
  selectedAccount.value === "total" ? getDefaultCurrency() : account.value?.currency ?? ""
);

const chartData = computed(() => ({
  labels: totals.value.map(x => x.name),
  datasets: [
    {
      data: totals.value.map(x => x.amount),
      backgroundColor: totals.value.map(x => isUncategorized(x.name) ? "#a1a1aa" : "#0ea5e9"),
      borderRadius: 3,
    },
  ],
}));

const chartOptions = computed(() => ({
  indexAxis: "y" as const,
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
      display: false,
    },
    tooltip: {
      callbacks: {
        label: (context: { parsed: { x: number | null } }) =>
          `${formatCompactNumber(context.parsed.x ?? 0)} ${currency.value}`,
      },
    },
  },
  scales: {
    x: {
      beginAtZero: true,
      ticks: {
        callback: (value: string | number) =>
          formatCompactNumber(Number(value)),
      },
    },
    y: {
      ticks: {
        autoSkip: false,
      },
    },
  },
}));

const loadMonth = async () => withLoading(async () => {
  const month = selectedMonth.value;
  if (month === "") {
    return;
  }

  localChunks.value = await dbGetChunks();

  if (!isAvailable(month)) {
    selectedMonth.value = months.value.find(isAvailable) ?? month;
    return;
  }

  if (state.isOnline) {
    await loadMoreTransactionChunks(getManifest(), [month], Infinity);
  }
});

watch(
  months,
  value => {
    if (!value.includes(selectedMonth.value)) {
      selectedMonth.value = value.find(x => x <= currentMonth) ?? value[0] ?? "";
    }
  },
  { immediate: true },
);

watch([selectedMonth, () => state.isOnline, () => state.sync.syncVersion], loadMonth, { immediate: true });
</script>

<style lang="scss" scoped>
.chart {
  @apply tw-w-full;
}
</style>