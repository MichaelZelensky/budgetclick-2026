<template>
  <main>
    <h1>Edit Account</h1>

    <label>
      Name
      <LiteInputField v-model="name" :error="nameError" />
    </label>

    <label>
      Description
      <LiteInputField v-model="description" />
    </label>

    <label>
      Currency
      <LiteInputField v-model="currency" disabled />
    </label>

    <label class="tw-flex tw-items-center tw-gap-2">
      <input type="checkbox" :checked="isDefaultCurrency" :disabled="account.defaultCurrency" @change="selectDefaultCurrency" />
      Default currency
    </label>

    <p class="tw-mb-4 tw-text-sm tw-text-zinc-500">
      Used for statistics and reports. All accounts with this currency are marked as default.
    </p>

    <InlineAlert v-if="isDefaultCurrency && !account.defaultCurrency" variant="warning" class="tw-mb-4">
      Changing the default currency may require manual statistics recalculation.
    </InlineAlert>

    <label>
      Decimals
      <LiteInputField v-model="decimals" type="number" :decimals="0" :allow-negative="false" allow-empty :error="decimalsError" />
    </label>

    <label>
      Starting balance
      <LiteInputField v-model="startingBalance" type="number" :decimals="balanceDecimals" />
    </label>

    <InlineAlert v-if="Number(startingBalance) !== account.currentBalance" variant="warning" class="tw-mb-4">
      Changing the starting balance requires statistics recalculation to correct account transaction balances.
    </InlineAlert>

    <label>
      Current balance
      <LiteInputField v-model="targetBalance" type="number" :decimals="balanceDecimals" />
    </label>

    <p class="tw-mb-4 tw-text-sm tw-text-zinc-500">
      This target balance corrects the account balance by adding an income or outcome transaction dated today, at the current time.
    </p>

    <ButtonGroup>
      <LiteButton @click="save" variant="primary">
        Save
      </LiteButton>
      <LiteButton @click="back">
        Cancel
      </LiteButton>
    </ButtonGroup>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeMount, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import ButtonGroup from "@/gui/ui/ButtonGroup.vue";
import InlineAlert from "@/gui/ui/InlineAlert.vue";
import LiteButton from "@/gui/ui/LiteButton.vue";
import LiteInputField from "@/gui/ui/LiteInputField.vue";
import { getState } from "@/state/state";
import { saveReferenceData } from "@/data-flow";
import { useFormGuard } from "@/gui/form-guard";
import { ReferenceDataKey } from "@/types/AppState";
import { createTransaction } from "@/transaction";
import { getCurrentBalance, rebuildBalances } from "@/balance";
import { rebuildStatistics } from "@/stats";
import Big from "big.js";
import { setLoadingOff, setLoadingOn, withLoading } from "@/state/loading";
import { validateDecimals } from "@/utils/currency-decimals";
import { ensureDefaultCurrency, findDefaultCurrency } from "@/utils/default-currency";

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

const name = ref(account.name);
const description = ref(account.description);
const currency = ref(account.currency);
const decimals = ref(String(account.decimals));
const startingBalance = ref(String(account.currentBalance));
const targetBalance = ref(String(account.currentBalance));
const initialCurrentBalance = ref(account.currentBalance);
const isDefaultCurrency = ref(account.defaultCurrency === true);
const isSubmitted = ref(false);

useFormGuard([name, description, decimals, startingBalance, targetBalance, isDefaultCurrency]);

const nameError = computed(() => isSubmitted.value && name.value.trim() === "" ? "Name is required" : undefined);

const decimalsError = computed(() => validateDecimals(decimals.value));

const balanceDecimals = computed(() => decimalsError.value === undefined ? Number(decimals.value) : undefined);

onBeforeMount(async () => {
  await withLoading(async () => {
    initialCurrentBalance.value = await getCurrentBalance(account.id);
    targetBalance.value = String(initialCurrentBalance.value);
  });
});

const selectDefaultCurrency = (event: Event) => {
  isDefaultCurrency.value = (event.target as HTMLInputElement).checked;
};

const save = async (): Promise<void> => {
  if (startingBalance.value === "" || targetBalance.value === "") {
    throw new Error("Starting balance and current balance are required");
  }

  const target = Number(targetBalance.value);

  if (!Number.isFinite(target)) {
    throw new Error("Current balance must be a valid number");
  }

  isSubmitted.value = true;

  if (nameError.value !== undefined || decimalsError.value !== undefined) {
    return;
  }

  const startingBalanceChanged = Number(startingBalance.value) !== account.currentBalance;
  const currentBalanceChanged = !new Big(String(target)).eq(String(initialCurrentBalance.value));

  const preferredCurrency = isDefaultCurrency.value ? account.currency : findDefaultCurrency(accountsStorage.accounts);

  const loadingId = setLoadingOn();
  try {
    await saveReferenceData({
      key: ReferenceDataKey.Accounts,
      data: {
        ...accountsStorage,
        accounts: ensureDefaultCurrency(accountsStorage.accounts.map(x => x.id === account.id ? {
          ...account,
          name: name.value.trim(),
          description: description.value,
          decimals: Number(decimals.value),
          currentBalance: Number(startingBalance.value),
          updatedAt: new Date().toISOString(),
        } : x), preferredCurrency),
      },
    });

    if (startingBalanceChanged) {
      await rebuildStatistics();
      await rebuildBalances();
    }

    if (currentBalanceChanged) {
      const difference = new Big(String(target)).minus(String(await getCurrentBalance(account.id)));

      if (!difference.eq(0)) {
        await createTransaction({
          direction: difference.gt(0) ? "in" : "out",
          amount: Number(difference.abs().toString()),
          accountId: account.id,
          description: "Account balance correction",
          datetime: new Date().toISOString(),
        });
      }
    }
  } finally {
    setLoadingOff(loadingId);
  }

  router.push(`/accounts/${account.id}`);
};

const back = () => {
  router.push(`/accounts/${account.id}`);
};
</script>