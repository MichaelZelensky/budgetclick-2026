<template>
  <div
    ref="container"
    class="tw-grid"
    :style="{
      gap: `${GAP}px`,
      gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
      gridAutoRows: autoRows,
      gridAutoFlow: 'row dense',
    }"
  >
    <slot />
  </div>
</template>

<script lang="ts">
import type { InjectionKey, Ref } from "vue";

export const DASHBOARD_COLUMNS_KEY: InjectionKey<Ref<number>> = Symbol("dashboardColumns");
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, provide, ref } from "vue";

const GAP = 16;

const props = withDefaults(defineProps<{
  autoRows?: string;
  minColumnWidth?: number;
}>(), {
  autoRows: "320px",
  minColumnWidth: 360,
});

const container = ref<HTMLElement | null>(null);
const columns = ref(1);

provide(DASHBOARD_COLUMNS_KEY, columns);

const update = (width: number): void => {
  const count = Math.floor((width + GAP) / (props.minColumnWidth + GAP));
  columns.value = Math.max(1, count);
};

let observer: ResizeObserver | null = null;

onMounted(() => {
  if (container.value === null) {
    return;
  }
  update(container.value.clientWidth);
  observer = new ResizeObserver(entries => {
    const entry = entries[0];
    if (entry !== undefined) {
      update(entry.contentRect.width);
    }
  });
  observer.observe(container.value);
});

onBeforeUnmount(() => {
  observer?.disconnect();
  observer = null;
});
</script>