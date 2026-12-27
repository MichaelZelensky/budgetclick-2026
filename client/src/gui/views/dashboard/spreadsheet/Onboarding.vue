<template>
  <div class="tw-flex tw-h-full tw-items-center tw-justify-center tw-p-2">
    <DashboardWidget class="tw-w-full tw-max-w-sm tw-text-center">
      <CupHot class="tw-mx-auto tw-mb-3 tw-h-16 tw-w-16 tw-text-amber-400" aria-hidden="true" />

      <h2 class="!tw-mt-0">No records yet</h2>
      <p class="tw-text-sm tw-text-zinc-400">Add your first record, or try the app with sample data.</p>

      <InlineAlert v-if="error" variant="warning">
        {{ error }}
      </InlineAlert>

      <ButtonGroup class="tw-my-4 tw-justify-center">
        <LiteButton :disabled="loading" @click="emit('create')">
          Create a record
        </LiteButton>
        <LiteButton :disabled="loading" @click="showImportModal = true">
          {{ loading ? "Importing sample data..." : "Use sample data" }}
        </LiteButton>
      </ButtonGroup>

      <RouterLink to="/help" class="tw-text-sm">
        Read the docs
      </RouterLink>
    </DashboardWidget>

    <Modal
      v-if="showImportModal"
      title="Import Sample Data"
      primary-button-label="Import"
      secondary-button-label="Cancel"
      @ok="confirmImport"
      @cancel="showImportModal = false"
      @close="showImportModal = false"
    >
      <FileEarmarkArrowDown class="tw-mx-auto tw-h-10 tw-w-10 tw-text-emerald-500" aria-hidden="true" />
      <p>
        You are importing sample data. You can later reset the data or reimport your real data in <SettingsLink />.
      </p>
    </Modal>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { RouterLink } from "vue-router";
import CupHot from "@/gui/ui/icons/CupHot.vue";
import ButtonGroup from "@/gui/ui/ButtonGroup.vue";
import InlineAlert from "@/gui/ui/InlineAlert.vue";
import LiteButton from "@/gui/ui/LiteButton.vue";
import Modal from "@/gui/ui/Modal.vue";
import SettingsLink from "@/gui/ui/SettingsLink.vue";
import DashboardWidget from "@/gui/views/dashboard/DashboardWidget.vue";
import { importSampleData } from "@/sample-data";
import FileEarmarkArrowDown from "@/gui/ui/icons/FileEarmarkArrowDown.vue";

const emit = defineEmits<{
  create: [];
}>();

const loading = ref(false);
const error = ref<string | null>(null);
const showImportModal = ref(false);

const confirmImport = async () => {
  showImportModal.value = false;
  loading.value = true;
  try {
    error.value = null;
    await importSampleData();
  } catch (errorValue) {
    error.value = errorValue instanceof Error ? errorValue.message : "Failed to import data";
  } finally {
    loading.value = false;
  }
};
</script>