<template>
  <main class="tw-flex tw-h-full tw-min-h-0 tw-flex-col">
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
        </DashboardGrid>
      </div>
    </div>

    <div class="tw-flex tw-h-full tw-min-h-0 tw-flex-1 tw-overflow-hidden md:tw-hidden">
      <LiteTabs :key="tabsVersion" :default-selected="tabsVersion > 0 ? 'Actions' : 'Records'">
        <Tab label="Records" padding="none">
          <Spreadsheet
            :clear-selection="selectionVersion"
            @selection-change="selectedTransaction = $event"
            @create="showCreateRecord"
          />
        </Tab>

        <Tab label="Actions">
          <DashboardGrid auto-rows="auto">
            <EditRecord
              v-if="selectedTransaction"
              :transaction="selectedTransaction"
              @new="startNewRecord"
            />
            <CreateRecord v-else />

            <Statistics />
          </DashboardGrid>
        </Tab>
      </LiteTabs>
    </div>
  </main>
</template>

<script setup lang="ts">
import { onActivated, onBeforeUnmount, ref, watch } from "vue";

import CreateRecord from "@/gui/views/dashboard/record/CreateRecord.vue";
import EditRecord from "@/gui/views/dashboard/record/EditRecord.vue";
import DashboardGrid from "@/gui/views/dashboard/DashboardGrid.vue";
import Spreadsheet from "@/gui/views/dashboard/spreadsheet/Spreadsheet.vue";
import Statistics from "@/gui/views/dashboard/Statistics.vue";
import LiteTabs from "@/gui/ui/tabs/LiteTabs.vue";
import Tab from "@/gui/ui/tabs/Tab.vue";
import { getState } from "@/state/state";
import { blockOnRemoteChanges } from "@/sync";
import type { Transaction } from "@/types/data/Transaction";

const state = getState();
const leftWidth = ref(65);
const selectedTransaction = ref<Transaction | null>(null);
const selectionVersion = ref(0);
const actionsPanel = ref<HTMLElement | null>(null);
const tabsVersion = ref(0);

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
  void blockOnRemoteChanges({ withCooldown: false });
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
    tabsVersion.value++;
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