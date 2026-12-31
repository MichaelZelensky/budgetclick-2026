import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import CooldownBar from "@/gui/ui/CooldownBar.vue";
import Notifications from "@/gui/ui/Notifications.vue";
import { closeNotification, getNotifications, showNotification } from "@/state/notification";

const mountNotifications = () => mount(Notifications, { global: { stubs: { Modal: true } } });

describe("notifications", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    [...getNotifications()].forEach(x => closeNotification(x.id));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("closes a notification after a delay", () => {
    showNotification({ message: "Temporary", isBlocking: false, actions: [] });

    vi.advanceTimersByTime(5000);
    expect(getNotifications()).toHaveLength(0);
  });

  it("keeps a permanent notification", () => {
    showNotification({ message: "Permanent", isBlocking: false, isPermanent: true, actions: [] });

    vi.advanceTimersByTime(60_000);
    expect(getNotifications()).toHaveLength(1);
  });

  it("shows the cooldown bar with its label", () => {
    const duration = 300_000;
    showNotification({ message: "Changes", isBlocking: false, isPermanent: true, cooldown: { duration, endsAt: Date.now() + duration, label: () => "Will save in 5 mins" }, actions: [] });
    const wrapper = mountNotifications();

    expect(wrapper.findComponent(CooldownBar).exists()).toBe(true);
    expect(wrapper.text()).toContain("Will save in 5 mins");
  });

  it("runs the action and closes the notification", async () => {
    const handler = vi.fn();
    showNotification({ message: "Changes", isBlocking: false, isPermanent: true, actions: [{ label: "Save now", handler }] });
    const wrapper = mountNotifications();

    await wrapper.find("button").trigger("click");
    expect(handler).toHaveBeenCalledOnce();
    expect(getNotifications()).toHaveLength(0);
  });
});
