<template>
  <div class="tw-flex tw-shrink-0 tw-flex-wrap tw-items-center tw-gap-2 tw-px-4">
      <a v-if="selected" href="#" type="link" @click="emit('show', selected.id)" class="tw-ml-1">{{ selected.label }}</a>
    <span v-if="created">
      New: 
      <a href="#" @click="emit('show', created.id)">{{ created.label }}</a>
    </span>
    <div class="tw-ml-auto tw-flex tw-gap-2">
      <input ref="photoInput" type="file" accept="image/*" capture="environment" class="tw-hidden" @change="takePhoto" />
      <LiteButton type="link" size="sm" title="Add photo" aria-label="Add photo" @click="photoInput?.click()">
        <CameraPlusIcon />
      </LiteButton>
      <LiteButton type="link" size="sm" @click="emit('selectDate')">
        <CalendarEventIcon />
      </LiteButton>
      <LiteButton type="link" size="sm" @click="emit('openFilter')">
        <FunnelIconFill class="!tw-text-green-700" v-if="filtering" />
        <FunnelIcon v-else />
      </LiteButton>
    </div>
    <Modal
      v-if="oversizedPhoto"
      title="File Too Big"
      secondary-button-label="Cancel"
      @close="oversizedPhoto = undefined"
      @cancel="oversizedPhoto = undefined"
      @ok="confirmOversizedPhoto"
    >
      This file is larger than 5 MB. Upload anyway?
    </Modal>
  </div>
</template>

<script setup lang="ts">
import { ref, shallowRef } from "vue";
import LiteButton from "@/gui/ui/LiteButton.vue";
import Modal from "@/gui/ui/Modal.vue";
import CalendarEventIcon from "@/gui/ui/icons/CalendarEvent.vue";
import CameraPlusIcon from "@/gui/ui/icons/CameraPlus.vue";
import FunnelIcon from "@/gui/ui/icons/Funnel.vue";
import FunnelIconFill from "@/gui/ui/icons/FunnelFill.vue";
import { compressImage, maxAttachmentSize } from "@/gui/composables/useRecordAttachments";
import { setCreatedTransactionId } from "@/state/created-transaction";
import { withLoading } from "@/state/loading";
import { createPhotoTransaction } from "@/transaction";

type TransactionLink = {
  id: string;
  label: string;
};

defineProps<{
  filtering: boolean;
  selected: TransactionLink | null;
  created: TransactionLink | null;
}>();

const emit = defineEmits<{
  selectDate: [];
  openFilter: [];
  show: [id: string];
}>();
const photoInput = ref<HTMLInputElement>();
const oversizedPhoto = shallowRef<File>();

const savePhoto = async (photo: File) => {
  setCreatedTransactionId(await createPhotoTransaction(photo));
};

const takePhoto = async (event: Event) => {
  const input = event.target as HTMLInputElement;
  const photo = input.files?.[0];
  input.value = "";
  if (photo === undefined) {
    return;
  }
  await withLoading(async () => {
    // A photo that cannot be compressed is offered as it is
    const file = photo.size > maxAttachmentSize ? await compressImage(photo).catch(() => photo) : photo;
    if (file.size > maxAttachmentSize) {
      oversizedPhoto.value = file;
      return;
    }
    await savePhoto(file);
  });
};

const confirmOversizedPhoto = async () => {
  const photo = oversizedPhoto.value;
  oversizedPhoto.value = undefined;
  if (photo !== undefined) {
    await withLoading(() => savePhoto(photo));
  }
};
</script>