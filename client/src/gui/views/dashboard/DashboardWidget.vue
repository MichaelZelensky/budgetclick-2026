<template>
  <section
    :class="`height-${height}`"
    :style="{ gridColumn: `span ${span} / span ${span}` }"
  >
    <slot />
  </section>
</template>

<script setup lang="ts">
import { computed, inject, ref } from "vue";
import type { PropType } from "vue";
import { DASHBOARD_COLUMNS_KEY } from "@/gui/views/dashboard/DashboardGrid.vue";

const props = defineProps({
  width: {
    type: String as PropType<"x1" | "x2" | "x3" | "x4">,
    default: "x1",
  },
  height: {
    type: String as PropType<"x1" | "x2" | "x3" | "x4">,
    default: "x1",
  },
});

const columns = inject(DASHBOARD_COLUMNS_KEY, ref(Number.POSITIVE_INFINITY));

const span = computed(() => {
  const requested = Number(props.width.slice(1));
  return Math.max(1, Math.min(requested, columns.value));
});
</script>

<style scoped lang="scss">
section {
  @apply tw-min-w-0 tw-overflow-auto tw-rounded-md tw-border tw-border-zinc-700 tw-bg-zinc-800 tw-p-4;
}

.height-x1 {
  @apply tw-row-span-1;
}

.height-x2 {
  @apply tw-row-span-2;
}

.height-x3 {
  @apply tw-row-span-3;
}

.height-x4 {
  @apply tw-row-span-4;
}
</style>