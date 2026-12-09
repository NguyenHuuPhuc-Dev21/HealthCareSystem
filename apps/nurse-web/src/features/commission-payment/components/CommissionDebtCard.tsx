import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  QrCode,
  ShieldAlert,
  Wallet,
} from 'lucide-react';
import type { CommissionDebtDto } from '@healthcare-system/shared';
import { formatDateTime, formatVND } from '../../../lib/formatters';
import { COMMISSION_DUE_HOURS, COMMISSION_PERCENT } from '../../../lib/policy-text';

export interface CommissionDebtCardProps {
  debt: CommissionDebtDto;
  onPay: (debt: CommissionDebtDto) => void;
  isPaying?: boolean;
  availableBalance?: number | null;
}

interface CountdownState {
  text: string;
  isOverdue: boolean;
  isUrgent: boolean; // < 2 hours
}

function computeCountdown(dueAt: string, status: string): CountdownState {
  const diffMs = new Date(dueAt).getTime() - Date.now();

  if (status === 'OVERDUE' || diffMs <= 0) {
    const overdueMs = Math.abs(diffMs);
    const overdueHours = Math.floor(overdueMs / (1000 * 3600));
    const overdueMins = Math.floor((overdueMs % (1000 * 3600)) / (1000 * 60));
    return {
      text: overdueHours > 0
        ? `Quá hạn ${overdueHours} giờ ${overdueMins} phút`
        : `Quá hạn ${overdueMins} phút`,
      isOverdue: true,
      isUrgent: true,
    };
  }

  const hours = Math.floor(diffMs / (1000 * 3600));
  const mins = Math.floor((diffMs % (1000 * 3600)) / (1000 * 60));
  const secs = Math.floor((diffMs % (1000 * 60)) / 1000);
  const isUrgent = diffMs < 2 * 3600 * 1000; // dưới 2 giờ

  return {
    text: hours > 0
      ? `Còn ${hours.toString().padStart(2, '0')} giờ ${mins.toString().padStart(2, '0')} phút`
      : `Còn ${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`,
    isOverdue: false,
    isUrgent,
  };
}

export const CommissionDebtCard: React.FC<CommissionDebtCardProps> = ({
  debt,
  onPay,
  isPaying = false,
  availableBalance = null,
}) => {
  const [countdown, setCountdown] = useState<CountdownState>(() =>
    computeCountdown(debt.dueAt, debt.status)
  );

  useEffect(() => {
    if (debt.status === 'PAID') return;

    const timer = setInterval(() => {
      setCountdown(computeCountdown(debt.dueAt, debt.status));
    }, 1000);

    return () => clearInterval(timer);
  }, [debt.dueAt, debt.status]);

  const isOverdue = debt.status === 'OVERDUE' || countdown.isOverdue;
  const isPaid = debt.status === 'PAID';
  const hasWalletBalance = availableBalance !== null && availableBalance !== undefined;
  const canPayFromWallet = hasWalletBalance && availableBalance >= debt.commissionAmount;

  return (
    <div
      className="card"
      style={{
        padding: '22px 24px',
        borderRadius: 16,
        background: '#ffffff',
        border: isOverdue
          ? '2px solid #EF4444'
          : isPaid
          ? '1px solid var(--border-hairline)'
          : '1px solid var(--border-strong)',
        boxShadow: isOverdue
          ? '0 4px 18px rgba(239, 68, 68, 0.12)'
          : '0 2px 10px rgba(0, 0, 0, 0.04)',
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
        transition: 'all 0.2s ease',
      }}
    >
      {/* Header: Mã ca + Tên dịch vụ & Badge trạng thái */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span
              style={{
                fontFamily: 'monospace',
                fontSize: 'var(--text-body)',
                fontWeight: 900,
                color: 'var(--navy, var(--ink-primary))',
                background: 'var(--surface-subtle)',
                padding: '2px 8px',
                borderRadius: 6,
              }}
            >
              {debt.bookingCode}
            </span>
            <span style={{ fontSize: 'var(--text-caption)', color: 'var(--text-secondary, var(--ink-secondary))' }}>
              (Ca thu tiền mặt trực tiếp)
            </span>
          </div>
          <h3
            style={{
              fontSize: 'var(--text-body-lg)',
              fontWeight: 800,
              color: 'var(--navy, var(--ink-primary))',
              margin: '6px 0 0',
            }}
          >
            {debt.serviceName}
          </h3>
        </div>

        {/* Trạng thái Badge */}
        <div>
          {isPaid ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                background: 'var(--success-soft)',
                color: 'var(--success)',
                border: '1px solid var(--success-border)',
                padding: '5px 12px',
                borderRadius: 999,
                fontSize: 'var(--text-caption)',
                fontWeight: 800,
              }}
            >
              <CheckCircle2 size={16} color="#16A34A" />
              <span>Đã xác nhận nộp</span>
            </span>
          ) : isOverdue ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                background: 'var(--alert-crimson-soft)',
                color: 'var(--alert-crimson-dark)',
                border: '1px solid var(--alert-crimson-border)',
                padding: '5px 12px',
                borderRadius: 999,
                fontSize: 'var(--text-caption)',
                fontWeight: 800,
              }}
            >
              <ShieldAlert size={16} color="#DC2626" />
              <span>Quá hạn — Tạm khóa nhận ca</span>
            </span>
          ) : countdown.isUrgent ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                background: 'var(--alert-crimson-soft)',
                color: 'var(--alert-crimson)',
                border: '1px solid var(--alert-crimson-border)',
                padding: '5px 12px',
                borderRadius: 999,
                fontSize: 'var(--text-caption)',
                fontWeight: 800,
              }}
            >
              <AlertTriangle size={15} color="#DC2626" />
              <span>Gấp: Sắp hết {COMMISSION_DUE_HOURS}h</span>
            </span>
          ) : (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                background: 'var(--accent-ochre-soft)',
                color: 'var(--accent-ochre-dark)',
                border: '1px solid var(--accent-ochre-border)',
                padding: '5px 12px',
                borderRadius: 999,
                fontSize: 'var(--text-caption)',
                fontWeight: 800,
              }}
            >
              <Clock size={15} color="#D97706" />
              <span>Chưa nộp hoa hồng</span>
            </span>
          )}
        </div>
      </div>

      {/* Grid 3 thông số chi tiết */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
          gap: 12,
          padding: '14px 16px',
          background: isOverdue ? 'var(--alert-crimson-soft)' : 'var(--surface-subtle)',
          borderRadius: 12,
          border: isOverdue ? '1px solid #FED7D7' : '1px solid var(--surface-subtle)',
        }}
      >
        {/* 1. Giá ca */}
        <div>
          <div style={{ fontSize: 'var(--text-caption)', color: 'var(--text-secondary, var(--ink-secondary))', fontWeight: 600 }}>
            Tiền mặt khách trả (Trong app)
          </div>
          <div
            style={{
              fontSize: 'var(--text-body-lg)',
              fontWeight: 800,
              color: 'var(--navy, var(--ink-primary))',
              marginTop: 4,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {formatVND(debt.bookingAmount)}
          </div>
        </div>

        {/* 2. Hoa hồng 15% */}
        <div>
          <div style={{ fontSize: 'var(--text-caption)', color: 'var(--text-secondary, var(--ink-secondary))', fontWeight: 600 }}>
            Hoa hồng {COMMISSION_PERCENT}% phải nộp
          </div>
          <div
            style={{
              fontSize: 'var(--text-title)',
              fontWeight: 900,
              color: isOverdue ? 'var(--alert-crimson)' : 'var(--brand-jade, var(--brand-jade))',
              marginTop: 4,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {formatVND(debt.commissionAmount)}
          </div>
        </div>

        {/* 3. Thời hạn nộp (24h) */}
        <div>
          <div style={{ fontSize: 'var(--text-caption)', color: 'var(--text-secondary, var(--ink-secondary))', fontWeight: 600 }}>
            {isPaid ? 'Thời gian thanh toán' : `Hạn nộp (${COMMISSION_DUE_HOURS}h sau ca)`}
          </div>
          <div
            style={{
              fontSize: 'var(--text-body)',
              fontWeight: 800,
              color: isPaid
                ? 'var(--success)'
                : isOverdue || countdown.isUrgent
                ? 'var(--alert-crimson)'
                : 'var(--accent-ochre-dark)',
              marginTop: 4,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {isPaid ? (
              <span>{debt.paidAt ? formatDateTime(debt.paidAt) : 'Đã nộp'}</span>
            ) : (
              <>
                {isOverdue ? (
                  <AlertCircle size={16} color="#DC2626" />
                ) : (
                  <Clock size={16} color={countdown.isUrgent ? 'var(--alert-crimson)' : 'var(--accent-ochre)'} />
                )}
                <span>{countdown.text}</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Footer / Nút nộp VietQR */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          paddingTop: 4,
        }}
      >
        <div style={{ fontSize: 'var(--text-caption)', color: 'var(--text-secondary, var(--ink-secondary))' }}>
          {isPaid ? (
            <span className="inline-icon-text" style={{ color: 'var(--success)', fontWeight: 600 }}>
              <CheckCircle2 size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>Đã gạch nợ hoàn tất · Ca đã chuyển sang trạng thái quyết toán</span>
            </span>
          ) : isOverdue ? (
            <span style={{ color: 'var(--alert-crimson)', fontWeight: 700 }}>
              {canPayFromWallet
                ? 'Ví khả dụng đủ số dư — có thể trừ thẳng từ ví hoặc nộp VietQR ngay để gỡ khóa'
                : 'Nộp ngay để gỡ khóa tài khoản và tiếp tục nhận ca mới'}
            </span>
          ) : canPayFromWallet ? (
            <span>
              Ví khả dụng đủ số dư ({formatVND(availableBalance!)}) — có thể <b>trừ thẳng từ ví</b> hoặc chuyển khoản VietQR
            </span>
          ) : hasWalletBalance ? (
            <span>
              Số dư ví khả dụng ({formatVND(availableBalance!)}) chưa đủ — vui lòng nộp qua VietQR kèm mã <b>{debt.bookingCode}</b>
            </span>
          ) : (
            <span>Nội dung chuyển khoản tự động kèm mã ca <b>{debt.bookingCode}</b></span>
          )}
        </div>

        {!isPaid && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onPay(debt)}
            disabled={isPaying}
            style={{
              padding: '10px 22px',
              fontSize: 'var(--text-body)',
              fontWeight: 800,
              borderRadius: 10,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              background: isOverdue ? 'var(--alert-crimson)' : undefined,
              borderColor: isOverdue ? 'var(--alert-crimson)' : undefined,
            }}
          >
            {canPayFromWallet ? <Wallet size={18} /> : <QrCode size={18} />}
            <span>
              {isOverdue
                ? 'Nộp ngay gỡ khóa'
                : canPayFromWallet
                ? 'Chọn cách nộp hoa hồng'
                : 'Nộp qua VietQR'}
            </span>
          </button>
        )}
      </div>
    </div>
  );
};
