<template>
  <div v-if="!state.isOnline">
    <a
      href="#"
      class="tw-inline-flex tw-items-center tw-gap-1.5 tw-rounded-full tw-border tw-border-amber-500 tw-bg-amber-950 tw-px-2.5 tw-py-0.5 tw-text-xs tw-font-semibold tw-text-amber-300 tw-no-underline hover:tw-bg-amber-900"
      @click.prevent="isModalVisible = true"
    >
      <CloudSlashFill class="tw-h-3.5 tw-w-3.5 tw-animate-pulse" aria-hidden="true" />
      Offline
    </a>
    <Modal
      v-if="isModalVisible"
      title="You are offline"
      @close="isModalVisible = false"
      @ok="isModalVisible = false"
      @cancel="isModalVisible = false"
    >
      <CloudSlashFill class="tw-mx-auto tw-h-10 tw-w-10 tw-text-zinc-500" aria-hidden="true" />
      <p>
        Your device is currently offline. Changes are saved locally and will be
        synchronized when the connection is restored.
      </p>
      <InlineAlert variant="warning" class="tw-mt-2">
        <strong>Warning:</strong> When reconnecting, pending local changes are
        uploaded without first downloading the latest remote data. This can
        overwrite changes made on other devices while you were offline.
      </InlineAlert>
    </Modal>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { getState } from "@/state/state";
import CloudSlashFill from "@/gui/ui/icons/CloudSlashFill.vue";
import InlineAlert from "@/gui/ui/InlineAlert.vue";
import Modal from "@/gui/ui/Modal.vue";

const state = getState();
const isModalVisible = ref(false);
</script>