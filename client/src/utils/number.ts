const defaultDecimals = 2;
const numberFormatters = new Map<number, Intl.NumberFormat>();

const getNumberFormatter = (decimals: number) => {
  let numberFormatter = numberFormatters.get(decimals);
  if (!numberFormatter) {
    numberFormatter = new Intl.NumberFormat(undefined, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    numberFormatters.set(decimals, numberFormatter);
  }
  return numberFormatter;
};

export const formatNumber = (value: number, decimals = defaultDecimals): string => {
  return getNumberFormatter(decimals).format(value);
}