import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { nextTick } from "vue";
import ReleaseNotesOverlay from "@/gui/ui/overlays/ReleaseNotesOverlay.vue";
import { acceptReleaseNotes, postponeReleaseNotes } from "@/state/release-notes";
import type { ReleaseNote } from "@/types/ReleaseNote";

const { state } = vi.hoisted(() => ({
  state: {} as { notes: { value: ReleaseNote[] }; terms: { value: boolean } },
}));

vi.mock("@/state/release-notes", async () => {
  const { ref } = await import("vue");
  state.notes = ref([]);
  state.terms = ref(false);
  return {
    getOpenedReleaseNotes: () => state.notes,
    hasTermsToAccept: () => state.terms.value,
    acceptReleaseNotes: vi.fn(),
    postponeReleaseNotes: vi.fn(),
  };
});

vi.mock("@/utils/link", () => ({
  siteLink: (path: string) => `https://example.test${path}`,
}));

enableAutoUnmount(afterEach);

const mountOverlay = () => mount(ReleaseNotesOverlay, {
  global: {
    stubs: {
      Modal: {
        props: ["title", "primaryButtonLabel", "secondaryButtonLabel"],
        emits: ["ok", "cancel", "close"],
        template: `
          <div data-test="modal">
            <slot />
            <button data-test="modal-yes" @click="$emit('ok')">{{ primaryButtonLabel }}</button>
            <button data-test="modal-no" @click="$emit('cancel')">{{ secondaryButtonLabel }}</button>
            <button data-test="modal-close" @click="$emit('close')" />
          </div>
        `,
      },
    },
  },
});

const notes: ReleaseNote[] = [
  { version: 2, date: "2027-01-02", title: "Second", items: ["Second item"] },
  { version: 1, date: "2027-01-01", title: "First", items: ["First item"] },
];

describe("release notes overlay", () => {
  beforeEach(() => {
    state.notes.value = notes;
    state.terms.value = false;
    vi.clearAllMocks();
  });

  it("is hidden until notes are opened", async () => {
    state.notes.value = [];
    const wrapper = mountOverlay();
    expect(wrapper.find("[data-test='modal']").exists()).toBe(false);

    state.notes.value = notes;
    await nextTick();

    expect(wrapper.find("[data-test='modal']").exists()).toBe(true);
  });

  it("stacks the notes in the given order", () => {
    const wrapper = mountOverlay();

    expect(wrapper.findAll("section")).toHaveLength(2);
    expect(wrapper.findAll("li").map(x => x.text())).toEqual(["Second item", "First item"]);
  });

  it("offers to mark notes as read without terms links", () => {
    const wrapper = mountOverlay();

    expect(wrapper.get("[data-test='modal-yes']").text()).toBe("Mark as read");
    expect(wrapper.findAll("a")).toHaveLength(0);
  });

  it("asks to accept and links the terms", () => {
    state.terms.value = true;

    const wrapper = mountOverlay();

    expect(wrapper.get("[data-test='modal-yes']").text()).toBe("Accept");
    expect(wrapper.findAll("a").map(x => x.attributes("href"))).toEqual(["https://example.test/terms", "https://example.test/privacy"]);
  });

  it("accepts on the primary button", async () => {
    const wrapper = mountOverlay();

    await wrapper.get("[data-test='modal-yes']").trigger("click");

    expect(acceptReleaseNotes).toHaveBeenCalledOnce();
    expect(postponeReleaseNotes).not.toHaveBeenCalled();
  });

  it.each(["modal-no", "modal-close"])("postpones on %s", async button => {
    const wrapper = mountOverlay();

    await wrapper.get(`[data-test='${button}']`).trigger("click");

    expect(postponeReleaseNotes).toHaveBeenCalledOnce();
    expect(acceptReleaseNotes).not.toHaveBeenCalled();
  });
});