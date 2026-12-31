# BudgetClick 2026 - Client-Only Mode

A single-device mode without a bucket, chosen at the start of setup (`Settings.clientOnly`; absent means `false`).

## Design

Storage behavior differs only in the storage layer (`client/src/storage.ts`). Raw get, head, put, list and delete use the IndexedDB `objects` store instead of HTTP. Encryption, manifest, load, sync, migrations and import behave as with a bucket.

- Objects are stored encrypted, keyed by the bare object key (no shard prefix). `salt` is plaintext, as in a bucket.
- The 5 MB object limit still applies, so local data always fits a bucket.
- `clearData()` preserves `objects`: it is the storage, not a cache.
- The app is always treated as online.
- The startup usage ping is sent without a storage ID (`docs/usage-tracking.md`).
- Manual save mode is not offered (`docs/offline-mode.md`).
- `clientId` is generated automatically and `storage` is `"local"`.

## Security

Encryption does not protect data on the device: the working stores are decrypted and the derived key is persisted locally. It keeps one code path and allows objects to be copied to a bucket later.

## Durability

The browser holds the only copy. Setup requests persistent storage (`navigator.storage.persist()`), which the browser may refuse. Users should export regularly; there is no recovery if browser data is cleared.

## Not Included

Switching an existing installation between client-only and bucket mode.