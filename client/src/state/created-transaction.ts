import { ref } from "vue";

const createdTransactionId = ref<string | null>(null);

export const setCreatedTransactionId = (id: string) => {
  createdTransactionId.value = id;
};

export const getCreatedTransactionId = () => createdTransactionId.value;
