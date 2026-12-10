<template>
  <div class="tw-grid tw-gap-2">
    <div>
      <input ref="fileInput" type="file" multiple class="tw-hidden" @change="emit('select', $event)" />
      <LiteButton @click="openFilePicker">
        <span class="tw-flex tw-items-center tw-gap-1">
          <PlusLg :size="14" class="tw-text-green-600" />
          Add files
        </span>
      </LiteButton>
    </div>
    <div
      v-if="attachments.length > 0"
      class="tw-grid tw-grid-cols-[auto_minmax(0,1fr)_auto_auto] tw-items-center tw-gap-x-3 tw-gap-y-1"
    >
      <template v-for="attachment in attachments" :key="attachment.id">
        <AttachmentTypeIcon :type="attachment.type" :name="attachment.name" :size="18" />
        <a
          :href="attachment.url"
          :title="attachment.name"
          target="_blank"
          rel="noopener"
          class="tw-truncate"
          @click="emit('open', attachment, $event)"
        >
          {{ getTruncatedFileName(attachment.name) }}
        </a>
        <span class="tw-text-right tw-text-sm tw-text-gray-500">
          {{ attachment.size > 0 ? formatFileSize(attachment.size) : "-" }}
        </span>
        <div class="tw-flex tw-items-center tw-justify-end tw-gap-1">
          <LiteButton
            v-if="isSupportedImage(attachment.type)"
            title="Compress"
            aria-label="Compress"
            @click="emit('compress', attachment)"
          >
            <FileEarmarkZip :size="14" />
          </LiteButton>
          <LiteButton
            v-if="isSupportedImage(attachment.type)"
            @click="emit('edit', attachment)"
          >
            <PencilSquare :size="14" />
          </LiteButton>
          <LiteButton
            title="Remove"
            aria-label="Remove"
            @click="emit('remove', attachment.id)"
          >
            <X :size="14" class="tw-text-red-600" />
          </LiteButton>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts" generic="T extends AttachmentItem">
import { ref } from "vue";
import LiteButton from "@/gui/ui/LiteButton.vue";
import AttachmentTypeIcon from "@/gui/views/dashboard/AttachmentTypeIcon.vue";
import { isSupportedImage } from "@/gui/composables/useRecordAttachments";
import FileEarmarkZip from "@/gui/icons/FileEarmarkZip.vue";
import PencilSquare from "@/gui/icons/PencilSquare.vue";
import PlusLg from "@/gui/icons/PlusLg.vue";
import X from "@/gui/icons/X.vue";

type AttachmentItem = {
  id: string;
  name: string;
  type: string;
  url: string;
  size: number;
};

defineProps<{
  attachments: T[];
}>();
const emit = defineEmits<{
  select: [event: Event];
  open: [attachment: T, event: MouseEvent];
  compress: [attachment: T];
  edit: [attachment: T];
  remove: [id: string];
}>();
const fileNameMaxLength = 32;
const fileInput = ref<HTMLInputElement>();

const openFilePicker = () => {
  fileInput.value?.click();
};

const getTruncatedFileName = (name: string) => {
  if (name.length <= fileNameMaxLength) {
    return name;
  }
  const dotIndex = name.lastIndexOf(".");
  const extension = dotIndex > 0 ? name.slice(dotIndex) : "";
  return `${name.slice(0, fileNameMaxLength - extension.length - 4)}...${extension === "" ? "" : ` ${extension}`}`;
};

const formatFileSize = (size: number) =>
  size < 1024 * 1024
    ? `${Math.max(1, Math.round(size / 1024))} KB`
    : `${(size / (1024 * 1024)).toFixed(1)} MB`;
</script>