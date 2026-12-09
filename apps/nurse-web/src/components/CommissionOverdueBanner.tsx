import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Clock, ShieldAlert } from 'lucide-react';
import { getCommissionDebts } from '../features/commission-payment/commission-payment.api';
import { getWalletSummary } from '../features/wallet/wallet.api';
import { formatVND } from '../lib/formatters';
import { COMMISSION_DUE_HOURS } from '../lib/policy-text';

export const CommissionOverdueBanner: React.FC = () => {
  const location = useLocation();
  const [hasOverdue, setHasOverdue] = useState<boolean>(false);
  const [overdueCount, setOverdueCount] = useState<number>(0);
  const [unpaidCount, setUnpaidCount] = useState<number>(0);
  const [unpaidTotal, setUnpaidTotal] = useState<number>(0);

  useEffect(() => {
    let cancelled = false;

    Promise.all([getCommissionDebts(), getWalletSummary()])
      .then(([debtsRes, walletRes]) => {
        if (cancelled) return;

        let overdueFound = false;
        let oCount = 0;
        let uCount = 0;
        let uTotal = 0;

        if (debtsRes.success && debtsRes.data) {
          const overdues = debtsRes.data.filter((d) => d.status === 'OVERDUE');
          const unpaids = debtsRes.data.filter((d) => d.status === 'UNPAID');
          if (overdues.length > 0) {
            overdueFound = true;
            oCount = overdues.length;
          }
          uCount = unpaids.length;
          uTotal = unpaids.reduce((sum, d) => sum + d.commissionAmount, 0);
        }

        if (
          walletRes.success &&
          walletRes.data &&
          walletRes.data.suspendedReason === 'COMMISSION_OVERDUE'
        ) {
          overdueFound = true;
        }

        setHasOverdue(overdueFound);
        setOverdueCount(oCount);
        setUnpaidCount(uCount);
        setUnpaidTotal(uTotal);
      })
      .catch(() => {
        // ignore background fetch error
      });

    return () => {
      cancelled = true;
    };
  }, [location.pathname]);

  if (!hasOverdue && unpaidCount === 0) return null;

  if (!hasOverdue && unpaidCount > 0) {
    return (
      <div
        role="status"
        style={{
          background: 'var(--accent-ochre-soft)',
          color: 'var(--accent-ochre-dark)',
          borderBottom: '1px solid var(--accent-ochre-border)',
          padding: '10px 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexWrap: 'wrap',
          gap: 12,
          fontSize: 'var(--text-body)',
          fontWeight: 700,
          zIndex: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Clock size={18} color="var(--accent-ochre)" aria-hidden="true" />
          <span>
            Bạn có {unpaidCount} ca tiền mặt chưa nộp hoa hồng ({formatVND(unpaidTotal)}) — vui lòng nộp trong hạn {COMMISSION_DUE_HOURS}h để tránh khóa nhận ca.
          </span>
        </div>

        <Link
          to="/wallet/commission"
          style={{
            color: 'var(--surface-paper)',
            background: 'var(--accent-ochre)',
            minHeight: 40,
            padding: '4px 14px',
            borderRadius: 8,
            textDecoration: 'none',
            fontWeight: 800,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <span>Nộp ngay</span>
          <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </div>
    );
  }

  return (
    <div
      role="alert"
      style={{
        background: 'var(--alert-crimson)',
        color: '#ffffff',
        padding: '10px 20px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexWrap: 'wrap',
        gap: 12,
        fontSize: 'var(--text-body)',
        fontWeight: 700,
        boxShadow: '0 2px 10px rgba(220, 38, 38, 0.3)',
        zIndex: 0,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <ShieldAlert size={20} color="#FECACA" aria-hidden="true" />
        <span>
          Quá hạn nộp hoa hồng — tài khoản tạm khóa nhận ca
          {overdueCount > 0 ? ` (${overdueCount} ca quá hạn ${COMMISSION_DUE_HOURS}h)` : ''}.
        </span>
      </div>

      <Link
        to="/wallet/commission"
        style={{
          color: '#ffffff',
          background: 'rgba(255, 255, 255, 0.22)',
          minHeight: 44,
          padding: '4px 16px',
          borderRadius: 8,
          textDecoration: 'none',
          fontWeight: 800,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          border: '1px solid rgba(255, 255, 255, 0.4)',
        }}
      >
        <span>Nộp ngay</span>
        <ArrowRight size={14} aria-hidden="true" />
      </Link>
    </div>
  );
};
