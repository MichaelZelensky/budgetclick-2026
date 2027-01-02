import { computed, ref, unref, type Ref } from "vue";
import { getAttachment } from "@/data-flow";
import { useRecordAttachments } from "@/gui/composables/useRecordAttachments";
import { NotificationVariant, showNotification } from "@/state/notification";
import { getState } from "@/state/state";
import { decodeBlob } from "@/utils/data";
import { generateEntityId } from "@/utils/entity";

export type RecordAttachment = {
  id: string;
  name: string;
  type: string;
  url: string;
  deleted: boolean;
  size: number;
  file?: File;
};

type Options = {
  onAdded: () => void;
  // Stored attachments are marked as deleted instead of being dropped
  isStored?: (id: string) => boolean;
};

const formatFileSize = (size: number): string =>
  size < 1024 * 1024
    ? `${(size / 1024).toFixed(1)} KB`
    : `${(size / (1024 * 1024)).toFixed(2)} MB`;

export const useRecordAttachmentList = (
  attachments: Ref<RecordAttachment[]>,
  { onAdded, isStored }: Options,
) => {
  const showRemoveModal = ref(false);
  const idToRemove = ref<string | undefined>();

  const getFile = async (attachment: RecordAttachment): Promise<File> => {
    if (attachment.file !== undefined) {
      return attachment.file;
    }

    const data = await getAttachment(attachment.id).catch((error: unknown) => {
      if (!getState().isOnline) {
        showNotification({
          message: "Attachment cannot be loaded in offline",
          isBlocking: false,
          variant: NotificationVariant.Offline,
          actions: [],
        });
      }
      throw error;
    });

    return new File([decodeBlob(data.data)], data.name, { type: data.type });
  };

  const replaceFile = (attachment: RecordAttachment, file: File): void => {
    const current = attachments.value.find(item => item.id === attachment.id);

    if (current === undefined) {
      return;
    }

    URL.revokeObjectURL(current.url);
    current.name = file.name;
    current.type = file.type;
    current.file = file;
    current.size = file.size;
    current.url = URL.createObjectURL(file);
  };

  const base = useRecordAttachments<RecordAttachment>({
    attachments,
    createAttachment: file => ({
      id: generateEntityId("f").slice(2),
      name: file.name,
      type: file.type,
      file,
      url: URL.createObjectURL(file),
      deleted: false,
      size: file.size,
    }),
    isDuplicate: (attachment, file) =>
      !attachment.deleted
      && attachment.name === file.name
      && attachment.type === file.type,
    onAttachmentAdded: onAdded,
    prepareAttachments: async () => {
      await Promise.all(
        attachments.value.map(async attachment => {
          if (attachment.file !== undefined || attachment.type !== "") {
            return;
          }

          // Offline, an attachment that is not cached must not stop new ones from being added
          const data = await getAttachment(attachment.id).catch((error: unknown) => {
            if (getState().isOnline) {
              throw error;
            }
            return null;
          });
          if (data === null) {
            return;
          }
          attachment.name = data.name;
          attachment.type = data.type;
          attachment.size = decodeBlob(data.data).byteLength;
        }),
      );
    },
    getFile,
    replaceFile,
  });

  const editAttachment = async (attachment: RecordAttachment): Promise<void> => {
    base.editImage(await getFile(attachment), editedFile => {
      replaceFile(attachment, editedFile);
    });
  };

  const requestRemove = (id: string): void => {
    idToRemove.value = id;
    showRemoveModal.value = true;
  };

  const confirmRemove = (): void => {
    const attachment = attachments.value.find(item => item.id === idToRemove.value);

    if (attachment === undefined) {
      return;
    }

    URL.revokeObjectURL(attachment.url);

    if (isStored?.(attachment.id)) {
      attachment.deleted = true;
    } else {
      attachments.value = attachments.value.filter(item => item.id !== attachment.id);
    }

    idToRemove.value = undefined;
    showRemoveModal.value = false;
  };

  const attachmentProps = computed(() => ({
    attachments: attachments.value.filter(item => !item.deleted),
    showDuplicateAttachmentModal: unref(base.showDuplicateAttachmentModal),
    showAttachmentSizeModal: unref(base.showAttachmentSizeModal),
    showCompressModal: unref(base.showCompressModal),
    showCompressNoGainModal: unref(base.showCompressNoGainModal),
    showRemoveAttachmentModal: showRemoveModal.value,
    pendingOversizedImage: unref(base.pendingOversizedImage),
    attachmentToCompress: unref(base.attachmentToCompress),
    attachmentToRemoveItem: attachments.value.find(item => item.id === idToRemove.value),
    formatAttachmentSize: formatFileSize,
  }));

  const attachmentEvents = {
    select: base.selectAttachments,
    compress: base.requestCompressAttachment,
    edit: editAttachment,
    remove: requestRemove,
    closeDuplicate: () => { base.showDuplicateAttachmentModal.value = false; },
    closeAttachmentSize: base.closeAttachmentSizeModal,
    editOversizedImage: base.editOversizedImage,
    cancelCompress: base.cancelCompressAttachment,
    confirmCompress: base.confirmCompressAttachment,
    closeCompressNoGain: () => { base.showCompressNoGainModal.value = false; },
    closeRemove: () => { showRemoveModal.value = false; },
    confirmRemove,
  };

  return { attachmentProps, attachmentEvents, getFile };
};