<template>
  <main>
    <h1>Create Recurrence</h1>

    <RecurrenceForm v-model="form" />

    <ButtonGroup>
      <LiteButton @click="save" variant="primary">
        Save
      </LiteButton>
      <LiteButton @click="back">
        Cancel
      </LiteButton>
    </ButtonGroup>

    <Modal
      v-if="showGenerateModal"
      title="Generate Transactions"
      primary-button-label="Yes"
      secondary-button-label="No"
      @close="finish"
      @cancel="finish"
      @ok="confirmGenerate"
    >
      Create all planned transactions of this recurrence and recalculate statistics?
    </Modal>
  </main>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import ButtonGroup from "@/gui/ui/ButtonGroup.vue";
import LiteButton from "@/gui/ui/LiteButton.vue";
import Modal from "@/gui/ui/Modal.vue";
import RecurrenceForm from "@/gui/views/recurrences/RecurrenceForm.vue";
import { useFormGuard } from "@/gui/form-guard";
import { createRecurrence, createRecurrenceForm, createRecurrenceFormFromTransaction, replaceRecurrenceTransactions } from "@/recurrence";
import type { Recurrence } from "@/types/data/Recurrence";

const route = useRoute();
const router = useRouter();
const form = ref(createRecurrenceForm());
const showGenerateModal = ref(false);
const createdRecurrence = ref<Recurrence | undefined>();

useFormGuard([form]);

watch(
  () => route.query.transactionId,
  transactionId => {
    if (transactionId !== undefined) {
      form.value = createRecurrenceFormFromTransaction(String(route.query.month), String(transactionId));
    }
  },
  { immediate: true },
);

const save = async () => {
  const source = route.query.transactionId === undefined ? undefined : { month: String(route.query.month), transactionId: String(route.query.transactionId) };
  createdRecurrence.value = await createRecurrence(form.value, source);
  showGenerateModal.value = true;
};

const finish = () => {
  showGenerateModal.value = false;
  form.value = createRecurrenceForm();
  router.push("/recurrences");
};

const confirmGenerate = async () => {
  showGenerateModal.value = false;
  if (createdRecurrence.value !== undefined) {
    await replaceRecurrenceTransactions(createdRecurrence.value);
  }
  finish();
};

const back = () => {
  router.push("/recurrences");
};
</script>