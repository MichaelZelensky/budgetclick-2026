<template>
  <div v-if="!state.isOnline">
    <a
      href="#"
      class="tw-text-xs tw-text-red-400"
      @click.prevent="isModalVisible = true"
    >
      Offline
    </a>
    <Modal
      v-if="isModalVisible"
      title="You are offline"
      @close="isModalVisible = false"
      @ok="isModalVisible = false"
      @cancel="isModalVisible = false"
    >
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
import InlineAlert from "@/gui/ui/InlineAlert.vue";
import Modal from "@/gui/ui/Modal.vue";

const state = getState();
const isModalVisible = ref(false);
</script>