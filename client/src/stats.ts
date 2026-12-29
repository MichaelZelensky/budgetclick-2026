import { getManifest } from "@/manifest";
import { getState } from "@/state/state";
import { loadAllChunks } from "@/load";
import type { ChunkStorage } from "@/types/storage/ChunkStorage";
import type { MonthlyStatistics, StatisticsStorage } from "@/types/storage/StatisticsStorage";
import { saveStatisticsData } from "@/data-flow";
import { setLoadingOff, setLoadingOn } from "@/state/loading";
import { getDefaultCurrency } from "@/utils/account";
import type { Transaction, TransactionDirection } from "@/types/data/Transaction";
import { getLocalDatetime } from "@/utils/date";

const getPairRates = (from: string, to: string) => {
  const rates = getState().referenceData.rates?.rates ?? [];
  return rates
    .filter(
      x =>
        (x.from === from && x.to === to) ||
        (x.from === to && x.to === from),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
};

const conversionChains = new Map<string, string[]>();
const pairRatesCache = new Map<string, ReturnType<typeof getPairRates>>();

const getPairRate = (from: string, to: string, date: string): number | undefined => {
  const pairRates = pairRatesCache.get(`${from}/${to}`) ?? getPairRates(from, to);
  const rate = pairRates.find(x => x.date <= date) ?? pairRates[pairRates.length - 1];
  if (rate === undefined) {
    return undefined;
  }
  return rate.from === from ? rate.rate : 1 / rate.rate;
};

const findConversionChain = (from: string, to: string, neighbors: Map<string, string[]>): string[] | undefined => {
  const parents = new Map<string, string>();
  const visited = new Set([from]);
  const queue = [from];
  for (const currency of queue) {
    for (const neighbor of neighbors.get(currency) ?? []) {
      if (visited.has(neighbor)) {
        continue;
      }
      visited.add(neighbor);
      parents.set(neighbor, currency);
      queue.push(neighbor);
    }
  }
  if (!visited.has(to)) {
    return undefined;
  }
  const chain = [to];
  let current = to;
  while (current !== from) {
    current = parents.get(current) ?? from;
    chain.unshift(current);
  }
  return chain;
};

const buildConversionTable = (): void => {
  const state = getState();
  const accounts = state.referenceData.accounts?.accounts ?? [];
  const defaultCurrency = getDefaultCurrency();
  const rates = state.referenceData.rates?.rates ?? [];
  const neighbors = new Map<string, string[]>();
  for (const rate of rates) {
    neighbors.set(rate.from, [...(neighbors.get(rate.from) ?? []), rate.to]);
    neighbors.set(rate.to, [...(neighbors.get(rate.to) ?? []), rate.from]);
  }
  const currencies = [...new Set([...accounts.map(account => account.currency), defaultCurrency])];
  conversionChains.clear();
  pairRatesCache.clear();
  for (const from of currencies) {
    for (const to of currencies) {
      if (from === to) {
        continue;
      }
      const chain = findConversionChain(from, to, neighbors);
      if (chain === undefined) {
        continue;
      }
      conversionChains.set(`${from}/${to}`, chain);
      chain.slice(1).forEach((currency, index) => {
        pairRatesCache.set(`${chain[index]}/${currency}`, getPairRates(chain[index], currency));
      });
    }
  }
};

const getCurrencyRate = (from: string, to: string, date: string): number => {
  if (from === to) {
    return 1;
  }
  const chain = conversionChains.get(`${from}/${to}`);
  if (chain === undefined) {
    return 1;
  }
  return chain.slice(1).reduce(
    (rate, currency, index) => rate * (getPairRate(chain[index], currency, date) ?? 1),
    1,
  );
};

const getMonthsBetween = (firstMonth: string, lastMonth: string): string[] => {
  const months: string[] = [];
  const date = new Date(`${firstMonth}-01T00:00:00Z`);
  const lastDate = new Date(`${lastMonth}-01T00:00:00Z`);

  while (date <= lastDate) {
    months.push(date.toISOString().slice(0, 7));
    date.setUTCMonth(date.getUTCMonth() + 1);
  }

  return months;
};

export const hasPastPlannedTransactions = (): boolean => {
  const now = Date.now();

  return Object.values(getState().chunks)
    .flatMap(chunk => chunk.transactions)
    .some(
      transaction =>
        !transaction.isDeleted
        && !transaction.isActual
        && new Date(transaction.datetime).getTime() <= now,
    );
};

export const getCurrencyRateGaps = () => {
  buildConversionTable();
  const state = getState();
  const accounts = state.referenceData.accounts?.accounts ?? [];
  const defaultCurrency = getDefaultCurrency();
  const currencies = [
    ...new Set(
      accounts
        .filter(account => !account.isDeleted && account.currency !== defaultCurrency)
        .map(account => account.currency),
    ),
  ];

  return {
    missing: currencies.filter(currency => !conversionChains.has(`${currency}/${defaultCurrency}`)),
    chains: currencies.flatMap(currency => {
      const chain = conversionChains.get(`${currency}/${defaultCurrency}`);
      return chain !== undefined && chain.length > 2 ? [chain] : [];
    }),
  };
};

export const hasMissingCurrencyRates = (): boolean => {
  buildConversionTable();
  const state = getState();
  const accounts = state.referenceData.accounts?.accounts ?? [];
  const defaultCurrency = getDefaultCurrency();

  return accounts.some(
    account =>
      !account.isDeleted
      && account.currency !== defaultCurrency
      && !conversionChains.has(`${account.currency}/${defaultCurrency}`),
  );
};

export const calculateCategoryTotals = (transactions: Transaction[], direction: TransactionDirection, accountId: string) => {
  buildConversionTable();
  const state = getState();
  const accounts = state.referenceData.accounts?.accounts ?? [];
  const categories = state.referenceData.categories?.categories ?? [];
  const defaultCurrency = getDefaultCurrency();
  const today = getLocalDatetime(new Date().toISOString()).slice(0, 10);
  const totals = new Map<string, { name: string; amount: number }>();
  for (const transaction of transactions) {
    if (
      transaction.isDeleted
      || transaction.direction !== direction
      || (accountId !== "total" && transaction.accountId !== accountId)
      || (!transaction.isActual && getLocalDatetime(transaction.datetime).slice(0, 10) < today)
    ) {
      continue;
    }
    const account = accounts.find(x => x.id === transaction.accountId);
    if (account === undefined) {
      continue;
    }
    const rate = accountId === "total"
      ? getCurrencyRate(account.currency, defaultCurrency, transaction.datetime)
      : 1;
    const category = categories.find(x => x.id === transaction.categoryId);
    const key = category?.id ?? "";
    totals.set(key, {
      name: category?.name ?? "Uncategorized",
      amount: (totals.get(key)?.amount ?? 0) + transaction.amount * rate,
    });
  }

  return [...totals.values()].sort((a, b) => b.amount - a.amount);
};

const calculateMonthlyStatistics = (
  chunks: Record<string, ChunkStorage>,
): Record<string, MonthlyStatistics> => {
  const state = getState();
  const accounts = state.referenceData.accounts?.accounts ?? [];
  const defaultCurrency = getDefaultCurrency();
  const statistics: Record<string, MonthlyStatistics> = {};
  const balances = Object.fromEntries(
    accounts.map(account => [account.id, account.currentBalance]),
  );
  const chunkMonths = Object.keys(chunks).sort();
  const now = Date.now();

  if (chunkMonths.length === 0) {
    return statistics;
  }

  for (const month of getMonthsBetween(chunkMonths[0], chunkMonths[chunkMonths.length - 1])) {
    const chunk = chunks[month];
    const monthlyStatistics: MonthlyStatistics = {
      income: 0,
      outcome: 0,
      balance: 0,
      accounts: Object.fromEntries(
        accounts.map(account => [
          account.id,
          {
            income: 0,
            outcome: 0,
            balance: balances[account.id],
          },
        ]),
      ),
    };

    if (chunk !== undefined) {
      for (const transaction of chunk.transactions) {
        if (
          transaction.isDeleted
          || (!transaction.isActual && new Date(transaction.datetime).getTime() <= now)
        ) {
          continue;
        }
        const account = accounts.find(x => x.id === transaction.accountId);
        const accountStatistics = monthlyStatistics.accounts[transaction.accountId];
        if (account === undefined || accountStatistics === undefined) {
          continue;
        }
        const amount = transaction.amount * getCurrencyRate(
          account.currency,
          defaultCurrency,
          transaction.datetime,
        );
        if (transaction.direction === "in") {
          monthlyStatistics.income += amount;
          accountStatistics.income += transaction.amount;
          accountStatistics.balance += transaction.amount;
          balances[account.id] += transaction.amount;
        } else {
          monthlyStatistics.outcome += amount;
          accountStatistics.outcome += transaction.amount;
          accountStatistics.balance -= transaction.amount;
          balances[account.id] -= transaction.amount;
        }
      }
    }

    monthlyStatistics.balance = Object.entries(monthlyStatistics.accounts).reduce(
      (value, [accountId, accountStatistics]) =>
        value + accountStatistics.balance * getCurrencyRate(
          accounts.find(account => account.id === accountId)?.currency ?? defaultCurrency,
          defaultCurrency,
          month,
        ),
      0,
    );
    statistics[month] = monthlyStatistics;
  }

  return statistics;
};

export const updateStatistics = async (
  month: string,
  accountId: string,
  incomeDelta: number,
  outcomeDelta: number,
): Promise<void> => {
  const currentStatistics = getState().statistics;
  if (currentStatistics === null) {
    return;
  }

  const account = getState().referenceData.accounts?.accounts.find(x => x.id === accountId);
  if (account === undefined) {
    return;
  }

  buildConversionTable();
  const defaultCurrency = getDefaultCurrency();
  const currencyRate = getCurrencyRate(account.currency, defaultCurrency, month);
  const convertedIncomeDelta = incomeDelta * currencyRate;
  const convertedOutcomeDelta = outcomeDelta * currencyRate;
  const balanceDelta = convertedIncomeDelta - convertedOutcomeDelta;
  const existingMonth = currentStatistics.statistics[month];
  const previousMonth = Object.keys(currentStatistics.statistics)
    .filter(statisticsMonth => statisticsMonth < month)
    .sort()
    .pop();
  const previousStatistics = previousMonth === undefined
    ? undefined
    : currentStatistics.statistics[previousMonth];

  if (existingMonth === undefined && previousStatistics !== undefined && previousMonth !== undefined) {
    for (const gapMonth of getMonthsBetween(previousMonth, month).slice(1, -1)) {
      currentStatistics.statistics[gapMonth] = {
        income: 0,
        outcome: 0,
        balance: previousStatistics.balance,
        accounts: Object.fromEntries(
          Object.entries(previousStatistics.accounts).map(([statisticsAccountId, accountStatistics]) => [
            statisticsAccountId,
            {
              income: 0,
              outcome: 0,
              balance: accountStatistics.balance,
            },
          ]),
        ),
      };
    }
  }

  const monthlyAccounts = existingMonth?.accounts ?? Object.fromEntries(
    (getState().referenceData.accounts?.accounts ?? []).map(referenceAccount => [
      referenceAccount.id,
      {
        income: 0,
        outcome: 0,
        balance: previousStatistics?.accounts[referenceAccount.id]?.balance
          ?? referenceAccount.currentBalance,
      },
    ]),
  );
  const monthlyStatistics: MonthlyStatistics = existingMonth ?? {
    income: 0,
    outcome: 0,
    balance: Object.entries(monthlyAccounts).reduce(
      (value, [statisticsAccountId, accountStatistics]) =>
        value + accountStatistics.balance * getCurrencyRate(
          getState().referenceData.accounts?.accounts.find(
            referenceAccount => referenceAccount.id === statisticsAccountId,
          )?.currency ?? defaultCurrency,
          defaultCurrency,
          month,
        ),
      0,
    ),
    accounts: monthlyAccounts,
  };
  const updatedMonthlyStatistics: MonthlyStatistics = {
    income: monthlyStatistics.income + convertedIncomeDelta,
    outcome: monthlyStatistics.outcome + convertedOutcomeDelta,
    balance: monthlyStatistics.balance + balanceDelta,
    accounts: {
      ...monthlyStatistics.accounts,
      [accountId]: {
        ...monthlyStatistics.accounts[accountId],
        income: monthlyStatistics.accounts[accountId].income + incomeDelta,
        outcome: monthlyStatistics.accounts[accountId].outcome + outcomeDelta,
        balance: monthlyStatistics.accounts[accountId].balance + incomeDelta - outcomeDelta,
      },
    },
  };
  const statistics = Object.fromEntries(
    Object.entries(currentStatistics.statistics)
      .filter(([statisticsMonth]) => statisticsMonth !== month)
      .map(([statisticsMonth, statisticsMonthData]) => {
        if (statisticsMonth < month) {
          return [statisticsMonth, statisticsMonthData];
        }

        const accountStatistics = statisticsMonthData.accounts[accountId];
        if (accountStatistics === undefined) {
          return [statisticsMonth, statisticsMonthData];
        }

        return [
          statisticsMonth,
          {
            ...statisticsMonthData,
            balance: statisticsMonthData.balance + balanceDelta,
            accounts: {
              ...statisticsMonthData.accounts,
              [accountId]: {
                ...accountStatistics,
                balance: accountStatistics.balance + incomeDelta - outcomeDelta,
              },
            },
          },
        ];
      }),
  );

  statistics[month] = updatedMonthlyStatistics;

  const now = new Date().toISOString();
  const updatedStatistics: StatisticsStorage = {
    metadata: {
      ...currentStatistics.metadata,
      version: currentStatistics.metadata.version + 1,
      updatedAt: now,
      updatedBy: getState().settings?.clientId ?? "-",
    },
    statistics,
  };

  await saveStatisticsData(updatedStatistics);
};

export const rebuildStatistics = async (): Promise<void> => {
  const manifest = getManifest();
  const loadingId = setLoadingOn();
  const chunks = await loadAllChunks(manifest).finally(() => setLoadingOff(loadingId));
  const now = new Date().toISOString();
  const currentStatistics = getState().statistics;
  buildConversionTable();
  const statistics: StatisticsStorage = {
    metadata: {
      schemaVersion: currentStatistics?.metadata.schemaVersion ?? 1,
      version: (currentStatistics?.metadata.version ?? 0) + 1,
      createdAt: currentStatistics?.metadata.createdAt ?? now,
      updatedAt: now,
      updatedBy: getState().settings?.clientId ?? "-",
    },
    statistics: calculateMonthlyStatistics(chunks),
  };

  await saveStatisticsData(statistics);
};