import { onBeforeUnmount, ref } from "vue";

const blinkStepMs = 75;
const blinkSteps = 10;

export const useRowJump = (getRows: () => { id: string }[], scrollToRow: (id: string) => void) => {
  const blinkId = ref<string | null>(null);
  let blinkTimerId: number | undefined;
  let visibleRowCount = 0;
  let pendingId: string | undefined;

  const findRowIndex = (id: string) => getRows().findIndex(x => x.id === id);

  const stopBlink = () => {
    window.clearInterval(blinkTimerId);
    blinkId.value = null;
  };

  const blinkRow = (id: string) => {
    let step = 0;
    stopBlink();
    blinkTimerId = window.setInterval(() => {
      step += 1;
      blinkId.value = step % 2 ? id : "";
      if (step === blinkSteps) {
        stopBlink();
      }
    }, blinkStepMs);
  };

  const scrollWithOffset = (id: string) => {
    const index = findRowIndex(id);
    if (index !== -1) {
      scrollToRow(getRows()[Math.max(0, index - Math.floor(visibleRowCount / 3))].id);
    }
  };

  const setVisibleRange = (firstId: string, lastId: string) => {
    visibleRowCount = findRowIndex(lastId) - findRowIndex(firstId) + 1;
    if (pendingId) {
      const id = pendingId;
      pendingId = undefined;
      scrollWithOffset(id);
    }
  };

  const jumpToRow = (id: string) => {
    pendingId = visibleRowCount ? undefined : id;
    scrollWithOffset(id);
    blinkRow(id);
  };

  onBeforeUnmount(stopBlink);

  return { blinkId, stopBlink, setVisibleRange, jumpToRow };
};