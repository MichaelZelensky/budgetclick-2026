import { logger } from "@/logger";
import type { GeoLocation } from "@/types/data/Transaction";

const geoLocationTimeoutMs = 10000;

export const getGeoLocation = () =>
  new Promise<GeoLocation | undefined>(resolve => {
    if (!navigator.geolocation) {
      resolve(undefined);
      return;
    }
    const timeoutId = window.setTimeout(() => resolve(undefined), geoLocationTimeoutMs);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        window.clearTimeout(timeoutId);
        resolve({ lat: coords.latitude, lng: coords.longitude });
      },
      error => {
        window.clearTimeout(timeoutId);
        logger.warn("Location capture failed", error);
        resolve(undefined);
      },
      { timeout: geoLocationTimeoutMs },
    );
  });
