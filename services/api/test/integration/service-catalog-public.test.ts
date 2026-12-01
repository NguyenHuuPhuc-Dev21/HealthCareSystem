import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Pool } from 'pg';
import { closePool } from '../../src/core/database';
import { AppError } from '../../src/core/errors';
import { AdminCatalogService } from '../../src/modules/admin-catalog/admin-catalog.service';
import { quoteSchema } from '../../src/modules/bookings/bookings.schema';
import { BookingsService } from '../../src/modules/bookings/bookings.service';
import { createTestPool, createTestUser } from './helpers';

/**
 * Public service catalog (GET /services) + fixed shift length (migration 0035) on real PostgreSQL.
 *  - only active, never prohibited services; codes are the ones POST /bookings accepts;
 *  - SRV_SHIFT_4H / SRV_SHIFT_8H carry shift_hours 4 / 8, and a quote for another length is refused.
 */
describe('service catalog — public list + shift packages (integration)', () => {
  let pool: Pool;
  let catalog: AdminCatalogService;
  let bookings: BookingsService;
  let customerId: string;
  let profileId: string;
  const created: string[] = [];

  const vn = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00+07:00`);
  const NOW = vn('2026-11-16', '09:00').getTime();

  beforeAll(async () => {
    pool = createTestPool();
    catalog = new AdminCatalogService({ read: pool, withTx: async (fn) => fn(pool) });
    bookings = new BookingsService({ read: pool, now: () => NOW } as never);
    customerId = await createTestUser(pool);
    await pool.query("UPDATE users SET kyc_status = 'VERIFIED' WHERE id = $1", [customerId]);
    profileId = (
      await pool.query(
        `INSERT INTO patient_profiles (customer_id, full_name, dob, weight_kg, mobility_status, address_text, location_type, lat, lng,
                                       data_consent_accepted, consent_timestamp)
         VALUES ($1, 'Lê Thị Hoa', '1948-03-02', 55, 'NORMAL', '12 Trần Phú, Hải Châu', 'HOME', 16.06, 108.22, TRUE, now()) RETURNING id`,
        [customerId],
      )
    ).rows[0].id;
  });

  afterAll(async () => {
    if (created.length) await pool.query('DELETE FROM service_categories WHERE id = ANY($1::uuid[])', [created]);
    await pool.query('DELETE FROM patient_profiles WHERE customer_id = $1', [customerId]);
    await pool.query('DELETE FROM users WHERE id = $1', [customerId]);
    await pool.end();
    await closePool();
  });

  it('lists only bookable services, with shift lengths, in the shape patient-web reads', async () => {
    const hidden = await pool.query(
      `INSERT INTO service_categories (code, name, service_type, is_invasive, is_prohibited, required_tier, base_price, unit, is_active)
       VALUES ('SRV_TEST_HIDDEN_' || substr(md5(random()::text), 1, 6), 'Ẩn', 'TASK_BASED', FALSE, FALSE, 'TIER_1_BASIC', 1000, 'PER_TIME', FALSE)
       RETURNING id, code`,
    );
    created.push(hidden.rows[0].id);

    const { items } = await catalog.listPublic();
    const codes = items.map((i) => i.code);
    expect(codes).toEqual(expect.arrayContaining(['SRV_WOUND_CARE', 'SRV_ELDER_BATHING', 'SRV_SHIFT_4H', 'SRV_SHIFT_8H', 'SRV_IV_INFUSION']));
    expect(codes).not.toContain(hidden.rows[0].code);
    for (const banned of ['SRV_BLOOD_TRANSFUSION', 'SRV_MINOR_SURGERY', 'SRV_IV_HIGH_RISK']) expect(codes).not.toContain(banned);

    const shift4 = items.find((i) => i.code === 'SRV_SHIFT_4H')!;
    expect(shift4).toEqual({
      code: 'SRV_SHIFT_4H',
      name: expect.any(String),
      serviceType: 'SHIFT_BASED',
      isInvasive: false,
      requiredTier: expect.any(String),
      basePrice: 400_000,
      unit: 'PER_SHIFT',
      shiftHours: 4,
    });
    expect(items.find((i) => i.code === 'SRV_SHIFT_8H')!.shiftHours).toBe(8);
    expect(items.find((i) => i.code === 'SRV_WOUND_CARE')!.shiftHours).toBeNull();
    expect(Object.keys(shift4)).not.toContain('id');
  });

  it('a shift package is quoted only for its own length', async () => {
    const quote = (code: string, to: string) =>
      bookings.quote(
        customerId,
        quoteSchema.parse({ serviceCode: code, patientProfileId: profileId, startAt: vn('2026-11-17', '08:00').toISOString(), endAt: vn('2026-11-17', to).toISOString() }),
      );
    expect((await quote('SRV_SHIFT_4H', '12:00')).baseAmount).toBe(400_000);
    expect((await quote('SRV_SHIFT_8H', '16:00')).baseAmount).toBe(750_000);
    const wrong = await quote('SRV_SHIFT_4H', '16:00').catch((e) => e);
    expect(wrong).toBeInstanceOf(AppError);
    expect(wrong).toMatchObject({ code: 'INVALID_DURATION' });
  });
});
