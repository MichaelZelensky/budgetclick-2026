<template>
  <div class="tw-contents">
    <div v-if="activeTab === 'main'" class="tw-grid tw-gap-1">
      <div class="tw-grid tw-grid-cols-2 tw-gap-2">
        <LiteInputField v-model="form.amount" type="number" :decimals="accountDecimals" :allow-negative="false" required />
        <LiteSelect v-model="form.accountId" :options="accountOptions" title="Account" />
      </div>

      <LiteInputField v-model="form.description" placeholder="Description" :maxlength="descriptionMaxLength" required />

      <slot name="datetime" />

      <div class="tw-flex tw-items-center tw-gap-6">
        <LiteToggle v-model="form.isActual" :disabled="isFutureDate">
          Actual
        </LiteToggle>
        <LiteToggle
          :model-value="form.direction === 'in'"
          @update:model-value="setIncome"
        >
          Income
        </LiteToggle>
        <div class="tw-ml-auto tw-flex tw-items-center tw-gap-2">
          <slot name="actions" />
          <LiteButton @click="$emit('save')" variant="primary">
            Save
          </LiteButton>
        </div>
      </div>
    </div>

    <slot name="attachments" />

    <div v-if="activeTab === 'ext'" class="tw-grid tw-gap-2 tw-pt-2">
      <LiteSelect v-model="form.categoryId" :options="categoryOptions" title="Category" />
      <LiteSelect v-model="form.contractorId" :options="contractorOptions" title="Contractor" />
    </div>

    <div v-if="activeTab === 'comment'" class="tw-pt-2">
      <LiteTextarea v-model="form.comment" placeholder="Comment" :rows="4" :maxlength="commentMaxLength" />
    </div>

    <div v-if="['attachments', 'ext', 'comment'].includes(activeTab)" class="tw-flex tw-pt-2">
      <LiteButton @click="$emit('save')" variant="primary" class="tw-ml-auto">
        Save
      </LiteButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import LiteButton from "@/gui/ui/LiteButton.vue";
import LiteInputField from "@/gui/ui/LiteInputField.vue";
import LiteSelect from "@/gui/ui/lite-select/LiteSelect.vue";
import LiteTextarea from "@/gui/ui/LiteTextarea.vue";
import LiteToggle from "@/gui/ui/LiteToggle.vue";
import type { Option } from "@/gui/ui/lite-select/LiteSelect.types";
import { findAccount, type RecordForm } from "@/gui/composables/useRecordForm";
import { commentMaxLength, descriptionMaxLength } from "@/transaction";
import { getState } from "@/state/state";

const props = defineProps<{
  form: RecordForm;
  activeTab: string;
  isFutureDate: boolean;
}>();
defineEmits<{
  save: [];
}>();

// Same reactive object as in the parent view
const form = props.form;

const accountDecimals = computed(() => findAccount(form.accountId)?.decimals ?? 2);

const accountOptions = computed<Option[]>(() =>
  getState().referenceData.accounts?.accounts.map(account => ({
    value: account.id,
    text: `${account.name} (${account.currency})`,
  })) ?? []
);

const toOptions = (placeholder: string, items: { id: string; name: string }[] = []): Option[] => [
  { value: "", text: placeholder },
  ...items.map(item => ({ value: item.id, text: item.name })),
];

const categoryOptions = computed(() =>
  toOptions("Select category", getState().referenceData.categories?.categories),
);

const contractorOptions = computed(() =>
  toOptions("Select contractor", getState().referenceData.contractors?.contractors),
);

const setIncome = (value: boolean): void => {
  form.direction = value ? "in" : "out";
};
</script>