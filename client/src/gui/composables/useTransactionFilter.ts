import { computed, ref } from "vue";
import { loadAllChunks, loadMoreTransactionChunks } from "@/load";
import { getManifest } from "@/manifest";
import { dbGetChunks } from "@/repository/transaction";
import { getState } from "@/state/state";
import type { SpreadsheetRow } from "@/gui/views/dashboard/spreadsheet/Spreadsheet.types";
import type { FilterCondition, FilterOperator, FilterScope, TransactionFilter } from "@/gui/views/dashboard/spreadsheet/TransactionFilter.types";

const operators: Record<FilterOperator, (cell: string, value: string) => boolean> = {
  contains: (cell, value) => cell.includes(value),
  equals: (cell, value) => cell === value,
  from: (cell, value) => cell >= value,
  to: (cell, value) => cell <= value,
};

export const matchesConditions = (row: SpreadsheetRow, conditions: FilterCondition[]) =>
  conditions.every(x => operators[x.operator](String(row[x.field]).toLowerCase(), x.value.toLowerCase()));

const loadCachedChunks = async () => {
  const manifest = getManifest();
  const localChunks = await dbGetChunks();
  const months = Object.keys(manifest.chunks)
    .filter(x => !getState().chunks[x] && localChunks[x]?.metadata.version === manifest.chunks[x].version);
  await loadMoreTransactionChunks(manifest, months, Infinity);
};

const scopeLoaders: Record<FilterScope, () => Promise<unknown>> = {
  cached: loadCachedChunks,
  all: () => loadAllChunks(getManifest()),
};

export const useTransactionFilter = () => {
  const filter = ref<TransactionFilter>({ scope: "cached", conditions: [] });
  const isFiltering = computed(() => filter.value.conditions.length > 0);

  const applyFilter = async (next: TransactionFilter) => {
    await scopeLoaders[next.scope]();
    filter.value = next;
  };

  const clearFilter = () => {
    filter.value = { scope: "cached", conditions: [] };
  };

  return { filter, isFiltering, applyFilter, clearFilter };
};