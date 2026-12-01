import { useState } from 'react';
import { BadgeDollarSign, RefreshCw } from 'lucide-react';
import type { ConditionSurchargeView, ShiftExecutionState } from '@healthcare-system/shared';
import { refuseAfterMismatch } from '../shift.api';

const STATUS_TEXT: Record<string, string> = {
  AWAITING_FAMILY: 'Đang chờ gia đình trả lời',
  AWAITING_PAYMENT: 'Gia đình đã đồng ý — đang chờ chuyển khoản',
  IN_EFFECT: 'Phụ phí đã có hiệu lực — tiếp tục ca',
  DECLINED: 'Gia đình KHÔNG đồng ý phụ phí',
  EXPIRED: 'Hết hạn — gia đình không trả lời / không chuyển khoản kịp',
};

/**
 * Trạng thái phụ phí sau khi điều dưỡng báo tình trạng thực tế nặng hơn khai báo (FR-SHIFT-02 · BR-07).
 * Gia đình từ chối hoặc quá hạn → điều dưỡng được dừng ca KHÔNG bị phạt (POST /condition-mismatch/refuse),
 * nhận hỗ trợ đi lại ICU_TRAVEL_SUPPORT; tiền của gia đình được hoàn 100%.
 */
export function SurchargeStatusPanel({
  bookingId,
  surcharge,
  onRefresh,
  onStopped,
}: {
  bookingId: string;
  surcharge: ConditionSurchargeView;
  onRefresh: () => void;
  onStopped: (state: ShiftExecutionState | undefined) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canStop = surcharge.status === 'DECLINED' || surcharge.status === 'EXPIRED';
  const waiting = surcharge.status === 'AWAITING_FAMILY' || surcharge.status === 'AWAITING_PAYMENT';

  const stop = async () => {
    if (!window.confirm('Dừng ca này? Bạn không bị phạt, gia đình được hoàn tiền và bạn nhận hỗ trợ đi lại.')) return;
    setBusy(true);
    setError(null);
    const res = await refuseAfterMismatch(bookingId, 'Gia đình không đồng ý phụ phí theo tình trạng thực tế');
    setBusy(false);
    if (!res.success) {
      setError(res.message);
      return;
    }
    onStopped(res.data);
  };

  return (
    <div
      className="ledger-panel"
      style={{
        background: canStop ? 'var(--alert-crimson-soft)' : 'var(--accent-ochre-soft)',
        borderColor: canStop ? 'var(--alert-crimson-border)' : 'var(--accent-ochre-border)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
        <BadgeDollarSign size={20} aria-hidden="true" />
        <h4 style={{ margin: 0, fontSize: 'var(--text-body-lg)', color: 'var(--ink-primary)', fontWeight: 700 }}>
          Phụ phí tình trạng thực tế: +{surcharge.amount.toLocaleString('vi-VN')}đ
        </h4>
      </div>
      <p style={{ margin: '0 0 10px', fontSize: 'var(--text-body)', color: 'var(--ink-secondary)' }}>
        <b>{STATUS_TEXT[surcharge.status] ?? surcharge.status}</b>
        {surcharge.paymentMethod === 'CASH' && surcharge.status === 'IN_EFFECT' ? ' (thu thêm tiền mặt cuối ca).' : '.'}
        {waiting && ' Bạn có thể tiếp tục chăm sóc trong lúc chờ.'}
      </p>
      {error && (
        <div className="alert-error" role="alert" style={{ marginBottom: 10 }}>
          {error}
        </div>
      )}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {waiting && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={onRefresh}>
            <RefreshCw size={15} aria-hidden="true" /> Cập nhật trạng thái
          </button>
        )}
        {canStop && (
          <button type="button" className="btn btn-danger btn-sm" onClick={stop} disabled={busy}>
            {busy ? 'Đang dừng ca…' : 'Dừng ca (không bị phạt)'}
          </button>
        )}
      </div>
    </div>
  );
}
