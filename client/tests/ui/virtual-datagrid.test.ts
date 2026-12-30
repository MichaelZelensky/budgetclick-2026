import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { nextTick, ref } from "vue";
import VirtualDatagrid from "@/gui/ui/virtual-datagrid/VirtualDatagrid.vue";
import { getVirtualWindow, useVirtualWindow } from "@/gui/composables/useVirtualWindow";

const createRows = (from: number, to: number) => Array.from({ length: to - from }, (_, index) => ({ id: `${from + index}` }));

const mountDatagrid = () => mount(VirtualDatagrid, {
  props: { rows: createRows(0, 1000), columns: [{ key: "id", label: "Id" }] },
});

describe("Virtual datagrid", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders the previous, visible and next pages only", () => {
    expect(getVirtualWindow(1000, 2900, 290, 29)).toMatchObject({ start: 90, end: 120, firstVisible: 100, lastVisible: 109 });
  });

  it("stays within the rows at both ends", () => {
    expect(getVirtualWindow(1000, 0, 290, 29)).toMatchObject({ start: 0, end: 20 });
    expect(getVirtualWindow(15, 9999, 290, 29)).toMatchObject({ start: 0, end: 15, firstVisible: 5 });
    expect(getVirtualWindow(0, 0, 290, 29)).toMatchObject({ start: 0, end: 0, bottomHeight: 0 });
  });

  it("updates the rendered rows on scroll", async () => {
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(290);
    const wrapper = mountDatagrid();
    await nextTick();

    expect(wrapper.findAll("tr[data-row]")).toHaveLength(20);

    wrapper.element.scrollTop = 2900;
    await wrapper.trigger("scroll");

    expect(wrapper.findAll("tr[data-row]")).toHaveLength(30);
    expect(wrapper.find("tr[data-row]").text()).toBe("90");
  });

  it("does nothing on scroll while the visible rows stay the same", async () => {
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(290);
    const wrapper = mountDatagrid();
    await nextTick();
    wrapper.element.scrollTop = 2900;
    await wrapper.trigger("scroll");
    const count = wrapper.emitted("visibleChange")!.length;

    wrapper.element.scrollTop = 2910;
    await wrapper.trigger("scroll");

    expect(wrapper.emitted("visibleChange")).toHaveLength(count);

    wrapper.element.scrollTop = 2929;
    await wrapper.trigger("scroll");

    expect(wrapper.emitted("visibleChange")).toHaveLength(count + 1);
  });

  it("returns the same window while the first visible row is unchanged", () => {
    const scrollTop = ref(2900);
    const virtualWindow = useVirtualWindow(ref(1000), scrollTop, ref(290), ref(29));
    const first = virtualWindow.value;
    scrollTop.value = 2910;

    expect(virtualWindow.value).toBe(first);

    scrollTop.value = 2929;

    expect(virtualWindow.value).not.toBe(first);
  });

  it("keeps the scroll position when rows are added above", async () => {
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(290);
    const wrapper = mountDatagrid();
    wrapper.element.scrollTop = 290;
    await wrapper.trigger("scroll");
    await wrapper.setProps({ rows: createRows(-5, 1000) });
    await nextTick();

    expect(wrapper.element.scrollTop).toBe(435);
  });

  it("shows loading rows", async () => {
    const wrapper = mountDatagrid();
    await wrapper.setProps({ loadingLater: true });

    expect(wrapper.text()).toContain("loading...");
  });
});