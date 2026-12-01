# API — nurse-location (BE-1)

## GET /api/v1/bookings/:id/nurse-location

Auth: the booking's customer (PATIENT), its nurse (NURSE) or an ADMIN. Anyone else: `404 BOOKING_NOT_FOUND`.

```json
{
  "bookingId": "uuid",
  "bookingCode": "HC-…",
  "executionStatus": "CONFIRMED",
  "live": true,
  "travelStartedAt": "2026-12-01T16:35:00.000Z",
  "onTheWay": true,
  "nurse": { "lat": 16.0603, "lng": 108.2146, "updatedAt": "2026-12-01T16:40:12.000Z", "stale": false },
  "care": { "lat": 16.0598, "lng": 108.214, "addressText": "112 Nguyễn Văn Linh, Phường Hải Châu, TP. Đà Nẵng" },
  "staleAfterMinutes": 5
}
```

- The nurse's position is shared (`live: true`) when the booking is `IN_PROGRESS`, or `CONFIRMED` **after** the nurse
  pressed "Bắt đầu di chuyển" (`travelStartedAt` set). Otherwise `nurse` is `null`.
- `onTheWay: true` = `CONFIRMED` and travelling → the apps draw the route (OSRM) from the nurse to `care`.
- `nurse` is also `null` when no nurse is assigned or her device has not reported a position yet.
- `stale: true` = last report older than `NURSE_LOCATION_STALE_MINUTES`.
- `care` is `null` when the patient profile has no pinned location.
- Poll every ~30 s while the booking is `CONFIRMED` / `IN_PROGRESS` (`Cache-Control: no-store`).

## POST /api/v1/bookings/:id/start-travel

Auth: NURSE — the nurse assigned to the booking (another nurse's booking: `404 BOOKING_NOT_FOUND`). No body.

- Allowed only while the booking is `CONFIRMED` (not checked in yet); otherwise `409 TRAVEL_NOT_ALLOWED`.
- Sets `bookings.travel_started_at` once (migration 0037). Pressing again keeps the first time (idempotent).
- The first press sends the customer a `NURSE_ON_THE_WAY` notification (opens the booking in patient-web).
- Response: the same body as `GET /bookings/:id/nurse-location`.
