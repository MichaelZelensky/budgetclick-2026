import { computed, ref, watch } from "vue";
import { loadMoreTransactionChunks } from "@/load";
import { getManifest } from "@/manifest";
import { getState } from "@/state/state";
import { getLocalMonth } from "@/utils/date";

type MonthRange = {
  first: string;
  last: string;
};

let loadingQueue: Promise<unknown> = Promise.resolve();

export const useMonthWindow = () => {
  const state = getState();
  const range = ref<MonthRange | null>(null);
  const visible = ref<MonthRange | null>(null);
  const loadingMonths = ref<string[]>([]);
  const attemptedMonths = new Set<string>();
  const months = computed(() => {
    const manifestChunks = state.manifest ? getManifest().chunks : {};
    const remoteMonths = Object.keys(manifestChunks).filter(x => manifestChunks[x].version !== 0);
    return [...new Set([...remoteMonths, ...Object.keys(state.chunks)])].sort();
  });
  const rangeMonths = computed(() => {
    const current = range.value;
    return current ? months.value.filter(x => x >= current.first && x <= current.last) : [];
  });
  const windowTransactions = computed(() =>
    rangeMonths.value.flatMap(x => state.chunks[x]?.transactions ?? []).filter(x => !x.isDeleted)
  );
  const isLoading = computed(() => loadingMonths.value.length > 0);
  const isLoadingEarlier = computed(() => loadingMonths.value.some(x => !!visible.value && x < visible.value.first));
  const isLoadingLater = computed(() => loadingMonths.value.some(x => !visible.value || x > visible.value.last));

  const hasRecords = (month: string) => !!state.chunks[month]?.transactions.some(x => !x.isDeleted);

  const centerRange = (month: string) => {
    const found = months.value.findIndex(x => x >= month);
    const index = found < 0 ? months.value.length - 1 : found;
    if (index < 0) {
      return;
    }
    range.value = {
      first: months.value[Math.max(0, index - 1)],
      last: months.value[Math.min(months.value.length - 1, index + 1)],
    };
    visible.value = { first: months.value[index], last: months.value[index] };
  };

  const extendRange = () => {
    const current = range.value;
    if (!current) {
      return false;
    }
    const shown = visible.value;
    const next = months.value.find(x => x > current.last);
    if (next && !rangeMonths.value.some(x => (!shown || x > shown.last) && hasRecords(x))) {
      range.value = { ...current, last: next };
      return true;
    }
    const previous = [...months.value].reverse().find(x => x < current.first);
    if (previous && !rangeMonths.value.some(x => (!shown || x < shown.first) && hasRecords(x))) {
      range.value = { ...current, first: previous };
      return true;
    }
    return false;
  };

  const loadRange = async () => {
    do {
      const missing = rangeMonths.value.filter(x => !state.chunks[x] && !attemptedMonths.has(x));
      if (missing.length > 0) {
        loadingMonths.value = missing;
        try {
          await loadMoreTransactionChunks(getManifest(), missing, Infinity);
          missing.forEach(x => attemptedMonths.add(x));
        } finally {
          loadingMonths.value = [];
        }
      }
    } while (extendRange());
  };

  const ensureLoaded = () => {
    const result = loadingQueue.then(loadRange);
    loadingQueue = result.catch(() => undefined);
    return result;
  };

  const showRecords = (firstDate: string, lastDate: string) => {
    visible.value = { first: getLocalMonth(firstDate), last: getLocalMonth(lastDate) };
    return ensureLoaded();
  };

  const jumpToMonth = (month: string) => {
    centerRange(month);
    return ensureLoaded();
  };

  watch(months, () => {
    if (!range.value) {
      centerRange(getLocalMonth(new Date().toISOString()));
    }
  }, { immediate: true });

  watch([() => state.sync.syncVersion, () => state.chunks], () => {
    attemptedMonths.clear();
    void ensureLoaded();
  });

  return { months, windowTransactions, isLoading, isLoadingEarlier, isLoadingLater, ensureLoaded, showRecords, jumpToMonth };
};
