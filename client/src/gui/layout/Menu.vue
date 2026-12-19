<template>
  <nav
    aria-label="Main navigation"
    class="tw-absolute tw-right-0 tw-top-8 tw-z-50 tw-flex tw-h-[calc(100dvh-2rem)] tw-w-64 tw-flex-col tw-items-stretch tw-gap-3 tw-overflow-y-auto tw-border-l tw-border-b tw-border-zinc-700 tw-bg-zinc-950 tw-px-5 tw-py-5 tw-text-lg md:tw-static md:tw-ml-6 md:tw-h-auto md:tw-w-auto md:tw-flex-row md:tw-items-center md:tw-gap-4 md:tw-overflow-visible md:tw-border-0 md:tw-bg-transparent md:tw-p-0 md:tw-text-base"
    :class="{ 'tw-hidden': !open, 'md:tw-flex': true }"
  >
    <template v-if="!isSetup">
      <RouterLink to="/accounts" @click="close">
        Accounts
      </RouterLink>

      <RouterLink to="/contractors" @click="close">
        Contractors
      </RouterLink>

      <RouterLink to="/categories" @click="close">
        Categories
      </RouterLink>

      <RouterLink to="/rates" @click="close">
        Rates
      </RouterLink>

      <RouterLink to="/recurrences" @click="close">
        Recurrences
      </RouterLink>

      <RouterLink
        to="/settings"
        class="tw-flex tw-items-center tw-gap-3"
        @click="close"
      >
        <GearIcon class="tw-h-5 tw-w-5 md:tw-h-4 md:tw-w-4" />
        <span class="md:tw-hidden">Settings</span>
      </RouterLink>
    </template>

    <RouterLink
      to="/help"
      class="tw-flex tw-items-center tw-gap-3"
      @click="close"
    >
      <HelpIcon class="tw-h-5 tw-w-5 md:tw-h-4 md:tw-w-4" />
      <span class="md:tw-hidden">Help</span>
    </RouterLink>

    <a
      :href="premiumUrl"
      target="_blank"
      rel="noopener noreferrer"
      class="tw-flex tw-items-center tw-gap-3 tw-no-underline md:tw-ml-[-6px]"
      title="BudgetClick Premium"
      aria-label="BudgetClick Premium"
      @click="close"
    >
      <span class="tw-flex tw-h-5 tw-w-5 tw-translate-x-[2px] tw-translate-y-[-2px] tw-items-center tw-justify-center tw-text-2xl tw-leading-none tw-text-amber-400 hover:tw-text-amber-300 md:tw-h-5 md:tw-w-5 md:tw-text-xl" aria-hidden="true">★</span>
      <span class="md:tw-hidden">Premium</span>
    </a>
  </nav>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import { useRoute } from "vue-router";
import GearIcon from "@/gui/ui/icons/Gear.vue";
import HelpIcon from "@/gui/ui/icons/QuestionCircleFill.vue";
import { getRequiredSetupRoute } from "@/setup";
import { siteLink } from "@/utils/link";

const premiumUrl = siteLink("/premium", "menu", "premium");
const route = useRoute();
const isSetup = ref(true);

defineProps<{
  open: boolean;
}>();

const emit = defineEmits<{
  close: [];
}>();

const close = () => {
  emit("close");
};

const updateIsSetup = async () => {
  isSetup.value = await getRequiredSetupRoute() !== null;
};

watch(() => route.path, updateIsSetup, { immediate: true });
</script>