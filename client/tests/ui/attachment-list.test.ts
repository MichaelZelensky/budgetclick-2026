import { beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { useRecordAttachmentList, type RecordAttachment } from "@/gui/composables/useRecordAttachmentList";
import { getAttachment } from "@/data-flow";
import { showNotification } from "@/state/notification";
import { getState } from "@/state/state";

vi.mock("vue-router", () => ({ useRouter: () => ({}) }));
vi.mock("@/data-flow", () => ({ getAttachment: vi.fn() }));
vi.mock("@/state/imageEditor", () => ({ startImageEditor: vi.fn() }));
vi.mock("@/state/notification", () => ({ NotificationVariant: {}, showNotification: vi.fn() }));
vi.mock("@/state/state", () => {
  const state = { isOnline: false };
  return { getState: () => state };
});

const createStored = (): RecordAttachment => ({
  id: "stored",
  name: "stored",
  type: "",
  url: "",
  deleted: false,
  size: 0,
});

describe("attachments offline", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // jsdom does not implement object URLs
    URL.createObjectURL = vi.fn(() => "blob:attachment");
    getState().isOnline = false;
    vi.mocked(getAttachment).mockRejectedValue(new Error("offline"));
  });

  it("notifies when an attachment cannot be loaded", async () => {
    const { getFile } = useRecordAttachmentList(ref([createStored()]), { onAdded: vi.fn() });

    await expect(getFile(createStored())).rejects.toThrow("offline");

    expect(showNotification).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Attachment cannot be loaded in offline" }),
    );
  });

  it("does not notify about other errors", async () => {
    getState().isOnline = true;
    const { getFile } = useRecordAttachmentList(ref([createStored()]), { onAdded: vi.fn() });

    await expect(getFile(createStored())).rejects.toThrow("offline");

    expect(showNotification).not.toHaveBeenCalled();
  });

  it("adds a new attachment when a stored one is not cached", async () => {
    const attachments = ref([createStored()]);
    const { attachmentEvents } = useRecordAttachmentList(attachments, { onAdded: vi.fn() });
    const file = new File(["text"], "note.txt", { type: "text/plain" });

    await attachmentEvents.select({ target: { files: [file], value: "" } } as unknown as Event);

    expect(attachments.value.map(x => x.name)).toEqual(["stored", "note.txt"]);
  });
});