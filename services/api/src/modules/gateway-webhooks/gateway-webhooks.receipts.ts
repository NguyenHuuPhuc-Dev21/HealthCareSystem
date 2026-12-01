/**
 * Biên lai thanh toán (BE-3 · FR-PAY-01..04 · ADR-0004): sau khi webhook của cổng thanh toán đã COMMIT, người chuyển
 * khoản nhận ngay một thông báo "biên lai" (in-app + push) ghi số tiền, mã giao dịch, nội dung chuyển khoản, thời gian
 * và tiền đã đi đâu:
 *   khách hàng  tiền ca / gia hạn / phụ phí → giữ tạm (escrow) trong tài khoản nền tảng, chỉ chuyển cho điều dưỡng
 *               khi quyết toán; hoặc hoàn 100% nếu tới muộn / trả thừa
 *   điều dưỡng  nạp ký quỹ ("KQ…") → cộng vào ký quỹ (phần vượt mức tối thiểu được trả lại)
 *               hoa hồng ca tiền mặt ("HH…") → đã nộp
 * Đọc dữ liệu ĐÃ commit (gọi sau giao dịch của webhook). Không gửi biên lai cho DUPLICATE / UNKNOWN_* / AMOUNT_MISMATCH /
 * NOT_SUCCESS / NOT_TRANSFER_BOOKING: các trường hợp đó không có tiền đi đâu và do Admin đối soát.
 */
import type { Queryable } from '../../core/database';
import { paymentReceipt, type PaymentReceiptKind } from '../notifications/notifications.notices';
import type { Notice } from '../notifications/notifications.types';
import type { WebhookOutcome } from './gateway-webhooks.types';

export interface ReceiptInput {
  orderCode: string;
  amount: number;
  reference: string;
  outcome: WebhookOutcome | string;
  bookingId: string | null;
}

async function bookingParty(db: Queryable, bookingId: string | null) {
  if (!bookingId) return null;
  const { rows } = await db.query<{ customer_id: string; booking_code: string }>(
    `SELECT customer_id, booking_code FROM bookings WHERE id = $1`,
    [bookingId],
  );
  return rows[0] ?? null;
}

export async function buildPaymentReceipt(db: Queryable, p: ReceiptInput, nowMs: number): Promise<Notice | null> {
  const base = { amount: p.amount, reference: p.reference, orderCode: p.orderCode, paidAt: new Date(nowMs) };

  switch (p.outcome) {
    case 'TOPUP_CREDITED':
    case 'TOPUP_EXCESS_RETURNED':
    case 'TOPUP_RETURNED': {
      const { rows } = await db.query<{ id: string; nurse_id: string; credited_amount: string | null; returned_amount: string | null }>(
        `SELECT id, nurse_id, credited_amount, returned_amount FROM deposit_topups WHERE payment_code = $1`,
        [p.orderCode],
      );
      const t = rows[0];
      if (!t) return null;
      const credited = p.outcome === 'TOPUP_RETURNED' ? 0 : Number(t.credited_amount ?? 0);
      return paymentReceipt(t.nurse_id, {
        ...base,
        kind: 'DEPOSIT_TOPUP',
        credited,
        returned: p.amount - credited,
        refId: t.id,
      });
    }

    case 'COMMISSION_PAID':
    case 'COMMISSION_RETURNED': {
      const { rows } = await db.query<{ nurse_id: string; booking_id: string; booking_code: string }>(
        `SELECT c.nurse_id, c.booking_id, b.booking_code
           FROM commission_payments c JOIN bookings b ON b.id = c.booking_id
          WHERE c.payment_code = $1`,
        [p.orderCode],
      );
      const c = rows[0];
      if (!c) return null;
      const paid = p.outcome === 'COMMISSION_PAID';
      return paymentReceipt(c.nurse_id, {
        ...base,
        kind: 'COMMISSION',
        credited: paid ? p.amount : 0,
        returned: paid ? 0 : p.amount,
        bookingId: c.booking_id,
        bookingCode: c.booking_code,
      });
    }

    case 'HELD':
    case 'EXTENSION_PAID':
    case 'SURCHARGE_PAID':
    case 'LATE_PAYMENT_REFUNDED':
    case 'EXTRA_PAYMENT_REFUNDED': {
      const b = await bookingParty(db, p.bookingId);
      if (!b) return null;
      const kind: PaymentReceiptKind =
        p.outcome === 'EXTENSION_PAID' || p.orderCode.includes('-GH')
          ? 'EXTENSION'
          : p.outcome === 'SURCHARGE_PAID' || p.orderCode.includes('-PT')
            ? 'SURCHARGE'
            : 'BOOKING';
      const refunded = p.outcome === 'LATE_PAYMENT_REFUNDED' || p.outcome === 'EXTRA_PAYMENT_REFUNDED';
      return paymentReceipt(b.customer_id, {
        ...base,
        kind,
        credited: refunded ? 0 : p.amount,
        returned: refunded ? p.amount : 0,
        bookingId: p.bookingId!,
        bookingCode: b.booking_code,
      });
    }

    default:
      return null;
  }
}
