<template>
  <Modal
    title="Jump to Date"
    primary-button-label="Go"
    secondary-button-label="Cancel"
    @ok="emit('select', `${year}-${month}-01`)"
    @cancel="emit('close')"
    @close="emit('close')"
  >
    <div class="tw-flex tw-gap-2 tw-py-2">
      <LiteSelect v-model="month" :options="monthOptions" />
      <LiteSelect v-model="year" :options="yearOptions" />
    </div>
    <div>
      <LiteButton @click="selectToday" type="link">Jump to Today</LiteButton>
    </div>
  </Modal>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import LiteButton from "@/gui/ui/LiteButton.vue";
import LiteSelect from "@/gui/ui/lite-select/LiteSelect.vue";
import Modal from "@/gui/ui/Modal.vue";

const props = defineProps<{
  months: string[];
  initialMonth: string;
}>();

const emit = defineEmits<{
  select: [date: string];
  close: [];
}>();

const currentYear = String(new Date().getFullYear());
const year = ref(props.initialMonth.slice(0, 4));
const month = ref(props.initialMonth.slice(5, 7));
const monthOptions = Array.from({ length: 12 }, (_, index) => ({
  text: new Date(2000, index).toLocaleString("en", { month: "long" }),
  value: String(index + 1).padStart(2, "0"),
}));
const yearOptions = computed(() =>
  [...new Set([...props.months, props.initialMonth, currentYear].map(x => x.slice(0, 4)))]
    .sort()
    .map(x => ({ text: x, value: x }))
);

const selectToday = () => {
  const today = new Date();
  emit("select", `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`);
};
</script>
