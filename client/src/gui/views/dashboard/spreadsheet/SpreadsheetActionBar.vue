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
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import LiteButton from "@/gui/ui/LiteButton.vue";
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

const takePhoto = async (event: Event) => {
  const input = event.target as HTMLInputElement;
  const photo = input.files?.[0];
  input.value = "";
  if (photo === undefined) {
    return;
  }
  await withLoading(async () => {
    const file = photo.size > maxAttachmentSize ? await compressImage(photo) : photo;
    setCreatedTransactionId(await createPhotoTransaction(file));
  });
};
</script>
