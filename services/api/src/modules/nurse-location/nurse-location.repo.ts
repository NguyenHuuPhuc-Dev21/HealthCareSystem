/** SQL for nurse-location. Read-only. */
import type { Queryable } from '../../core/database';
import type { NurseLocationRow } from './nurse-location.types';

export async function findBookingLocation(db: Queryable, bookingId: string): Promise<NurseLocationRow | null> {
  const { rows } = await db.query<NurseLocationRow>(
    `SELECT b.id AS booking_id, b.booking_code, b.customer_id, b.nurse_id, b.execution_status,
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
