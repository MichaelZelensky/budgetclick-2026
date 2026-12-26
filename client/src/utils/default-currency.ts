import { getState } from "@/state/state";
import type { Account } from "@/types/data/Account";

export const findDefaultCurrency = (accounts: Account[]) => accounts.find(x => !x.isDeleted && x.defaultCurrency)?.currency;

export const getDefaultCurrency = () => findDefaultCurrency(getState().referenceData.accounts?.accounts ?? []) ?? "";

export const ensureDefaultCurrency = (accounts: Account[], preferredCurrency?: string) => {
  const activeAccounts = accounts.filter(x => !x.isDeleted);
  const currency = activeAccounts.some(x => x.currency === preferredCurrency) ? preferredCurrency : activeAccounts[0]?.currency;

  return accounts.map(x => {
    const { defaultCurrency, ...account }: Account = x;
    return account.currency === currency ? { ...account, defaultCurrency: true as const } : account;
  });
};

// Every account with the default currency must be marked as defaultCurrency, and every account with a different currency must not be marked as defaultCurrency.
export const assertDefaultCurrency = (accounts: Account[]) => {
  const currency = findDefaultCurrency(accounts);
  const isValid = accounts
    .filter(x => !x.isDeleted)
    .every(x => currency !== undefined && (x.currency === currency) === (x.defaultCurrency === true));

  if (!isValid) {
    throw new Error("Invalid default currency accounts");
  }
};