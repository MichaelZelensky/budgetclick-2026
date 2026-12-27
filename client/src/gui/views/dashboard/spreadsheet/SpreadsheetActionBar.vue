<template>
  <div class="tw-flex tw-shrink-0 tw-flex-wrap tw-items-center tw-gap-2 tw-py-2">
    <LiteButton v-if="selected" type="link" @click="emit('show', selected.id)">Selected: {{ selected.label }}</LiteButton>
    <LiteButton v-if="created" type="link" @click="emit('show', created.id)">New: {{ created.label }}</LiteButton>
    <div class="tw-ml-auto tw-flex tw-gap-2">
      <LiteButton size="sm" @click="emit('selectDate')">Select date</LiteButton>
      <LiteButton size="sm" :variant="filtering ? 'primary' : 'default'" @click="emit('openFilter')">Filter</LiteButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import LiteButton from "@/gui/ui/LiteButton.vue";

type TransactionLink = {
  id: string;
  label: string;
};

defineProps<{
  filtering: boolean;
  selected: TransactionLink | null;
  created: TransactionLink | null;
}>();

const emit = defineEmits<{
  selectDate: [];
  openFilter: [];
  show: [id: string];
}>();
</script>
