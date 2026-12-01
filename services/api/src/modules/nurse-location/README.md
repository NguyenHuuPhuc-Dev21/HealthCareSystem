# Module `nurse-location` (BE-1 / Dev A)

Where is the nurse of this booking? Powers the live map on patient-web (shift tracking), nurse-web and admin-web.

| File | Role |
|---|---|
| `nurse-location.policy.ts` | Pure: who may see (customer / nurse of the booking, Admin), when (CONFIRMED, IN_PROGRESS), stale rule |
| `nurse-location.repo.ts` | One read: booking + patient pin + nurse's last reported position |
| `nurse-location.service.ts` | `GET /bookings/:id/nurse-location` |

## Rules

- The nurse's device reports its position with `PUT /nurse/location` (matching-radar, BE-2). nurse-web does it every
  ~30 s while open (`apps/nurse-web/src/lib/location.ts`).
- Migration `0036`: `nurse_profiles.location_updated_at`, stamped by a trigger on every report — BE-2's code unchanged.
- The position is shown **only while the booking is CONFIRMED or IN_PROGRESS** (data minimisation, Nghị định 13);
  otherwise `nurse: null`, `live: false`.
- Older than `NURSE_LOCATION_STALE_MINUTES` (5) → returned with `stale: true` (the map says "cập nhật x phút trước").
- Anyone who is not the customer, the nurse or an Admin → `404 BOOKING_NOT_FOUND` (no existence leak).

API: [`docs/api/nurse-location.api.md`](../../../../../docs/api/nurse-location.api.md).
