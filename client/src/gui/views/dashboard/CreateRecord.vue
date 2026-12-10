<template>
  <DashboardWidget>
    <RecordTabs
      v-model="activeTab"
      mode="create"
      :has-attachments="attachments.length > 0"
      :has-comment="!!comment"
      :has-ext="!!categoryId || !!contractorId"
      class="tw--mx-4 tw--mt-4 tw-mb-4"
    />

    <div v-if="activeTab === 'main'" class="tw-grid tw-gap-1">
      <div class="tw-grid tw-grid-cols-2 tw-gap-2">
        <LiteInputField v-model="amount" type="number" :decimals="accountDecimals" :allow-negative="false" required />
        <LiteSelect v-model="accountId" :options="accountOptions" title="Account" />
      </div>

      <LiteInputField v-model="description" placeholder="Description" :maxlength="descriptionMaxLength" required />

      <div class="tw-grid tw-grid-cols-[1fr_auto] tw-items-end tw-gap-2">
        <LiteInputField
          :model-value="datetime"
          type="datetime-local"
          required
          @update:model-value="setDatetime"
        />
        <div v-if="isDatetimeEdited" class="tw-mb-2 tw-flex">
          <LiteButton @click="setCurrentDatetime">
            Now
          </LiteButton>
        </div>
      </div>

      <div class="tw-flex tw-items-center tw-gap-6">
        <LiteToggle v-model="isActual" :disabled="isFutureDate">
          Actual
        </LiteToggle>
        <LiteToggle
          :model-value="direction === 'in'"
          @update:model-value="setIncome"
        >
          Income
        </LiteToggle>
        <div class="tw-ml-auto">
          <LiteButton @click="saveRecord" variant="primary">
            Save
          </LiteButton>
        </div>
      </div>
    </div>

    <div v-if="activeTab === 'attachments'" class="tw-grid tw-gap-2 tw-pt-2">
      <input type="file" multiple @change="selectAttachments" />

      <div v-if="attachments.length > 0" class="tw-grid tw-gap-1">
        <div
          v-for="attachment in attachments"
          :key="attachment.id"
          class="tw-flex tw-items-center tw-gap-2"
        >
          <a :href="attachment.url" target="_blank" rel="noopener">
            {{ attachment.name }}
          </a>
          <span class="tw-text-sm tw-text-gray-500">
            {{ formatFileSize(attachment.size) }}
          </span>
          <LiteButton
            v-if="isSupportedImage(attachment.type)"
            title="Compress"
            aria-label="Compress"
            @click="requestCompressAttachment(attachment)"
          >
            <FileEarmarkZip :size="14" />
          </LiteButton>
          <LiteButton
            v-if="isSupportedImage(attachment.type)"
            @click="editAttachment(attachment)"
          >
            <PencilSquare :size="14" />
          </LiteButton>
          <LiteButton
            title="Remove"
            aria-label="Remove"
            @click="requestRemoveAttachment(attachment.id)"
          >
            ×
          </LiteButton>
        </div>
      </div>
      <div class="tw-flex tw-items-center tw-gap-6">
        <LiteButton @click="saveRecord" variant="primary" class="tw-ml-auto">
          Save
        </LiteButton>
      </div>
    </div>

    <div v-if="activeTab === 'ext'" class="tw-grid tw-gap-2 tw-pt-2">
      <LiteSelect v-model="categoryId" :options="categoryOptions" title="Category" />
      <LiteSelect v-model="contractorId" :options="contractorOptions" title="Contractor" />
      <div class="tw-flex tw-items-center tw-gap-6">
        <LiteButton @click="saveRecord" variant="primary" class="tw-ml-auto">
          Save
        </LiteButton>
      </div>
    </div>

    <div v-if="activeTab === 'comment'" class="tw-grid tw-gap-2 tw-pt-2">
      <LiteTextarea v-model="comment" placeholder="Comment" :rows="4" :maxlength="commentMaxLength" />
      <div class="tw-flex tw-items-center tw-gap-6">
        <LiteButton @click="saveRecord" variant="primary" class="tw-ml-auto">
          Save
        </LiteButton>
      </div>
    </div>

    <Modal
      v-if="showRequiredFieldsModal"
      title="Required Fields"
      @close="showRequiredFieldsModal = false"
      @ok="showRequiredFieldsModal = false"
    >
      Enter Amount, Description, and Date, or upload a document.
    </Modal>
    <Modal
      v-if="showDocumentOnlyModal"
      title="Save Document Only"
      secondary-button-label="Cancel"
      @close="showDocumentOnlyModal = false"
      @cancel="showDocumentOnlyModal = false"
      @ok="confirmSaveDocumentOnly"
    >
      Amount and Description are missing. Save only the document?
    </Modal>
    <Modal
      v-if="showDuplicateAttachmentModal"
      title="Duplicate Attachment"
      @close="showDuplicateAttachmentModal = false"
      @ok="showDuplicateAttachmentModal = false"
    >
      This attachment is already added.
    </Modal>
    <Modal
      v-if="showAttachmentSizeModal"
      title="Attachment Too Large"
      @close="closeAttachmentSizeModal"
      @ok="closeAttachmentSizeModal"
    >
      Attachments must be smaller than 5 MB.
      <div v-if="pendingOversizedImage" class="tw-mt-2 tw-break-all accent accent-info">
        {{ getShortFileName(pendingOversizedImage.name) }}
      </div>
      <LiteButton
        v-if="pendingOversizedImage"
        @click="editOversizedImage"
      >
        Edit image
      </LiteButton>
    </Modal>
    <Modal
      v-if="showCompressModal"
      title="Compress Image"
      secondary-button-label="Cancel"
      @close="cancelCompressAttachment"
      @cancel="cancelCompressAttachment"
      @ok="confirmCompressAttachment"
    >
      <div class="tw-grid tw-gap-2 tw-text-sm">
        <div v-if="attachmentToCompress" class="tw-break-all">
          <span class="accent accent-info">{{ getShortFileName(attachmentToCompress.name) }}</span>
          {{ formatFileSize(attachmentToCompress.size) }}
        </div>
        <div>Reduce the file size? The image will be resized and saved at lower quality. This can't be undone.</div>
      </div>
    </Modal>
    <Modal
      v-if="showCompressNoGainModal"
      title="Compress Image"
      @close="showCompressNoGainModal = false"
      @ok="showCompressNoGainModal = false"
    >
      This image can't be compressed further.
    </Modal>
    <Modal
      v-if="showRemoveAttachmentModal"
      title="Remove Attachment"
      secondary-button-label="Cancel"
      @close="showRemoveAttachmentModal = false"
      @cancel="showRemoveAttachmentModal = false"
      @ok="confirmRemoveAttachment"
    >
      <div class="tw-grid tw-gap-2 tw-text-sm">
        <div v-if="attachmentToRemoveItem" class="tw-break-all">
          <span class="accent accent-info">{{ getShortFileName(attachmentToRemoveItem.name) }}</span>
          {{ formatFileSize(attachmentToRemoveItem.size) }}
        </div>
        <div>Remove this attachment?</div>
      </div>
    </Modal>
  </DashboardWidget>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import DashboardWidget from "@/gui/views/dashboard/DashboardWidget.vue";
import LiteButton from "@/gui/ui/LiteButton.vue";
import LiteInputField from "@/gui/ui/LiteInputField.vue";
import LiteSelect from "@/gui/ui/lite-select/LiteSelect.vue";
import LiteTextarea from "@/gui/ui/LiteTextarea.vue";
import LiteToggle from "@/gui/ui/LiteToggle.vue";
import Modal from "@/gui/ui/Modal.vue";
import RecordTabs from "@/gui/views/dashboard/RecordTabs.vue";
import { saveAttachment } from "@/data-flow";
import { useDirtyGuard } from "@/gui/form-guard";
import { commentMaxLength, createTransaction, descriptionMaxLength } from "@/transaction";
import { getState } from "@/state/state";
import type { Option } from "@/gui/ui/lite-select/LiteSelect.types";
import type { TransactionDirection } from "@/types/data/Transaction";
import { generateEntityId } from "@/utils/entity";
import { encodeBlob } from "@/utils/data";
import { getLocalDatetime, isFutureDate as checkFutureDate } from "@/utils/date";
import { setLoadingOff, setLoadingOn } from "@/state/loading";
import { useRecordAttachments, isSupportedImage, getShortFileName } from "@/gui/composables/useRecordAttachments";
import FileEarmarkZip from "@/gui/icons/FileEarmarkZip.vue";
import PencilSquare from "@/gui/icons/PencilSquare.vue";

type Attachment = {
  id: string;
  name: string;
  type: string;
  file: File;
  url: string;
  size: number;
};
type Tab = "main" | "attachments" | "ext" | "comment";

const datetimeRefreshIntervalMs = 30_000;

const getNow = (): string => getLocalDatetime(new Date().toISOString());

const activeTab = ref<Tab>("main");
const description = ref("");
const amount = ref("");
const accountId = ref<string | undefined>(
  getState().referenceData.accounts?.accounts[0]?.id,
);
const categoryId = ref("");
const contractorId = ref("");
const comment = ref("");
const datetime = ref(getNow());
const isDatetimeEdited = ref(false);
const direction = ref<TransactionDirection>("out");
const isActual = ref(true);
const showRemoveAttachmentModal = ref(false);
const showRequiredFieldsModal = ref(false);
const showDocumentOnlyModal = ref(false);
const attachmentToRemove = ref<string | undefined>();
const attachments = ref<Attachment[]>([]);

const attachmentToRemoveItem = computed(() =>
  attachments.value.find(item => item.id === attachmentToRemove.value),
);

const replaceAttachmentFile = (attachment: Attachment, file: File): void => {
  const currentAttachment = attachments.value.find(
    item => item.id === attachment.id,
  );

  if (currentAttachment === undefined) {
    return;
  }

  URL.revokeObjectURL(currentAttachment.url);
  currentAttachment.file = file;
  currentAttachment.name = file.name;
  currentAttachment.type = file.type;
  currentAttachment.size = file.size;
  currentAttachment.url = URL.createObjectURL(file);
};

const {
  showDuplicateAttachmentModal,
  showAttachmentSizeModal,
  showCompressModal,
  showCompressNoGainModal,
  attachmentToCompress,
  pendingOversizedImage,
  closeAttachmentSizeModal,
  editOversizedImage,
  editImage,
  selectAttachments,
  requestCompressAttachment,
  cancelCompressAttachment,
  confirmCompressAttachment,
} = useRecordAttachments<Attachment>({
  attachments,
  createAttachment: file => ({
    id: generateEntityId("f").slice(2),
    name: file.name,
    type: file.type,
    file,
    url: URL.createObjectURL(file),
    size: file.size,
  }),
  isDuplicate: (attachment, file) =>
    attachment.name === file.name && attachment.type === file.type,
  onAttachmentAdded: () => {
    activeTab.value = "attachments";
  },
  getFile: async attachment => attachment.file,
  replaceFile: replaceAttachmentFile,
});

useDirtyGuard(() =>
  String(amount.value) !== ""
  || description.value !== ""
  || comment.value !== ""
  || categoryId.value !== ""
  || contractorId.value !== ""
  || attachments.value.length > 0
);

const isFutureDate = computed(() => checkFutureDate(datetime.value));

watch(isFutureDate, value => {
  if (value) {
    isActual.value = false;
  }
});

const accountOptions = computed<Option[]>(() =>
  getState().referenceData.accounts?.accounts.map(account => ({
    value: account.id,
    text: account.name,
  })) ?? []
);

const accountDecimals = computed(() =>
  getState().referenceData.accounts?.accounts.find(x => x.id === accountId.value)?.decimals ?? 2
);

const categoryOptions = computed<Option[]>(() => [
  { value: "", text: "Select category" },
  ...(getState().referenceData.categories?.categories.map(category => ({
    value: category.id,
    text: category.name,
  })) ?? []),
]);

const contractorOptions = computed<Option[]>(() => [
  { value: "", text: "Select contractor" },
  ...(getState().referenceData.contractors?.contractors.map(contractor => ({
    value: contractor.id,
    text: contractor.name,
  })) ?? []),
]);

const setDatetime = (value: unknown): void => {
  datetime.value = typeof value === "string" ? value : "";
  isDatetimeEdited.value = true;
};

const setCurrentDatetime = (): void => {
  datetime.value = getNow();
  isDatetimeEdited.value = false;
};

const refreshDatetime = (): void => {
  if (!isDatetimeEdited.value) {
    datetime.value = getNow();
  }
};

const onVisibilityChange = (): void => {
  if (document.visibilityState === "visible") {
    refreshDatetime();
  }
};

let refreshTimerId: number | undefined;

onMounted(() => {
  refreshTimerId = window.setInterval(refreshDatetime, datetimeRefreshIntervalMs);
  window.addEventListener("focus", refreshDatetime);
  document.addEventListener("visibilitychange", onVisibilityChange);
});

onBeforeUnmount(() => {
  window.clearInterval(refreshTimerId);
  window.removeEventListener("focus", refreshDatetime);
  document.removeEventListener("visibilitychange", onVisibilityChange);
});

const formatFileSize = (size: number): string =>
  size < 1024 * 1024
    ? `${(size / 1024).toFixed(1)} KB`
    : `${(size / (1024 * 1024)).toFixed(2)} MB`;

const editAttachment = (attachment: Attachment): void => {
  editImage(attachment.file, editedFile => {
    replaceAttachmentFile(attachment, editedFile);
  });
};

const setIncome = (value: boolean): void => {
  direction.value = value ? "in" : "out";
};

const requestRemoveAttachment = (id: string): void => {
  attachmentToRemove.value = id;
  showRemoveAttachmentModal.value = true;
};

const confirmRemoveAttachment = (): void => {
  if (attachmentToRemove.value === undefined) {
    return;
  }

  const attachment = attachments.value.find(
    item => item.id === attachmentToRemove.value,
  );

  if (attachment !== undefined) {
    URL.revokeObjectURL(attachment.url);
    attachments.value = attachments.value.filter(
      item => item.id !== attachmentToRemove.value,
    );
  }

  attachmentToRemove.value = undefined;
  showRemoveAttachmentModal.value = false;
};

const saveRecord = async (): Promise<void> => {
  const hasAmount = String(amount.value).trim() !== "";
  const hasDescription = description.value.trim() !== "";
  const hasDate = datetime.value.trim() !== "";
  const hasDocument = attachments.value.length > 0;
  const hasTransactionFields = hasAmount && hasDescription && hasDate;

  if (!hasTransactionFields && !hasDocument) {
    showRequiredFieldsModal.value = true;
    return;
  }

  if (!hasTransactionFields && hasDocument) {
    if (!hasAmount && !hasDescription) {
      showDocumentOnlyModal.value = true;
      return;
    }

    showRequiredFieldsModal.value = true;
    return;
  }

  await persistRecord();
};

const confirmSaveDocumentOnly = async (): Promise<void> => {
  showDocumentOnlyModal.value = false;
  amount.value = "0";
  description.value = `File: ${attachments.value[0].name}`;
  setCurrentDatetime();
  await persistRecord();
};

const persistRecord = async (): Promise<void> => {
  if (accountId.value === undefined) {
    throw new Error("Required fields are missing");
  }

  const loadingId = setLoadingOn();
  try {
    for (const attachment of attachments.value) {
      await saveAttachment(attachment.id, {
        name: attachment.name,
        type: attachment.type,
        data: encodeBlob(await attachment.file.arrayBuffer()),
      });
    }

    await createTransaction({
      direction: direction.value,
      amount: Number(amount.value),
      accountId: accountId.value,
      description: description.value.trim(),
      datetime: datetime.value,
      attachments: attachments.value.map(attachment => ({
        id: attachment.id,
      })),
      categoryId: categoryId.value,
      contractorId: contractorId.value,
      isActual: isFutureDate.value ? false : isActual.value,
      comment: comment.value,
    });

    resetForm();
  } finally {
    setLoadingOff(loadingId);
  }
};

const resetForm = () => {
  attachments.value.forEach(attachment => URL.revokeObjectURL(attachment.url));
  description.value = "";
  amount.value = "";
  setCurrentDatetime();
  direction.value = "out";
  isActual.value = true;
  categoryId.value = "";
  contractorId.value = "";
  comment.value = "";
  attachments.value = [];
};
</script>