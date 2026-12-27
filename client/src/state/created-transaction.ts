import { ref } from "vue";

const createdTransactionId = ref<string | null>(null);

export const setCreatedTransactionId = (id: string) => {
  createdTransactionId.value = id;
};

export const clearCreatedTransactionId = () => {
  createdTransactionId.value = null;
};

export const getCreatedTransactionId = () => createdTransactionId.value;
