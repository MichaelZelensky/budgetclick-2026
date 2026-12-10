import { nextTick, onActivated, onDeactivated, onUnmounted, watch } from "vue";
import type { WatchSource } from "vue";
import { getState } from "@/state/state";
import { blockOnRemoteChanges } from "@/sync";

export const useFormGuard = (sources: WatchSource[]) => {
  watch(sources, () => {
    getState().sync.isFormDirty = true;
  }, { deep: true });

  onActivated(async () => {
    await nextTick();
    getState().sync.isFormDirty = false;
    await blockOnRemoteChanges({ withCooldown: false });
  });

  onDeactivated(() => {
    getState().sync.isFormDirty = false;
  });
};

export const useDirtyGuard = (isDirty: () => boolean) => {
  watch(isDirty, x => {
    getState().sync.isFormDirty = x;
  });

  onActivated(() => {
    if (isDirty()) {
      getState().sync.isFormDirty = true;
    }
  });

  onDeactivated(() => {
    getState().sync.isFormDirty = false;
  });

  onUnmounted(() => {
    getState().sync.isFormDirty = false;
  });
};