/**
 * Urgent bonus payout (BE-3 · SRS §5.2 row 7 · BR-18 §2.1 · ADR-0004 D3).
 *
 * A nurse who gives back an accepted shift ≤ NURSE_CANCEL_FREE_HOURS before it starts is fined
 * NURSE_LATE_CANCEL_FINE_RATE × total from her deposit (cancellation-policy, BE-1) and the same amount is promised
 * to the replacement as bookings.urgent_bonus_amount. This file pays that promise — and only out of the fines the
 * platform actually collected:
 *
 *   bonus = min(urgent_bonus_amount, Σ NURSE_LATE_CANCEL fines on this booking from other nurses, not reversed)
 *
 * ONE URGENT_BONUS credit to the replacement's available_balance, in the caller's transaction (the settlement of a
 * worked transfer shift, or the commission payment of a cash shift). Idempotent: key settle:<booking>:urgent-bonus.
 * A fine reversed by an upheld appeal BEFORE the payout is not paid out; one reversed AFTER it stays paid
 * (the platform bears it — the replacement did the work in good faith).
 *
 * Imports nothing from any service, so settlements and cash-commission (inside the webhook) can both call it.
 */
import { TxType } from '@healthcare-system/shared';
import type { Queryable } from '../../core/database';
import { postNurseEntry } from '../wallets-ledger/wallets-ledger.ledger';
import { urgentBonusDue } from './settlements.policy';
import * as repo from './settlements.repo';

export const urgentBonusKey = (bookingId: string) => `settle:${bookingId}:urgent-bonus`;

/** Returns the amount credited now (0 when nothing is due or it was already paid). */
export async function payUrgentBonus(db: Queryable, bookingId: string, nurseId: string): Promise<number> {
  const promised = await repo.urgentBonusPromised(db, bookingId);
  if (promised <= 0) return 0;
  const amount = urgentBonusDue(promised, await repo.standingLateCancelFines(db, bookingId, nurseId));
  if (amount <= 0) return 0;
  const posted = await postNurseEntry(db, {
    userId: nurseId,
    bookingId,
    txType: TxType.URGENT_BONUS,
    balance: 'AVAILABLE',
    delta: amount,
    idempotencyKey: urgentBonusKey(bookingId),
    externalRef: null,
  });
  return posted ? amount : 0;
}
