import { computed, ref, shallowRef, type Ref } from "vue";
import { useRouter } from "vue-router";
import { startImageEditor } from "@/state/imageEditor";
import { withLoading } from "@/state/loading";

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
  getFile: (attachment: T) => Promise<File>;
  replaceFile: (attachment: T, file: File) => void;
};

export const maxAttachmentSize = 5 * 1024 * 1024;
const compressMaxDimension = 2048;
const compressQuality = 0.8;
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

export const compressImage = async (file: File): Promise<File> => {
  const bitmap = await createImageBitmap(file);

  try {
    const scale = Math.min(
      1,
      compressMaxDimension / Math.max(bitmap.width, bitmap.height),
    );
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d");

    if (context === null) {
      throw new Error("Canvas is not supported");
    }

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, width, height);

    const blob = await new Promise<Blob | null>(resolve =>
      canvas.toBlob(resolve, "image/jpeg", compressQuality),
    );

    if (blob === null) {
      throw new Error("Image compression failed");
    }

    const extensionIndex = file.name.lastIndexOf(".");
    const baseName = extensionIndex > 0 ? file.name.slice(0, extensionIndex) : file.name;

    return new File([blob], `${baseName}.jpg`, {
      type: "image/jpeg",
      lastModified: Date.now(),
    });
  } finally {
    bitmap.close();
  }
};

const compressOversizedImage = async (file: File) => {
  if (file.size <= maxAttachmentSize || file.type === "image/gif" || !isSupportedImage(file.type)) {
    return file;
  }

  try {
    return await compressImage(file);
  } catch {
    return file;
  }
};

export const useRecordAttachments = <T extends AttachmentBase>(
  options: Options<T>,
) => {
  const router = useRouter();
  const showDuplicateAttachmentModal = ref(false);
  const showAttachmentSizeModal = ref(false);
  const showCompressModal = ref(false);
  const showCompressNoGainModal = ref(false);
  const attachmentToCompress = shallowRef<T | undefined>(undefined);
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

  const requestCompressAttachment = (attachment: T): void => {
    attachmentToCompress.value = attachment;
    showCompressModal.value = true;
  };

  const cancelCompressAttachment = (): void => {
    attachmentToCompress.value = undefined;
    showCompressModal.value = false;
  };

  const confirmCompressAttachment = async (): Promise<void> => {
    const attachment = attachmentToCompress.value;
    showCompressModal.value = false;
    attachmentToCompress.value = undefined;

    if (attachment === undefined) {
      return;
    }

    await withLoading(async () => {
      const file = await options.getFile(attachment);
      const compressedFile = await compressImage(file);

      if (compressedFile.size >= file.size) {
        showCompressNoGainModal.value = true;
        return;
      }

      options.replaceFile(attachment, compressedFile);
    });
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

  const editOversizedImage = (
    action: "edit" | "compress" = "edit",
  ): void => {
    const file = pendingOversizedImage.value;

    if (file === undefined) {
      return;
    }

    if (action === "compress") {
      void withLoading(async () => {
        const compressedFile = await compressImage(file);

        if (compressedFile.size >= file.size) {
          showCompressNoGainModal.value = true;
          return;
        }

        if (compressedFile.size <= maxAttachmentSize) {
          addAttachment(compressedFile);
          advanceOversizedImageQueue();
          return;
        }

        pendingOversizedImages.value = [
          compressedFile,
          ...pendingOversizedImages.value.slice(1),
        ];
      });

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

    const files = Array.from(input.files);
    const selectedFiles = await withLoading(async () => {
      const compressedFiles: File[] = [];
      for (const file of files) {
        compressedFiles.push(await compressOversizedImage(file));
      }
      return compressedFiles;
    });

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
    showCompressModal,
    showCompressNoGainModal,
    attachmentToCompress,
    pendingOversizedImage,
    getShortFileName,
    closeAttachmentSizeModal,
    editOversizedImage,
    editImage,
    selectAttachments,
    requestCompressAttachment,
    cancelCompressAttachment,
    confirmCompressAttachment,
  };
};
