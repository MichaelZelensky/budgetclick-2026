import { getState } from "@/state/state";

const defaultDecimals = 2;
const maxDecimals = 18;

export const getCurrencyDecimals = (currency: string) =>
  getState().referenceData.accounts?.accounts.find(x => x.currency === currency)?.decimals ?? defaultDecimals;

export const validateDecimals = (value: string | number | undefined) => {
  const number = Number(value);
  return value === undefined || value === "" || !Number.isInteger(number) || number < 0 || number > maxDecimals
    ? `Decimals must be an integer between 0 and ${maxDecimals}`
    : undefined;
};