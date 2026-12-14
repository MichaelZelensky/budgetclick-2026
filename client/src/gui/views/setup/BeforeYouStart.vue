<template>
  <main>
    <h1>Before you start</h1>

    <p class="tw-mt-4 tw-text-zinc-400">
      BudgetClick keeps your data on your device or in your own storage. BudgetClick does not see your data.
    </p>

    <fieldset class="tw-mt-6">
      <legend class="tw-mb-2 tw-font-semibold">Where should your data be kept?</legend>

      <div class="options">
        <label v-for="option in options" :key="option.value" class="option" :class="{ selected: mode === option.value }">
          <span class="option-title">
            {{ option.title }}
            <input v-model="mode" type="radio" name="storage-mode" :value="option.value" />
          </span>
          <span class="tw-mt-2">{{ option.summary }}</span>
          <ul>
            <li v-for="point in option.points" :key="point">{{ point }}</li>
          </ul>
        </label>
      </div>
    </fieldset>

    <div class="consents">
      <label :class="{ invalid: submitted && !termsAccepted }">
        <input v-model="termsAccepted" type="checkbox" />
        I agree to the <a :href="termsUrl" target="_blank" rel="noopener noreferrer">Terms of Use</a>
      </label>
      <label :class="{ invalid: submitted && !privacyAccepted }">
        <input v-model="privacyAccepted" type="checkbox" />
        I have read the <a :href="privacyUrl" target="_blank" rel="noopener noreferrer">Privacy Policy</a>
      </label>
    </div>

    <ButtonGroup class="tw-mt-4">
      <LiteButton variant="primary" class="tw-w-full sm:tw-w-auto" @click="save">
        Start Setup
      </LiteButton>
    </ButtonGroup>

    <aside class="premium">
      <p class="tw-font-semibold">
        <span class="tw-text-amber-400" aria-hidden="true">★</span>
        Want sync without setting up a bucket?
      </p>
      <p class="tw-text-zinc-400">
        BudgetClick Premium will offer managed encrypted storage with no setup. Your data is still encrypted on your device first.
      </p>
      <p>
        <a :href="premiumUrl" target="_blank" rel="noopener noreferrer">Join the Premium waitlist</a>
      </p>
    </aside>
  </main>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import ButtonGroup from "@/gui/ui/ButtonGroup.vue";
import LiteButton from "@/gui/ui/LiteButton.vue";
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
const premiumUrl = siteLink("/premium", "setup_start", "premium");

const options = [
  {
    value: "local",
    title: "This device only",
    summary: "Start right away, nothing to configure.",
    points: ["No bucket or Client ID", "No sync between devices", "Backups are up to you"],
  },
  {
    value: "bucket",
    title: "Multi-device",
    summary: "Encrypted storage in your own bucket.",
    points: ["Sync between devices", "A copy outside this device", "Needs an S3-compatible bucket"],
  },
] as const;

const router = useRouter();
// Device-only is the default for new users. A configured bucket stays selected.
const { clientOnly, storage } = getSettings();
const isLocal = clientOnly ?? storage === "-";
const mode = ref<"bucket" | "local">(isLocal ? "local" : "bucket");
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

<style scoped lang="scss">
input {
  @apply tw-h-4 tw-w-4 tw-shrink-0 tw-cursor-pointer tw-p-0 tw-accent-sky-500;
  color-scheme: dark;
}

.options {
  @apply tw-flex tw-flex-col tw-gap-3 sm:tw-flex-row;
}

.option {
  @apply tw-flex tw-flex-1 tw-cursor-pointer tw-flex-col tw-rounded-lg tw-border tw-border-zinc-700 tw-bg-zinc-800 tw-p-5 tw-transition-colors;
  @apply hover:tw-border-zinc-500;

  &.selected {
    @apply tw-border-sky-500 tw-bg-sky-500/10;
  }

  ul {
    @apply tw-mt-3 tw-list-disc tw-pl-5 tw-text-zinc-400;
  }
}

.option-title {
  @apply tw-flex tw-items-center tw-justify-between tw-gap-2 tw-text-lg tw-font-semibold;
}

.consents {
  @apply tw-mt-6 tw-flex tw-flex-wrap tw-gap-x-6 tw-gap-y-2 tw-text-zinc-400;

  label {
    @apply tw-flex tw-cursor-pointer tw-items-center tw-gap-2 tw-rounded tw-py-1;
  }

  .invalid {
    @apply tw-ring-1 tw-ring-red-600;
  }
}

.premium {
  @apply tw-mt-8 tw-rounded tw-border tw-border-zinc-700 tw-bg-zinc-800 tw-p-4;
}
</style>