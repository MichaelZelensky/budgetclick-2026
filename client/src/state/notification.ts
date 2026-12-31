import { reactive } from "vue";

export enum NotificationVariant {
  Info = "info",
  Warning = "warning",
  Error = "error",
  Success = "success",
  Offline = "offline",
}

export type NotificationAction = {
  label: string;
  handler?: () => void;
};

export type NotificationCooldown = {
  duration: number;
  endsAt: number;
  label: (remainingMs: number) => string;
};

export type AppNotification = {
  id: number;
  title?: string;
  message: string;
  isBlocking: boolean;
  isPermanent?: boolean;
  cooldown?: NotificationCooldown;
  variant?: NotificationVariant;
  actions: NotificationAction[];
};

const notifications = reactive<AppNotification[]>([]);
const timers = new Map<number, ReturnType<typeof setTimeout>>();
let nextId = 1;

export const getNotifications = (): AppNotification[] => {
  return notifications;
};

export const showNotification = (notification: Omit<AppNotification, "id">): number => {
  const id = nextId++;
  notifications.push({ ...notification, id });

  if (!notification.isBlocking && !notification.isPermanent) {
    timers.set(id, setTimeout(() => closeNotification(id), 5000));
  }

  return id;
};

export const closeNotification = (id: number): void => {
  const timer = timers.get(id);
  if (timer) {
    clearTimeout(timer);
    timers.delete(id);
  }

  const index = notifications.findIndex(x => x.id === id);
  if (index !== -1) {
    notifications.splice(index, 1);
  }
};