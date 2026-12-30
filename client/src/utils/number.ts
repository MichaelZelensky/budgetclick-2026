const defaultDecimals = 2;
const numberFormatters = new Map<number, Intl.NumberFormat>();
const compactNumberFormatter = new Intl.NumberFormat(undefined, {
  notation: "compact",
  maximumFractionDigits: 1,
});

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
};

export const formatCompactNumber = (value: number): string => {
  return compactNumberFormatter.format(value);
};