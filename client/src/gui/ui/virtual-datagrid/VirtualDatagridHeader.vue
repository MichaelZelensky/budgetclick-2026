<template>
  <thead>
    <tr>
      <th
        v-for="column in columns"
        :key="column.key"
        :style="getColumnStyle(column.key)"
        :class="`align-${column.align ?? 'left'}`"
      >
        <div class="tw-truncate tw-px-1 tw-py-1 tw-font-medium">{{ column.label }}</div>
        <div
          v-if="!isFixedColumn(column.key)"
          class="resize-handle"
          title="Resize column"
          @mousedown.prevent="emit('resizeStart', $event, column.key)"
        />
      </th>
    </tr>
  </thead>
</template>

<script setup lang="ts">
import type { VirtualDatagridColumn } from "@/gui/ui/virtual-datagrid/VirtualDatagrid.types";

defineProps<{
  columns: VirtualDatagridColumn[];
  getColumnStyle: (key: string) => Record<string, string>;
  isFixedColumn: (key: string) => boolean;
}>();

const emit = defineEmits<{
  resizeStart: [event: MouseEvent, key: string];
}>();
</script>

<style scoped lang="scss">
th {
  @apply tw-sticky tw-top-0 tw-z-10 tw-bg-zinc-700 tw-p-0 tw-text-xs tw-font-normal tw-text-zinc-200;
}

.align-left { text-align: left; }
.align-right { text-align: right; }
.align-center { text-align: center; }

.resize-handle {
  position: absolute;
  top: 0;
  bottom: 0;
  right: 0;
  width: 6px;
  cursor: col-resize;
  user-select: none;
  border-right: 1px solid rgba(255, 255, 255, 0.35);
}

.resize-handle:hover {
  border-right-color: rgba(255, 255, 255, 0.65);
}
</style>
