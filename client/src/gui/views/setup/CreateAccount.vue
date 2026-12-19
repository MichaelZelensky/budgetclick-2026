<template>
  <main>
    <SetupProgress :step="4" />

    <h2>Create your first account</h2>

    <p>
      Add an account where you keep or manage money, such as a bank account, cash, credit card, or savings account. You can add more accounts later.
    </p>

    <label class="tw-mt-4 tw-block">
      Name
      <LiteInputField v-model="name" :error="nameError" />
    </label>

    <label class="tw-mt-4 tw-block">
      Description
      <LiteInputField v-model="description" />
    </label>

    <label class="tw-mt-4 tw-block">
      Currency
      <LiteInputField v-model="currency" placeholder="E.g. USD" :error="currencyError" />
    </label>

    <p class="tw-text-sm tw-text-zinc-500">
      You can later set the number of decimal digits for this currency in account settings. Default is 2, e.g. 0.00
    </p>

    <label class="tw-mt-4 tw-block">
      Starting balance
      <LiteInputField v-model="currentBalance" type="number" :decimals="2" />
    </label>

    <ButtonGroup class="tw-mt-4">
      <LiteButton @click="save" variant="primary">
        Create account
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
import SetupProgress from "@/gui/SetupProgress.vue";
import { saveReferenceData } from "@/data-flow";
import { getSettings, updateSettings } from "@/state/settings";
import { getState } from "@/state/state";
import { ReferenceDataKey } from "@/types/AppState";
import { generateEntityId } from "@/utils/entity";
import { saveSettings } from "@/settings";

const router = useRouter();

const name = ref("");
const description = ref("");
const currency = ref("");
const currentBalance = ref(0);
const isSubmitted = ref(false);

const nameError = computed(() => isSubmitted.value && name.value.trim() === "" ? "Name is required" : undefined);

const currencyError = computed(() => isSubmitted.value && currency.value.trim() === "" ? "Currency is required" : undefined);

const save = async () => {
  const now = new Date().toISOString();
  const accountsStorage = getState().referenceData.accounts;
  if (accountsStorage === null) {
    throw new Error("Accounts have not been initialized");
  }
  isSubmitted.value = true;
  if (nameError.value !== undefined || currencyError.value !== undefined) {
    return;
  }
  const account = {
    id: generateEntityId("a"),
    name: name.value.trim(),
    description: description.value,
    currency: currency.value.trim(),
    decimals: 2,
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
  const settings = {
    ...getSettings(),
    defaultCurrency: currency.value.trim(),
  };
  updateSettings(settings);
  saveSettings(settings);
  router.push("/setup/complete");
};
</script>