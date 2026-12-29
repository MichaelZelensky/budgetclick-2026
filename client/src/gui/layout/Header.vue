<template>
  <header class="tw-relative tw-flex tw-h-8 tw-shrink-0 tw-items-center tw-border-b tw-border-zinc-700 tw-bg-zinc-900 tw-px-4">
    <RouterLink
      class="tw-flex tw-items-center tw-gap-2 tw-text-lg tw-text-blue-400 hover:tw-text-blue-400 tw-no-underline tw-tracking-wide"
      to="/"
      aria-label="BudgetClick"
    >
      <img class="tw-h-5 tw-w-5" src="/favicon.ico" alt="" />
      <span class="tw-hidden md:tw-inline">BudgetClick</span>
    </RouterLink>

    <div id="header-tabs" class="tw-ml-3 tw-flex tw-h-full md:tw-hidden" />

    <div class="tw-ml-auto tw-flex tw-items-center tw-gap-3">
      <OfflineIndicator />

      <span
        ref="burgerElement"
        class="tw-flex tw-cursor-pointer tw-items-center tw-justify-center tw-p-1 tw-text-zinc-300 md:tw-hidden"
        role="button"
        tabindex="0"
        aria-label="Menu"
        @click="isMenuOpen = !isMenuOpen"
      >
        <ListIcon class="tw-h-6 tw-w-6" />
      </span>

      <Menu
        ref="menuComponent"
        :open="isMenuOpen"
        @close="isMenuOpen = false"
      />
    </div>
  </header>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import ListIcon from "@/gui/ui/icons/List.vue";
import Menu from "@/gui/layout/Menu.vue";
import OfflineIndicator from "@/gui/ui/OfflineIndicator.vue";

const isMenuOpen = ref(false);
const burgerElement = ref<HTMLElement | null>(null);
const menuComponent = ref<InstanceType<typeof Menu> | null>(null);

const closeMenuOnOutsideClick = (event: PointerEvent) => {
  const target = event.target as Node;
  const isInside = burgerElement.value?.contains(target) || menuComponent.value?.$el.contains(target);
  if (isMenuOpen.value && !isInside) {
    isMenuOpen.value = false;
  }
};

onMounted(() => document.addEventListener("pointerdown", closeMenuOnOutsideClick));
onBeforeUnmount(() => document.removeEventListener("pointerdown", closeMenuOnOutsideClick));
</script>