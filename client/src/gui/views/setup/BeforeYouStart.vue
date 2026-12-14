<template>
  <main>
    <SetupProgress :step="0" />

    <h2>Before you start</h2>

    <p class="tw-mt-4">
      BudgetClick keeps your data on your device or in your own storage. BudgetClick does not see your data.
    </p>

    <fieldset class="tw-mt-4">
      <legend>Where should your data be kept?</legend>
      <label class="tw-mt-2 tw-block">
        <input v-model="mode" type="radio" value="bucket" />
        My own storage bucket: sync between devices
      </label>
      <label class="tw-mt-2 tw-block">
        <input v-model="mode" type="radio" value="local" />
        This device only: no bucket needed, no sync
      </label>
    </fieldset>

    <InlineAlert v-if="mode === 'local'" variant="warning" class="tw-mt-4">
      This browser will hold the only copy of your data. Clearing browser data or losing the device deletes it, so export backups regularly.
    </InlineAlert>

    <label class="tw-mt-4 tw-block tw-rounded" :class="{ 'tw-ring-1 tw-ring-red-600': submitted && !termsAccepted }">
      <input v-model="termsAccepted" type="checkbox" />
      I agree to the
      <a :href="termsUrl" target="_blank" rel="noopener noreferrer">Terms of Use</a>
    </label>

    <label class="tw-mt-4 tw-block tw-rounded" :class="{ 'tw-ring-1 tw-ring-red-600': submitted && !privacyAccepted }">
      <input v-model="privacyAccepted" type="checkbox" />
      I have read the
      <a :href="privacyUrl" target="_blank" rel="noopener noreferrer">Privacy Policy</a>
    </label>

    <ButtonGroup class="tw-mt-4">
      <LiteButton @click="save">
        Start Setup
      </LiteButton>
    </ButtonGroup>
  </main>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import ButtonGroup from "@/gui/ui/ButtonGroup.vue";
import InlineAlert from "@/gui/ui/InlineAlert.vue";
import LiteButton from "@/gui/ui/LiteButton.vue";
import SetupProgress from "@/gui/SetupProgress.vue";
import { currentTermsVersion } from "@/setup";
import { getSettings, updateSettings } from "@/state/settings";
import { getSetupState } from "@/state/setup";
import { getState } from "@/state/state";
import { showError } from "@/state/error";
import { saveSettings } from "@/settings";
import { generateClientId } from "@/client-id";
import { loadSalt } from "@/encryption/salt";
import { getRawManifest } from "@/manifest";
import { siteLink } from "@/utils/link";

const termsUrl = siteLink("/terms", "setup_terms");
const privacyUrl = siteLink("/privacy", "setup_privacy");

const router = useRouter();
const mode = ref<"bucket" | "local">(getSettings().clientOnly ? "local" : "bucket");
const termsAccepted = ref(false);
const privacyAccepted = ref(false);
const submitted = ref(false);

const save = async () => {
  submitted.value = true;
  if (!termsAccepted.value || !privacyAccepted.value) {
    return;
  }

  const current = getSettings();
  const clientOnly = mode.value === "local";
  const value = {
    ...current,
    clientOnly,
    termsVersion: currentTermsVersion,
    termsAcceptedAt: new Date().toISOString(),
  };
  if (clientOnly) {
    value.storage = "local";
    value.clientId = current.clientId === "-" ? generateClientId() : current.clientId;
  } else if (current.clientOnly) {
    value.storage = "-";
    value.clientId = "-";
  }
  updateSettings(value);
  saveSettings(value);

  if (!clientOnly) {
    router.push("/setup/client-id");
    return;
  }
  await startClientOnly();
};

const startClientOnly = async () => {
  getState().isOnline = true;
  // Best effort: ask the browser not to evict the data.
  void navigator.storage?.persist?.();

  try {
    const [remoteSalt, remoteManifest] = await Promise.all([loadSalt(), getRawManifest()]);
    const setupState = getSetupState();

    if (remoteSalt === null && remoteManifest === null) {
      setupState.storageMode = "new";
      setupState.remoteSalt = null;
      setupState.remoteManifest = null;
      router.push("/setup/passphrase-create");
      return;
    }

    if (remoteSalt !== null && remoteManifest !== null) {
      setupState.storageMode = "existing";
      setupState.remoteSalt = remoteSalt;
      setupState.remoteManifest = remoteManifest;
      router.push("/setup/passphrase-unlock");
      return;
    }

    showError("Local data is in an inconsistent state");
  } catch {
    showError("Could not open local storage");
  }
};
</script>