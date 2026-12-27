<template>
  <tr data-row :class="{ selected, striped }">
    <td
      v-for="column in columns"
      :key="column.key"
      :style="getColumnStyle(column.key)"
      :class="`align-${column.align ?? 'left'}`"
    >
      <slot :name="column.key" :item="item">{{ (item as Record<string, unknown>)[column.key] }}</slot>
    </td>
  </tr>
</template>

<script setup lang="ts" generic="TItem extends VirtualDatagridItem">
import type { VirtualDatagridColumn, VirtualDatagridItem } from "@/gui/ui/virtual-datagrid/VirtualDatagrid.types";

defineProps<{
  item: TItem;
  columns: VirtualDatagridColumn[];
  getColumnStyle: (key: string) => Record<string, string>;
  selected: boolean;
  striped: boolean;
}>();

defineSlots<Record<string, (props: { item: TItem }) => unknown>>();
</script>

<style scoped lang="scss">
tr { @apply tw-bg-zinc-900; }
tr.striped { @apply tw-bg-zinc-800; }
tr:hover { @apply tw-bg-zinc-700; }

td {
  @apply tw-overflow-hidden tw-text-ellipsis tw-whitespace-nowrap tw-border-b tw-border-zinc-700 tw-px-1 tw-py-1 tw-align-top tw-text-zinc-400;
}

tr:hover td { @apply tw-text-zinc-300; }
tr.selected td { @apply tw-bg-sky-900/40; }

.align-left { text-align: left; }
.align-right { text-align: right; }
.align-center { text-align: center; }
</style>
