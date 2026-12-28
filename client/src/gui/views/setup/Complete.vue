<template>
  <main>
    <SetupProgress :step="10000" />

    <h2>Setup complete</h2>

    <InlineAlert
      v-if="isExistingStorage && currencies.length > 1"
      variant="warning"
    >
      The default currency is {{ defaultCurrency }}. It is used for total statistics. To change it, edit an account
      in another currency in <RouterLink to="/accounts">Accounts</RouterLink>, tick Default currency, and then rebuild
      statistics on the Dashboard.
    </InlineAlert>

    <p class="tw-mt-4">
      BudgetClick is ready to use.
    </p>

    <p v-if="settings.clientOnly" class="tw-mt-4">
      Your data exists only in this browser. Export backups regularly from <RouterLink to="/settings">Settings</RouterLink>.
    </p>

    <p class="tw-mt-4">
      Keep your recovery information somewhere safe. Your passphrase cannot
      be recovered by BudgetClick.
    </p>

    <ButtonGroup class="tw-mt-4">
      <LiteButton @click="dashboard" variant="primary">
        Dashboard
      </LiteButton>

      <LiteButton @click="help" type="link">
        Help
      </LiteButton>

      <LiteButton @click="printRecoveryInformation" type="link">
        Print recovery sheet
      </LiteButton>
    </ButtonGroup>

    <RecoverySheet
      :storage="storage"
      :passphrase="passphrase"
      :salt="salt"
    />
  </main>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";
import ButtonGroup from "@/gui/ui/ButtonGroup.vue";
import InlineAlert from "@/gui/ui/InlineAlert.vue";
import LiteButton from "@/gui/ui/LiteButton.vue";
import RecoverySheet from "@/gui/RecoverySheet.vue";
import SetupProgress from "@/gui/SetupProgress.vue";
import { getSettings } from "@/state/settings";
import { getSetupState } from "@/state/setup";
import { getState } from "@/state/state";
import { getDefaultCurrency } from "@/utils/account";

const router = useRouter();
const settings = getSettings();
const setupState = getSetupState();

const storage = settings.storage;
const passphrase = setupState.recoveryPassphrase;
const salt = setupState.recoverySalt;

const accounts = getState().referenceData.accounts?.accounts ?? [];
const currencies = computed(() => [
  ...new Set(accounts.map(account => account.currency)),
]);
const defaultCurrency = getDefaultCurrency();
const isExistingStorage = setupState.storageMode === "existing";

const dashboard = () => {
  router.push("/");
};

const help = () => {
  router.push("/help");
};

const printRecoveryInformation = () => {
  window.print();
};
</script>