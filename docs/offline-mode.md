# BudgetClick 2026 — Offline Mode

**Purpose:** App stays usable offline. Changes persist locally (IndexedDB) and sync to file storage (S3) on reconnect. No conflict resolution in MVP. (See `docs/sync.md`/`docs/storage.md` for `Manifest` shape and pull-based sync basics.)

**Architecture:** State (memory) → IndexedDB (local copy, exact mirror of remote objects) → OfflineSync (sync metadata, tracked separately) → File Storage.

## Save Mode
`Settings.saveMode` (`SettingsSaveMode`) is `instant` or `manual`; absent means `instant`. It is per installation and not offered in client-only mode.

- **Instant:** every change is uploaded immediately, as described below.
- **Manual:** changes accumulate as in offline mode, with the same `OfflineSync` flags. Reconnecting and startup do not upload them.

Manual mode rules:
- A permanent notification shows the time left until the automatic save, with **Save now**.
- After 5 minutes a dialog (`UnsavedChangesOverlay.vue`) offers **Save** or **Later**, and saves automatically after 15 seconds. **Later** restarts the cycle.
- While offline there is no countdown, dialog or save attempt. A notification shows "Unsaved changes. Will be saved when back online".
- Back online, a "Back online" notification appears and the cycle starts again.
- Saving runs the normal sync order with a blocking loader, then shows "Data is saved to storage". If anything stays pending, an error is shown.
- At startup the pending manifest takes precedence over the remote one.
- Remote change checks are skipped while a manifest is pending.
- Removed attachments are not deleted from storage, as when offline.
- Switching back to `instant` saves pending changes.

## MVP Trade-offs
- **No pull-before-push:** Push only updates the touched object's manifest entry; all others carry through from this device's *last-known local* manifest, not current remote state. If another device updated an untouched object while this device was offline, that update gets silently reverted. Fix (pull → rebase → push) is top post-MVP priority.
- **No migration interaction:** Reconnecting clients don't check/run pending migrations before pushing. Deferred; will need integration with `migrations.md`'s exclusive lock.
- **No dependency blocking:** A failed upload is logged and its flag stays set, but later objects are still attempted. A chunk can therefore upload even if an attachment it references failed.

## OfflineSync Structure
```ts
interface OfflineSync {
  manifest: Manifest | null;  // full manifest, or null if synced
  objects: {
    chunks: Record<string, boolean>;  // by month
    attachments: Record<string, boolean>;  // by attachment ID
    statistics: boolean;
    balances: boolean;
    accounts: boolean;
    categories: boolean;
    contractors: boolean;
    rates: boolean;
    recurrences: boolean;
    // future types: boolean, or Record<string,boolean> if sharded
  };
}
```
- `manifest` holds the latest **full** manifest needing sync (overwritten on each change, not appended); `null` once synced.
- `objects[type][shard?] = true` marks an object as needing upload.

## Sync Order (fixed, must be explicit in code — not object property order)
1. Reference data: `accounts`, `categories`, `contractors`, `rates`, `recurrences`
2. Attachments
3. Transaction `chunks[month]`
4. Derived: `statistics`, `balances`

Rationale: dependencies flow downward; attachments must be uploaded before transaction chunks that reference them.

## Flows
**Normal/offline save:** `User change → IndexedDB → State → OfflineSync (marked pending before the upload attempt)`. No op-log — later local changes just overwrite; `OfflineSync` only flags "needs sync."

**Connectivity:**
- `navigator.onLine === false` → offline immediately.
- `navigator.onLine === true` does NOT guarantee reachability — storage requests are authoritative.
- Failed storage request → preserve change, mark pending, treat as out-of-sync, retry later. Don't treat app errors (auth/validation) as connectivity failures.
- `online` event triggers sync attempt; also triggerable on startup/other lifecycle events. In manual save mode only the user or the countdown starts it.

**Synchronization (per pending object, in order):**
```
upload object → success?
  → update this object's manifest entry (others unchanged) → push full manifest → success?
      → yes: clear OfflineSync.objects[type] flag
      → no: leave flag true (retry object+manifest together next time)
```

The pending manifest is kept while any manifest-backed object is pending. In instant mode, the next successful upload retries them. An object left pending without a manifest is uploaded only if its version matches the manifest entry.

Attachments are not represented in the manifest, so attachment synchronization is simply `upload attachment → success → clear OfflineSync.objects.attachments[id]`. The manifest is pushed after each manifest-backed object.

## Unloaded Chunks
A transaction write may only change a loaded chunk. A month is unloaded when the manifest has stored data for it (version above `0`) and the chunk is not in state. Until merge is implemented, creating a transaction in an unloaded month, or moving one to it, is blocked with a warning before anything is saved or deleted. The client does not load the chunk itself. Recurrences don't apply this rule.

## Moving a Transaction
A move to another month creates the new transaction first and deletes the original only if that succeeds. A failure in between can leave a duplicate, but not lose the record.

## Crash/Reload Safety
`OfflineSync` must be persisted *before* attempting remote sync, so any interruption (reload/crash/close) leaves pending state recoverable. DB persists: local data, full manifest, and sync state.

## Empty/Synced State
```json
{"manifest": null, "objects": {"chunks": {}, "attachments": {}, "statistics": false, "balances": false, "accounts": false, "categories": false, "contractors": false, "rates": false, "recurrences": false}}
```

A missing `OfflineSync` record, as after a reset sync clears local data, is read as this state. Pending changes are discarded by the reset.

## Failure/Recovery
Persisted `OfflineSync` means any interruption is resumable: local data stays available, pending state persists, next sync attempt resumes. Object-upload-success-but-manifest-failure leaves the object flagged pending (safe to re-upload). App stays locally usable throughout.