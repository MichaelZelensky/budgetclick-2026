<template>
  <DashboardWidget>
    <div class="tw-flex tw-items-center tw-gap-2 tw-pb-4">
      <LiteSelect
        v-model="selectedYear"
        :options="yearOptions"
      />

      <LiteSelect
        v-model="selectedAccount"
        :options="accountOptions"
      />

      <LiteSelect
        v-model="selectedMetric"
        :options="metricOptions"
      />

      <button
        type="button"
        class="tw-ml-auto tw-flex tw-items-center tw-justify-center tw-p-1 tw-text-zinc-500 hover:tw-text-zinc-300"
        aria-label="Regenerate statistics and balances"
        title="Regenerate statistics and balances"
        @click="recalculate"
      >
        <RefreshIcon />
      </button>
    </div>

    <div class="chart">
      <Bar
        :data="chartData"
        :options="chartOptions"
      />
    </div>

    <Modal
      v-if="showPastPlannedModal"
      title="Planned transactions in the past"
      primary-button-label="OK"
      secondary-button-label="Cancel"
      @ok="confirmPastPlanned"
      @cancel="showPastPlannedModal=false"
      @close="showPastPlannedModal=false"
    >
      There are planned transaction in the past (not actual). They will be excluded from calculation.
    </Modal>

    <Modal
      v-if="showMissingRatesModal"
      title="Missing currency rates"
      primary-button-label="Ok"
      secondary-button-label="Cancel"
      @close="cancelRecalculate"
      @ok="confirmRecalculate"
      @cancel="cancelRecalculate"
    >
      <div class="tw-flex tw-flex-col tw-gap-1 tw-text-sm">
        <div>
          No direct rate to default currency:
          <span class="currency-code currency-code-default">{{ getDefaultCurrency() }}</span>
        </div>
        <div
          v-if="rateGaps.chains.length > 0"
          class="tw-flex tw-flex-wrap tw-items-center tw-gap-x-3 tw-gap-y-1"
        >
          <span class="tw-text-zinc-400">Via chain:</span>
          <span
            v-for="chain in rateGaps.chains.slice(0, 3)"
            :key="chain.join()"
            class="tw-flex tw-items-center tw-gap-1"
          >
            <template
              v-for="(code, index) in chain"
              :key="code"
            >
              <span
                v-if="index > 0"
                class="tw-text-zinc-500"
              >→</span>
              <span class="currency-code currency-code-chain">{{ code }}</span>
            </template>
          </span>
          <span
            v-if="rateGaps.chains.length > 3"
            class="tw-text-zinc-400"
          >+{{ rateGaps.chains.length - 3 }} more</span>
        </div>
        <div
          v-if="rateGaps.missing.length > 0"
          class="tw-flex tw-flex-wrap tw-items-center tw-gap-1"
        >
          <span class="tw-text-zinc-400">No rate, 1:1 used:</span>
          <span
            v-for="code in rateGaps.missing.slice(0, 3)"
            :key="code"
            class="currency-code currency-code-missing"
          >{{ code }}</span>
          <span
            v-if="rateGaps.missing.length > 3"
            class="tw-text-zinc-400"
          >+{{ rateGaps.missing.length - 3 }} more</span>
        </div>
      </div>
    </Modal>
  </DashboardWidget>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { Bar } from "vue-chartjs";
import "@/gui/ui/ChartJS";
import DashboardWidget from "@/gui/views/dashboard/DashboardWidget.vue";
import LiteSelect from "@/gui/ui/lite-select/LiteSelect.vue";
import RefreshIcon from "@/gui/ui/icons/Refresh.vue";
import Modal from "@/gui/ui/Modal.vue";
import { getCurrencyRateGaps, hasPastPlannedTransactions, rebuildStatistics } from "@/stats";
import { getState } from "@/state/state";
import type { Option } from "@/gui/ui/lite-select/LiteSelect.types";
import { rebuildBalances } from "@/balance";
import { getDefaultCurrency } from "@/utils/account";
import { formatCompactNumber } from "@/utils/number";

type StatisticsMetric = "income" | "outcome" | "balance";

const months = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const monthKeys = [
  "01",
  "02",
  "03",
  "04",
  "05",
  "06",
  "07",
  "08",
  "09",
  "10",
  "11",
  "12",
];

const currentYear = new Date().getFullYear();
const selectedYear = ref(String(currentYear));
const selectedAccount = ref("total");
const selectedMetric = ref<StatisticsMetric>("balance");
const showMissingRatesModal = ref(false);
const showPastPlannedModal = ref(false);
const rateGaps = ref<ReturnType<typeof getCurrencyRateGaps>>({ missing: [], chains: [] });

const state = getState();

const yearOptions = computed<Option<string>[]>(() => {
  const years = Object.keys(state.statistics?.statistics ?? {})
    .map(month => Number(month.slice(0, 4)))
    .filter(year => Number.isFinite(year));

  const uniqueYears = [...new Set([...years, currentYear])].sort((a, b) => b - a);

  return uniqueYears.map(year => ({
    value: String(year),
    text: String(year),
  }));
});

const accountOptions = computed<Option<string>[]>(() => [
  { value: "total", text: "Total" },
  ...(state.referenceData.accounts?.accounts ?? [])
    .filter(account => !account.isDeleted)
    .map(account => ({
      value: account.id,
      text: account.name,
    })),
]);

const metricOptions: Option<StatisticsMetric>[] = [
  { value: "income", text: "In" },
  { value: "outcome", text: "Out" },
  { value: "balance", text: "Balance" },
];

const values = computed<number[]>(() => {
  return monthKeys.map(month => {
    const statistics = state.statistics?.statistics[`${selectedYear.value}-${month}`];

    if (statistics === undefined) {
      return 0;
    }

    if (selectedAccount.value === "total") {
      return statistics[selectedMetric.value];
    }

    return statistics.accounts[selectedAccount.value]?.[selectedMetric.value] ?? 0;
  });
});

const chartData = computed(() => ({
  labels: months,
  datasets: [
    {
      label: metricOptions.find(option => option.value === selectedMetric.value)?.text ?? "",
      data: values.value,
      backgroundColor: values.value.map(value =>
        value < 0 ? "#ef4444" : "#0ea5e9",
      ),
      borderRadius: 3,
    },
  ],
}));

const currency = computed(() => {
  if (selectedAccount.value === "total") {
    return getDefaultCurrency();
  }
  return state.referenceData.accounts?.accounts.find(
    account => account.id === selectedAccount.value,
  )?.currency ?? "";
});

const chartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
      display: false,
    },
    tooltip: {
      callbacks: {
        label: (context: { parsed: { y: number | null } }): string => {
          const value = context.parsed.y ?? 0;

          return `${formatCompactNumber(value)} ${currency.value}`;
        },
      },
    },
  },
  scales: {
    y: {
      beginAtZero: true,
      ticks: {
        callback: (value: string | number): string =>
          `${formatCompactNumber(Number(value))} ${currency.value}`,
      },
    },
  },
};

const recalculate = async (): Promise<void> => {
  if (hasPastPlannedTransactions()) {
    showPastPlannedModal.value = true;
    return;
  }
  await recalculateData();
};

const confirmPastPlanned = async (): Promise<void> => {
  showPastPlannedModal.value = false;
  await recalculateData();
};

const recalculateData = async (): Promise<void> => {
  rateGaps.value = getCurrencyRateGaps();
  if (rateGaps.value.missing.length > 0 || rateGaps.value.chains.length > 0) {
    showMissingRatesModal.value = true;
    return;
  }
  await rebuildStatistics();
  await rebuildBalances();
};

const confirmRecalculate = async (): Promise<void> => {
  showMissingRatesModal.value = false;
  await rebuildStatistics();
  await rebuildBalances();
};

const cancelRecalculate = (): void => {
  showMissingRatesModal.value = false;
};
</script>

<style lang="scss" scoped>
.title {
  @apply tw-font-semibold;
}

.chart {
  @apply tw-h-60 tw-w-full;
}

.currency-code {
  @apply tw-rounded tw-px-1.5 tw-font-mono tw-text-xs tw-font-semibold;
}

.currency-code-default {
  @apply tw-bg-zinc-700 tw-text-zinc-100;
}

.currency-code-chain {
  @apply tw-bg-sky-500/20 tw-text-sky-400;
}

.currency-code-missing {
  @apply tw-bg-red-500/20 tw-text-red-400;
}

.statistics-chart {
  height: 400px;
}
</style>