import { computed, type Ref } from "vue";

export const getVirtualWindow = (rowCount: number, scrollTop: number, viewportHeight: number, rowHeight: number) => {
  const pageSize = Math.max(1, Math.ceil(viewportHeight / rowHeight));
  const firstVisible = Math.max(0, Math.min(rowCount - pageSize, Math.floor(scrollTop / rowHeight)));
  const lastVisible = Math.max(0, Math.min(rowCount, firstVisible + pageSize) - 1);
  const start = Math.max(0, firstVisible - pageSize);
  const end = Math.min(rowCount, firstVisible + 2 * pageSize);
  return {
    firstVisible,
    lastVisible,
    start,
    end,
    topHeight: start * rowHeight,
    bottomHeight: (rowCount - end) * rowHeight,
  };
};

export const useVirtualWindow = (rowCount: Ref<number>, scrollTop: Ref<number>, viewportHeight: Ref<number>, rowHeight: Ref<number>) =>
  computed<ReturnType<typeof getVirtualWindow>>(previous => {
    const next = getVirtualWindow(rowCount.value, scrollTop.value, viewportHeight.value, rowHeight.value);
    const isSame = previous && Object.entries(next).every(([key, value]) => previous[key as keyof typeof next] === value);
    return isSame ? previous : next;
  });