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

export const assertDefaultCurrency = (accounts: Account[]) => {
  const currency = findDefaultCurrency(accounts);
  const isValid = accounts
    .filter(x => !x.isDeleted)
    .every(x => currency !== undefined && (x.currency === currency) === (x.defaultCurrency === true));

  if (!isValid) {
    throw new Error("Invalid default currency accounts");
  }
};

export const findInitialAccount = (accounts: Account[]) => {
  const activeAccounts = accounts.filter(x => !x.isDeleted);
  return activeAccounts.find(x => x.lastUsed) ?? activeAccounts[0];
};

export const markLastUsed = (accounts: Account[], accountId: string) => accounts.map(x => {
  const { lastUsed, ...account }: Account = x;
  return account.id === accountId ? { ...account, lastUsed: true as const } : account;
});

export const ensureLastUsed = (accounts: Account[]) => {
  const account = findInitialAccount(accounts);
  return account === undefined ? accounts : markLastUsed(accounts, account.id);
};