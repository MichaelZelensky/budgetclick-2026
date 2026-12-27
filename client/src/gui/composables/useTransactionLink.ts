import { computed } from "vue";
import { getState } from "@/state/state";
import { formatNumber } from "@/utils/number";

export const findTransaction = (id: string | null) =>
  id
    ? Object.values(getState().chunks)
        .flatMap(x => x.transactions)
        .find(x => x.id === id && !x.isDeleted) ?? null
    : null;

export const useTransactionLink = (getId: () => string | null) => computed(() => {
  const transaction = findTransaction(getId());
  if (!transaction) {
    return null;
  }
  const account = getState().referenceData.accounts?.accounts.find(x => x.id === transaction.accountId);
  const sign = transaction.direction === "in" ? "+" : "-";
  const amount = formatNumber(transaction.amount, account?.decimals);
  return { id: transaction.id, label: `${sign}${amount} ${account?.currency ?? ""}` };
});
