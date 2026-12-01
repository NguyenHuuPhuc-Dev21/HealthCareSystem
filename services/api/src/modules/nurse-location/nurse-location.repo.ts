/** SQL for nurse-location. */
import type { Queryable } from '../../core/database';
import type { NurseLocationRow } from './nurse-location.types';

export async function findBookingLocation(db: Queryable, bookingId: string): Promise<NurseLocationRow | null> {
  const { rows } = await db.query<NurseLocationRow>(
    `SELECT b.id AS booking_id, b.booking_code, b.customer_id, b.nurse_id, b.execution_status, b.travel_started_at,
            pp.lat AS care_lat, pp.lng AS care_lng, pp.address_text,
            np.current_lat AS nurse_lat, np.current_lng AS nurse_lng, np.location_updated_at
       FROM bookings b
       JOIN patient_profiles pp ON pp.id = b.patient_profile_id
       LEFT JOIN nurse_profiles np ON np.user_id = b.nurse_id
      WHERE b.id = $1`,
    [bookingId],
  );
  return rows[0] ?? null;
}

/**
 * Stamps travel_started_at once. The WHERE re-checks nurse + status so a cancel / check-in racing with the
 * button never gets overwritten. Returns false when another request already started it (or the booking moved on).
 */
export async function markTravelStarted(db: Queryable, bookingId: string, nurseId: string): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE bookings SET travel_started_at = now()
      WHERE id = $1 AND nurse_id = $2 AND execution_status = 'CONFIRMED' AND travel_started_at IS NULL`,
    [bookingId, nurseId],
  );
  return (rowCount ?? 0) > 0;
}
