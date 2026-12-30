import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getGeoLocation } from "@/utils/geo-location";
import { logger } from "@/logger";

vi.mock("@/logger", () => ({
  logger: { warn: vi.fn() },
}));

const getCurrentPosition = vi.fn();

describe("getGeoLocation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.stubGlobal("navigator", { geolocation: { getCurrentPosition } });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("returns latitude and longitude", async () => {
    getCurrentPosition.mockImplementation(success => success({ coords: { latitude: 43.238949, longitude: 76.889709 } }));

    await expect(getGeoLocation()).resolves.toEqual({ lat: 43.238949, lng: 76.889709 });
  });

  it("returns undefined and logs when the position request fails", async () => {
    const error = { code: 1, message: "Denied" };
    getCurrentPosition.mockImplementation((_success, failure) => failure(error));

    await expect(getGeoLocation()).resolves.toBeUndefined();
    expect(logger.warn).toHaveBeenCalledWith("Location capture failed", error);
  });

  it("returns undefined when geolocation is not supported", async () => {
    vi.stubGlobal("navigator", {});

    await expect(getGeoLocation()).resolves.toBeUndefined();
  });

  it("returns undefined when the request is never answered", async () => {
    const result = getGeoLocation();

    await vi.advanceTimersByTimeAsync(10000);

    await expect(result).resolves.toBeUndefined();
  });
});
