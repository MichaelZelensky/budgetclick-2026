import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import VirtualDatagrid from "@/gui/ui/virtual-datagrid/VirtualDatagrid.vue";
import { getVirtualWindow } from "@/gui/ui/virtual-datagrid/use-virtual-window";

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
