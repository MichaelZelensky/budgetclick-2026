<template>
  <main class="tw-flex tw-h-full tw-min-h-0 tw-flex-col">
    <Teleport v-if="isActive" to="#header-tabs">
      <span
        v-for="x in tabs"
        :key="x"
        class="tw-flex tw-cursor-pointer tw-items-center tw-border-0 tw-border-b-2 tw-border-solid tw-px-2 tw-text-sm"
        :class="selectedTab === x ? 'tw-border-sky-600 tw-text-sky-600' : 'tw-border-transparent tw-text-zinc-300'"
        role="button"
        tabindex="0"
        @click="selectedTab = x"
        @keydown.enter="selectedTab = x"
        @keydown.space.prevent="selectedTab = x"
      >
        {{ x }}
      </span>
    </Teleport>

    <div class="tw-hidden tw-h-full tw-min-h-0 md:tw-flex">
      <div
        class="tw-min-w-0 tw-overflow-auto"
        :style="{ width: `${leftWidth}%` }"
      >
        <Spreadsheet
          :clear-selection="selectionVersion"
          @selection-change="selectedTransaction = $event"
          @create="showCreateRecord"
        />
      </div>

      <div
        class="tw-w-1 tw-shrink-0 tw-cursor-col-resize tw-bg-zinc-700 hover:tw-bg-sky-600"
        @mousedown="startResize"
      />

      <div
        ref="actionsPanel"
        class="tw-min-w-0 tw-overflow-auto tw-p-2"
        :style="{ width: `${100 - leftWidth}%` }"
      >
        <DashboardGrid>
          <EditRecord
            v-if="selectedTransaction"
            :transaction="selectedTransaction"
            @new="startNewRecord"
          />
          <CreateRecord v-else />

          <Statistics />
          <CategoryStatistics />
        </DashboardGrid>
      </div>
    </div>

    <div class="tw-flex tw-h-full tw-min-h-0 tw-flex-1 tw-overflow-hidden md:tw-hidden">
      <div v-show="selectedTab === 'Records'" class="tw-min-w-0 tw-flex-1 tw-overflow-auto">
        <Spreadsheet
          :clear-selection="selectionVersion"
          @selection-change="selectedTransaction = $event"
          @create="showCreateRecord"
        />
      </div>

      <div v-show="selectedTab === 'Actions'" class="tw-min-w-0 tw-flex-1 tw-overflow-auto tw-p-2">
        <DashboardGrid auto-rows="auto">
          <EditRecord
            v-if="selectedTransaction"
            :transaction="selectedTransaction"
            @new="startNewRecord"
          />
          <CreateRecord v-else />
          <Statistics />
          <CategoryStatistics />
        </DashboardGrid>
      </div>
    </div>
  </main>
</template>

<script setup lang="ts">
import { onActivated, onBeforeUnmount, onDeactivated, ref, watch } from "vue";

import CreateRecord from "@/gui/views/dashboard/record/CreateRecord.vue";
import EditRecord from "@/gui/views/dashboard/record/EditRecord.vue";
import DashboardGrid from "@/gui/views/dashboard/DashboardGrid.vue";
import Spreadsheet from "@/gui/views/dashboard/spreadsheet/Spreadsheet.vue";
import Statistics from "@/gui/views/dashboard/Statistics.vue";
import CategoryStatistics from "@/gui/views/dashboard/CategoryStatistics.vue";
import { getState } from "@/state/state";
import { blockOnRemoteChanges } from "@/sync";
import type { Transaction } from "@/types/data/Transaction";

const tabs = ["Records", "Actions"] as const;
const state = getState();
const leftWidth = ref(65);
const selectedTransaction = ref<Transaction | null>(null);
const selectionVersion = ref(0);
const actionsPanel = ref<HTMLElement | null>(null);
const selectedTab = ref<(typeof tabs)[number]>("Records");
const isActive = ref(false);

watch(selectedTransaction, x => {
  if (x !== null) {
    void blockOnRemoteChanges({ withCooldown: true });
  }
});

watch(() => state.sync.syncVersion, () => {
  const id = selectedTransaction.value?.id;
  if (id === undefined) {
    return;
  }
  selectedTransaction.value = Object.values(state.chunks)
    .flatMap(x => x.transactions)
    .find(x => x.id === id && !x.isDeleted) ?? null;
  if (selectedTransaction.value === null) {
    selectionVersion.value++;
  }
});

onActivated(() => {
  isActive.value = true;
  void blockOnRemoteChanges({ withCooldown: false });
});

onDeactivated(() => {
  isActive.value = false;
});

const startNewRecord = () => {
  selectedTransaction.value = null;
  selectionVersion.value++;
  void blockOnRemoteChanges({ withCooldown: true });
};

const showCreateRecord = () => {
  startNewRecord();
  if (actionsPanel.value?.offsetParent) {
    actionsPanel.value.querySelector<HTMLElement>("input, select, textarea")?.focus();
  } else {
    selectedTab.value = "Actions";
  }
};

const resize = (event: MouseEvent) => {
  const width = (event.clientX / window.innerWidth) * 100;
  leftWidth.value = Math.min(80, Math.max(30, width));
};

const stopResize = () => {
  window.removeEventListener("mousemove", resize);
  window.removeEventListener("mouseup", stopResize);
};

const startResize = () => {
  window.addEventListener("mousemove", resize);
  window.addEventListener("mouseup", stopResize);
};

onBeforeUnmount(() => {
  stopResize();
});
</script>