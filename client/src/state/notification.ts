import { reactive } from "vue";

export type NotificationAction = {
  label: string;
  handler?: () => void;
};

export type AppNotification = {
  id: number;
  title?: string;
  message: string;
  isBlocking: boolean;
  variant?: "info" | "warning";
  actions: NotificationAction[];
};

const notifications = reactive<AppNotification[]>([]);
let nextId = 1;

export const getNotifications = (): AppNotification[] => {
  return notifications;
};

export const showNotification = (notification: Omit<AppNotification, "id">): number => {
  const id = nextId++;
  notifications.push({ ...notification, id });
  return id;
};

export const closeNotification = (id: number): void => {
  const index = notifications.findIndex(x => x.id === id);
  if (index !== -1) {
    notifications.splice(index, 1);
  }
};