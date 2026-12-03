import { computed, ref, type Ref } from "vue";
import { useRouter } from "vue-router";
import { startImageEditor } from "@/state/imageEditor";

type AttachmentBase = {
  id: string;
  name: string;
  type: string;
  url: string;
};

type Options<T extends AttachmentBase> = {
  attachments: Ref<T[]>;
  createAttachment: (file: File) => T;
  isDuplicate: (attachment: T, file: File) => boolean;
  onAttachmentAdded: () => void;
  prepareAttachments?: () => Promise<void>;
};

const maxAttachmentSize = 5 * 1024 * 1024;
const supportedImageTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/bmp",
];

export const isSupportedImage = (type: string): boolean =>
  supportedImageTypes.includes(type);

export const getShortFileName = (fileName: string): string => {
  if (fileName.length <= 50) {
    return fileName;
  }

  const extensionIndex = fileName.lastIndexOf(".");
  const extension = extensionIndex > 0 ? fileName.slice(extensionIndex) : "";
  const name = extensionIndex > 0 ? fileName.slice(0, extensionIndex) : fileName;
  const availableNameLength = 50 - extension.length - 3;

  return availableNameLength > 0
    ? `${name.slice(0, availableNameLength)}...${extension}`
    : `${fileName.slice(0, 47)}...`;
};

export const useRecordAttachments = <T extends AttachmentBase>(
  options: Options<T>,
) => {
  const router = useRouter();
  const showDuplicateAttachmentModal = ref(false);
  const showAttachmentSizeModal = ref(false);
  const pendingOversizedImages = ref<File[]>([]);
  const pendingOversizedImage = computed(
    () => pendingOversizedImages.value[0],
  );

  const addAttachment = (file: File): void => {
    const duplicate = options.attachments.value.some(
      attachment => options.isDuplicate(attachment, file),
    );

    if (duplicate) {
      showDuplicateAttachmentModal.value = true;
      return;
    }

    options.attachments.value = [
      ...options.attachments.value,
      options.createAttachment(file),
    ];

    options.onAttachmentAdded();
  };

  const editImage = (
    file: File,
    onEdited: (file: File) => void = addAttachment,
    onCancel: () => void = () => undefined,
  ): void => {
    startImageEditor(
      file,
      router.currentRoute.value.fullPath,
      onEdited,
      onCancel,
    );

    void router.push("/editor");
  };

  const advanceOversizedImageQueue = (): void => {
    pendingOversizedImages.value = pendingOversizedImages.value.slice(1);
    showAttachmentSizeModal.value = pendingOversizedImages.value.length > 0;
  };

  const closeAttachmentSizeModal = (): void => {
    if (pendingOversizedImages.value.length > 0) {
      advanceOversizedImageQueue();
      return;
    }

    showAttachmentSizeModal.value = false;
  };

  const editOversizedImage = (): void => {
    const file = pendingOversizedImage.value;

    if (file === undefined) {
      return;
    }

    showAttachmentSizeModal.value = false;

    const finishCurrentImage = (): void => {
      advanceOversizedImageQueue();
    };

    editImage(
      file,
      editedFile => {
        addAttachment(editedFile);
        finishCurrentImage();
      },
      finishCurrentImage,
    );
  };

  const selectAttachments = async (event: Event): Promise<void> => {
    const input = event.target as HTMLInputElement;

    if (input.files === null) {
      return;
    }

    await options.prepareAttachments?.();

    const selectedFiles = Array.from(input.files);
    const oversizedImages = selectedFiles.filter(
      file => file.size > maxAttachmentSize
        && supportedImageTypes.includes(file.type),
    );

    const selectedAttachments = selectedFiles.filter(file => {
      if (file.size > maxAttachmentSize) {
        return false;
      }

      const duplicate = options.attachments.value.some(
        attachment => options.isDuplicate(attachment, file),
      );

      if (duplicate) {
        showDuplicateAttachmentModal.value = true;
      }

      return !duplicate;
    });

    options.attachments.value = [
      ...options.attachments.value,
      ...selectedAttachments.map(options.createAttachment),
    ];

    pendingOversizedImages.value = [
      ...pendingOversizedImages.value,
      ...oversizedImages,
    ];

    if (
      pendingOversizedImages.value.length > 0
      || selectedFiles.some(file => file.size > maxAttachmentSize)
    ) {
      showAttachmentSizeModal.value = true;
    }

    input.value = "";
  };

  return {
    showDuplicateAttachmentModal,
    showAttachmentSizeModal,
    pendingOversizedImage,
    getShortFileName,
    closeAttachmentSizeModal,
    editOversizedImage,
    editImage,
    selectAttachments,
  };
};