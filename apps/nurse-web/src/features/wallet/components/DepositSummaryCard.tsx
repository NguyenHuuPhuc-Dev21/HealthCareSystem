import React, { useState } from 'react';
import { Building2, CheckCircle2, PlusCircle, Shield, ShieldAlert } from 'lucide-react';
import type { DepositStatusDto } from '@healthcare-system/shared';
import { formatVND } from '../../../lib/formatters';

export interface DepositSummaryCardProps {
  status: DepositStatusDto;
  onTopupClick: (amount: number) => void;
  creatingTopup?: boolean;
}

export const DepositSummaryCard: React.FC<DepositSummaryCardProps> = ({
  status,
  onTopupClick,
  creatingTopup = false,
}) => {
  const { depositBalance, minDeposit, shortfall, custodyPartnerName } = status;
  const isSufficient = depositBalance >= minDeposit;
  const isDebt = depositBalance < 0;

  // Percentage for progress bar (clamped 0 to 100)
  const percent = Math.min(100, Math.max(0, Math.round((depositBalance / minDeposit) * 100)));

  // Input amount state, default to shortfall
  const [inputAmount, setInputAmount] = useState<string>(shortfall > 0 ? String(shortfall) : '');
  const parsedAmount = parseInt(inputAmount.replace(/\D/g, ''), 10) || 0;

  const isExceeding = parsedAmount > shortfall;
  const isBelowMin = parsedAmount < 10000 && parsedAmount > 0;
  const isValidAmount = parsedAmount >= 10000 && parsedAmount <= shortfall;

  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, '');
    setInputAmount(raw);
  };

  const handleQuickSelect = (amt: number) => {
    setInputAmount(String(Math.min(amt, shortfall)));
  };

  return (
    <div className="card" style={{ padding: '24px 26px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: isSufficient ? 'var(--brand-jade-soft, #E6F4F1)' : 'var(--accent-ochre-soft)',
                display: 'grid',
                placeItems: 'center',
                color: isSufficient ? 'var(--brand-jade, var(--brand-jade))' : 'var(--accent-ochre)',
              }}
            >
              <Shield size={20} />
            </span>
            <h2 style={{ fontSize: 'var(--text-title)', fontWeight: 900, color: 'var(--navy, var(--ink-primary))', margin: 0 }}>
              Ký quỹ điều dưỡng
            </h2>
          </div>
          <p style={{ margin: '6px 0 0', fontSize: 'var(--text-body)', color: 'var(--text-secondary, var(--ink-secondary))' }}>
            Cam kết chất lượng dịch vụ theo chuẩn SLA · Giữ nguyên mức {formatVND(minDeposit)}
          </p>
        </div>

        <div>
          {isSufficient ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '6px 14px',
                borderRadius: 999,
                background: 'var(--success-soft)',
                color: 'var(--success)',
                fontSize: 'var(--text-body)',
                fontWeight: 800,
              }}
            >
              <CheckCircle2 size={16} />
              Đã đủ {formatVND(minDeposit)}
            </span>
          ) : isDebt ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '6px 14px',
                borderRadius: 999,
                background: 'var(--alert-crimson-soft)',
                color: 'var(--alert-crimson)',
                fontSize: 'var(--text-body)',
                fontWeight: 800,
              }}
            >
              <ShieldAlert size={16} />
              Đang nợ {formatVND(Math.abs(depositBalance))}
            </span>
          ) : (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '6px 14px',
                borderRadius: 999,
                background: 'var(--accent-ochre-soft)',
                color: 'var(--accent-ochre)',
                fontSize: 'var(--text-body)',
                fontWeight: 800,
              }}
            >
              <ShieldAlert size={16} />
              Còn thiếu {formatVND(shortfall)}
            </span>
          )}
        </div>
      </div>

      {/* Số dư và thanh tiến độ */}
      <div style={{ marginTop: 22 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 8 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
            <span style={{ fontSize: 'var(--text-display)', fontWeight: 900, color: 'var(--navy, var(--ink-primary))' }}>
              {formatVND(depositBalance)}
            </span>
            <span style={{ fontSize: 'var(--text-body-lg)', color: 'var(--text-secondary, var(--ink-secondary))', fontWeight: 600 }}>
              / {formatVND(minDeposit)}
            </span>
          </div>

          <span style={{ fontSize: 'var(--text-body)', fontWeight: 800, color: 'var(--navy, var(--ink-primary))' }}>
            {percent}%
          </span>
        </div>

        {/* Progress bar */}
        <div
          style={{
            height: 12,
            borderRadius: 999,
            background: 'var(--surface-subtle, var(--border-hairline))',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${percent}%`,
              background: isSufficient
                ? 'var(--brand-jade, var(--brand-jade))'
                : isDebt
                ? 'var(--alert-crimson)'
                : 'linear-gradient(90deg, var(--accent-ochre), var(--brand-jade))',
              borderRadius: 999,
              transition: 'width 0.4s ease',
            }}
          />
        </div>
      </div>

      {/* Thông tin đối tác lưu ký D1 (ADR-0004) */}
      <div
        style={{
          marginTop: 18,
          padding: '12px 16px',
          background: 'var(--surface-subtle, var(--surface-subtle))',
          border: '1px solid var(--border-hairline, var(--border-hairline))',
          borderRadius: 12,
          display: 'flex',
          alignItems: 'flex-start',
          gap: 10,
          fontSize: 'var(--text-body)',
          color: 'var(--text-secondary, var(--ink-secondary))',
          lineHeight: 1.5,
        }}
      >
        <Building2 size={18} color="var(--brand-jade, var(--brand-jade))" style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <b style={{ color: 'var(--navy, var(--ink-primary))' }}>Lưu ký minh bạch:</b> Tiền ký quỹ được giữ tại{' '}
          <span style={{ color: 'var(--brand-jade, var(--brand-jade))', fontWeight: 700 }}>
            {custodyPartnerName || 'Ngân hàng đối tác'}
          </span>
          , không nằm trong tài khoản vận hành của CareNest. Nền tảng chỉ quản lý sổ phản ánh và đối soát định kỳ.
        </div>
      </div>

      {/* Khối nạp thêm ký quỹ (chỉ hiện khi shortfall > 0) */}
      {shortfall > 0 && (
        <div
          style={{
            marginTop: 22,
            paddingTop: 20,
            borderTop: '1px dashed var(--border-hairline, var(--border-hairline))',
          }}
        >
          <h3 style={{ fontSize: 'var(--text-body-lg)', fontWeight: 800, color: 'var(--navy, var(--ink-primary))', margin: '0 0 8px' }}>
            Nạp bổ sung ký quỹ qua VietQR
          </h3>
          <p style={{ fontSize: 'var(--text-body)', color: 'var(--text-secondary, var(--ink-secondary))', margin: '0 0 14px' }}>
            Bạn có thể nạp nốt phần còn thiếu bất kỳ lúc nào để đủ chuẩn nhận mọi loại ca (kể cả ca tiền mặt).
          </p>

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: 320 }}>
              <input
                type="text"
                inputMode="numeric"
                aria-label="Số tiền nạp bổ sung ký quỹ"
                className="input"
                value={parsedAmount > 0 ? parsedAmount.toLocaleString('vi-VN') : ''}
                onChange={handleAmountChange}
                placeholder={`Nhập số tiền (tối đa ${shortfall.toLocaleString('vi-VN')} đ)`}
                style={{
                  width: '100%',
                  padding: '12px 14px',
                  fontSize: 'var(--text-body-lg)',
                  fontWeight: 700,
                  borderRadius: 10,
                  borderColor: isExceeding ? 'var(--alert-crimson)' : undefined,
                }}
              />
              <span
                style={{
                  position: 'absolute',
                  right: 14,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  fontWeight: 700,
                  color: 'var(--text-secondary, var(--ink-secondary))',
                  pointerEvents: 'none',
                }}
              >
                VNĐ
              </span>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onTopupClick(parsedAmount)}
              disabled={!isValidAmount || creatingTopup}
              style={{
                minHeight: 48,
                padding: '0 24px',
                fontSize: 'var(--text-body)',
                fontWeight: 800,
                borderRadius: 10,
              }}
            >
              <PlusCircle size={18} />
              <span>{creatingTopup ? 'Đang tạo mã...' : 'Tạo mã nạp VietQR'}</span>
            </button>
          </div>

          {/* Gợi ý số tiền nhanh */}
          <div style={{ display: 'flex', gap: 8, marginTop: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 'var(--text-caption)', color: 'var(--text-secondary, var(--ink-secondary))' }}>Gợi ý:</span>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => handleQuickSelect(shortfall)}
              style={{ padding: '4px 10px', fontSize: 'var(--text-caption)', borderRadius: 6 }}
            >
              Nạp đủ phần thiếu ({formatVND(shortfall)})
            </button>
            {shortfall > 50000 && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => handleQuickSelect(50000)}
                style={{ padding: '4px 10px', fontSize: 'var(--text-caption)', borderRadius: 6 }}
              >
                50.000 đ
              </button>
            )}
            {shortfall > 100000 && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => handleQuickSelect(100000)}
                style={{ padding: '4px 10px', fontSize: 'var(--text-caption)', borderRadius: 6 }}
              >
                100.000 đ
              </button>
            )}
          </div>

          {/* Cảnh báo khi vượt quá số còn thiếu */}
          {isExceeding && (
            <p style={{ color: 'var(--alert-crimson)', fontSize: 'var(--text-body)', fontWeight: 700, margin: '8px 0 0' }}>
              ⚠️ Ký quỹ chỉ cần đủ {formatVND(minDeposit)} (số tiền nạp tối đa là {formatVND(shortfall)}).
            </p>
          )}

          {isBelowMin && (
            <p style={{ color: 'var(--accent-ochre)', fontSize: 'var(--text-body)', fontWeight: 600, margin: '8px 0 0' }}>
              ⚠️ Số tiền nạp tối thiểu là 10.000 đ.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
