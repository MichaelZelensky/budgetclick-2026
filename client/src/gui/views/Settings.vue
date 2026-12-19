<template>
  <main>
    <h1>Settings</h1>

    <InlineAlert v-if="error" variant="warning">
      {{ error }}
    </InlineAlert>

    <InlineAlert
      v-if="settings.defaultCurrency !== getSettings().defaultCurrency"
      variant="warning"
      class="tw-mb-4"
    >
      Changing the default currency may require manual statistics recalculation.
    </InlineAlert>

    <label>
      Storage
      <LiteInputField v-model="settings.storage" disabled />
    </label>

    <p v-if="isStorageInitialized" class="tw-text-green-600">
      Storage is initialized.
    </p>

    <label>
      Client ID
      <LiteInputField v-model="settings.clientId" />
    </label>

    <p v-if="settings.clientId !== '-'" class="tw-text-sm tw-text-zinc-500 tw-mb-4">
      <em>
        Memorize or write down this Client ID. You can enter it again after
        reinstalling the application to restore this client identity.
      </em>
    </p>

    <p v-else>
      <LiteButton @click="setClientId(generateClientId())" type="link">
        Generate
      </LiteButton>
      or use the existing Client ID. This is used to identify your client instance if you reinstall the application.
    </p>

    <label>
      Default currency
      <LiteSelect v-model="settings.defaultCurrency" :options="currencyOptions" />
    </label>
    <p class="tw-text-sm tw-text-zinc-500">
      Default currency is used for statistics and reports. It does not affect the currency of existing accounts or transactions.
    </p>

    <ButtonGroup class="tw-mt-8">
      <LiteButton @click="save" variant="primary">
        Save
      </LiteButton>

      <LiteButton @click="back">
        Cancel
      </LiteButton>
    </ButtonGroup>

    <div class="tw-my-8">
      <label>
        Export Data
      </label>
      <ButtonGroup>
        <LiteButton @click="openExportModal">
          Export
        </LiteButton>
      </ButtonGroup>
      <input ref="importInput" class="tw-hidden" type="file" accept=".zip,application/zip" @change="selectImportFile" />
    </div>

    <div class="danger-zone">
      <h2 class="tw-mt-0 tw-text-red-500">Danger zone</h2>
      <section>
        <p class="description">
          Import replaces the current data. Export your data first if you may need it later. <router-link to="/help">Learn more</router-link>.
        </p>
        <LiteButton @click="openImportFile" variant="danger">
          Import
        </LiteButton>
      </section>
      <section>
        <p class="description">
          Reset deletes all accounts, categories, contractors, rates, recurrences, records and attachments.
        </p>
        <LiteButton variant="danger" @click="showResetModal = true">
          Reset data
        </LiteButton>
      </section>
    </div>

    <Modal
      v-if="showClientIdModal"
      title="Change client ID"
      primary-button-label="Yes"
      secondary-button-label="No"
      @ok="confirmClientIdChange"
      @cancel="showClientIdModal = false"
      @close="showClientIdModal = false"
    >
      Changing the Client ID affects synchronization and conflict detection. Continue?
    </Modal>

    <Modal
      v-if="showResetModal"
      title="Reset Data"
      primary-button-label="Reset"
      primary-button-variant="danger"
      secondary-button-label="Cancel"
      @ok="confirmReset"
      @cancel="showResetModal = false"
      @close="showResetModal = false"
    >
      <InlineAlert variant="warning">
        Warning: All data will be permanently deleted. Export your data first if you may need it later. Continue?
      </InlineAlert>
    </Modal>

    <Modal
      v-if="showImportModal"
      title="Import Data"
      primary-button-label="Import"
      secondary-button-label="Cancel"
      @ok="confirmImport"
      @cancel="cancelImport"
      @close="cancelImport"
    >
      <FileEarmarkArrowDown class="tw-mx-auto tw-h-10 tw-w-10 tw-text-emerald-500" aria-hidden="true" />
      <InlineAlert variant="warning">
        Import replaces the current data. Continue?
      </InlineAlert>
    </Modal>

    <Modal
      v-if="showOversizedModal"
      title="Large files"
      primary-button-label="Close"
      @ok="closeOversizedModal"
      @cancel="closeOversizedModal"
      @close="closeOversizedModal"
    >
      <p>
        Some files are too large to be uploaded to the storage. Empty placeholders were uploaded instead.
        Upload these files to the storage manually, following the same folder structure as in the zip.
      </p>

      <p>
        <a :href="oversizedUrl ?? undefined" download="budgetclick-large-files.zip">
          Download zip
        </a>
      </p>
    </Modal>

    <Modal
      v-if="showExportModal"
      title="Export Data"
      primary-button-label="Export"
      secondary-button-label="Cancel"
      @ok="confirmExport"
      @cancel="showExportModal = false"
      @close="showExportModal = false"
    >
      <label class="tw-flex tw-items-center tw-gap-2">
        <input v-model="includeAttachments" type="checkbox" />
        Include attachments
      </label>

      <p>
        Attachments may significantly increase the export size.
      </p>
    </Modal>
  </main>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { useRouter } from "vue-router";
import { strToU8, zipSync } from "fflate";

import FileEarmarkArrowDown from "@/gui/ui/icons/FileEarmarkArrowDown.vue";
import InlineAlert from "@/gui/ui/InlineAlert.vue";
import LiteButton from "@/gui/ui/LiteButton.vue";
import LiteInputField from "@/gui/ui/LiteInputField.vue";
import LiteSelect from "@/gui/ui/lite-select/LiteSelect.vue";
import ButtonGroup from "@/gui/ui/ButtonGroup.vue";
import Modal from "@/gui/ui/Modal.vue";
import { saveSettings } from "@/settings";
import { getState } from "@/state/state";
import validateSettings from "@/validators/default/Settings.js";
import { generateClientId } from "@/client-id";
import { getSettings, updateSettings } from "@/state/settings";
import { exportData } from "@/export";
import { importData } from "@/import";
import { storageVersion } from "@/migrations/migrate";
import { validationError } from "@/error";

const router = useRouter();
const error = ref<string | null>(null);
const showClientIdModal = ref(false);
const showImportModal = ref(false);
const showExportModal = ref(false);
const showResetModal = ref(false);
const showOversizedModal = ref(false);
const oversizedUrl = ref<string | null>(null);
const includeAttachments = ref(true);
const importInput = ref<HTMLInputElement | null>(null);
const importFile = ref<File | null>(null);

const settings = reactive({
  ...getSettings(),
});

const isStorageInitialized = computed(() => getState().manifest !== null);

const currencyOptions = computed(() => {
  const currencies = [...new Set(getState().referenceData.accounts?.accounts.map(x => x.currency) ?? [])];
  return currencies.map(x => ({
    value: x,
    text: x,
  }));
});

const save = () => {
  if (settings.clientId !== getSettings().clientId) {
    showClientIdModal.value = true;
    return;
  }
  applySettings();
};

const confirmClientIdChange = () => {
  showClientIdModal.value = false;
  applySettings();
};

const applySettings = () => {
  const value = {
    ...settings,
    storage: getSettings().storage,
  };

  if (!validateSettings(value)) {
    const failure = validationError("settings", validateSettings.errors);
    error.value = failure.message;
    return;
  }

  error.value = null;
  updateSettings(value);
  saveSettings(value);
};

const back = () => {
  router.push("/");
};

const setClientId = (clientId: string) => {
  settings.clientId = clientId;
};

const openImportFile = () => {
  importInput.value?.click();
};

const selectImportFile = (event: Event) => {
  const input = event.target as HTMLInputElement;
  importFile.value = input.files?.[0] ?? null;
  input.value = "";
  if (importFile.value) {
    showImportModal.value = true;
  }
};

const cancelImport = () => {
  showImportModal.value = false;
  importFile.value = null;
};

const closeOversizedModal = () => {
  showOversizedModal.value = false;
  if (oversizedUrl.value) {
    URL.revokeObjectURL(oversizedUrl.value);
  }
  oversizedUrl.value = null;
};

const confirmImport = async () => {
  const file = importFile.value;
  cancelImport();
  if (!file) {
    return;
  }

  try {
    error.value = null;
    const oversizedBlob = await importData(file);
    settings.defaultCurrency = getSettings().defaultCurrency;
    if (oversizedBlob) {
      oversizedUrl.value = URL.createObjectURL(oversizedBlob);
      showOversizedModal.value = true;
    }
  } catch (errorValue) {
    error.value = errorValue instanceof Error ? errorValue.message : "Failed to import data";
  }
};

const confirmReset = async () => {
  showResetModal.value = false;
  const data = {
    formatVersion: storageVersion,
    exportedAt: new Date().toISOString(),
    accounts: [],
    categories: [],
    contractors: [],
    rates: [],
    recurrences: [],
    transactions: [],
    attachments: {},
  };
  try {
    error.value = null;
    await importData(new File([zipSync({ "data.json": strToU8(JSON.stringify(data)) })], "reset.zip", { type: "application/zip" }));
  } catch (errorValue) {
    error.value = errorValue instanceof Error ? errorValue.message : "Failed to reset data";
  }
};

const openExportModal = () => {
  showExportModal.value = true;
};

const confirmExport = async () => {
  showExportModal.value = false;
  await exportData(includeAttachments.value);
};
</script>

<style scoped lang="scss">
.danger-zone {
  @apply tw-mt-12 tw-rounded-md tw-border tw-border-red-600 tw-p-4;
  p.description {
    @apply tw-text-sm tw-text-zinc-400;
  }
  section {
    @apply tw-my-4;
  }
}
</style>