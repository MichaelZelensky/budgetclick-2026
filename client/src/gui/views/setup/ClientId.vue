<template>
  <main>
    <SetupProgress :step="1" />

    <h2>Client ID</h2>

    <p class="tw-mt-4">
      <em>
        Memorize or write down this Client ID. You can enter it again after
        reinstalling the application to restore this client identity.
      </em>
    </p>

    <label class="tw-mt-4 tw-block">
      Client ID
      <LiteInputField v-model="clientId" :error="clientIdError" />
    </label>

    <p class="tw-mt-4">
      <a href="#" @click.prevent="clientId = generateClientId()">
        Generate
      </a>
      or use an existing Client ID. This is used to identify your client instance if you reinstall the application.
    </p>

    <ButtonGroup class="tw-mt-4">
      <LiteButton @click="save" variant="primary">
        Continue
      </LiteButton>

      <LiteButton @click="router.push('/setup/before-you-start')">
        Back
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
import { generateClientId } from "@/client-id";
import { getSettings, updateSettings } from "@/state/settings";
import { saveSettings } from "@/settings";

const router = useRouter();
const clientId = ref(getSettings().clientId === "-" ? "" : getSettings().clientId);
const isSubmitted = ref(false);

const clientIdError = computed(() => isSubmitted.value && clientId.value.trim() === "" ? "Client ID is required" : undefined);

const save = () => {
  isSubmitted.value = true;
  if (clientIdError.value !== undefined) {
    return;
  }

  const value = { ...getSettings(), clientId: clientId.value };
  updateSettings(value);
  saveSettings(value);
  router.push("/setup/storage");
};
</script>