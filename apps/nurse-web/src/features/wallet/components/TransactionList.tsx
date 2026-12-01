import React from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  CreditCard,
  FileText,
  Inbox,
  RefreshCw,
  RotateCcw,
  Shield,
} from 'lucide-react';
import { TxType } from '@healthcare-system/shared';
import type { WalletTransactionDto } from '@healthcare-system/shared';
import { formatDateTime, formatVND } from '../../../lib/formatters';
import { COMMISSION_PERCENT } from '../../../lib/policy-text';

export interface TransactionListProps {
  transactions: WalletTransactionDto[];
  activeFilter: string;
  onFilterChange: (filter: string) => void;
  onLoadMore?: () => void;
  hasMore?: boolean;
  loadingMore?: boolean;
}

interface TxMeta {
  icon: React.ReactNode;
  ticClass: string;
  title: string;
  badgeLabel: string;
}

function getTxMeta(tx: WalletTransactionDto): TxMeta {
  switch (tx.type) {
    case TxType.ESCROW_RELEASE:
      return {
        icon: <CheckCircle2 size={20} color="var(--brand-jade, #166B58)" aria-hidden="true" />,
        ticClass: 'tic',
        title: tx.bookingCode ? `Quyết toán ca ${tx.bookingCode}` : 'Quyết toán ca làm việc',
        badgeLabel: 'Ví khả dụng',
      };
    case TxType.DEPOSIT_WITHHOLD:
      return {
        icon: <Shield size={20} color="var(--info)" aria-hidden="true" />,
        ticClass: 'tic pending',
        title: tx.bookingCode
          ? `Giữ lại vào ký quỹ (ân hạn) ca ${tx.bookingCode}`
          : 'Giữ lại vào ký quỹ (ân hạn)',
        badgeLabel: 'Ví ký quỹ',
      };
    case TxType.WITHDRAW:
      return {
        icon: <Building2 size={20} color="var(--brand-jade, var(--brand-jade))" aria-hidden="true" />,
        ticClass: 'tic',
        title: 'Rút tiền về ngân hàng',
        badgeLabel: 'Chuyển khoản',
      };
    case TxType.COMMISSION_PAYMENT:
      return {
        icon: <CreditCard size={20} color="var(--accent-ochre)" aria-hidden="true" />,
        ticClass: 'tic pending',
        title: tx.bookingCode
          ? `Nộp hoa hồng ca tiền mặt ${tx.bookingCode}`
          : `Nộp hoa hồng sàn ${COMMISSION_PERCENT}%`,
        badgeLabel: 'Hoa hồng ca',
      };
    case TxType.PENALTY_DEDUCT:
      return {
        icon: <AlertTriangle size={20} color="var(--alert-crimson)" aria-hidden="true" />,
        ticClass: 'tic rejected',
        title: tx.bookingCode ? `Phạt vi phạm SLA ca ${tx.bookingCode}` : 'Phạt trừ ký quỹ SLA',
        badgeLabel: 'Trừ ký quỹ',
      };
    case TxType.PENALTY_REVERSAL:
      return {
        icon: <RotateCcw size={20} color="var(--brand-jade, var(--brand-jade))" aria-hidden="true" />,
        ticClass: 'tic',
        title: tx.bookingCode
          ? `Hoàn lại khoản phạt ca ${tx.bookingCode}`
          : 'Hoàn lại khoản phạt ký quỹ',
        badgeLabel: 'Cộng ký quỹ',
      };
    case TxType.TOPUP:
      return {
        icon: <Shield size={20} color="var(--brand-jade, var(--brand-jade))" aria-hidden="true" />,
        ticClass: 'tic',
        title: 'Nạp ký quỹ qua VietQR',
        badgeLabel: 'Ví ký quỹ',
      };
    case TxType.DEPOSIT_REFUND:
      return {
        icon: <RefreshCw size={20} color="var(--brand-jade, var(--brand-jade))" aria-hidden="true" />,
        ticClass: 'tic',
        title: 'Hoàn ký quỹ khi đóng tài khoản',
        badgeLabel: 'Chi hoàn',
      };
    default:
      return {
        icon: <FileText size={20} color="var(--text-secondary, var(--ink-secondary))" aria-hidden="true" />,
        ticClass: 'tic',
        title: tx.description || 'Giao dịch ví',
        badgeLabel: 'Giao dịch',
      };
  }
}

export const TransactionList: React.FC<TransactionListProps> = ({
  transactions,
  activeFilter,
  onFilterChange,
  onLoadMore,
  hasMore = false,
  loadingMore = false,
}) => {
  const filterTabs = [
    { key: 'ALL', label: 'Tất cả' },
    { key: 'SETTLE', label: 'Quyết toán' },
    { key: 'PENALTY', label: 'Phạt' },
    { key: 'WITHDRAW', label: 'Rút tiền' },
    { key: 'DEPOSIT', label: 'Ký quỹ' },
  ];

  return (
    <div className="card" style={{ padding: '22px 24px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h3 style={{ color: 'var(--navy, var(--ink-primary))', fontSize: 'var(--text-title)', margin: 0, fontWeight: 800 }}>
            Lịch sử giao dịch
          </h3>
          <p style={{ fontSize: 'var(--text-body)', color: 'var(--text-secondary, var(--ink-secondary))', margin: '4px 0 0' }}>
            Sổ cái minh bạch, ghi nhận liên tục — không sửa, không xóa
          </p>
        </div>
      </div>

      {/* Toolbar bộ lọc loại giao dịch */}
      <div
        className="toolbar"
        style={{
          borderTop: 0,
          padding: '14px 0 12px',
          display: 'flex',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        {filterTabs.map((tab) => {
          const isActive = activeFilter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              className={isActive ? 'btn btn-primary' : 'btn btn-secondary'}
              onClick={() => onFilterChange(tab.key)}
              style={{
                padding: '6px 16px',
                fontSize: 'var(--text-body)',
                fontWeight: isActive ? 900 : 500,
                borderRadius: 8,
                borderWidth: isActive ? 2 : 1,
                cursor: 'pointer',
                letterSpacing: isActive ? '0.02em' : 'normal',
                boxShadow: isActive ? '0 2px 6px rgba(22, 107, 88, 0.25)' : 'none',
                transform: isActive ? 'scale(1.02)' : 'none',
                transition: 'all 0.15s ease',
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Danh sách giao dịch */}
      {transactions.length === 0 ? (
        <div
          style={{
            padding: '36px 16px',
            textAlign: 'center',
            color: 'var(--text-secondary, var(--ink-secondary))',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}>
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: '50%',
                background: 'var(--surface-subtle, var(--surface-subtle))',
                display: 'grid',
                placeItems: 'center',
                color: 'var(--text-secondary, var(--ink-secondary))',
              }}
            >
              <Inbox size={28} />
            </div>
          </div>
          <p style={{ fontWeight: 800, fontSize: 'var(--text-body-lg)', color: 'var(--navy, var(--ink-primary))', margin: 0 }}>
            Chưa có giao dịch nào phù hợp
          </p>
          <p style={{ fontSize: 'var(--text-body)', margin: '6px 0 0' }}>
            Các biến động số dư khi quyết toán, rút tiền hoặc nạp ký quỹ sẽ hiển thị tại đây.
          </p>
        </div>
      ) : (
        <div
          className="hover-scroll"
          style={{
            display: 'flex',
            flexDirection: 'column',
            maxHeight: 460,
            overflowY: 'auto',
            paddingRight: 4,
          }}
        >
          {transactions.map((tx) => {
            const meta = getTxMeta(tx);
            const isPositive = tx.amount > 0;
            const isNegative = tx.amount < 0;

            return (
              <div key={tx.id} className="tx-row">
                <span className={meta.ticClass} aria-hidden="true">
                  {meta.icon}
                </span>

                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <b style={{ color: 'var(--navy, var(--ink-primary))', fontSize: 'var(--text-body)' }}>{meta.title}</b>
                    <span
                      style={{
                        fontSize: 'var(--text-caption)',
                        fontWeight: 700,
                        padding: '2px 7px',
                        borderRadius: 6,
                        background: 'var(--surface-subtle, var(--surface-subtle))',
                        color: 'var(--text-secondary, var(--ink-secondary))',
                      }}
                    >
                      {meta.badgeLabel}
                    </span>
                  </div>

                  <p
                    style={{
                      margin: '4px 0 0',
                      color: 'var(--text-secondary, var(--ink-secondary))',
                      fontSize: 'var(--text-body)',
                      lineHeight: 1.4,
                    }}
                  >
                    {tx.description}
                  </p>

                  <div
                    style={{
                      marginTop: 4,
                      fontSize: 'var(--text-caption)',
                      color: 'var(--muted, var(--border-strong))',
                    }}
                  >
                    {formatDateTime(tx.createdAt)}
                  </div>
                </div>

                <div
                  className={`amt ${isNegative ? 'neg' : isPositive ? 'pos' : ''}`}
                  style={{
                    fontSize: 'var(--text-body-lg)',
                    fontWeight: 900,
                    textAlign: 'right',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {isPositive && '+'}
                  {formatVND(tx.amount)}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Nút Xem thêm / Phân trang */}
      {hasMore && (
        <div style={{ marginTop: 18, textAlign: 'center' }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onLoadMore}
            disabled={loadingMore}
            style={{
              padding: '10px 24px',
              fontSize: 'var(--text-body)',
              fontWeight: 700,
              borderRadius: 10,
              cursor: 'pointer',
            }}
          >
            {loadingMore ? 'Đang tải thêm...' : 'Xem thêm giao dịch cũ hơn'}
          </button>
        </div>
      )}
    </div>
  );
};
