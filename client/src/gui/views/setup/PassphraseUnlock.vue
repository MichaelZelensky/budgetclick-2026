<template>
  <main>
    <SetupProgress :step="3" />

    <h2>Enter passphrase</h2>

    <InlineAlert v-if="error" variant="warning">
      {{ error }}
    </InlineAlert>

    <p class="tw-mt-4">
      Enter the passphrase used to encrypt this storage location.
    </p>

    <label class="tw-mt-4 tw-block">
      Passphrase
      <LiteInputField
        v-model="passphrase"
        type="password"
        autocomplete="off"
        :error="passphraseError"
      />
    </label>

    <ButtonGroup class="tw-mt-4">
      <LiteButton @click="unlock" variant="primary">
        Continue
      </LiteButton>

      <LiteButton @click="router.push(getSettings().clientOnly ? '/setup/before-you-start' : '/setup/storage')">
        Back
      </LiteButton>
    </ButtonGroup>
  </main>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import ButtonGroup from "@/gui/ui/ButtonGroup.vue";
import InlineAlert from "@/gui/ui/InlineAlert.vue";
import LiteButton from "@/gui/ui/LiteButton.vue";
import LiteInputField from "@/gui/ui/LiteInputField.vue";
import SetupProgress from "@/gui/SetupProgress.vue";
import { initializeEncryptionKey } from "@/encryption/key";
import { saveSalt } from "@/encryption/salt";
import { initializeManifest, getManifest } from "@/manifest";
import { initializeData } from "@/repository/data";
import { getSettings, updateSettings } from "@/state/settings";
import { getState } from "@/state/state";
import { getSetupState } from "@/state/setup";
import { setLoadingOff, setLoadingOn } from "@/state/loading";
import { importRemoteData } from "@/sync";
import { saveSettings } from "@/settings";
import { migrateStorage } from "@/migrations/migrate";
import { logger } from "@/logger";

const router = useRouter();
const passphrase = ref("");
const error = ref<string | null>(null);
const isSubmitted = ref(false);

const passphraseError = computed(() => isSubmitted.value && passphrase.value === "" ? "Passphrase is required" : undefined);

const unlock = async () => {
  isSubmitted.value = true;
  if (passphraseError.value !== undefined) {
    error.value = null;
    return;
  }
  const setupState = getSetupState();
  if (setupState.remoteSalt === null || setupState.remoteManifest === null) {
    error.value = "Storage has not been checked";
    return;
  }
  error.value = null;
  const loadingId = setLoadingOn();
  try {
    await initializeEncryptionKey(passphrase.value, setupState.remoteSalt);
    await migrateStorage();
    const manifestInitialized = await initializeManifest();
    if (!manifestInitialized) {
      throw new Error("Storage manifest not found");
    }
    const manifest = getManifest();
    await initializeData();
    await importRemoteData(manifest);
    const accountsStorage = getState().referenceData.accounts;
    if (accountsStorage === null || accountsStorage.accounts.length === 0) {
      throw new Error("Accounts have not been initialized");
    }
    const firstAccount = accountsStorage.accounts[0];
    const settings = {
      ...getSettings(),
      defaultCurrency: firstAccount.currency,
    };
    updateSettings(settings);
    saveSettings(settings);
    await saveSalt(setupState.remoteSalt);
    router.push("/setup/complete");
  } catch (exception) {
    logger.error(exception);
    error.value = exception instanceof Error ? exception.message : "Incorrect passphrase";
  } finally {
    setLoadingOff(loadingId);
  }
};
</script>