<template>
  <div ref="container" class="table-shell" @scroll="onScroll">
    <table>
      <VirtualDatagridHeader
        :columns="columns"
        :get-column-style="getColumnStyle"
        :is-fixed-column="isFixedColumn"
        @resize-start="startResize"
      />
      <tbody>
        <tr v-if="loadingEarlier || earlierNotice" class="loading-row">
          <td :colspan="columns.length">{{ loadingEarlier ? "loading..." : earlierNotice }}</td>
        </tr>
        <tr aria-hidden="true">
          <td class="spacer" :colspan="columns.length" :style="{ height: `${virtualWindow.topHeight}px` }" />
        </tr>
        <VirtualDatagridRow
          v-for="(item, index) in renderedRows"
          :key="item.id"
          :item="item"
          :columns="columns"
          :get-column-style="getColumnStyle"
          :selected="item.id === selectedId"
          :striped="(virtualWindow.start + index) % 2 === 1"
          @click="emit('select', item.id)"
        >
          <template v-for="(_, name) in $slots" #[name]="slotProps">
            <slot :name="name" v-bind="slotProps" />
          </template>
        </VirtualDatagridRow>
        <tr aria-hidden="true">
          <td class="spacer" :colspan="columns.length" :style="{ height: `${virtualWindow.bottomHeight}px` }" />
        </tr>
        <tr v-if="loadingLater || laterNotice" class="loading-row">
          <td :colspan="columns.length">{{ loadingLater ? "loading..." : laterNotice }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts" generic="TItem extends VirtualDatagridItem">
import { computed, nextTick, onActivated, onBeforeUnmount, onMounted, ref, watch } from "vue";
import VirtualDatagridHeader from "@/gui/ui/virtual-datagrid/VirtualDatagridHeader.vue";
import VirtualDatagridRow from "@/gui/ui/virtual-datagrid/VirtualDatagridRow.vue";
import { useColumnResize } from "@/gui/composables/useColumnResize";
import { useVirtualWindow } from "@/gui/composables/useVirtualWindow";
import type { VirtualDatagridColumn, VirtualDatagridItem } from "@/gui/ui/virtual-datagrid/VirtualDatagrid.types";

const props = defineProps<{
  rows: TItem[];
  columns: VirtualDatagridColumn[];
  fixedColumnWidths?: Record<string, number>;
  selectedId?: string | null;
  loadingEarlier?: boolean;
  loadingLater?: boolean;
  earlierNotice?: string;
  laterNotice?: string;
}>();

const emit = defineEmits<{
  select: [id: string];
  visibleChange: [first: TItem, last: TItem];
}>();

defineSlots<Record<string, (props: { item: TItem }) => unknown>>();

const container = ref<HTMLElement | null>(null);
const scrollTop = ref(0);
const viewportHeight = ref(0);
const rowHeight = ref(29);
const rowCount = computed(() => props.rows.length);
const virtualWindow = useVirtualWindow(rowCount, scrollTop, viewportHeight, rowHeight);
const renderedRows = computed(() => props.rows.slice(virtualWindow.value.start, virtualWindow.value.end));
const { getColumnStyle, isFixedColumn, startResize } = useColumnResize(() => props.fixedColumnWidths ?? {});
let pendingRowId: string | null = null;
let resizeObserver: ResizeObserver | null = null;
let scrollRequestCount = 0;
let reportedFirst: TItem | null = null;
let reportedLast: TItem | null = null;

const reportVisibleRows = () => {
  const first = props.rows[virtualWindow.value.firstVisible];
  const last = props.rows[virtualWindow.value.lastVisible];
  if (viewportHeight.value > 0 && first && last) {
    reportedFirst = first;
    reportedLast = last;
    emit("visibleChange", first, last);
  }
};

const measureRowHeight = () => {
  const height = container.value?.querySelector<HTMLElement>("tr[data-row]")?.offsetHeight;
  if (height) {
    rowHeight.value = height;
  }
};

const setScrollTop = (value: number) => {
  if (container.value) {
    container.value.scrollTop = value;
    scrollTop.value = container.value.scrollTop;
  }
};

const applyPendingScroll = () => {
  const index = props.rows.findIndex(x => x.id === pendingRowId);
  if (index < 0 || !container.value?.clientHeight) {
    return;
  }
  measureRowHeight();
  setScrollTop(index * rowHeight.value);
  pendingRowId = null;
  reportVisibleRows();
};

const scrollToRow = (id: string) => {
  pendingRowId = id;
  scrollRequestCount++;
  applyPendingScroll();
};

const onScroll = () => {
  scrollTop.value = container.value?.scrollTop ?? 0;
  const { firstVisible, lastVisible } = virtualWindow.value;
  if (props.rows[firstVisible] !== reportedFirst || props.rows[lastVisible] !== reportedLast) {
    reportVisibleRows();
  }
};

const measureViewport = () => {
  const height = container.value?.clientHeight ?? 0;
  const isShown = viewportHeight.value === 0 && height > 0;
  viewportHeight.value = height;
  if (isShown) {
    setScrollTop(scrollTop.value);
  }
  measureRowHeight();
  applyPendingScroll();
  reportVisibleRows();
};

watch([() => props.rows, () => !!(props.loadingEarlier || props.earlierNotice)], async ([rows, loading], [previousRows, wasLoading]) => {
  const previousTop = container.value?.scrollTop ?? 0;
  const lead = loading ? rowHeight.value : 0;
  const previousLead = wasLoading ? rowHeight.value : 0;
  const anchorIndex = Math.max(0, Math.floor((previousTop - previousLead) / rowHeight.value));
  const anchorId = previousRows[anchorIndex]?.id;
  const index = rows.findIndex(x => x.id === anchorId);
  const isLoadingShownAtTop = previousTop === 0 && loading && !wasLoading;
  const shift = index < 0 || isLoadingShownAtTop ? 0 : (index - anchorIndex) * rowHeight.value + lead - previousLead;
  const requestCount = scrollRequestCount;
  await nextTick();
  if (shift !== 0 && requestCount === scrollRequestCount) {
    setScrollTop(previousTop + shift);
  }
  measureRowHeight();
  applyPendingScroll();
  reportVisibleRows();
});

onMounted(() => {
  if (typeof ResizeObserver !== "undefined" && container.value) {
    resizeObserver = new ResizeObserver(measureViewport);
    resizeObserver.observe(container.value);
  }
  measureViewport();
});

onActivated(() => setScrollTop(scrollTop.value));

onBeforeUnmount(() => resizeObserver?.disconnect());

defineExpose({ scrollToRow });
</script>

<style scoped lang="scss">
.table-shell {
  @apply tw-min-h-0 tw-w-full tw-flex-1 tw-overflow-auto tw-rounded-md tw-border tw-border-zinc-600 tw-shadow-sm;
  overflow-anchor: none;
}

table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  table-layout: fixed;
}

.spacer { @apply tw-p-0; }

.loading-row td { @apply tw-px-1 tw-py-1 tw-text-center tw-text-xs tw-text-zinc-400; }
</style>