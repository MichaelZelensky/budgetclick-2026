import { computed, reactive, watch } from "vue";
import { getState } from "@/state/state";
import type { TransactionDirection } from "@/types/data/Transaction";
import { isFutureDate as checkFutureDate } from "@/utils/date";

export type RecordForm = {
  description: string;
  amount: string;
  accountId: string | undefined;
  categoryId: string;
  contractorId: string;
  comment: string;
  datetime: string;
  direction: TransactionDirection;
  isActual: boolean;
};

export const findAccount = (id: string | undefined) =>
  getState().referenceData.accounts?.accounts.find(x => x.id === id);

export const useRecordForm = (initial: Partial<RecordForm> = {}) => {
  const form = reactive<RecordForm>({
    description: "",
    amount: "",
    accountId: undefined,
    categoryId: "",
    contractorId: "",
    comment: "",
    datetime: "",
    direction: "out",
    isActual: true,
    ...initial,
  });

  const isFutureDate = computed(() => checkFutureDate(form.datetime));

  watch(isFutureDate, value => {
    if (value) {
      form.isActual = false;
    }
  });

  return { form, isFutureDate };
};