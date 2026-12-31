<template>
  <main class="tw-h-full tw-min-h-0">
    <div class="tw-mb-4 tw-flex tw-items-center tw-justify-between">
      <h1>Accounts</h1>

      <LiteButton @click="create" variant="primary">
        Create
      </LiteButton>
    </div>

    <Datagrid
      :data="accounts"
      :columns="columns"
      :options="options"
    >
      <template #currentBalance="{ item }">
        <span class="tw-block tw-text-right tw-font-mono tw-text-sm">
          {{ item.currentBalance }}
        </span>
      </template>

      <template #currentAccountBalance="{ item }">
        <span
          class="tw-block tw-text-right tw-font-mono tw-text-sm"
          :class="{
            'tw-text-red-600': typeof item.currentAccountBalanceValue === 'number' && item.currentAccountBalanceValue < 0,
            'tw-text-green-700': typeof item.currentAccountBalanceValue === 'number' && item.currentAccountBalanceValue > 0,
          }"
        >
          {{ item.currentAccountBalance }}
        </span>
      </template>

      <template #actions="{ item }">
        <div class="tw-flex tw-gap-2">
          <LiteButton size="sm" @click="view(item.id as string)">
            View
          </LiteButton>
          <LiteButton size="sm" @click="edit(item.id as string)">
            Edit
          </LiteButton>
        </div>
      </template>
    </Datagrid>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeMount, ref, watch } from "vue";
import { useRouter } from "vue-router";
import Datagrid from "@/gui/ui/datagrid/Datagrid.vue";
import LiteButton from "@/gui/ui/LiteButton.vue";
import { getState } from "@/state/state";
import { ensureBalanceData, getCurrentBalance } from "@/balance";
import { formatNumber } from "@/utils/number";
import { withLoading } from "@/state/loading";
import PlusCircle from "@/gui/ui/icons/PlusCircle.vue";

const router = useRouter();
const currentAccountBalances = ref<Record<string, number>>({});

const loadBalances = async () => {
  const accountsList = getState().referenceData.accounts?.accounts ?? [];
  currentAccountBalances.value = Object.fromEntries(
    await Promise.all(
      accountsList.map(async account => [
        account.id,
        await getCurrentBalance(account.id),
      ]),
    ),
  );
};

onBeforeMount(async () => {
  await withLoading(async () => {
    await ensureBalanceData();
    await loadBalances();
  });
});

watch(() => getState().balances, loadBalances);

const accounts = computed(() =>
  (getState().referenceData.accounts?.accounts ?? []).map(account => ({
    ...account,
    currency: account.defaultCurrency ? `${account.currency} (default)` : account.currency,
    currentBalance: formatNumber(account.currentBalance, account.decimals),
    currentAccountBalanceValue: currentAccountBalances.value[account.id],
    currentAccountBalance: currentAccountBalances.value[account.id] === undefined
      ? ""
      : formatNumber(currentAccountBalances.value[account.id], account.decimals),
  })),
);

const columns = [
  { key: "name", label: "Name", filterable: true },
  { key: "description", label: "Description", filterable: true },
  { key: "currency", label: "Currency", filterable: true },
  { key: "decimals", label: "Decimals", filterable: true },
  {
    key: "currentBalance",
    label: "Starting balance",
    filterable: true,
    align: "right" as const,
  },
  {
    key: "currentAccountBalance",
    label: "Current balance",
    filterable: true,
    align: "right" as const,
  },
  { key: "actions", label: "Actions" },
];

const options = {
  sortable: true,
  filterable: true,
  paginate: true,
};

const create = () => {
  router.push("/accounts/create");
};

const view = (id: string) => {
  router.push(`/accounts/${id}`);
};

const edit = (id: string) => {
  router.push(`/accounts/${id}/edit`);
};
</script>