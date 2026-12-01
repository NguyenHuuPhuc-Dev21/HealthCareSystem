import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Pool } from 'pg';
import { PenaltyReason, TxType } from '@healthcare-system/shared';
import { closePool, query, withTransaction, type Queryable } from '../../src/core/database';
import { CashCommissionService } from '../../src/modules/cash-commission/cash-commission.service';
import { deductPenalty, reversePenalty } from '../../src/modules/deposits/deposits.ledger';
import { holdEscrow, refundEscrow } from '../../src/modules/gateway-webhooks/gateway-webhooks.ledger';
import { signData } from '../../src/modules/gateway-webhooks/gateway-webhooks.policy';
import { GatewayWebhooksService } from '../../src/modules/gateway-webhooks/gateway-webhooks.service';
import { payUrgentBonus, urgentBonusKey } from '../../src/modules/settlements/settlements.bonus';
import { settleCancellationShare, settleShift } from '../../src/modules/settlements/settlements.service';
import { postNurseEntry } from '../../src/modules/wallets-ledger/wallets-ledger.ledger';
import { createTestPool, createTestUser, findOrCreateAdmin } from './helpers';

/**
 * Thưởng ca gấp (BE-3 · SRS §5.2 dòng 7 · BR-18 §2.1) trên PostgreSQL 16 thật (migration 0001 → 0033):
 * điều dưỡng A trả ca sát giờ → bị phạt ký quỹ (NURSE_LATE_CANCEL), booking hứa urgent_bonus_amount cho người thay;
 * điều dưỡng B làm ca đó → khi quyết toán (chuyển khoản) hoặc khi nộp hoa hồng (tiền mặt) nhận URGENT_BONUS,
 * CHỈ từ tiền phạt còn hiệu lực (khoản đã hoàn do kháng cáo thắng không được trả), đúng 1 lần.
 */
describe('urgent bonus (integration)', () => {
  let pool: Pool;
  let serviceId: string;
  let admin: string;
  let customer: { id: string; profile: string };
  let cash: CashCommissionService;
  let webhooks: GatewayWebhooksService;
  const HOUR = 3_600_000;
  const SECRET = 'integration-urgent-bonus-secret';
  const ACCOUNT = { bankBin: '970422', bankName: 'MB Bank (sandbox)', accountNumber: '0000000000', accountName: 'CARENEST' };
  const tx = <T>(fn: (db: Queryable) => Promise<T>) => withTransaction((c) => fn(c));

  async function createNurse(): Promise<string> {
    const phone = `05${Math.floor(Math.random() * 1e8).toString().padStart(8, '0')}`;
    const { rows } = await pool.query(
      "INSERT INTO users (phone, full_name, role, status) VALUES ($1, 'Điều dưỡng ca gấp', 'NURSE', 'ACTIVE') RETURNING id",
      [phone],
    );
    const id: string = rows[0].id;
    await pool.query(`INSERT INTO nurse_profiles (user_id, tier, profile_status) VALUES ($1, 'TIER_1_BASIC', 'ACTIVE')`, [id]);
    await pool.query(`INSERT INTO wallets (user_id) VALUES ($1)`, [id]);
    // Full deposit: nothing withheld at settlement, so the available balance shows payout + bonus exactly.
    await tx((db) =>
      postNurseEntry(db, { userId: id, bookingId: null, txType: TxType.TOPUP, balance: 'DEPOSIT', delta: 300_000, idempotencyKey: `test-ub:${randomUUID()}`, externalRef: 'T' }),
    );
    return id;
  }

  /** A shift nurse B worked after other nurses gave it back late; `promised` = bookings.urgent_bonus_amount. */
  async function takenOverShift(
    nurseId: string,
    promised: number,
    o: { payment?: 'BANK_TRANSFER' | 'CASH'; status?: string; checkedOut?: boolean } = {},
  ) {
    const payment = o.payment ?? 'BANK_TRANSFER';
    const start = Date.now() - 30 * HOUR;
    const code = `HC-U${randomUUID().slice(0, 10)}`;
    const { rows } = await pool.query(
      `INSERT INTO bookings
         (booking_code, customer_id, patient_profile_id, nurse_id, service_id, matching_mode, payment_method,
          start_time, end_time, base_amount, platform_fee, total_amount, urgent_bonus_amount, execution_status, payment_status, commission_due_at)
       VALUES ($1, $2, $3, $4, $5, 'JOB_BOARD', $6::payment_method_enum, $7, $8, 500000, 75000, 500000, $9,
               $10::execution_status_enum, $11::payment_status_enum, $12)
       RETURNING id`,
      [
        code,
        customer.id,
        customer.profile,
        nurseId,
        serviceId,
        payment,
        new Date(start),
        new Date(start + 4 * HOUR),
        promised,
        o.status ?? 'COMPLETED',
        payment === 'CASH' ? 'UNPAID' : 'ESCROW_HELD',
        payment === 'CASH' ? new Date(Date.now() + 20 * HOUR) : null,
      ],
    );
    const id: string = rows[0].id;
    if (payment === 'BANK_TRANSFER') {
      await tx((db) => holdEscrow(db, { customerId: customer.id, bookingId: id, amount: 500_000, idempotencyKey: `escrow-hold:test-${id}`, externalRef: 'FT-TEST' }));
    }
    if (o.checkedOut !== false) {
      await pool.query(`INSERT INTO shift_logs (booking_id, checkin_time, checkout_time) VALUES ($1, $2, $3)`, [
        id,
        new Date(start),
        new Date(Date.now() - 25 * HOUR),
      ]);
    }
    return { id, code };
  }

  /** What cancellation-policy's nurse-cancel books for row 7: the fine from the deposit (same key shape). */
  const fine = async (bookingId: string, nurseId: string, amount = 100_000): Promise<string> => {
    const r = await tx((db) =>
      deductPenalty(
        db,
        {
          nurseId,
          bookingId,
          reason: PenaltyReason.NURSE_LATE_CANCEL,
          amount,
          slaRuleRef: 'SRS §5.2 row 7',
          note: 'test',
          idempotencyKey: `deposit-penalty:NLC:${bookingId}:${nurseId}`,
        },
        Date.now(),
      ),
    );
    return r!.transactionId;
  };

  const availableOf = async (userId: string) =>
    Number((await pool.query(`SELECT available_balance FROM wallets WHERE user_id = $1`, [userId])).rows[0].available_balance);
  const bonusRows = async (bookingId: string) =>
    (
      await pool.query(
        `SELECT t.amount::int AS amount, w.user_id
           FROM wallet_transactions t JOIN wallets w ON w.id = t.wallet_id
          WHERE t.booking_id = $1 AND t.tx_type = 'URGENT_BONUS'`,
        [bookingId],
      )
    ).rows;
  const availableLedgerOf = async (userId: string) =>
    Number(
      (
        await pool.query(
          `SELECT COALESCE(sum(t.balance_after - t.balance_before), 0) AS s
             FROM wallet_transactions t JOIN wallets w ON w.id = t.wallet_id
            WHERE w.user_id = $1 AND t.balance_type = 'AVAILABLE' AND t.status = 'COMPLETED'`,
          [userId],
        )
      ).rows[0].s,
    );

  beforeAll(async () => {
    pool = createTestPool();
    const deps = { read: { query }, withTx: <T>(fn: (db: Queryable) => Promise<T>) => withTransaction((c) => fn(c)) };
    cash = new CashCommissionService({ ...deps, receivingAccount: () => ACCOUNT });
    webhooks = new GatewayWebhooksService({
      read: pool,
      withTx: deps.withTx,
      secret: () => SECRET,
      receivingAccount: () => ACCOUNT,
      startRadar: async () => {},
    });
    serviceId = (await pool.query(`SELECT id FROM service_categories WHERE code = 'SRV_WOUND_CARE'`)).rows[0].id;
    admin = await findOrCreateAdmin(pool);
    const id = await createTestUser(pool);
    const p = await pool.query(
      `INSERT INTO patient_profiles (customer_id, full_name, dob, weight_kg, mobility_status, address_text, location_type, lat, lng,
                                     data_consent_accepted, consent_timestamp)
       VALUES ($1, 'Lê Văn Bảy', '1948-03-03', 58, 'NORMAL', '9 Trần Phú', 'HOME', 16.06, 108.21, TRUE, now()) RETURNING id`,
      [id],
    );
    customer = { id, profile: p.rows[0].id };
  });

  afterAll(async () => {
    await pool.end();
    await closePool();
  });

  it('transfer shift: the replacement gets the fine as URGENT_BONUS with her payout — once; wallet = ledger', async () => {
    const [a, b] = [await createNurse(), await createNurse()];
    const s = await takenOverShift(b, 100_000);
    await fine(s.id, a);

    const r = await tx((db) => settleShift(db, s.id, 'COOLING_ELAPSED', Date.now()));
    expect(r).toMatchObject({ settled: true, kind: 'SHIFT', urgentBonus: 100_000, split: { payout: 425_000, withheld: 0 } });
    expect(await availableOf(b)).toBe(425_000 + 100_000);
    expect(await bonusRows(s.id)).toEqual([{ amount: 100_000, user_id: b }]);
    expect((await pool.query(`SELECT 1 FROM wallet_transactions WHERE idempotency_key = $1`, [urgentBonusKey(s.id)])).rows).toHaveLength(1);

    // Never twice: a settlement re-run, or the bonus called again directly.
    expect(await tx((db) => settleShift(db, s.id, 'COOLING_ELAPSED', Date.now()))).toEqual({ settled: false, reason: 'ALREADY_SETTLED' });
    expect(await tx((db) => payUrgentBonus(db, s.id, b))).toBe(0);
    expect(await bonusRows(s.id)).toHaveLength(1);
    expect(await availableLedgerOf(b)).toBe(await availableOf(b));
  });

  it('a fine reversed by an upheld appeal before settlement is not paid out; one of two reversed → only the other', async () => {
    const [a1, a2, b] = [await createNurse(), await createNurse(), await createNurse()];
    const all = await takenOverShift(b, 100_000);
    const p = await fine(all.id, a1);
    await tx((db) => reversePenalty(db, { penaltyTransactionId: p, decidedBy: admin, note: 'Kháng cáo được chấp nhận' }));
    expect(await tx((db) => settleShift(db, all.id, 'COOLING_ELAPSED', Date.now()))).toMatchObject({ settled: true, urgentBonus: 0 });
    expect(await bonusRows(all.id)).toEqual([]);
    expect(await availableOf(b)).toBe(425_000);

    const half = await takenOverShift(b, 200_000); // two nurses gave it back late, one of them won her appeal
    await fine(half.id, a1);
    const p2 = await fine(half.id, a2);
    await tx((db) => reversePenalty(db, { penaltyTransactionId: p2, decidedBy: admin, note: 'Kháng cáo được chấp nhận' }));
    expect(await tx((db) => settleShift(db, half.id, 'COOLING_ELAPSED', Date.now()))).toMatchObject({ settled: true, urgentBonus: 100_000 });
    expect(await bonusRows(half.id)).toEqual([{ amount: 100_000, user_id: b }]);
  });

  it('her own earlier fine on the same booking never funds her bonus; no late cancellation → no bonus', async () => {
    const b = await createNurse();
    const own = await takenOverShift(b, 100_000);
    await fine(own.id, b);
    expect(await tx((db) => settleShift(db, own.id, 'COOLING_ELAPSED', Date.now()))).toMatchObject({ settled: true, urgentBonus: 0 });

    const plain = await takenOverShift(b, 0);
    expect(await tx((db) => settleShift(db, plain.id, 'COOLING_ELAPSED', Date.now()))).toMatchObject({ settled: true, urgentBonus: 0 });
    expect(await bonusRows(own.id)).toEqual([]);
    expect(await bonusRows(plain.id)).toEqual([]);
  });

  it('a cancellation share (customer cancelled, shift not worked) pays no bonus', async () => {
    const [a, b] = [await createNurse(), await createNurse()];
    const s = await takenOverShift(b, 100_000, { status: 'CANCELLED', checkedOut: false });
    await fine(s.id, a);
    await tx((db) =>
      refundEscrow(db, { customerId: customer.id, bookingId: s.id, amount: 400_000, idempotencyKey: `escrow-refund:cancel:${s.id}`, externalRef: null }),
    );
    await pool.query(
      `INSERT INTO cancellation_outcomes (booking_id, scenario, actor, cancelled_by, hours_before_start, payment_method, amount_paid,
                                          fee_amount, fee_collected, refund_amount, nurse_compensation, platform_share, settlement_status)
       VALUES ($1, 'CUSTOMER_CANCEL_NEAR', 'CUSTOMER', $2, 5, 'BANK_TRANSFER', 500000, 100000, TRUE, 400000, 75000, 25000, 'PENDING')`,
      [s.id, customer.id],
    );
    expect(await tx((db) => settleCancellationShare(db, s.id, Date.now()))).toMatchObject({
      settled: true,
      kind: 'CANCELLATION',
      urgentBonus: 0,
    });
    expect(await bonusRows(s.id)).toEqual([]);
  });

  it('cash shift: the bonus is credited when her commission payment arrives (webhook), once', async () => {
    const [a, b] = [await createNurse(), await createNurse()];
    const s = await takenOverShift(b, 100_000, { payment: 'CASH' });
    await fine(s.id, a);
    const link = await cash.createPaymentLink(b, s.id);
    const data = {
      orderCode: link.transferContent,
      amount: 75_000,
      reference: `FT-UB-${randomUUID().slice(0, 12)}`,
      description: link.transferContent,
      transactionDateTime: new Date().toISOString(),
    };
    const send = () => webhooks.handleEscrowWebhook({ code: '00', desc: 'success', success: true, data, signature: signData(data, SECRET) });

    await expect(send()).resolves.toMatchObject({ outcome: 'COMMISSION_PAID', bookingId: s.id });
    expect(await availableOf(b)).toBe(100_000); // the commission itself never touches her balances
    expect(await bonusRows(s.id)).toEqual([{ amount: 100_000, user_id: b }]);
    await expect(send()).resolves.toMatchObject({ outcome: 'DUPLICATE' });
    expect(await bonusRows(s.id)).toHaveLength(1);
    expect(await availableLedgerOf(b)).toBe(await availableOf(b));
  }, 60_000);
});
