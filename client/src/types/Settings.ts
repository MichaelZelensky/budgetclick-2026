export enum SettingsSaveMode {
  Instant = "instant",
  Manual = "manual",
}

/**
 * Settings.
 */
export type Settings = {
  /**
   * @minimum 1
   */
  schemaVersion: number;

  /**
   * Local storage directory or HTTPS S3 storage URL. "local" in client-only mode.
   * @pattern ^.+$
   */
  storage: string;

  /**
   * Single-device mode: encrypted storage objects are kept in IndexedDB instead of a bucket.
   * Absent means false.
   */
  clientOnly?: boolean;

  /**
   * Capture the device location when a transaction is created.
   * Absent means false.
   */
  captureGeoLocation?: true;

  /**
   * Manual accumulates changes until the user saves them.
   * Absent means instant.
   */
  saveMode?: SettingsSaveMode;

  /**
   * Persistent client identifier used for synchronization and conflict detection.
   * @pattern ^.+$
   */
  clientId: string;

  installationId?: string;

  /**
   * Version of the Terms of Use and Privacy Policy accepted by the user.
   * @pattern ^.+$
   */
  termsVersion: string;

  /**
   * Timestamp when the Terms of Use and Privacy Policy were accepted.
   * @pattern ^.+$
   */
  termsAcceptedAt: string;
};