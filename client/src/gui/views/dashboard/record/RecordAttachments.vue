<template>
  <div>
    <div v-show="visible" class="tw-grid tw-gap-2">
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
          <AttachmentTypeIcon :type="attachment.type" :name="attachment.name" :size="18" @click="emit('open', attachment, $event)" class="tw-cursor-pointer" />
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
            <LiteButton title="Remove" aria-label="Remove" variant="danger" @click="emit('remove', attachment.id)">
              <X :size="14" />
            </LiteButton>
          </div>
        </template>
      </div>
    </div>
    <Modal
      v-if="showDuplicateAttachmentModal"
      title="Duplicate Attachment"
      @close="emit('closeDuplicate')"
      @ok="emit('closeDuplicate')"
    >
      This attachment is already added.
    </Modal>
    <Modal
      v-if="showAttachmentSizeModal"
      title="File Too Big"
      secondary-button-label="Cancel"
      @close="emit('closeAttachmentSize')"
      @cancel="emit('closeAttachmentSize')"
      @ok="emit('editOversizedImage', 'upload')"
    >
      This file is larger than 5 MB. Upload anyway?
      <div v-if="pendingOversizedImage" class="tw-mt-2 tw-break-all accent accent-info">
        {{ getShortFileName(pendingOversizedImage.name) }}
      </div>
      <div v-if="pendingOversizedImage && isSupportedImage(pendingOversizedImage.type)" class="tw-flex tw-gap-2">
        <LiteButton @click="emit('editOversizedImage', 'edit')">
          Edit
        </LiteButton>
        <LiteButton @click="emit('editOversizedImage', 'compress')">
          Compress
        </LiteButton>
      </div>
    </Modal>
    <Modal
      v-if="showCompressModal"
      title="Compress Image"
      secondary-button-label="Cancel"
      @close="emit('cancelCompress')"
      @cancel="emit('cancelCompress')"
      @ok="emit('confirmCompress')"
    >
      <div class="tw-grid tw-gap-2 tw-text-sm">
        <FileEarmarkZip class="tw-mx-auto tw-h-10 tw-w-10 tw-text-yellow-500" aria-hidden="true" />
        <div v-if="attachmentToCompress" class="tw-break-all">
          <span class="accent accent-info">{{ getShortFileName(attachmentToCompress.name) }}</span>
          {{ formatAttachmentSize(attachmentToCompress.size) }}
        </div>
        <div>Reduce the file size? The image will be resized and saved at lower quality. This can't be undone.</div>
      </div>
    </Modal>
    <Modal
      v-if="showCompressNoGainModal"
      title="Compress Image"
      @close="emit('closeCompressNoGain')"
      @ok="emit('closeCompressNoGain')"
    >
      This image can't be compressed further.
    </Modal>
    <Modal
      v-if="showRemoveAttachmentModal"
      title=""
      secondary-button-label="Cancel"
      @close="emit('closeRemove')"
      @cancel="emit('closeRemove')"
      @ok="emit('confirmRemove')"
    >
      <div class="tw-grid tw-gap-2 tw-text-sm">
        <FileEarmarkX class="tw-mx-auto tw-h-10 tw-w-10 tw-text-red-500" aria-hidden="true" />
        <div v-if="attachmentToRemoveItem" class="tw-break-all">
          <span class="accent accent-info">{{ getShortFileName(attachmentToRemoveItem.name) }}</span>
          {{ formatAttachmentSize(attachmentToRemoveItem.size) }}
        </div>
        <p>Remove this attachment? The action is irreversible.</p>
      </div>
    </Modal>
  </div>
</template>

<script setup lang="ts" generic="T extends {
  id: string;
  name: string;
  type: string;
  url: string;
  size: number;
}">
import { ref } from "vue";
import LiteButton from "@/gui/ui/LiteButton.vue";
import Modal from "@/gui/ui/Modal.vue";
import InlineAlert from "@/gui/ui/InlineAlert.vue";
import AttachmentTypeIcon from "@/gui/views/dashboard/record/AttachmentTypeIcon.vue";
import { getShortFileName, isSupportedImage } from "@/gui/composables/useRecordAttachments";
import FileEarmarkZip from "@/gui/ui/icons/FileEarmarkZip.vue";
import FileEarmarkX from "@/gui/ui/icons/FileEarmarkX.vue";
import PencilSquare from "@/gui/ui/icons/PencilSquare.vue";
import PlusLg from "@/gui/ui/icons/PlusLg.vue";
import X from "@/gui/ui/icons/XLg.vue";

type Props<T> = {
  attachments: T[];
  visible: boolean;
  showDuplicateAttachmentModal: boolean;
  showAttachmentSizeModal: boolean;
  showCompressModal: boolean;
  showCompressNoGainModal: boolean;
  showRemoveAttachmentModal: boolean;
  pendingOversizedImage?: File;
  attachmentToCompress?: T;
  attachmentToRemoveItem?: T;
  formatAttachmentSize: (size: number) => string;
};

defineProps<Props<T>>();
const emit = defineEmits<{
  select: [event: Event];
  open: [attachment: T, event: MouseEvent];
  compress: [attachment: T];
  edit: [attachment: T];
  remove: [id: string];
  closeDuplicate: [];
  closeAttachmentSize: [];
  editOversizedImage: [action: "edit" | "compress" | "upload"];
  cancelCompress: [];
  confirmCompress: [];
  closeCompressNoGain: [];
  closeRemove: [];
  confirmRemove: [];
}>();
const fileNameMaxLength = 32;
const fileInput = ref<HTMLInputElement>();

const formatFileSize = (size: number) =>
  size < 1024 * 1024
    ? `${Math.max(1, Math.round(size / 1024))} KB`
    : `${(size / (1024 * 1024)).toFixed(1)} MB`;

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
</script>