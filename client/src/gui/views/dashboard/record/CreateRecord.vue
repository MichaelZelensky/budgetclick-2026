<template>
  <DashboardWidget>
    <RecordTabs
      v-model="activeTab"
      mode="create"
      :has-attachments="attachments.length > 0"
      :has-comment="!!form.comment"
      :has-ext="!!form.categoryId || !!form.contractorId"
      class="tw--mx-4 tw--mt-4 tw-mb-4"
    />

    <RecordFields
      :form="form"
      :active-tab="activeTab"
      :is-future-date="isFutureDate"
      @save="saveRecord"
    >
      <template #datetime>
        <div class="tw-grid tw-grid-cols-[1fr_auto] tw-items-end tw-gap-2">
          <LiteInputField
            :model-value="form.datetime"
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
      </template>
      <template #attachments>
        <RecordAttachments
          v-bind="attachmentProps"
          :visible="activeTab === 'attachments'"
          v-on="attachmentEvents"
        />
      </template>
    </RecordFields>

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
  </DashboardWidget>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import DashboardWidget from "@/gui/views/dashboard/DashboardWidget.vue";
import LiteButton from "@/gui/ui/LiteButton.vue";
import LiteInputField from "@/gui/ui/LiteInputField.vue";
import Modal from "@/gui/ui/Modal.vue";
import RecordTabs from "@/gui/views/dashboard/record/RecordTabs.vue";
import RecordAttachments from "@/gui/views/dashboard/record/RecordAttachments.vue";
import RecordFields from "@/gui/views/dashboard/record/RecordFields.vue";
import { saveAttachment, saveReferenceData } from "@/data-flow";
import { useDirtyGuard } from "@/gui/form-guard";
import { useRecordForm } from "@/gui/composables/useRecordForm";
import { useRecordAttachmentList, type RecordAttachment } from "@/gui/composables/useRecordAttachmentList";
import { createTransaction } from "@/transaction";
import { getState } from "@/state/state";
import { encodeBlob } from "@/utils/data";
import { getLocalDatetime } from "@/utils/date";
import { setLoadingOff, setLoadingOn } from "@/state/loading";
import { findInitialAccount, markLastUsed } from "@/utils/account";
import { ReferenceDataKey } from "@/types/AppState";

type Tab = "main" | "attachments" | "ext" | "comment";

const datetimeRefreshIntervalMs = 30_000;

const getNow = (): string => getLocalDatetime(new Date().toISOString());

const activeTab = ref<Tab>("main");
const { form, isFutureDate } = useRecordForm({
  accountId: findInitialAccount(getState().referenceData.accounts?.accounts ?? [])?.id,
  datetime: getNow(),
});
const isDatetimeEdited = ref(false);
const showRequiredFieldsModal = ref(false);
const showDocumentOnlyModal = ref(false);
const attachments = ref<RecordAttachment[]>([]);

const { attachmentProps, attachmentEvents } = useRecordAttachmentList(attachments, {
  onAdded: () => {
    activeTab.value = "attachments";
  },
});

watch(
  () => getState().referenceData.accounts?.accounts,
  accounts => {
    if (
      accounts !== undefined
      && !accounts.some(account => account.id === form.accountId && !account.isDeleted)
    ) {
      form.accountId = findInitialAccount(accounts)?.id;
    }
  },
  { immediate: true, deep: true },
);

useDirtyGuard(() =>
  String(form.amount) !== ""
  || form.description !== ""
  || form.comment !== ""
  || form.categoryId !== ""
  || form.contractorId !== ""
  || attachments.value.length > 0
);

const setDatetime = (value: unknown): void => {
  form.datetime = typeof value === "string" ? value : "";
  isDatetimeEdited.value = true;
};

const setCurrentDatetime = (): void => {
  form.datetime = getNow();
  isDatetimeEdited.value = false;
};

const refreshDatetime = (): void => {
  if (!isDatetimeEdited.value) {
    form.datetime = getNow();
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

const saveRecord = async (): Promise<void> => {
  const hasAmount = String(form.amount).trim() !== "";
  const hasDescription = form.description.trim() !== "";
  const hasTransactionFields = hasAmount && hasDescription && form.datetime.trim() !== "";

  if (hasTransactionFields) {
    await persistRecord();
  } else if (attachments.value.length > 0 && !hasAmount && !hasDescription) {
    showDocumentOnlyModal.value = true;
  } else {
    showRequiredFieldsModal.value = true;
  }
};

const confirmSaveDocumentOnly = async (): Promise<void> => {
  showDocumentOnlyModal.value = false;
  form.amount = "0";
  form.description = `File: ${attachments.value[0].name}`;
  setCurrentDatetime();
  await persistRecord();
};

const saveLastUsedAccount = async (accountId: string): Promise<void> => {
  const accountsStorage = getState().referenceData.accounts;
  if (accountsStorage === null || accountsStorage.accounts.some(x => x.id === accountId && x.lastUsed)) {
    return;
  }
  await saveReferenceData({
    key: ReferenceDataKey.Accounts,
    data: { ...accountsStorage, accounts: markLastUsed(accountsStorage.accounts, accountId) },
  });
};

const persistRecord = async (): Promise<void> => {
  if (form.accountId === undefined) {
    throw new Error("Required fields are missing");
  }

  const { accountId } = form;
  const loadingId = setLoadingOn();
  try {
    for (const attachment of attachments.value) {
      await saveAttachment(attachment.id, {
        name: attachment.name,
        type: attachment.type,
        data: encodeBlob(await attachment.file!.arrayBuffer()),
      });
    }

    await createTransaction({
      direction: form.direction,
      amount: Number(form.amount),
      accountId,
      description: form.description.trim(),
      datetime: form.datetime,
      attachments: attachments.value.map(attachment => ({
        id: attachment.id,
      })),
      categoryId: form.categoryId,
      contractorId: form.contractorId,
      isActual: isFutureDate.value ? false : form.isActual,
      comment: form.comment,
    });

    resetForm();
    await saveLastUsedAccount(accountId);
  } finally {
    setLoadingOff(loadingId);
  }
};

const resetForm = (): void => {
  attachments.value.forEach(attachment => URL.revokeObjectURL(attachment.url));
  attachments.value = [];
  Object.assign(form, {
    description: "",
    amount: "",
    categoryId: "",
    contractorId: "",
    comment: "",
    direction: "out",
    isActual: true,
  });
  setCurrentDatetime();
};
</script>