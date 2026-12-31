import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import CooldownBar from "@/gui/ui/CooldownBar.vue";

const formatLabel = (remainingMs: number) => `${Math.ceil(remainingMs / 1000)}s`;

describe("cooldown bar", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("emits complete once after the duration", () => {
    const wrapper = mount(CooldownBar, { props: { duration: 15_000 } });

    vi.advanceTimersByTime(14_999);
    expect(wrapper.emitted("complete")).toBeUndefined();
    vi.advanceTimersByTime(1);
    expect(wrapper.emitted("complete")).toHaveLength(1);
  });

  it("updates the label every second", async () => {
    const wrapper = mount(CooldownBar, { props: { duration: 15_000, label: formatLabel } });

    expect(wrapper.text()).toBe("15s");
    await vi.advanceTimersByTimeAsync(5000);
    expect(wrapper.text()).toBe("10s");
  });

  it("continues from the end time", () => {
    const wrapper = mount(CooldownBar, { props: { duration: 15_000, endsAt: Date.now() + 5000 } });

    expect(wrapper.html()).toContain("animation-delay: -10000ms");
    vi.advanceTimersByTime(5000);
    expect(wrapper.emitted("complete")).toHaveLength(1);
  });

  it("applies size and colors", () => {
    const wrapper = mount(CooldownBar, { props: { duration: 1000, size: 8, barClass: "bar-color", trackClass: "track-color" } });

    expect(wrapper.find(".track-color").attributes("style")).toContain("height: 8px");
    expect(wrapper.find(".bar-color").exists()).toBe(true);
  });

  it("does not emit complete after unmount", () => {
    const wrapper = mount(CooldownBar, { props: { duration: 1000 } });

    wrapper.unmount();
    vi.advanceTimersByTime(1000);
    expect(wrapper.emitted("complete")).toBeUndefined();
  });
});
