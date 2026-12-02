import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { UserRole } from '@healthcare-system/shared';
import { NurseLocationService } from '../../src/modules/nurse-location/nurse-location.service';
import { createTestPool, createTestUser } from './helpers';

/** nurse-location on real PostgreSQL 16: trigger stamps location_updated_at (0036), API shares it only while live. */
describe('nurse-location (integration)', () => {
  let pool: Pool;
  let customerId: string;
  let profileId: string;
  let serviceId: string;
  let slot = 0;

  const service = () => new NurseLocationService({ read: pool, getNumber: async () => 5 });

  beforeAll(async () => {
    pool = createTestPool();
    customerId = await createTestUser(pool);
    const p = await pool.query(
      `INSERT INTO patient_profiles (customer_id, full_name, location_type, lat, lng, address_text, data_consent_accepted, consent_timestamp)
       VALUES ($1, 'Bệnh nhân test', 'HOME', 10.7769, 106.7009, '1 Lê Lợi, Q1', TRUE, now()) RETURNING id`,
      [customerId],
    );
    profileId = p.rows[0].id;
    serviceId = (await pool.query("SELECT id FROM service_categories WHERE code = 'SRV_SHIFT_4H'")).rows[0].id;
  });

  afterAll(async () => {
    await pool.end();
  });

  async function nurse(): Promise<string> {
    const phone = `07${Math.floor(Math.random() * 1e8).toString().padStart(8, '0')}`;
    const { rows } = await pool.query(
      "INSERT INTO users (phone, full_name, role, status) VALUES ($1, 'Điều dưỡng test', 'NURSE', 'ACTIVE') RETURNING id",
      [phone],
    );
    await pool.query("INSERT INTO nurse_profiles (user_id, profile_status) VALUES ($1, 'ACTIVE')", [rows[0].id]);
    return rows[0].id;
  }

  async function booking(nurseId: string, status: string): Promise<string> {
    slot += 1;
    const start = Date.UTC(2030, 0, slot, 2, 0, 0);
    const { rows } = await pool.query(
      `INSERT INTO bookings
         (booking_code, customer_id, patient_profile_id, nurse_id, service_id, matching_mode, payment_method,
          start_time, end_time, base_amount, total_amount, execution_status, payment_status)
       VALUES ($1, $2, $3, $4, $5, 'JOB_BOARD', 'CASH', $6, $7, 400000, 400000, $8::execution_status_enum, 'UNPAID')
       RETURNING id`,
      [`HC-L${randomUUID().slice(0, 10)}`, customerId, profileId, nurseId, serviceId, new Date(start), new Date(start + 4 * 3_600_000), status],
    );
    return rows[0].id;
  }

  it('a report stamps location_updated_at; CONFIRMED shows it only after "Bắt đầu di chuyển" (0037)', async () => {
    const n = await nurse();
    const id = await booking(n, 'CONFIRMED');
    const asCustomer = () => service().forBooking({ id: customerId, role: UserRole.PATIENT }, id);
    expect((await asCustomer()).nurse).toBeNull(); // nothing reported yet

    await pool.query('UPDATE nurse_profiles SET current_lat = 10.78, current_lng = 106.7 WHERE user_id = $1', [n]);
    expect(await asCustomer()).toMatchObject({ live: false, onTheWay: false, nurse: null }); // not on the way yet

    const started = await service().startTravel(n, id);
    expect(started).toMatchObject({ live: true, onTheWay: true, nurse: { lat: 10.78, lng: 106.7, stale: false } });
    expect(await asCustomer()).toMatchObject({
      live: true,
      onTheWay: true,
      travelStartedAt: started.travelStartedAt,
      care: { lat: 10.7769, lng: 106.7009 },
    });
    expect((await service().startTravel(n, id)).travelStartedAt).toBe(started.travelStartedAt); // idempotent

    const other = await nurse();
    await expect(service().startTravel(other, id)).rejects.toMatchObject({ code: 'BOOKING_NOT_FOUND' });
  });

  it('start travel after check-in → 409 TRAVEL_NOT_ALLOWED', async () => {
    const n = await nurse();
    const id = await booking(n, 'IN_PROGRESS');
    await expect(service().startTravel(n, id)).rejects.toMatchObject({ status: 409, code: 'TRAVEL_NOT_ALLOWED' });
  });

  it('completed booking: position hidden; another customer: 404', async () => {
    const n = await nurse();
    await pool.query('UPDATE nurse_profiles SET current_lat = 10.78, current_lng = 106.7 WHERE user_id = $1', [n]);
    const done = await booking(n, 'COMPLETED');
    await expect(service().forBooking({ id: customerId, role: UserRole.PATIENT }, done)).resolves.toMatchObject({ live: false, nurse: null });

    const live = await booking(n, 'IN_PROGRESS');
    const other = await createTestUser(pool);
    await expect(service().forBooking({ id: other, role: UserRole.PATIENT }, live)).rejects.toMatchObject({ code: 'BOOKING_NOT_FOUND' });
  });
});
