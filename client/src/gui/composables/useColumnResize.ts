import { onBeforeUnmount, reactive } from "vue";

const minColumnWidth = 80;

export const useColumnResize = (getFixedWidths: () => Record<string, number>) => {
  const columnWidths = reactive<Record<string, number>>({});
  let resizingKey: string | null = null;
  let startX = 0;
  let startWidth = 0;

  const isFixedColumn = (key: string) => typeof getFixedWidths()[key] === "number";

  const getColumnStyle = (key: string) => {
    if (isFixedColumn(key)) {
      const width = `${getFixedWidths()[key]}px`;
      return { width, minWidth: width };
    }
    return { width: columnWidths[key] ? `${columnWidths[key]}px` : "auto", minWidth: `${minColumnWidth}px` };
  };

  const resizeColumn = (event: MouseEvent) => {
    if (resizingKey !== null) {
      columnWidths[resizingKey] = Math.max(minColumnWidth, startWidth + event.pageX - startX);
    }
  };

  const stopResize = () => {
    resizingKey = null;
    document.removeEventListener("mousemove", resizeColumn);
    document.removeEventListener("mouseup", stopResize);
  };

  const startResize = (event: MouseEvent, key: string) => {
    if (isFixedColumn(key)) {
      return;
    }
    const header = (event.target as HTMLElement).closest("th");
    resizingKey = key;
    startX = event.pageX;
    startWidth = columnWidths[key] || header?.offsetWidth || 150;
    document.addEventListener("mousemove", resizeColumn);
    document.addEventListener("mouseup", stopResize);
  };

  onBeforeUnmount(stopResize);

  return { getColumnStyle, isFixedColumn, startResize };
};
