import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Pool } from 'pg';
import { TxType } from '@healthcare-system/shared';
import { closePool, runInTransaction, withTransaction, type Queryable } from '../../src/core/database';
import { NurseCancelService } from '../../src/modules/cancellation-policy/cancellation-policy.nurse';
import { reversePenalty } from '../../src/modules/deposits/deposits.ledger';
import { holdEscrow } from '../../src/modules/gateway-webhooks/gateway-webhooks.ledger';
import { settleShift } from '../../src/modules/settlements/settlements.service';
import { postNurseEntry } from '../../src/modules/wallets-ledger/wallets-ledger.ledger';
import { createTestPool, createTestUser, findOrCreateAdmin } from './helpers';

/**
 * Nối BE-1 ↔ BE-3 trên PostgreSQL 16 thật, dùng ĐÚNG service của BE-1 (cancellation-policy nurse cancel):
 *   điều dưỡng A trả ca chuyển khoản 500.000đ còn 5 giờ → phạt 20% = 100.000đ từ ký quỹ (deposits.deductPenalty, BE-3),
 *   urgent_bonus_amount = 100.000đ → điều dưỡng B nhận thay và làm ca → quyết toán (BE-3) trả 425.000đ + thưởng 100.000đ.
 *   Nếu A kháng cáo thắng TRƯỚC quyết toán (đảo đúng giao dịch phạt BE-1 trả về) → B không có thưởng.
 */
describe('BE-1 nurse cancel → BE-3 deposit fine, settlement and urgent bonus (integration)', () => {
  let pool: Pool;
  let customer: { id: string; profile: string };
  let serviceId: string;
  let admin: string;
  let now = 0;
  const HOUR = 3_600_000;
  const CONFIG: Record<string, number> = {
    CUSTOMER_CANCEL_FREE_HOURS: 12,
    CUSTOMER_CANCEL_LATE_HOURS: 2,
    CUSTOMER_CANCEL_NEAR_FEE_RATE: 0.2,
    CUSTOMER_CANCEL_NEAR_NURSE_RATE: 0.15,
    CUSTOMER_CANCEL_LATE_FEE_RATE: 0.5,
    CUSTOMER_CANCEL_LATE_NURSE_RATE: 0.4,
    NURSE_CANCEL_FREE_HOURS: 12,
    NURSE_LATE_CANCEL_FINE_RATE: 0.2,
    NO_SHOW_GRACE_MINUTES: 30,
    NO_SHOW_PENALTY: 50_000,
    ICU_TRAVEL_SUPPORT: 50_000,
    TRUST_PENALTY_NURSE_CANCEL_EARLY: 5,
    TRUST_PENALTY_NURSE_CANCEL_LATE: 20,
    MIN_BILLABLE_HOURS: 1,
    TRUST_SUSPEND_BELOW: 60,
    PENALTY_APPEAL_DAYS: 3,
  };
  const notices: { userId: string; type: string }[] = [];
  const tx = <T>(fn: (db: Queryable) => Promise<T>) => withTransaction((c) => fn(c));

  const nurseCancel = () =>
    new NurseCancelService({
      read: pool,
      withTx: (fn) => runInTransaction(pool, fn),
      getNumber: async (k) => {
        if (CONFIG[k] === undefined) throw new Error(`missing ${k}`);
        return CONFIG[k]!;
      },
      scheduler: { scheduleJob: async () => ({}) },
      notify: async (n) => void notices.push({ userId: n.userId, type: n.type }),
      now: () => now,
    });

  async function createNurse(): Promise<string> {
    const phone = `04${Math.floor(Math.random() * 1e8).toString().padStart(8, '0')}`;
    const { rows } = await pool.query(
      "INSERT INTO users (phone, full_name, role, status) VALUES ($1, 'Điều dưỡng nối BE-1', 'NURSE', 'ACTIVE') RETURNING id",
      [phone],
    );
    const id: string = rows[0].id;
    await pool.query("INSERT INTO nurse_profiles (user_id, tier, profile_status, trust_score) VALUES ($1, 'TIER_1_BASIC', 'ACTIVE', 100)", [id]);
    await pool.query(`INSERT INTO wallets (user_id) VALUES ($1)`, [id]);
    await tx((db) =>
      postNurseEntry(db, { userId: id, bookingId: null, txType: TxType.TOPUP, balance: 'DEPOSIT', delta: 300_000, idempotencyKey: `test-h:${randomUUID()}`, externalRef: 'T' }),
    );
    return id;
  }

  /** A paid 500,000 VND transfer shift CONFIRMED with `nurseId`, starting in 5 hours (a far, random day: no overlap). */
  async function confirmedTransferShift(nurseId: string): Promise<string> {
    const start = Date.UTC(2031, Math.floor(Math.random() * 12), 1 + Math.floor(Math.random() * 28), 2, 0, 0);
    now = start - 5 * HOUR;
    const { rows } = await pool.query(
      `INSERT INTO bookings
         (booking_code, customer_id, patient_profile_id, nurse_id, service_id, matching_mode, payment_method,
          start_time, end_time, base_amount, platform_fee, total_amount, execution_status, payment_status, prescription_verified_by_nurse)
       VALUES ($1, $2, $3, $4, $5, 'JOB_BOARD', 'BANK_TRANSFER', $6, $7, 500000, 75000, 500000, 'CONFIRMED', 'ESCROW_HELD', TRUE)
       RETURNING id`,
      [`HC-H${randomUUID().slice(0, 10)}`, customer.id, customer.profile, nurseId, serviceId, new Date(start), new Date(start + 4 * HOUR)],
    );
    const id: string = rows[0].id;
    await tx((db) => holdEscrow(db, { customerId: customer.id, bookingId: id, amount: 500_000, idempotencyKey: `escrow-hold:test-${id}`, externalRef: 'FT-TEST' }));
    return id;
  }

  /** Re-matching is BE-2's (radar / job board): here the replacement simply takes it, works it and checks out. */
  async function replacementWorks(bookingId: string, nurseId: string): Promise<void> {
    await pool.query(`UPDATE bookings SET nurse_id = $2, execution_status = 'COMPLETED', updated_at = now() WHERE id = $1`, [bookingId, nurseId]);
    const { rows } = await pool.query(`SELECT start_time, end_time FROM bookings WHERE id = $1`, [bookingId]);
    await pool.query(`INSERT INTO shift_logs (booking_id, checkin_time, checkout_time) VALUES ($1, $2, $3)`, [bookingId, rows[0].start_time, rows[0].end_time]);
  }

  const wallet = async (userId: string) =>
    (await pool.query(`SELECT available_balance::int AS a, deposit_balance::int AS d FROM wallets WHERE user_id = $1`, [userId])).rows[0];
  const bonusOf = async (bookingId: string) =>
    Number((await pool.query(`SELECT COALESCE(sum(amount), 0) AS s FROM wallet_transactions WHERE booking_id = $1 AND tx_type = 'URGENT_BONUS'`, [bookingId])).rows[0].s);

  beforeAll(async () => {
    pool = createTestPool();
    serviceId = (await pool.query(`SELECT id FROM service_categories WHERE code = 'SRV_WOUND_CARE'`)).rows[0].id;
    admin = await findOrCreateAdmin(pool);
    const id = await createTestUser(pool);
    const p = await pool.query(
      `INSERT INTO patient_profiles (customer_id, full_name, dob, weight_kg, mobility_status, address_text, location_type, lat, lng,
                                     data_consent_accepted, consent_timestamp)
       VALUES ($1, 'Phan Thị Chín', '1947-04-04', 50, 'NORMAL', '3 Lê Lợi', 'HOME', 16.05, 108.2, TRUE, now()) RETURNING id`,
      [id],
    );
    customer = { id, profile: p.rows[0].id };
  });

  afterAll(async () => {
    await pool.end();
    await closePool();
  });

  it('late give-back: A fined 100,000 from her deposit; B works the shift and is paid 425,000 + 100,000 bonus', async () => {
    const [a, b] = [await createNurse(), await createNurse()];
    const bookingId = await confirmedTransferShift(a);

    const r = await nurseCancel().cancel(a, bookingId, 'Con ốm đột xuất');
    expect(r).toMatchObject({ scenario: 'NURSE_CANCEL_URGENT', fine: 100_000 });
    expect(r.penaltyTransactionId).toBeTruthy();
    expect(await wallet(a)).toMatchObject({ d: 200_000 }); // BE-3 deposits ledger
    expect((await pool.query(`SELECT urgent_bonus_amount::int AS u FROM bookings WHERE id = $1`, [bookingId])).rows[0].u).toBe(100_000);
    expect(notices.filter((n) => n.userId === customer.id).map((n) => n.type)).toContain('BOOKING_NURSE_CANCELLED');

    await replacementWorks(bookingId, b);
    const s = await tx((db) => settleShift(db, bookingId, 'CUSTOMER_CONFIRMED', Date.now()));
    expect(s).toMatchObject({ settled: true, kind: 'SHIFT', urgentBonus: 100_000, split: { payout: 425_000 } });
    expect(await wallet(b)).toEqual({ a: 525_000, d: 300_000 });
    expect(await bonusOf(bookingId)).toBe(100_000);
  });

  it('A wins her appeal before the settlement (the PENALTY_REVERSAL of the transaction BE-1 returned) → no bonus for B', async () => {
    const [a, b] = [await createNurse(), await createNurse()];
    const bookingId = await confirmedTransferShift(a);
    const r = await nurseCancel().cancel(a, bookingId, 'Tai nạn giao thông');
    await tx((db) => reversePenalty(db, { penaltyTransactionId: r.penaltyTransactionId!, decidedBy: admin, note: 'Có giấy xác nhận của bệnh viện' }));
    expect(await wallet(a)).toMatchObject({ d: 300_000 });

    await replacementWorks(bookingId, b);
    const s = await tx((db) => settleShift(db, bookingId, 'CUSTOMER_CONFIRMED', Date.now()));
    expect(s).toMatchObject({ settled: true, urgentBonus: 0, split: { payout: 425_000 } });
    expect(await wallet(b)).toEqual({ a: 425_000, d: 300_000 });
    expect(await bonusOf(bookingId)).toBe(0);
  });
});
