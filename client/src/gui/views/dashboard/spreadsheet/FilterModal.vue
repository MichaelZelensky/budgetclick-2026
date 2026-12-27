<template>
  <Modal
    title="Filter"
    primary-button-label="Apply"
    secondary-button-label="Clear"
    @ok="apply"
    @cancel="emit('clear')"
    @close="emit('close')"
  >
    <div class="tw-flex tw-flex-col tw-gap-2 tw-py-2">
      <label class="tw-flex tw-cursor-pointer tw-items-center tw-gap-2">
        <input v-model="loadAll" type="checkbox" role="switch" />
        <span>{{ loadAll ? "Load all records" : "Only cached data" }}</span>
      </label>
      <label v-for="field in fields" :key="field.key" class="tw-flex tw-flex-col">
        <span class="tw-text-xs">{{ field.label }}</span>
        <LiteSelect v-if="field.options" v-model="values[field.key]" :options="field.options" />
        <LiteInputField v-else v-model="values[field.key]" type="text" />
      </label>
      <div v-if="loading">loading...</div>
      <div v-if="error" class="tw-text-red-500">{{ error }}</div>
    </div>
  </Modal>
</template>

<script setup lang="ts">
import { reactive, ref } from "vue";
import LiteSelect from "@/gui/ui/lite-select/LiteSelect.vue";
import LiteInputField from "@/gui/ui/LiteInputField.vue";
import Modal from "@/gui/ui/Modal.vue";
import type { FilterField, FilterOperator, TransactionFilter } from "@/gui/views/dashboard/spreadsheet/TransactionFilter.types";

type FieldDefinition = {
  key: FilterField;
  label: string;
  operator: FilterOperator;
  options?: { text: string; value: string }[];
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

const fields: FieldDefinition[] = [
  { key: "actual", label: "Actual", operator: "equals", options: [{ text: "All", value: "" }, { text: "Yes", value: "true" }, { text: "No", value: "false" }] },
  { key: "date", label: "Date", operator: "contains" },
  { key: "amount", label: "Amount", operator: "contains" },
  { key: "description", label: "Description", operator: "contains" },
  { key: "balance", label: "Balance", operator: "contains" },
  { key: "account", label: "Account", operator: "contains" },
];
const loadAll = ref(props.filter.scope === "all");
const values = reactive(Object.fromEntries(
  fields.map(field => [field.key, props.filter.conditions.find(x => x.field === field.key)?.value ?? ""]),
) as Record<FilterField, string>);

const apply = () => {
  if (props.loading) {
    return;
  }
  emit("apply", {
    scope: loadAll.value ? "all" : "cached",
    conditions: fields
      .filter(x => values[x.key] !== "")
      .map(x => ({ field: x.key, operator: x.operator, value: String(values[x.key]) })),
  });
};
</script>
