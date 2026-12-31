<template>
  <div>
    <Modal
      v-for="x in blockingNotifications"
      :key="x.id"
      :title="x.title"
      :primary-button-label="x.actions[0]?.label"
      :secondary-button-label="x.actions[1]?.label"
      @ok="runAction(x, 0)"
      @cancel="runAction(x, 1)"
    >
      <div
        class="tw-border-l-4 tw-py-1 tw-pl-3"
        :class="accentClasses[x.variant ?? NotificationVariant.Info]"
      >
        {{ x.message }}
      </div>
    </Modal>

    <div
      class="tw-pointer-events-none tw-fixed tw-bottom-4 tw-right-4 tw-z-50 tw-flex tw-max-w-sm tw-flex-col tw-gap-2"
    >
      <div
        v-for="x in toasts"
        :key="x.id"
        class="tw-pointer-events-auto tw-flex tw-items-center tw-gap-3 tw-rounded tw-border-l-4 tw-px-3 tw-py-1.5 tw-text-sm tw-shadow-lg"
        :class="toastClasses[x.variant ?? NotificationVariant.Info]"
      >
        <CloudSlashFill
          v-if="x.variant === NotificationVariant.Offline"
          class="tw-h-6 tw-w-6 tw-shrink-0 tw-animate-pulse tw-text-amber-400"
          aria-hidden="true"
        />
        <span class="tw-min-w-0 tw-flex-1">
          <span v-if="x.title" class="tw-mr-1 tw-font-semibold"
            >{{ x.title }}</span
          >
          {{ x.message }}
          <CooldownBar
            v-if="x.cooldown"
            class="tw-mt-1"
            :duration="x.cooldown.duration"
            :ends-at="x.cooldown.endsAt"
            :label="x.cooldown.label"
          />
        </span>

        <button
          v-for="(action, index) in x.actions"
          :key="index"
          type="button"
          class="!tw-px-2 !tw-py-0.5 !tw-text-xs"
          @click="runAction(x, index)"
        >
          {{ action.label }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import Modal from "@/gui/ui/Modal.vue";
import CooldownBar from "@/gui/ui/CooldownBar.vue";
import CloudSlashFill from "@/gui/ui/icons/CloudSlashFill.vue";
import { closeNotification, getNotifications, NotificationVariant } from "@/state/notification";
import type { AppNotification } from "@/state/notification";

const accentClasses = {
  [NotificationVariant.Info]: "tw-border-sky-500",
  [NotificationVariant.Warning]: "tw-border-amber-500",
  [NotificationVariant.Error]: "tw-border-red-500",
  [NotificationVariant.Success]: "tw-border-emerald-500",
  [NotificationVariant.Offline]: "tw-border-slate-400",
};

const toastClasses = {
  [NotificationVariant.Info]: "tw-border-sky-500 tw-bg-sky-950 tw-text-sky-100",
  [NotificationVariant.Warning]: "tw-border-amber-500 tw-bg-amber-950 tw-text-amber-100",
  [NotificationVariant.Error]: "tw-border-red-500 tw-bg-red-950 tw-text-red-100",
  [NotificationVariant.Success]: "tw-border-emerald-500 tw-bg-emerald-950 tw-text-emerald-100",
  [NotificationVariant.Offline]: "tw-border-slate-400 tw-bg-slate-800 tw-text-slate-100 tw-ring-1 tw-ring-slate-600",
};

const notifications = getNotifications();

const blockingNotifications = computed(() =>
  notifications.filter((x) => x.isBlocking).slice(0, 1)
);

const toasts = computed(() => notifications.filter((x) => !x.isBlocking));

const runAction = (notification: AppNotification, index: number) => {
  closeNotification(notification.id);
  notification.actions[index]?.handler?.();
};
</script>