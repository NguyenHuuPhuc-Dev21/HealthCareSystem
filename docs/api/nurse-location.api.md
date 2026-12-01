# API — nurse-location (BE-1)

## GET /api/v1/bookings/:id/nurse-location

Auth: the booking's customer (PATIENT), its nurse (NURSE) or an ADMIN. Anyone else: `404 BOOKING_NOT_FOUND`.

```json
{
  "bookingId": "uuid",
  "bookingCode": "HC-…",
  "executionStatus": "IN_PROGRESS",
  "live": true,
  "nurse": { "lat": 10.78, "lng": 106.70, "updatedAt": "2026-12-01T16:40:12.000Z", "stale": false },
  "care": { "lat": 10.7769, "lng": 106.7009, "addressText": "1 Lê Lợi, Q1" },
  "staleAfterMinutes": 5
}
```

- `nurse` is `null` when the booking is not `CONFIRMED` / `IN_PROGRESS` (`live: false`), has no nurse, or the nurse's
  device has not reported a position yet.
- `stale: true` = last report older than `NURSE_LOCATION_STALE_MINUTES`.
- `care` is `null` when the patient profile has no pinned location.
- Poll every ~30 s while the booking is live (`Cache-Control: no-store`).
