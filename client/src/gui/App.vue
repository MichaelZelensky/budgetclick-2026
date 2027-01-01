<template>
  <div class="tw-flex tw-h-[100dvh] tw-flex-col tw-w-full tw-max-w-full tw-overflow-hidden">
    <Header />
    <main
      class="tw-min-h-0 tw-flex-1"
      :class="[
        isDashboard
          ? 'tw-overflow-hidden'
          : 'tw-overflow-y-auto tw-px-4 tw-pt-2 tw-pb-8',
      ]"
    >
      <RouterView v-slot="{ Component, route }">
        <KeepAlive :exclude="['ImageEditor']" :max="20">
          <component :is="Component" :key="route.path === '/' ? route.path : `${route.path}-${state.sync.syncVersion}`" />
        </KeepAlive>
      </RouterView>
    </main>
    <Footer />
    <SpinnerOverlay />
    <ErrorOverlay />
    <Notifications />
    <ReleaseNotesOverlay />
    <UnsavedChangesOverlay />
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import ErrorOverlay from "@/gui/ui/overlays/ErrorOverlay.vue";
import Footer from "@/gui/layout/Footer.vue";
import Header from "@/gui/layout/Header.vue";
import Notifications from "@/gui/ui/Notifications.vue";
import ReleaseNotesOverlay from "@/gui/ui/overlays/ReleaseNotesOverlay.vue";
import SpinnerOverlay from "@/gui/ui/overlays/SpinnerOverlay.vue";
import UnsavedChangesOverlay from "@/gui/ui/overlays/UnsavedChangesOverlay.vue";
import { useRoute } from "vue-router";
import { getState } from "@/state/state";

const route = useRoute();
const state = getState();

const isDashboard = computed(() => route.path === "/");
</script>