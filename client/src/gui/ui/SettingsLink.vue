<template>
  <RouterLink to="/settings" class="tw-inline-flex tw-items-center tw-gap-1">
    <Gear class="tw-h-3.5 tw-w-3.5" aria-hidden="true" />
    Settings
  </RouterLink>
</template>

<script setup lang="ts">
import { RouterLink } from "vue-router";
import Gear from "@/gui/ui/icons/Gear.vue";
</script>