<template>
  <DashboardWidget>
    <RecordTabs
      v-model="activeTab"
      mode="edit"
      :has-attachments="attachments.length > 0"
      :has-comment="!!form.comment"
      :has-recurrence="!!originalTransaction.recurrenceId"
      :has-ext="!!originalTransaction.categoryId || !!originalTransaction.contractorId"
      class="tw--mx-4 tw--mt-4 tw-mb-4"
      @new="$emit('new')"
    />

    <RecordFields
      :form="form"
      :active-tab="activeTab"
      :is-future-date="isFutureDate"
      @save="saveRecord()"
    >
      <template #datetime>
        <LiteInputField v-model="form.datetime" type="datetime-local" required />
      </template>
      <template #actions>
        <LiteButton @click="showDeleteModal = true">
          Delete
        </LiteButton>
      </template>
      <template #attachments>
        <RecordAttachments
          v-bind="attachmentProps"
          :visible="activeTab === 'attachments'"
          v-on="attachmentEvents"
          @open="openAttachment"
        />
      </template>
    </RecordFields>

    <p v-if="activeTab === 'main' && originalTransaction.geoLocation" class="tw-pt-2 tw-text-sm tw-text-zinc-400">
      Location: {{ originalTransaction.geoLocation.lat }}, {{ originalTransaction.geoLocation.lng }}
    </p>

    <div v-if="activeTab === 'recurrence'" class="tw-grid tw-gap-2 tw-pt-2">
      <template v-if="originalTransaction.recurrenceId">
        <p v-if="recurrence">{{ describeRecurrence(recurrence) }}</p>
        <p v-else>Recurrence not found</p>
        <LiteButton v-if="recurrence" @click="editRecurrence" variant="primary">
          Edit recurrence
        </LiteButton>
      </template>
      <LiteButton v-else @click="makeRecurrent">
        Make recurrent
      </LiteButton>
    </div>

    <Modal
      v-if="showDateChangeModal"
      title="Confirm Changes"
      secondary-button-label="Cancel"
      @close="showDateChangeModal = false"
      @cancel="showDateChangeModal = false"
      @ok="confirmDateChange"
    >
      <div class="tw-grid tw-gap-2 tw-text-sm">
        <div class="tw-flex tw-justify-center tw-gap-4">
          <ArrowLeftRight
            v-if="accountChanged"
            class="tw-h-10 tw-w-10 tw-text-violet-500"
            aria-hidden="true"
          />
          <CalendarEvent
            v-if="dateChanged"
            class="tw-h-10 tw-w-10 tw-text-sky-500"
            aria-hidden="true"
          />
        </div>
        <div v-if="accountChanged" class="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
          <span class="accent accent-neutral">{{ originalAccount?.name }}</span>
          <span class="tw-text-base tw-text-zinc-400">&rarr;</span>
          <span class="accent accent-info">{{ accountName }}</span>
        </div>
        <div class="tw-break-all">
          <span class="accent accent-neutral tw-font-normal">{{ formatNumber(originalTransaction.amount, originalAccount?.decimals ?? 2) }} {{ originalAccount?.currency }}</span>
          {{ getShortDescription(originalTransaction.description) }}
        </div>
        <div v-if="dateChanged" class="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
          <span class="accent accent-neutral">{{ formatDate(originalTransaction.datetime) }}</span>
          <span class="tw-text-base tw-text-zinc-400">&rarr;</span>
          <span class="accent accent-info">{{ formatDate(form.datetime) }}</span>
        </div>
      </div>
    </Modal>
    <Modal
      v-if="showDeleteModal"
      title=""
      secondary-button-label="Cancel"
      @close="showDeleteModal = false"
      @cancel="showDeleteModal = false"
      @ok="confirmDeleteTransaction"
    >
      <div class="tw-grid tw-gap-2 tw-text-sm">
        <FileEarmarkX class="tw-mx-auto tw-h-10 tw-w-10 tw-text-red-500" aria-hidden="true" />
        <div class="tw-break-all">
          <span class="accent accent-neutral tw-font-normal">{{ formatNumber(originalTransaction.amount, originalAccount?.decimals ?? 2) }} {{ originalAccount?.currency }}</span>
          {{ getShortDescription(originalTransaction.description) }}
        </div>
        <div class="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
          <span class="accent accent-neutral">{{ formatDateTime(originalTransaction.datetime) }}</span>
          <span v-if="originalAccount" class="accent accent-neutral">{{ originalAccount.name }}</span>
        </div>
        <InlineAlert variant="warning">Delete this transaction? The action is irreversible.</InlineAlert>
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
import Modal from "@/gui/ui/Modal.vue";
import InlineAlert from "@/gui/ui/InlineAlert.vue";
import FileEarmarkX from "@/gui/ui/icons/FileEarmarkX.vue";
import ArrowLeftRight from "@/gui/ui/icons/ArrowLeftRight.vue";
import CalendarEvent from "@/gui/ui/icons/CalendarEvent.vue";
import RecordTabs from "@/gui/views/dashboard/record/RecordTabs.vue";
import RecordAttachments from "@/gui/views/dashboard/record/RecordAttachments.vue";
import RecordFields from "@/gui/views/dashboard/record/RecordFields.vue";
import { saveAttachment, saveChunkData } from "@/data-flow";
import { useDirtyGuard } from "@/gui/form-guard";
import { findAccount, useRecordForm } from "@/gui/composables/useRecordForm";
import { useRecordAttachmentList, type RecordAttachment } from "@/gui/composables/useRecordAttachmentList";
import { dbGetAttachment } from "@/repository/attachment";
import { updateStatistics } from "@/stats";
import { updateBalance } from "@/balance";
import { describeRecurrence } from "@/recurrence";
import { blockUnloadedMonth, commentMaxLength, createTransaction, deleteTransaction, descriptionMaxLength } from "@/transaction";
import { getState } from "@/state/state";
import type { Transaction } from "@/types/data/Transaction";
import { decodeBlob, encodeBlob } from "@/utils/data";
import { getLocalDatetime, getLocalMonth } from "@/utils/date";
import { formatNumber } from "@/utils/number";
import { setLoadingOff, setLoadingOn } from "@/state/loading";

type Tab = "main" | "attachments" | "ext" | "comment" | "recurrence";

const router = useRouter();
const activeTab = ref<Tab>("main");
const props = defineProps<{
  transaction: Transaction;
}>();
const emit = defineEmits<{
  new: [];
}>();

const { form, isFutureDate } = useRecordForm();
const showDateChangeModal = ref(false);
const showDeleteModal = ref(false);
const originalTransaction = ref(props.transaction);
const attachments = ref<RecordAttachment[]>([]);
const baseline = ref("");
const isPopulating = ref(false);

const { attachmentProps, attachmentEvents, getFile } = useRecordAttachmentList(attachments, {
  onAdded: () => {
    activeTab.value = "attachments";
  },
  isStored: id => originalTransaction.value.attachments.some(item => item.id === id),
});

const accountName = computed(() => findAccount(form.accountId)?.name ?? "");
const originalAccount = computed(() => findAccount(originalTransaction.value.accountId));
const accountChanged = computed(() => form.accountId !== originalTransaction.value.accountId);
const dateChanged = computed(() =>
  form.datetime.slice(0, 10) !== getLocalDatetime(originalTransaction.value.datetime).slice(0, 10)
);

const getSnapshot = (): string => JSON.stringify([
  form.description,
  Number(form.amount),
  form.datetime,
  form.direction,
  form.isActual,
  form.categoryId,
  form.contractorId,
  form.comment,
  form.accountId,
  attachments.value.map(x => [x.id, x.deleted, x.file?.size, x.file?.lastModified]),
]);

const recurrence = computed(() =>
  getState().referenceData.recurrences?.recurrences.find(
    x => x.id === originalTransaction.value.recurrenceId && !x.isDeleted,
  ),
);

const populateEditor = async (transaction: Transaction): Promise<void> => {
  isPopulating.value = true;
  originalTransaction.value = transaction;
  Object.assign(form, {
    description: transaction.description,
    amount: String(transaction.amount),
    categoryId: transaction.categoryId ?? "",
    contractorId: transaction.contractorId ?? "",
    comment: transaction.comment ?? "",
    accountId: transaction.accountId,
    datetime: getLocalDatetime(transaction.datetime),
    direction: transaction.direction,
    isActual: transaction.isActual,
  });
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

const openAttachment = async (attachment: RecordAttachment, event: MouseEvent): Promise<void> => {
  event.preventDefault();

  if (attachment.url !== "") {
    window.open(attachment.url, "_blank", "noopener");
    return;
  }

  const windowReference = window.open("about:blank", "_blank");

  try {
    const file = await getFile(attachment);
    const url = URL.createObjectURL(file);
    attachment.name = file.name;
    attachment.type = file.type;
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

const saveRecord = async (dateChangeConfirmed = false): Promise<void> => {
  if (
    form.description.trim() === ""
    || form.amount === ""
    || form.accountId === undefined
    || form.datetime === ""
  ) {
    throw new Error("Required fields are missing");
  }

  const transactionDatetime = new Date(form.datetime);
  if (Number.isNaN(transactionDatetime.getTime())) {
    throw new Error("Datetime must be valid");
  }

  const targetMonth = getLocalMonth(transactionDatetime.toISOString());
  if (
    targetMonth !== getLocalMonth(originalTransaction.value.datetime)
    && blockUnloadedMonth(targetMonth, `Moving transaction to unloaded month ${targetMonth} is not possible during offline mode. Load the month data when online.`)
  ) {
    return;
  }

  if ((dateChanged.value || accountChanged.value) && !dateChangeConfirmed) {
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
      direction: form.direction,
      amount: Number(form.amount),
      accountId: form.accountId,
      description: form.description.trim().slice(0, descriptionMaxLength),
      datetime: transactionDatetime.toISOString(),
      attachments: updatedAttachments,
      categoryId: form.categoryId,
      contractorId: form.contractorId,
      isActual: isFutureDate.value ? false : form.isActual,
      comment: form.comment.slice(0, commentMaxLength),
    };

    const incomeOf = (transaction: Transaction): number =>
      transaction.direction === "in" ? transaction.amount : 0;
    const outcomeOf = (transaction: Transaction): number =>
      transaction.direction === "out" ? transaction.amount : 0;
    const addToTotals = async (accountId: string, income: number, outcome: number): Promise<void> => {
      await updateStatistics(month, accountId, income, outcome);
      await updateBalance(month, accountId, income - outcome);
    };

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

      const original = originalTransaction.value;
      const moved = updatedTransaction.accountId !== original.accountId;

      if (moved) {
        await addToTotals(original.accountId, -incomeOf(original), -outcomeOf(original));
      }

      await addToTotals(
        updatedTransaction.accountId,
        incomeOf(updatedTransaction) - (moved ? 0 : incomeOf(original)),
        outcomeOf(updatedTransaction) - (moved ? 0 : outcomeOf(original)),
      );
    } else {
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
        geoLocation: updatedTransaction.geoLocation,
      }, false);

      await deleteTransaction(originalTransaction.value, false);
    }

    originalTransaction.value = updatedTransaction;
    baseline.value = getSnapshot();
  } finally {
    setLoadingOff(loadingId);
  }
};
</script>