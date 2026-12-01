import { useState } from 'react';
import { BadgeDollarSign } from 'lucide-react';
import { Alert, Button } from '../../../components';
import { formatDateTime, formatVND } from '../../../lib/formatters';
import { formatMmSs, useCountdown } from '../../auth/useCountdown';
import { respondConditionSurcharge, simulateSurchargePaymentForMock } from '../booking-tracking.api';
import type { ConditionSurcharge, ConditionSurchargeStatus } from '../booking-tracking.types';

/** Nút giả lập: khi chạy mock, hoặc API thật ở local với VITE_ENABLE_PAYMENT_SIMULATOR=true (không có ở bản production). */
const SIMULATOR =
  import.meta.env.VITE_USE_MOCK === 'true' || (import.meta.env.DEV && import.meta.env.VITE_ENABLE_PAYMENT_SIMULATOR === 'true');

const STATUS: Record<ConditionSurchargeStatus, { text: string; tone: '' | 'teal' | 'amber' | 'red' }> = {
  AWAITING_FAMILY: { text: 'Chờ gia đình trả lời', tone: 'amber' },
  AWAITING_PAYMENT: { text: 'Chờ chuyển khoản', tone: 'amber' },
  IN_EFFECT: { text: 'Đã áp dụng', tone: 'teal' },
  DECLINED: { text: 'Gia đình từ chối', tone: 'red' },
  EXPIRED: { text: 'Hết hạn', tone: 'red' },
};

/**
 * Phụ phí do tình trạng thực tế nặng hơn khai báo (FR-SHIFT-02 · BR-07): điều dưỡng báo trong đánh giá ban đầu,
 * backend tính phần chênh (pricing-engine); gia đình đồng ý hoặc từ chối.
 *   POST /bookings/:id/condition-surcharge/respond { approved }
 *   Tiền mặt → cộng vào hoá đơn cuối ca. Chuyển khoản → chuyển đúng nội dung `<mã đơn>-PT<n>` trước hạn.
 *   Từ chối → điều dưỡng được dừng ca không bị phạt.
 */
export function SurchargeCard({
  bookingId,
  surcharge,
  onChanged,
}: {
  bookingId: string;
  surcharge: ConditionSurcharge | null | undefined;
  onChanged: (message?: string) => void;
}) {
  const left = useCountdown(surcharge?.paymentExpiresAt ? Date.parse(surcharge.paymentExpiresAt) : 0);
  const [busy, setBusy] = useState<'yes' | 'no' | 'sim' | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!surcharge) return null;
  const status = STATUS[surcharge.status] ?? { text: surcharge.status, tone: '' as const };
  const cash = surcharge.paymentMethod === 'CASH';

  const respond = async (approved: boolean) => {
    if (
      !approved &&
      !window.confirm('Từ chối phụ phí? Điều dưỡng có thể dừng ca mà không bị phạt, tiền ca chưa thực hiện được hoàn theo quy định.')
    ) {
      return;
    }
    setBusy(approved ? 'yes' : 'no');
    setError(null);
    const res = await respondConditionSurcharge(bookingId, approved);
    setBusy(null);
    if (!res.success) {
      setError(res.error?.message || 'Chưa gửi được câu trả lời. Vui lòng thử lại.');
      return;
    }
    onChanged(
      !approved
        ? 'Đã từ chối phụ phí.'
        : cash
          ? 'Đã đồng ý phụ phí — số tiền được cộng vào hoá đơn tiền mặt cuối ca.'
          : 'Đã đồng ý phụ phí — vui lòng chuyển khoản theo hướng dẫn.'
    );
  };

  const simulate = async () => {
    setBusy('sim');
    setError(null);
    const res = await simulateSurchargePaymentForMock(bookingId);
    setBusy(null);
    if (!res.success) {
      setError(res.error?.message || 'Giả lập thanh toán thất bại.');
      return;
    }
    onChanged('Đã nhận tiền phụ phí.');
  };

  return (
    <section className="card step-card bt-card" aria-labelledby="bt-surcharge">
      <h3 id="bt-surcharge" className="step-card__title">
        <BadgeDollarSign size={18} aria-hidden="true" /> Phụ phí do tình trạng thực tế
      </h3>
      <ul className="bt-exts">
        <li className="bt-ext">
          <div className="bt-ext__head">
            <b>+{formatVND(surcharge.amount)}</b>
            <span className={`chip ${status.tone}`}>{status.text}</span>
          </div>
          <small className="ns-muted">
            Điều dưỡng báo lúc {formatDateTime(surcharge.createdAt)}
            {surcharge.reason ? ` · ${surcharge.reason}` : ''}
          </small>

          {surcharge.status === 'AWAITING_FAMILY' && (
            <div className="bt-ext__pay">
              <p>
                Tình trạng người bệnh thực tế cần chăm sóc nhiều hơn khai báo. Nếu đồng ý, ca tiếp tục với phụ phí{' '}
                <b>{formatVND(surcharge.amount)}</b> ({cash ? 'thu tiền mặt cuối ca' : 'chuyển khoản thêm vào escrow'}). Nếu từ
                chối, điều dưỡng có thể dừng ca mà không bị phạt.
              </p>
              <div className="bt-actions">
                <Button type="button" size="sm" onClick={() => respond(true)} loading={busy === 'yes'} disabled={busy !== null}>
                  Đồng ý phụ phí
                </Button>{' '}
                <Button type="button" variant="secondary" size="sm" onClick={() => respond(false)} loading={busy === 'no'} disabled={busy !== null}>
                  Từ chối
                </Button>
              </div>
            </div>
          )}

          {surcharge.status === 'AWAITING_PAYMENT' && surcharge.bankTransfer && (
            <div className="bt-ext__pay">
              <p>
                Chuyển <b>{formatVND(surcharge.amount)}</b> tới <b>{surcharge.bankTransfer.accountNumber}</b> ({surcharge.bankTransfer.bankName} ·{' '}
                {surcharge.bankTransfer.accountName}), nội dung <b>{surcharge.bankTransfer.transferContent}</b>.
                {surcharge.paymentExpiresAt && (
                  <>
                    {' '}Còn <b className={left <= 120 ? 'bt-low' : undefined}>{formatMmSs(left)}</b> để chuyển khoản.
                  </>
                )}
              </p>
              {surcharge.qrImageUrl && <img src={surcharge.qrImageUrl} alt="Mã QR chuyển khoản phụ phí" width={180} height={180} />}
              {SIMULATOR && (
                <Button type="button" variant="secondary" size="sm" onClick={simulate} loading={busy === 'sim'}>
                  Giả lập: cổng thanh toán đã nhận tiền
                </Button>
              )}
            </div>
          )}

          {surcharge.status === 'DECLINED' && (
            <small className="ns-muted">Điều dưỡng có thể dừng ca mà không bị phạt; phần tiền chưa thực hiện được hoàn theo quy định.</small>
          )}
          {surcharge.status === 'EXPIRED' && (
            <small className="ns-muted">Quá hạn trả lời / chuyển khoản nên phụ phí không được áp dụng.</small>
          )}
        </li>
      </ul>
      {error && <Alert title={error} />}
    </section>
  );
}
