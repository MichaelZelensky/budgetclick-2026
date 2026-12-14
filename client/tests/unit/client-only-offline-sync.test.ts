import { beforeEach, describe, expect, it, vi } from "vitest";
import { getState, initializeState } from "@/state/state";
import { initializeOfflineSync } from "@/offline-sync";

vi.mock("@/storage", () => ({ putFile: vi.fn(), headRawFile: vi.fn() }));
vi.mock("@/manifest", () => ({ manifestKey: "manifest" }));
vi.mock("@/repository/offline-sync", () => ({}));
vi.mock("@/repository/transaction", () => ({}));
vi.mock("@/repository/attachment", () => ({}));
vi.mock("@/repository/statistics", () => ({}));
vi.mock("@/repository/balance", () => ({}));
vi.mock("@/repository/account", () => ({}));
vi.mock("@/repository/category", () => ({}));
vi.mock("@/repository/contractor", () => ({}));
vi.mock("@/repository/rates", () => ({}));
vi.mock("@/repository/recurrence", () => ({}));

describe("client-only offline sync", () => {
  beforeEach(() => {
    initializeState();
    getState().settings = { clientOnly: true } as never;
    Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
  });

  it("is online without a network", () => {
    initializeOfflineSync();

    expect(getState().isOnline).toBe(true);
  });

  it("stays online on the offline event", () => {
    initializeOfflineSync();

    window.dispatchEvent(new Event("offline"));

    expect(getState().isOnline).toBe(true);
  });
});
