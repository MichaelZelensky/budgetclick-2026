<template>
  <div class="tw-w-full">
    <div v-if="label" class="tw-mb-1 tw-text-xs">{{ label(remainingMs) }}</div>
    <div class="tw-w-full tw-overflow-hidden tw-rounded-full" :class="trackClass" :style="{ height: `${size}px` }">
      <div
        class="cooldown-fill tw-h-full"
        :class="barClass"
        :style="{ animationDuration: `${duration}ms`, animationDelay: `-${elapsedMs}ms` }"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";

const props = withDefaults(defineProps<{
  duration: number;
  endsAt?: number;
  size?: number;
  barClass?: string;
  trackClass?: string;
  label?: (remainingMs: number) => string;
}>(), {
  endsAt: undefined,
  size: 4,
  barClass: "tw-bg-amber-500",
  trackClass: "tw-bg-zinc-700",
  label: undefined,
});

const emit = defineEmits<{ complete: [] }>();

const endsAt = props.endsAt ?? Date.now() + props.duration;
const getRemainingMs = () => Math.max(endsAt - Date.now(), 0);
const remainingMs = ref(getRemainingMs());
const elapsedMs = Math.max(props.duration - remainingMs.value, 0);
let intervalId: number | undefined;
let timeoutId: number | undefined;

onMounted(() => {
  intervalId = window.setInterval(() => remainingMs.value = getRemainingMs(), 1000);
  timeoutId = window.setTimeout(() => emit("complete"), getRemainingMs());
});

onUnmounted(() => {
  window.clearInterval(intervalId);
  window.clearTimeout(timeoutId);
});
</script>

<style scoped lang="scss">
.cooldown-fill {
  transform-origin: left;
  animation: cooldown linear forwards;
}

@keyframes cooldown {
  from {
    transform: scaleX(1);
  }
  to {
    transform: scaleX(0);
  }
}
</style>