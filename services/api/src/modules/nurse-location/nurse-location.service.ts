/**
 * nurse-location — where is my nurse? (BE-1 / Dev A)
 * Traceability: FR-SHIFT-01 (on the way, check-in) · FR-SHIFT-05 (SOS) · Nghị định 13 (data minimisation)
 *
 *  GET /bookings/:id/nurse-location — the booking's customer, its nurse or an Admin.
 *   - The nurse's position is shared ONLY while the booking is CONFIRMED or IN_PROGRESS.
 *   - It is the last position her device reported (PUT /nurse/location, matching-radar — BE-2);
 *     location_updated_at is stamped by a trigger (migration 0036). Older than NURSE_LOCATION_STALE_MINUTES
 *     → still returned, with stale: true, so the map can say "cập nhật x phút trước".
 *   - The care location comes from the patient profile's pin.
 */
import { type SystemConfigKey, UserRole } from '@healthcare-system/shared';
import { getConfigNumber } from '../../core/config';
import { getPool, type Queryable } from '../../core/database';
import { notFound } from '../../core/errors';
import { LIVE_STATUSES, canView, isStale, toLatLng } from './nurse-location.policy';
import * as repo from './nurse-location.repo';
import type { NurseLocationDto } from './nurse-location.types';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface NurseLocationDeps {
  read: Queryable;
  getNumber: (key: SystemConfigKey) => Promise<number>;
  now?: () => number;
}

export class NurseLocationService {
  constructor(private readonly deps: NurseLocationDeps) {}

  async forBooking(viewer: { id: string; role: UserRole }, bookingId: string): Promise<NurseLocationDto> {
    const notFoundBooking = () => notFound('BOOKING_NOT_FOUND', 'Booking not found');
    if (!UUID_RE.test(bookingId)) throw notFoundBooking();
    const row = await repo.findBookingLocation(this.deps.read, bookingId);
    if (!row || !canView(row, viewer)) throw notFoundBooking();

    const staleAfterMinutes = await this.deps.getNumber('NURSE_LOCATION_STALE_MINUTES');
    const live = LIVE_STATUSES.has(row.execution_status) && row.nurse_id !== null;
    const point = live ? toLatLng(row.nurse_lat, row.nurse_lng) : null;
    const updated = row.location_updated_at ? new Date(row.location_updated_at) : null;
    const care = toLatLng(row.care_lat, row.care_lng);

    return {
      bookingId: row.booking_id,
      bookingCode: row.booking_code,
      executionStatus: row.execution_status,
      live,
      nurse:
        point && updated
          ? {
              ...point,
              updatedAt: updated.toISOString(),
              stale: isStale(updated.getTime(), (this.deps.now ?? Date.now)(), staleAfterMinutes),
            }
          : null,
      care: care ? { ...care, addressText: row.address_text } : null,
      staleAfterMinutes,
    };
  }
}

let singleton: NurseLocationService | null = null;

export function getNurseLocationService(): NurseLocationService {
  if (!singleton) singleton = new NurseLocationService({ read: getPool(), getNumber: getConfigNumber });
  return singleton;
}
