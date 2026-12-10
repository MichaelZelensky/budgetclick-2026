<template>
  <DashboardWidget>
    <RecordTabs
      v-model="activeTab"
      mode="edit"
      :has-attachments="attachments.length > 0"
      :has-comment="!!comment"
      :has-recurrence="!!originalTransaction.recurrenceId"
      :has-ext="!!originalTransaction.categoryId || !!originalTransaction.contractorId"
      class="tw--mx-4 tw--mt-4 tw-mb-4"
      @new="$emit('new')"
    />

    <div v-if="activeTab === 'main'" class="tw-grid tw-gap-1">
      <div class="tw-grid tw-grid-cols-2 tw-gap-2">
        <LiteInputField v-model="amount" type="number" :decimals="accountDecimals" :allow-negative="false" required />
        <LiteSelect v-model="accountId" :options="accountOptions" title="Account" disabled />
      </div>

      <LiteInputField v-model="description" placeholder="Description" :maxlength="200" required />

      <LiteInputField v-model="datetime" type="datetime-local" required />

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

        <div class="tw-ml-auto tw-flex tw-items-center tw-gap-2">
          <LiteButton @click="showDeleteModal = true">
            Delete
          </LiteButton>

          <LiteButton @click="saveRecordNoArgs" variant="primary">
            Save
          </LiteButton>
        </div>
      </div>
    </div>

    <div v-if="activeTab === 'attachments'" class="tw-grid tw-gap-2 tw-pt-2">
      <input type="file" multiple @change="selectAttachments" />

      <div v-if="attachments.some(attachment => !attachment.deleted)" class="tw-grid tw-gap-1">
        <div
          v-for="attachment in attachments.filter(item => !item.deleted)"
          :key="attachment.id"
          class="tw-flex tw-items-center tw-gap-2"
        >
          <a
            :href="attachment.url"
            target="_blank"
            rel="noopener"
            @click="openAttachment(attachment, $event)"
          >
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
        <LiteButton @click="saveRecordNoArgs" variant="primary" class="tw-ml-auto">
          Save
        </LiteButton>
      </div>
    </div>

    <div v-if="activeTab === 'ext'" class="tw-grid tw-gap-2 tw-pt-2">
      <LiteSelect v-model="categoryId" :options="categoryOptions" title="Category" />
      <LiteSelect v-model="contractorId" :options="contractorOptions" title="Contractor" />
      <div class="tw-flex tw-items-center tw-gap-6">
        <LiteButton @click="saveRecordNoArgs" variant="primary" class="tw-ml-auto">
          Save
        </LiteButton>
      </div>
    </div>

    <div v-if="activeTab === 'comment'" class="tw-grid tw-gap-2 tw-pt-2">
      <LiteTextarea v-model="comment" placeholder="Comment" :rows="4" :maxlength="2000" />
      <div class="tw-flex tw-items-center tw-gap-6">
        <LiteButton @click="saveRecordNoArgs" variant="primary" class="tw-ml-auto">
          Save
        </LiteButton>
      </div>
    </div>

    <div v-if="activeTab === 'recurrence'" class="tw-grid tw-gap-2 tw-pt-2">
      <template v-if="originalTransaction.recurrenceId">
        <p v-if="recurrence">{{ describeRecurrence(recurrence) }}</p>
        <p v-else>Recurrence not found</p>
        <LiteButton v-if="recurrence" @click="editRecurrence">
          Edit recurrence
        </LiteButton>
      </template>
      <LiteButton v-else @click="makeRecurrent">
        Make recurrent
      </LiteButton>
    </div>

    <Modal
      v-if="showDateChangeModal"
      title="Change Date?"
      secondary-button-label="Cancel"
      @close="showDateChangeModal = false"
      @cancel="showDateChangeModal = false"
      @ok="confirmDateChange"
    >
      <div class="tw-grid tw-gap-2 tw-text-sm">
        <div class="tw-break-all">
          <span class="accent accent-neutral tw-font-normal">{{ formatNumber(originalTransaction.amount, accountDecimals) }} {{ accountCurrency }}</span>
          {{ getShortDescription(originalTransaction.description) }}
        </div>
        <div class="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
          <span class="accent accent-neutral">{{ formatDate(originalTransaction.datetime) }}</span>
          <span class="tw-text-base tw-text-zinc-400">&rarr;</span>
          <span class="accent accent-info">{{ formatDate(datetime) }}</span>
        </div>
      </div>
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
        variant="primary"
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
    <Modal
      v-if="showDeleteModal"
      title="Delete Transaction"
      secondary-button-label="Cancel"
      @close="showDeleteModal = false"
      @cancel="showDeleteModal = false"
      @ok="confirmDeleteTransaction"
    >
      <div class="tw-grid tw-gap-2 tw-text-sm">
        <div class="tw-break-all">
          <span class="accent accent-neutral tw-font-normal">{{ formatNumber(originalTransaction.amount, accountDecimals) }} {{ accountCurrency }}</span>
          {{ getShortDescription(originalTransaction.description) }}
        </div>
        <div class="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
          <span class="accent accent-neutral">{{ formatDateTime(originalTransaction.datetime) }}</span>
          <span v-if="accountName" class="accent accent-neutral">{{ accountName }}</span>
        </div>
        <div class="tw-pt-1">Delete this transaction?</div>
      </div>
    </Modal>
  </DashboardWidget>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";
import DashboardWidget from "@/gui/views/dashboard/DashboardWidget.vue";
import LiteButton from "@/gui/ui/LiteButton.vue";
import LiteInputField from "@/gui/ui/LiteInputField.vue";
import LiteSelect from "@/gui/ui/lite-select/LiteSelect.vue";
import LiteToggle from "@/gui/ui/LiteToggle.vue";
import LiteTextarea from "@/gui/ui/LiteTextarea.vue";
import { getAttachment, saveAttachment, saveChunkData } from "@/data-flow";
import { useDirtyGuard } from "@/gui/form-guard";
import { dbGetAttachment } from "@/repository/attachment";
import { updateStatistics } from "@/stats";
import { updateBalance } from "@/balance";
import { describeRecurrence } from "@/recurrence";
import { commentMaxLength, createTransaction, deleteTransaction, descriptionMaxLength } from "@/transaction";
import { getState } from "@/state/state";
import type { Option } from "@/gui/ui/lite-select/LiteSelect.types";
import type { Transaction, TransactionDirection } from "@/types/data/Transaction";
import Modal from "@/gui/ui/Modal.vue";
import RecordTabs from "@/gui/views/dashboard/RecordTabs.vue";
import { generateEntityId } from "@/utils/entity";
import { decodeBlob, encodeBlob } from "@/utils/data";
import { getLocalDatetime, getLocalMonth, isFutureDate as checkFutureDate } from "@/utils/date";
import { formatNumber } from "@/utils/number";
import { setLoadingOff, setLoadingOn } from "@/state/loading";
import { useRecordAttachments, isSupportedImage, getShortFileName } from "@/gui/composables/useRecordAttachments";
import FileEarmarkZip from "@/gui/icons/FileEarmarkZip.vue";
import PencilSquare from "@/gui/icons/PencilSquare.vue";

type Attachment = {
  id: string;
  name: string;
  type: string;
  url: string;
  deleted: boolean;
  size: number;
  file?: File;
};
type Tab = "main" | "attachments" | "ext" | "comment" | "recurrence";

const router = useRouter();
const activeTab = ref<Tab>("main");
const props = defineProps<{
  transaction: Transaction;
}>();
const emit = defineEmits<{
  new: [];
}>();

const description = ref("");
const amount = ref("");
const accountId = ref<string | undefined>();
const categoryId = ref<string | undefined>();
const contractorId = ref<string | undefined>();
const comment = ref("");
const datetime = ref("");
const direction = ref<TransactionDirection>("out");
const isActual = ref(true);
const showDateChangeModal = ref(false);
const showRemoveAttachmentModal = ref(false);
const showDeleteModal = ref(false);
const attachmentToRemove = ref<string | undefined>();
const originalTransaction = ref(props.transaction);
const attachments = ref<Attachment[]>([]);
const baseline = ref("");
const isPopulating = ref(false);

const attachmentToRemoveItem = computed(() =>
  attachments.value.find(item => item.id === attachmentToRemove.value),
);

const getSnapshot = (): string => JSON.stringify([
  description.value,
  Number(amount.value),
  datetime.value,
  direction.value,
  isActual.value,
  categoryId.value ?? "",
  contractorId.value ?? "",
  comment.value,
  attachments.value.map(x => [x.id, x.deleted, x.file?.size, x.file?.lastModified]),
]);

const getAttachmentFile = async (attachment: Attachment): Promise<File> => {
  if (attachment.file !== undefined) {
    return attachment.file;
  }

  const data = await getAttachment(attachment.id);

  return new File([decodeBlob(data.data)], data.name, { type: data.type });
};

const replaceAttachmentFile = (attachment: Attachment, file: File): void => {
  const currentAttachment = attachments.value.find(
    item => item.id === attachment.id,
  );

  if (currentAttachment === undefined) {
    return;
  }

  URL.revokeObjectURL(currentAttachment.url);
  currentAttachment.name = file.name;
  currentAttachment.type = file.type;
  currentAttachment.file = file;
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
    deleted: false,
    size: file.size,
  }),
  isDuplicate: (attachment, file) =>
    !attachment.deleted
    && attachment.name === file.name
    && attachment.type === file.type,
  onAttachmentAdded: () => {
    activeTab.value = "attachments";
  },
  prepareAttachments: async () => {
    await Promise.all(
      attachments.value.map(async attachment => {
        if (attachment.type !== "") {
          return;
        }

        const data = await getAttachment(attachment.id);
        attachment.name = data.name;
        attachment.type = data.type;
        attachment.size = decodeBlob(data.data).byteLength;
      }),
    );
  },
  getFile: getAttachmentFile,
  replaceFile: replaceAttachmentFile,
});

const isFutureDate = computed(() => checkFutureDate(datetime.value));

watch(isFutureDate, value => {
  if (value) {
    isActual.value = false;
  }
});

const recurrence = computed(() =>
  getState().referenceData.recurrences?.recurrences.find(
    x => x.id === originalTransaction.value.recurrenceId && !x.isDeleted,
  ),
);

const accountOptions = computed<Option[]>(() =>
  getState().referenceData.accounts?.accounts.map(account => ({
    value: account.id,
    text: account.name,
  })) ?? []
);

const accountDecimals = computed(() =>
  getState().referenceData.accounts?.accounts.find(x => x.id === accountId.value)?.decimals ?? 2
);

const accountCurrency = computed(() =>
  getState().referenceData.accounts?.accounts.find(x => x.id === accountId.value)?.currency ?? ""
);

const accountName = computed(() =>
  getState().referenceData.accounts?.accounts.find(x => x.id === accountId.value)?.name ?? ""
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

const formatFileSize = (size: number): string =>
  size < 1024 * 1024
    ? `${(size / 1024).toFixed(1)} KB`
    : `${(size / (1024 * 1024)).toFixed(2)} MB`;

const populateEditor = async (transaction: Transaction): Promise<void> => {
  isPopulating.value = true;
  originalTransaction.value = transaction;
  description.value = transaction.description;
  amount.value = String(transaction.amount);
  categoryId.value = transaction.categoryId ?? "";
  contractorId.value = transaction.contractorId ?? "";
  comment.value = transaction.comment ?? "";
  accountId.value = transaction.accountId;
  datetime.value = getLocalDatetime(transaction.datetime);
  direction.value = transaction.direction;
  isActual.value = transaction.isActual;
  attachments.value.forEach(attachment => URL.revokeObjectURL(attachment.url));
  attachments.value = await Promise.all(
    transaction.attachments
      .filter(attachment => !attachment.isDeleted)
      .map(async attachment => {
        const cached = await dbGetAttachment(attachment.id);

        return {
          id: attachment.id,
          name: cached?.name ?? attachment.id,
          type: cached?.type ?? "",
          url: "",
          deleted: false,
          size: cached?.data === undefined ? 0 : decodeBlob(cached.data).byteLength,
        };
      }),
  );
  baseline.value = getSnapshot();
  isPopulating.value = false;
};

watch(
  () => props.transaction,
  transaction => {
    activeTab.value = "main";
    populateEditor(transaction);
  },
  { immediate: true },
);

useDirtyGuard(() => !isPopulating.value && getSnapshot() !== baseline.value);

const setIncome = (value: boolean): void => {
  direction.value = value ? "in" : "out";
};

const makeRecurrent = (): void => {
  router.push({
    path: "/recurrences/create",
    query: {
      transactionId: originalTransaction.value.id,
      month: getLocalMonth(originalTransaction.value.datetime),
    },
  });
};

const editRecurrence = (): void => {
  router.push(`/recurrences/${originalTransaction.value.recurrenceId}`);
};

const editAttachment = async (attachment: Attachment): Promise<void> => {
  const file = await getAttachmentFile(attachment);

  editImage(file, editedFile => {
    replaceAttachmentFile(attachment, editedFile);
  });
};

const openAttachment = async (attachment: Attachment, event: MouseEvent): Promise<void> => {
  event.preventDefault();

  if (attachment.url !== "") {
    window.open(attachment.url, "_blank", "noopener");
    return;
  }

  const windowReference = window.open("about:blank", "_blank");

  try {
    const data = await getAttachment(attachment.id);
    const file = new File([decodeBlob(data.data)], data.name, {
      type: data.type,
    });
    const url = URL.createObjectURL(file);
    attachment.name = data.name;
    attachment.type = data.type;
    attachment.size = file.size;
    attachment.url = url;
    attachment.file = file;

    if (windowReference !== null) {
      windowReference.location.href = url;
    }
  } catch (error) {
    windowReference?.close();
    throw error;
  }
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

  if (attachment === undefined) {
    return;
  }

  URL.revokeObjectURL(attachment.url);

  if (
    attachment.file !== undefined
    && !originalTransaction.value.attachments.some(item => item.id === attachment.id)
  ) {
    attachments.value = attachments.value.filter(item => item.id !== attachmentToRemove.value);
  } else {
    attachment.deleted = true;
  }

  attachmentToRemove.value = undefined;
  showRemoveAttachmentModal.value = false;
};

const confirmDeleteTransaction = async (): Promise<void> => {
  showDeleteModal.value = false;
  const loadingId = setLoadingOn();
  try {
    await deleteTransaction(originalTransaction.value);
    emit("new");
  } finally {
    setLoadingOff(loadingId);
  }
};

const getShortDescription = (value: string): string =>
  value.length > 50 ? `${value.slice(0, 47)}...` : value;

const formatDate = (value: string): string =>
  new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

const formatDateTime = (value: string): string =>
  new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

const confirmDateChange = async (): Promise<void> => {
  showDateChangeModal.value = false;
  await saveRecord(true);
};

const saveRecordNoArgs = async (): Promise<void> => {
  await saveRecord();
};

const saveRecord = async (dateChangeConfirmed = false): Promise<void> => {
  if (
    description.value.trim() === ""
    || amount.value === ""
    || accountId.value === undefined
    || datetime.value === ""
  ) {
    throw new Error("Required fields are missing");
  }

  const transactionDatetime = new Date(datetime.value);
  if (Number.isNaN(transactionDatetime.getTime())) {
    throw new Error("Datetime must be valid");
  }

  const originalDatetime = getLocalDatetime(originalTransaction.value.datetime);
  const dateChanged = datetime.value.slice(0, 10) !== originalDatetime.slice(0, 10);

  if (dateChanged && !dateChangeConfirmed) {
    showDateChangeModal.value = true;
    return;
  }

  const loadingId = setLoadingOn();
  try {
    const month = getLocalMonth(originalTransaction.value.datetime);
    const updatedMonth = getLocalMonth(transactionDatetime.toISOString());
    const chunk = getState().chunks[month];
    if (!chunk) {
      throw new Error(`Chunk not found: ${month}`);
    }

    const originalExists = chunk.transactions.some(
      transaction => transaction.id === originalTransaction.value.id,
    );
    if (!originalExists) {
      throw new Error(`Transaction not found in chunk: ${originalTransaction.value.id}`);
    }

    for (const attachment of attachments.value) {
      if (attachment.file !== undefined && !attachment.deleted) {
        await saveAttachment(attachment.id, {
          name: attachment.name,
          type: attachment.type,
          data: encodeBlob(await attachment.file.arrayBuffer()),
        });
      }
    }

    const updatedAttachments = [
      ...originalTransaction.value.attachments
        .filter(attachment =>
          attachments.value.some(item => item.id === attachment.id && item.deleted)
        )
        .map(attachment => ({
          ...attachment,
          isDeleted: true as const,
        })),
      ...attachments.value
        .filter(attachment =>
          !attachment.deleted
          && !originalTransaction.value.attachments.some(item => item.id === attachment.id)
        )
        .map(attachment => ({
          id: attachment.id,
        })),
      ...originalTransaction.value.attachments
        .filter(attachment =>
          !attachment.isDeleted
          && attachments.value.some(item => item.id === attachment.id && !item.deleted)
        ),
    ];

    const updatedTransaction: Transaction = {
      ...originalTransaction.value,
      updatedAt: new Date().toISOString(),
      direction: direction.value,
      amount: Number(amount.value),
      accountId: originalTransaction.value.accountId,
      description: description.value.trim().slice(0, descriptionMaxLength),
      datetime: transactionDatetime.toISOString(),
      attachments: updatedAttachments,
      categoryId: categoryId.value,
      contractorId: contractorId.value,
      isActual: isFutureDate.value ? false : isActual.value,
      comment: comment.value.slice(0, commentMaxLength),
    };

    const balanceDelta = (transaction: Transaction): number =>
      transaction.direction === "in" ? transaction.amount : -transaction.amount;
    const incomeDelta = (transaction: Transaction): number =>
      transaction.direction === "in" ? transaction.amount : 0;
    const outcomeDelta = (transaction: Transaction): number =>
      transaction.direction === "out" ? transaction.amount : 0;

    if (updatedMonth === month) {
      await saveChunkData({
        key: month,
        data: {
          ...chunk,
          transactions: chunk.transactions.map(transaction =>
            transaction.id === originalTransaction.value.id
              ? updatedTransaction
              : transaction
          ),
        },
      });

      await updateStatistics(
        month,
        originalTransaction.value.accountId,
        incomeDelta(updatedTransaction) - incomeDelta(originalTransaction.value),
        outcomeDelta(updatedTransaction) - outcomeDelta(originalTransaction.value),
      );
      await updateBalance(
        month,
        originalTransaction.value.accountId,
        balanceDelta(updatedTransaction) - balanceDelta(originalTransaction.value),
      );
    } else {
      await deleteTransaction(originalTransaction.value, false);

      /**
       *  *DO NOT REMOVE THIS COMMENT* 
       * Moving creates a new transaction ID. This is safe while transaction IDs
       * are not referenced by other entities.
       */
      await createTransaction({
        direction: updatedTransaction.direction,
        amount: updatedTransaction.amount,
        accountId: updatedTransaction.accountId,
        description: updatedTransaction.description,
        datetime: updatedTransaction.datetime,
        attachments: updatedTransaction.attachments,
        categoryId: updatedTransaction.categoryId,
        contractorId: updatedTransaction.contractorId,
        isActual: updatedTransaction.isActual,
        comment: updatedTransaction.comment,
      });
    }

    originalTransaction.value = updatedTransaction;
    baseline.value = getSnapshot();
  } finally {
    setLoadingOff(loadingId);
  }
};
</script>

<style lang="scss" scoped>
.title {
  @apply tw-font-semibold tw-pb-2;
}
</style>