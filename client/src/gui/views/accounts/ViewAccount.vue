<template>
  <main>
    <h1>{{ account.name }}</h1>

    <p>{{ account.description }}</p>
    <p>{{ account.currency }}{{ account.defaultCurrency ? " (default)" : "" }}</p>
    <p>Decimals: {{ account.decimals }}</p>
    <p>Starting balance: {{ formatNumber(account.currentBalance, account.decimals) }}</p>
    <p>Current balance: <span :class="{ 'tw-text-red-600': currentBalance < 0, 'tw-text-green-700': currentBalance > 0 }">{{ formatNumber(currentBalance, account.decimals) }}</span></p>

    <ButtonGroup>
      <LiteButton @click="edit" variant="primary">
        Edit
      </LiteButton>
      <LiteButton @click="back">
        Back
      </LiteButton>
    </ButtonGroup>
  </main>
</template>

<script setup lang="ts">
import { onBeforeMount, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import ButtonGroup from "@/gui/ui/ButtonGroup.vue";
import LiteButton from "@/gui/ui/LiteButton.vue";
import { getState } from "@/state/state";
import { ensureBalanceData, getCurrentBalance } from "@/balance";
import { formatNumber } from "@/utils/number";
import { withLoading } from "@/state/loading";

const route = useRoute();
const router = useRouter();
const accountsStorage = getState().referenceData.accounts;

if (accountsStorage === null) {
  throw new Error("Accounts have not been initialized");
}

const account = accountsStorage.accounts.find(x => x.id === route.params.id);

if (!account) {
  throw new Error("Account not found");
}

const currentBalance = ref(account.currentBalance);

const loadBalance = async () => {
  currentBalance.value = await getCurrentBalance(account.id);
};

onBeforeMount(async () => {
  await withLoading(async () => {
    await ensureBalanceData();
    await loadBalance();
  });
});

watch(() => getState().balances, loadBalance);

const edit = () => {
  router.push(`/accounts/${account.id}/edit`);
};

const back = () => {
  router.push("/accounts");
};
</script>