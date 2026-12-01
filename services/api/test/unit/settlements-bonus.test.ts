import { describe, expect, it } from 'vitest';
import { settlementDone, urgentBonusPaid } from '../../src/modules/notifications/notifications.notices';
import { urgentBonusKey } from '../../src/modules/settlements/settlements.bonus';
import { urgentBonusDue } from '../../src/modules/settlements/settlements.policy';

/** Thưởng ca gấp (BE-3 · SRS §5.2 dòng 7): chỉ trả từ tiền phạt hủy sát giờ đã thu — quy tắc thuần, không DB. */
describe('urgent bonus (settlements)', () => {
  it('bonus = what was promised, capped at the fines still standing; never negative', () => {
    expect(urgentBonusDue(100_000, 100_000)).toBe(100_000);
    expect(urgentBonusDue(200_000, 100_000)).toBe(100_000); // one of two fines reversed by an appeal
    expect(urgentBonusDue(100_000, 250_000)).toBe(100_000); // never more than promised
    expect(urgentBonusDue(100_000, 0)).toBe(0); // every fine reversed
    expect(urgentBonusDue(0, 100_000)).toBe(0); // nothing promised (no late cancellation)
    expect(urgentBonusDue(-5, 100)).toBe(0);
  });

  it('one idempotency key per booking (≤ 100 characters)', () => {
    const id = '7b0c1b5e-2a43-4c47-9a7c-1f3a2b9d8e11';
    expect(urgentBonusKey(id)).toBe(`settle:${id}:urgent-bonus`);
    expect(urgentBonusKey(id).length).toBeLessThanOrEqual(100);
  });

  it('the settlement notice adds URGENT_BONUS_PAID only when a bonus was paid', () => {
    const base = { bookingId: 'b', bookingCode: 'HC-1', payout: 425_000, withheld: 0 };
    expect(settlementDone('n', base).map((n) => n.type)).toEqual(['SETTLEMENT_DONE']);
    expect(settlementDone('n', { ...base, urgentBonus: 0 }).map((n) => n.type)).toEqual(['SETTLEMENT_DONE']);
    const withBonus = settlementDone('n', { ...base, urgentBonus: 100_000 });
    expect(withBonus.map((n) => n.type)).toEqual(['SETTLEMENT_DONE', 'URGENT_BONUS_PAID']);
    expect(withBonus[1]).toMatchObject({ userId: 'n', bookingId: 'b', data: { amount: '100000', bookingCode: 'HC-1' } });
    expect(urgentBonusPaid('n', { bookingId: 'b', bookingCode: 'HC-1', amount: 100_000 }).title).toContain('100.000');
  });
});
