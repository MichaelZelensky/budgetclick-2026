import { afterEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { defineComponent, h, ref } from "vue";
import { maxAttachmentSize, useRecordAttachments } from "@/gui/composables/useRecordAttachments";

vi.mock("vue-router", () => ({
  useRouter: vi.fn(),
}));

const selectFile = async (file: File) => {
  const attachments = ref<{ id: string; name: string; type: string; url: string }[]>([]);
  let result!: ReturnType<typeof useRecordAttachments>;
  mount(defineComponent({
    setup: () => {
      result = useRecordAttachments({
        attachments,
        createAttachment: x => ({ id: x.name, name: x.name, type: x.type, url: "" }),
        isDuplicate: () => false,
        onAttachmentAdded: vi.fn(),
        getFile: vi.fn(),
        replaceFile: vi.fn(),
      });
      return () => h("div");
    },
  }));
  await result.selectAttachments({ target: { files: [file], value: "" } } as unknown as Event);
  await flushPromises();
  return { attachments, result };
};

const createOversizedFile = (name: string, type: string) => {
  const file = new File(["image"], name, { type });
  Object.defineProperty(file, "size", { value: maxAttachmentSize + 1 });
  return file;
};

describe("selecting oversized attachments", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("compresses an oversized image and adds it", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue({ width: 4000, height: 3000, close: vi.fn() }));
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ fillRect: vi.fn(), drawImage: vi.fn() } as never);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(callback => callback(new Blob(["small"])));

    const { attachments, result } = await selectFile(createOversizedFile("photo.png", "image/png"));

    expect(attachments.value).toEqual([expect.objectContaining({ name: "photo.jpg", type: "image/jpeg" })]);
    expect(result.pendingOversizedImage.value).toBeUndefined();
  });

  it("does not compress an oversized GIF", async () => {
    const createImageBitmap = vi.fn();
    vi.stubGlobal("createImageBitmap", createImageBitmap);

    const { attachments, result } = await selectFile(createOversizedFile("animation.gif", "image/gif"));

    expect(createImageBitmap).not.toHaveBeenCalled();
    expect(attachments.value).toHaveLength(0);
    expect(result.pendingOversizedImage.value?.name).toBe("animation.gif");
  });
});