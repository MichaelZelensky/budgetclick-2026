<template>
  <Modal
    title="Select date"
    primary-button-label="Go"
    secondary-button-label="Cancel"
    @ok="emit('select', `${year}-${month}`)"
    @cancel="emit('close')"
    @close="emit('close')"
  >
    <div class="tw-flex tw-gap-2 tw-py-2">
      <LiteSelect v-model="month" :options="monthOptions" />
      <LiteSelect v-model="year" :options="yearOptions" />
    </div>
  </Modal>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import LiteSelect from "@/gui/ui/lite-select/LiteSelect.vue";
import Modal from "@/gui/ui/Modal.vue";

const props = defineProps<{
  months: string[];
  initialMonth: string;
}>();

const emit = defineEmits<{
  select: [month: string];
  close: [];
}>();

const year = ref(props.initialMonth.slice(0, 4));
const month = ref(props.initialMonth.slice(5, 7));
const monthOptions = Array.from({ length: 12 }, (_, index) => ({
  text: new Date(2000, index).toLocaleString("en", { month: "long" }),
  value: String(index + 1).padStart(2, "0"),
}));
const yearOptions = computed(() =>
  [...new Set([...props.months, props.initialMonth].map(x => x.slice(0, 4)))]
    .sort()
    .map(x => ({ text: x, value: x }))
);
</script>
