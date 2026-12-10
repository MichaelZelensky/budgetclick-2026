import { reactive } from "vue";
import type { AppState, ReferenceDataKey, ReferenceDataTypes } from "@/types/AppState";
import type { ChunkStorage } from "@/types/storage/ChunkStorage";

const state = reactive<AppState>({
  config: null,
  settings: null,
  isOnline: navigator.onLine,
  manifest: null,
  referenceData: {
    accounts: null,
    categories: null,
    contractors: null,
    rates: null,
    recurrences: null,
  },
  chunks: {},
  statistics: null,
  balances: null,
  sync: {
    hasRemoteChanges: false,
    isFormDirty: false,
    syncVersion: 0,
  },
});

export const initializeState = (): void => {
  state.config = null;
  state.settings = null;
  state.isOnline = navigator.onLine;
  resetStateData();
};

export const resetStateData = (): void => {
  state.manifest = null;
  state.referenceData.accounts = null;
  state.referenceData.categories = null;
  state.referenceData.contractors = null;
  state.referenceData.rates = null;
  state.referenceData.recurrences = null;
  state.chunks = {};
  state.statistics = null;
  state.balances = null;
  state.sync.hasRemoteChanges = false;
  state.sync.isFormDirty = false;
};

export const getState = (): AppState => {
  return state;
};

export const updateState = <K extends keyof AppState>(key: K, value: AppState[K]): void => {
  state[key] = value;
};

export const updateReferenceDataState = <K extends ReferenceDataKey>(
  key: K,
  value: ReferenceDataTypes[K] | null,
): void => {
  state.referenceData[key] = value;
};

export const updateChunksState = (key: string, value: ChunkStorage): void => {
  state.chunks[key] = value;
};

export const initializeImmutableState = <T>(value: T, initializer: (value: Readonly<T>) => void) => {
  initializer(Object.freeze(structuredClone(value)));
};