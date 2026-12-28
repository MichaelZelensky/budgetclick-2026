<template>
  <Modal
    title="Filter"
    primary-button-label="Apply"
    secondary-button-label="Clear"
    @ok="apply"
    @cancel="emit('clear')"
    @close="emit('close')"
  >
  
    <div v-if="isFiltering">
      <FunnelIconFill class="tw-text-green-700 tw-inline-block tw-mr-2" /> Filter is on
    </div>
    <div class="tw-flex tw-flex-col tw-gap-2 tw-py-2">
      <div class="tw-grid tw-grid-cols-2 tw-gap-2 tw-pb-2">
        <label v-for="field in fields" :key="getFieldKey(field)" class="tw-flex tw-min-w-0 tw-flex-col" :class="{ 'tw-col-span-2': field.wide }">
          <span>{{ field.label }}</span>
          <LiteSelect v-if="field.options" v-model="values[getFieldKey(field)]" :options="field.options" class="tw-mb-2" />
          <LiteInputField v-else v-model="values[getFieldKey(field)]" :type="field.type ?? 'text'" />
        </label>
        <LiteToggle v-model="withAttachments">With attachments</LiteToggle>
        <LiteToggle v-model="loadAll">{{ loadAll ? "Load all records" : "Only cached data" }}</LiteToggle>
      </div>
      <div v-if="loading">loading...</div>
      <div v-if="error" class="tw-text-red-500">{{ error }}</div>
    </div>
  </Modal>
</template>

<script setup lang="ts">
import { reactive, ref } from "vue";
import LiteSelect from "@/gui/ui/lite-select/LiteSelect.vue";
import LiteInputField from "@/gui/ui/LiteInputField.vue";
import LiteToggle from "@/gui/ui/LiteToggle.vue";
import Modal from "@/gui/ui/Modal.vue";
import type { FilterField, FilterOperator, TransactionFilter } from "@/gui/views/dashboard/spreadsheet/TransactionFilter.types";
import { getState } from "@/state/state";
import FunnelIconFill from "@/gui/ui/icons/FunnelFill.vue";
import { useTransactionFilter } from "@/gui/composables/useTransactionFilter";

type FieldDefinition = {
  key: FilterField;
  label: string;
  operator: FilterOperator;
  options?: { text: string; value: string }[];
  type?: "date";
  wide?: boolean;
};

const props = defineProps<{
  filter: TransactionFilter;
  loading: boolean;
  error: string;
}>();

const emit = defineEmits<{
  apply: [filter: TransactionFilter];
  clear: [];
  close: [];
}>();

const accountOptions = [
  { text: "All", value: "" },
  ...(getState().referenceData.accounts?.accounts.map(x => ({ text: `${x.name} (${x.currency})`, value: x.id })) ?? []),
];
const categoryOptions = [
  { text: "All", value: "" },
  ...(getState().referenceData.categories?.categories.map(x => ({ text: x.name, value: x.id })) ?? []),
];
const fields: FieldDefinition[] = [
  { key: "actual", label: "Actual", operator: "equals", wide: true, options: [{ text: "All", value: "" }, { text: "Yes", value: "true" }, { text: "No", value: "false" }] },
  { key: "date", label: "Date from", operator: "from", type: "date" },
  { key: "date", label: "Date to", operator: "to", type: "date" },
  { key: "amount", label: "Amount", operator: "contains" },
  { key: "description", label: "Description", operator: "contains" },
  { key: "accountId", label: "Account", operator: "equals", options: accountOptions },
  { key: "categoryId", label: "Category", operator: "equals", options: categoryOptions },
];
const getFieldKey = (field: FieldDefinition) => `${field.key}:${field.operator}`;
const loadAll = ref(props.filter.scope === "all");
const withAttachments = ref(props.filter.conditions.some(x => x.field === "hasAttachments"));
const values = reactive(Object.fromEntries(
  fields.map(field => [getFieldKey(field), props.filter.conditions.find(x => x.field === field.key && x.operator === field.operator)?.value ?? ""]),
) as Record<string, string>);

const { isFiltering } = useTransactionFilter();

const apply = () => {
  if (props.loading) {
    return;
  }
  emit("apply", {
    scope: loadAll.value ? "all" : "cached",
    conditions: [
      ...fields
        .filter(x => values[getFieldKey(x)] !== "")
        .map(x => ({ field: x.key, operator: x.operator, value: String(values[getFieldKey(x)]) })),
      ...(withAttachments.value ? [{ field: "hasAttachments" as const, operator: "equals" as const, value: "true" }] : []),
    ],
  });
};
</script>