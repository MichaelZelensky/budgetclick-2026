<template>
  <main>
    <SetupProgress :step="2" />

    <h2>Configure storage</h2>

    <InlineAlert v-if="error" variant="warning">
      {{ error }}
    </InlineAlert>

    <label class="tw-mt-4 tw-block">
      Storage
      <LiteInputField v-model="storage" placeholder="https://BUCKET_NAME.s3.REGION.amazonaws.com/" :error="storageError" />
    </label>

    <p class="tw-mt-2 tw-text-sm">
      <a :href="storageHelpUrl" target="_blank" rel="noopener noreferrer" class="tw-whitespace-nowrap">
        <QuestionCircleFill class="tw-inline tw-mr-1" />
        Storage setup help
      </a>
    </p>

    <ButtonGroup class="tw-mt-4">
      <LiteButton @click="checkStorage" variant="primary">
        Continue
      </LiteButton>

      <LiteButton @click="router.push('/setup/client-id')">
        Back
      </LiteButton>
    </ButtonGroup>

    <InlineAlert variant="info" class="tw-mt-8">
      <p class="tw-font-semibold tw-text-zinc-200">
        <span class="tw-text-amber-400" aria-hidden="true">★</span>
        No bucket yet?
      </p>
      <p class="tw-mt-2 tw-text-zinc-400">
        BudgetClick Premium will offer managed encrypted storage with no setup. Your data is still encrypted on your device first.
      </p>
      <p class="tw-mt-2">
        <a
          :href="premiumUrl"
          target="_blank"
          rel="noopener noreferrer"
        >
          Join the Premium waitlist
        </a>
      </p>
    </InlineAlert>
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
import { saveSettings } from "@/settings";
import { getSettings, updateSettings } from "@/state/settings";
import { loadSalt } from "@/encryption/salt";
import { getRawManifest } from "@/manifest";
import { getSetupState } from "@/state/setup";
import { setLoadingOff, setLoadingOn } from "@/state/loading";
import QuestionCircleFill from "@/gui/ui/icons/QuestionCircleFill.vue";
import { siteLink } from "@/utils/link";

const premiumUrl = siteLink("/premium", "setup_storage", "premium");
const storageHelpUrl = siteLink("/docs#storage", "setup_storage_help");

const router = useRouter();
const storage = ref(getSettings().storage === "-" ? "" : getSettings().storage);
const error = ref<string | null>(null);
const isSubmitted = ref(false);

const storageError = computed(() => isSubmitted.value && storage.value.trim() === "" ? "Storage path is required" : undefined);

const checkStorage = async () => {
  isSubmitted.value = true;
  if (storageError.value !== undefined) {
    error.value = null;
    return;
  }

  error.value = null;
  const loadingId = setLoadingOn();

  try {
    const value = { ...getSettings(), storage: storage.value };
    updateSettings(value);
    saveSettings(value);

    const [remoteSalt, remoteManifest] = await Promise.all([
      loadSalt(),
      getRawManifest(),
    ]);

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

    error.value = "Storage location is in an inconsistent state";
  } catch {
    error.value = "Could not reach storage";
  } finally {
    setLoadingOff(loadingId);
  }
};
</script>