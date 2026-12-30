import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  closeNotification,
  getNotifications,
  NotificationVariant,
  showNotification,
} from "@/state/notification";

describe("notification", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    getNotifications().forEach(x => closeNotification(x.id));
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it("returns the current notifications", () => {
    expect(getNotifications()).toStrictEqual([]);
  });

  it("adds a notification and returns its ID", () => {
    const id = showNotification({
      message: "Test notification",
      isBlocking: false,
      actions: [],
    });

    expect(getNotifications()).toHaveLength(1);
    expect(getNotifications()[0]).toStrictEqual({
      id,
      message: "Test notification",
      isBlocking: false,
      actions: [],
    });
  });

  it("supports all notification variants", () => {
    const variants = Object.values(NotificationVariant);

    variants.forEach(variant => {
      showNotification({
        message: "Test notification",
        isBlocking: false,
        variant,
        actions: [],
      });
    });

    expect(getNotifications().map(x => x.variant)).toStrictEqual(variants);
  });

  it("closes a notification by ID", () => {
    const id = showNotification({
      message: "Test notification",
      isBlocking: false,
      actions: [],
    });

    closeNotification(id);

    expect(getNotifications()).toStrictEqual([]);
  });

  it("does nothing when closing an unknown notification", () => {
    expect(() => closeNotification(999)).not.toThrow();
    expect(getNotifications()).toStrictEqual([]);
  });

  it("automatically closes non-blocking notifications after five seconds", () => {
    showNotification({
      message: "Test notification",
      isBlocking: false,
      actions: [],
    });

    vi.advanceTimersByTime(4999);
    expect(getNotifications()).toHaveLength(1);

    vi.advanceTimersByTime(1);
    expect(getNotifications()).toHaveLength(0);
  });

  it("does not automatically close blocking notifications", () => {
    showNotification({
      message: "Test notification",
      isBlocking: true,
      actions: [],
    });

    vi.advanceTimersByTime(5000);

    expect(getNotifications()).toHaveLength(1);
  });

  it("clears the auto-dismiss timer when a notification is closed", () => {
    const id = showNotification({
      message: "Test notification",
      isBlocking: false,
      actions: [],
    });

    closeNotification(id);
    vi.advanceTimersByTime(5000);

    expect(getNotifications()).toStrictEqual([]);
  });
});