/**
 * nurse-location — where is my nurse? (BE-1 / Dev A)
 * Traceability: FR-SHIFT-01 (on the way, check-in) · FR-SHIFT-05 (SOS) · Nghị định 13 (data minimisation)
 *
 *  GET  /bookings/:id/nurse-location — the booking's customer, its nurse or an Admin.
 *   - The nurse's position is shared while the booking is IN_PROGRESS, or CONFIRMED after she pressed
 *     "Bắt đầu di chuyển" (travel_started_at, migration 0037). Before that the family only sees the care pin.
 *   - It is the last position her device reported (PUT /nurse/location, matching-radar — BE-2);
 *     location_updated_at is stamped by a trigger (migration 0036). Older than NURSE_LOCATION_STALE_MINUTES
 *     → still returned, with stale: true, so the map can say "cập nhật x phút trước".
 *   - The care location comes from the patient profile's pin.
 *
 *  POST /bookings/:id/start-travel — the assigned nurse, CONFIRMED only. Idempotent: pressing twice keeps
 *   the first time. The family gets a NURSE_ON_THE_WAY notice (sent after the update, never fails the call).
 */
import { ExecutionStatus, type SystemConfigKey, UserRole } from '@healthcare-system/shared';
import { getConfigNumber } from '../../core/config';
import { getPool, type Queryable } from '../../core/database';
import { conflict, notFound } from '../../core/errors';
import { notifyUser, sendNotices } from '../notifications/notifications.service';
import type { Notify } from '../notifications/notifications.types';
import { canStartTravel, canView, isStale, sharesPosition, toLatLng } from './nurse-location.policy';
import * as repo from './nurse-location.repo';
import type { NurseLocationDto, NurseLocationRow } from './nurse-location.types';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface NurseLocationDeps {
  read: Queryable;
  /** Defaults to `read` (the pool). */
  write?: Queryable;
  getNumber: (key: SystemConfigKey) => Promise<number>;
  notify?: Notify;
  now?: () => number;
}

const notFoundBooking = () => notFound('BOOKING_NOT_FOUND', 'Booking not found');

export class NurseLocationService {
  constructor(private readonly deps: NurseLocationDeps) {}

  async forBooking(viewer: { id: string; role: UserRole }, bookingId: string): Promise<NurseLocationDto> {
    if (!UUID_RE.test(bookingId)) throw notFoundBooking();
    const row = await repo.findBookingLocation(this.deps.read, bookingId);
    if (!row || !canView(row, viewer)) throw notFoundBooking();
    return this.toDto(row);
  }

  async startTravel(nurseId: string, bookingId: string): Promise<NurseLocationDto> {
    if (!UUID_RE.test(bookingId)) throw notFoundBooking();
    const row = await repo.findBookingLocation(this.deps.read, bookingId);
    if (!row) throw notFoundBooking();
    const verdict = canStartTravel(row, nurseId);
    if (verdict === 'NOT_YOURS') throw notFoundBooking();
    if (verdict === 'NOT_CONFIRMED') {
      throw conflict('TRAVEL_NOT_ALLOWED', 'Chỉ bắt đầu di chuyển được khi ca đã xác nhận và chưa điểm danh.');
    }

    if (!row.travel_started_at) {
      const started = await repo.markTravelStarted(this.deps.write ?? this.deps.read, bookingId, nurseId);
      if (started) {
        await sendNotices(this.deps.notify, [
          {
            userId: row.customer_id,
            bookingId,
            type: 'NURSE_ON_THE_WAY',
            title: 'Điều dưỡng đang trên đường tới',
            body: `Ca ${row.booking_code}: điều dưỡng đã bắt đầu di chuyển. Mở ca để xem lộ trình trên bản đồ.`,
            data: { bookingId },
          },
        ]);
      }
    }
    const fresh = await repo.findBookingLocation(this.deps.read, bookingId);
    if (!fresh) throw notFoundBooking();
    if (fresh.execution_status !== ExecutionStatus.CONFIRMED && fresh.execution_status !== ExecutionStatus.IN_PROGRESS) {
      // cancelled between the two reads
      throw conflict('TRAVEL_NOT_ALLOWED', 'Ca không còn ở trạng thái đã xác nhận.');
    }
    return this.toDto(fresh);
  }

  private async toDto(row: NurseLocationRow): Promise<NurseLocationDto> {
    const staleAfterMinutes = await this.deps.getNumber('NURSE_LOCATION_STALE_MINUTES');
    const live = row.nurse_id !== null && sharesPosition(row.execution_status, row.travel_started_at);
    const point = live ? toLatLng(row.nurse_lat, row.nurse_lng) : null;
    const updated = row.location_updated_at ? new Date(row.location_updated_at) : null;
    const care = toLatLng(row.care_lat, row.care_lng);
    const travelStartedAt = row.travel_started_at ? new Date(row.travel_started_at).toISOString() : null;

    return {
      bookingId: row.booking_id,
      bookingCode: row.booking_code,
      executionStatus: row.execution_status,
      live,
      travelStartedAt,
      onTheWay: row.execution_status === ExecutionStatus.CONFIRMED && travelStartedAt !== null,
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
  if (!singleton) singleton = new NurseLocationService({ read: getPool(), getNumber: getConfigNumber, notify: notifyUser });
  return singleton;
}
