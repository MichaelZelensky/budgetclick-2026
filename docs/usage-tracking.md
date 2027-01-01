# BudgetClick 2026 - Usage Tracking

## Purpose

Count installations, how often they are used, and how many installations share one storage. There is no backend: the app requests an empty static object and the request is recorded in access logs.

## Request

`GET /ping.txt` on the app origin (`client/src/ping.ts`).

| Parameter | Value | Sent |
| --------- | ----- | ---- |
| `i` | `installationId` | Always |
| `s` | storage ID | Bucket mode, when the salt is stored locally |

## Identifiers

- **`installationId`:** 8 random characters, stored in `Settings` and created on the first ping. It is unrelated to `clientId`.
- **Storage ID:** the first 16 hex characters of `SHA-256("tracking:" + salt)`. Installations of one storage share it. It is not derived from the storage path.

## Behavior

- Sent once per application startup, in production builds only.
- Sent only when `clientId` and `storage` are configured, so a new installation is first counted on its next startup.
- Never delays startup. Errors are ignored and nothing is queued or retried.

## Logging

CloudFront standard logging (v2) delivers to CloudWatch Logs. Required fields: `date`, `time`, `c-ip`, `cs-uri-stem`, `cs-uri-query`.

## Privacy

The client IP is logged and used for geolocation. No financial data, storage path or key is sent. The Privacy Policy must describe the ping.

## Limitations

Counts are approximate: clearing browser data creates a new installation, separate browser contexts count separately, and requests can be forged.