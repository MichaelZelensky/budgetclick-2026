<template>
  <main>
    <h1>Create Account</h1>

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
      <LiteInputField v-model="currency" :error="currencyError" />
    </label>

    <label>
      Decimals
      <LiteInputField v-model="decimals" type="number" :decimals="0" :allow-negative="false" allow-empty :error="decimalsError" />
    </label>

    <label>
      Starting balance
      <LiteInputField v-model="currentBalance" type="number" :decimals="balanceDecimals" />
    </label>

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
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import ButtonGroup from "@/gui/ui/ButtonGroup.vue";
import LiteButton from "@/gui/ui/LiteButton.vue";
import LiteInputField from "@/gui/ui/LiteInputField.vue";
import { saveReferenceData } from "@/data-flow";
import { useFormGuard } from "@/gui/form-guard";
import { getState } from "@/state/state";
import { ReferenceDataKey } from "@/types/AppState";
import { generateEntityId } from "@/utils/entity";
import { validateDecimals } from "@/utils/currency-decimals";

const router = useRouter();
const name = ref("");
const description = ref("");
const currency = ref("");
const decimals = ref(2);
const currentBalance = ref(0);
const isSubmitted = ref(false);

useFormGuard([name, description, currency, decimals, currentBalance]);

const nameError = computed(() => isSubmitted.value && name.value.trim() === "" ? "Name is required" : undefined);

const currencyError = computed(() => isSubmitted.value && currency.value.trim() === "" ? "Currency is required" : undefined);

const decimalsError = computed(() => validateDecimals(decimals.value));

const balanceDecimals = computed(() => decimalsError.value === undefined ? Number(decimals.value) : undefined);

const resetForm = () => {
  name.value = "";
  description.value = "";
  currency.value = "";
  decimals.value = 2;
  currentBalance.value = 0;
  isSubmitted.value = false;
};

const save = async () => {
  const now = new Date().toISOString();
  const accountsStorage = getState().referenceData.accounts;

  if (accountsStorage === null) {
    throw new Error("Accounts have not been initialized");
  }

  isSubmitted.value = true;

  if (nameError.value !== undefined || currencyError.value !== undefined || decimalsError.value !== undefined) {
    return;
  }

  const account = {
    id: generateEntityId("a"),
    name: name.value.trim(),
    description: description.value,
    currency: currency.value.trim(),
    decimals: Number(decimals.value),
    currentBalance: currentBalance.value,
    createdAt: now,
    updatedAt: now,
    isDeleted: false,
  };

  await saveReferenceData({
    key: ReferenceDataKey.Accounts,
    data: {
      ...accountsStorage,
      accounts: [...accountsStorage.accounts, account],
    },
  });
  resetForm();
  router.push("/accounts");
};

const back = () => {
  resetForm();
  router.push("/accounts");
};
</script>