<template>
  <div class="tw-flex tw-shrink-0 tw-justify-end tw-gap-2 tw-py-2">
    <LiteButton size="sm" @click="emit('selectDate')">Select date</LiteButton>
    <LiteButton size="sm" :variant="filtering ? 'primary' : 'default'" @click="emit('openFilter')">Filter</LiteButton>
  </div>
</template>

<script setup lang="ts">
import LiteButton from "@/gui/ui/LiteButton.vue";

defineProps<{
  filtering: boolean;
}>();

const emit = defineEmits<{
  selectDate: [];
  openFilter: [];
}>();
</script>
