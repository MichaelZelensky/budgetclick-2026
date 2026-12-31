<template>
  <Modal
    v-if="state.isSaveReminderShown"
    title="Unsaved changes"
    primary-button-label="Save"
    secondary-button-label="Later"
    @ok="saveUnsavedChanges"
    @cancel="postponeSave"
    @close="postponeSave"
  >
    <CloudArrowUpFill class="tw-mx-auto tw-h-12 tw-w-12 tw-text-amber-500" aria-hidden="true" />
    <p class="tw-my-3 tw-text-center">There are unsaved changes</p>
    <CooldownBar :duration="reminderCooldownMs" :size="6" :label="formatCountdown" @complete="saveUnsavedChanges" />
  </Modal>
</template>

<script setup lang="ts">
import CooldownBar from "@/gui/ui/CooldownBar.vue";
import CloudArrowUpFill from "@/gui/ui/icons/CloudArrowUpFill.vue";
import Modal from "@/gui/ui/Modal.vue";
import { postponeSave, reminderCooldownMs, saveUnsavedChanges } from "@/offline-sync";
import { getState } from "@/state/state";

const state = getState();

const formatCountdown = (remainingMs: number) => `Saving automatically in ${Math.ceil(remainingMs / 1000)}s`;
</script>
