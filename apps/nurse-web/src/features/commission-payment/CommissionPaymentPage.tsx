import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Info,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Wallet,
} from 'lucide-react';
import type { CommissionDebtDto, CommissionPaymentLinkDto } from '@healthcare-system/shared';
import { formatVND } from '../../lib/formatters';
import { ENABLE_PAYMENT_SIMULATOR, USE_MOCK_WALLET } from '../../lib/mock-flags';
import {
  clearCommissionDebtsMock,
  confirmCommissionPayment,
  getCommissionDebts,
  getCommissionPaymentLink,
  payCommissionFromWallet,
  resetCommissionDebtsMock,
} from './commission-payment.api';
import { mockAddCashCommissionDebt } from './commission-payment.mock';
import { CommissionDebtCard } from './components/CommissionDebtCard';
import { VietQrPanel } from '../wallet/components/VietQrPanel';
import { getWalletSummary } from '../wallet/wallet.api';
import { Modal, ModalCloseButton } from '../../components/Modal';
import { COMMISSION_DUE_HOURS, COMMISSION_PERCENT } from '../../lib/policy-text';

export const CommissionPaymentPage: React.FC = () => {
  const [debts, setDebts] = useState<CommissionDebtDto[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Active payment state
  const [availableBalance, setAvailableBalance] = useState<number | null>(null);
  const [payingDebt, setPayingDebt] = useState<CommissionDebtDto | null>(null);
  const [paymentLink, setPaymentLink] = useState<CommissionPaymentLinkDto | null>(null);
  const [loadingLink, setLoadingLink] = useState<boolean>(false);

  // Method picker modal state (when availableBalance >= debt.commissionAmount)
  const [methodPickerDebt, setMethodPickerDebt] = useState<CommissionDebtDto | null>(null);
  const [selectedMethod, setSelectedMethod] = useState<'WALLET' | 'VIETQR'>('WALLET');
  const [walletPaying, setWalletPaying] = useState<boolean>(false);
  const [walletPayError, setWalletPayError] = useState<string | null>(null);

  const loadDebts = useCallback(async () => {
    setLoading(true);
    setPageError(null);
    try {
      const [debtsRes, walletRes] = await Promise.all([
        getCommissionDebts(),
        getWalletSummary(),
      ]);
      if (debtsRes.success && debtsRes.data) {
        setDebts(debtsRes.data);
      } else {
        setPageError(debtsRes.error?.message || 'Không thể tải danh sách hoa hồng ca tiền mặt.');
      }
      if (walletRes.success && walletRes.data) {
        setAvailableBalance(walletRes.data.availableBalance);
      }
    } catch {
      setPageError('Lỗi kết nối khi tải danh sách nộp hoa hồng.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDebts();
  }, [loadDebts]);

  const openVietQrForDebt = async (debt: CommissionDebtDto) => {
    setLoadingLink(true);
    setPayingDebt(debt);
    setSuccessMessage(null);
    try {
      const res = await getCommissionPaymentLink(debt.bookingId);
      if (res.success && res.data) {
        setPaymentLink(res.data);
      } else {
        setPageError(res.error?.message || 'Không thể tạo mã VietQR cho ca này.');
        setPayingDebt(null);
      }
    } catch {
      setPageError('Lỗi kết nối khi lấy thông tin VietQR.');
      setPayingDebt(null);
    } finally {
      setLoadingLink(false);
    }
  };

  // Check wallet balance first: if sufficient, ask nurse to pick Wallet vs VietQR; otherwise go straight to VietQR
  const handleOpenPay = (debt: CommissionDebtDto) => {
    setPageError(null);
    setSuccessMessage(null);
    setWalletPayError(null);
    if (availableBalance !== null && availableBalance >= debt.commissionAmount) {
      setMethodPickerDebt(debt);
      setSelectedMethod('WALLET');
      return;
    }
    void openVietQrForDebt(debt);
  };

  const handleConfirmPaymentMethod = async () => {
    if (!methodPickerDebt) return;
    const debt = methodPickerDebt;

    if (selectedMethod === 'VIETQR') {
      setMethodPickerDebt(null);
      setWalletPayError(null);
      void openVietQrForDebt(debt);
      return;
    }

    setWalletPaying(true);
    setWalletPayError(null);
    try {
      const res = await payCommissionFromWallet(debt.bookingId);
      if (res.success && res.data?.success) {
        setMethodPickerDebt(null);
        if (typeof res.data.remainingAvailableBalance === 'number') {
          setAvailableBalance(res.data.remainingAvailableBalance);
        }
        setSuccessMessage(
          `Đã trừ ${formatVND(debt.commissionAmount)} từ ví khả dụng để nộp hoa hồng ca ${debt.bookingCode} thành công!`
        );
        await loadDebts();
      } else {
        setWalletPayError(
          res.error?.message ||
            'Không thể trừ hoa hồng từ ví lúc này. Bạn có thể chuyển sang nộp qua VietQR.'
        );
      }
    } catch {
      setWalletPayError(
        'Lỗi kết nối khi trừ từ ví khả dụng. Bạn có thể chuyển sang nộp qua VietQR.'
      );
    } finally {
      setWalletPaying(false);
    }
  };

  // Payment succeeded
  const handlePaymentSuccess = async () => {
    const paidAmount = payingDebt ? payingDebt.commissionAmount : 0;
    const bookingCode = payingDebt ? payingDebt.bookingCode : '';

    setPaymentLink(null);
    setPayingDebt(null);
    setSuccessMessage(
      `Đã xác nhận nộp ${formatVND(paidAmount)} hoa hồng cho ca ${bookingCode} thành công!`
    );

    await loadDebts();
  };

  // Manual confirmation in demo/mock
  const handleManualConfirm = async () => {
    if (!payingDebt) return;
    const res = await confirmCommissionPayment(payingDebt.bookingId);
    if (!res.success) {
      throw new Error(res.error?.message || 'Không thể xác nhận nộp hoa hồng');
    }
  };

  // Poll status handler
  const handlePollStatus = async (): Promise<boolean> => {
    if (!payingDebt) return false;
    const res = await getCommissionDebts();
    if (res.success && res.data) {
      const found = res.data.find(
        (d) => d.bookingId === payingDebt.bookingId || d.bookingCode === payingDebt.bookingCode
      );
      if (found && found.status === 'PAID') {
        return true;
      }
    }
    return false;
  };

  // Quick Mock Actions for testing
  const handleResetDefault = async () => {
    await resetCommissionDebtsMock();
    setSuccessMessage('Đã khôi phục dữ liệu mẫu: 1 quá hạn + 1 chưa nộp + 1 đã nộp.');
    await loadDebts();
  };

  const handleClearAll = async () => {
    await clearCommissionDebtsMock();
    setSuccessMessage('Đã xóa tất cả khoản nợ — kiểm thử trạng thái trống.');
    await loadDebts();
  };

  const handlePayOverdueQuick = async () => {
    const overdue = debts.find((d) => d.status === 'OVERDUE');
    if (!overdue) return;
    await confirmCommissionPayment(overdue.bookingId);
    setSuccessMessage(`Đã xác nhận nộp ${formatVND(overdue.commissionAmount)} (gỡ khóa tài khoản).`);
    await loadDebts();
  };

  const handleAddCashShift = async () => {
    mockAddCashCommissionDebt({
      bookingId: `bk-cash-${Date.now().toString().slice(-4)}`,
      bookingCode: `HC-2026-${Math.floor(1060 + Math.random() * 40)}`,
      serviceName: 'Chăm sóc người bệnh sau phẫu thuật tại nhà (4 giờ)',
      totalAmount: 500000,
    });
    setSuccessMessage('Đã thêm 1 ca tiền mặt mới: 500.000đ → hoa hồng 75.000đ (24h).');
    await loadDebts();
  };

  // Calculations
  const overdueDebts = debts.filter((d) => d.status === 'OVERDUE');
  const unpaidDebts = debts.filter((d) => d.status === 'UNPAID');
  const paidDebts = debts.filter((d) => d.status === 'PAID');

  const totalOwed = [...overdueDebts, ...unpaidDebts].reduce(
    (acc, cur) => acc + cur.commissionAmount,
    0
  );

  return (
    <div style={{ maxWidth: 1040, margin: '0 auto', padding: '16px 20px 48px' }}>
      {/* Breadcrumb */}
      <div style={{ marginBottom: 16 }}>
        <Link
          to="/wallet"
          className="btn btn-secondary btn-sm"
          style={{
            minHeight: 40,
            padding: '6px 14px',
            fontSize: 'var(--text-body)',
            fontWeight: 700,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            textDecoration: 'none',
            borderRadius: 10,
          }}
        >
          <ArrowLeft size={16} />
          <span>Quay lại ví &amp; thu nhập</span>
        </Link>
      </div>

      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: 16,
          marginBottom: 24,
        }}
      >
        <div>
          <h1
            style={{
              fontSize: 'var(--text-display)',
              fontWeight: 900,
              color: 'var(--navy, var(--ink-primary))',
              margin: 0,
            }}
          >
            Nộp hoa hồng ca tiền mặt
          </h1>
          <p
            style={{
              fontSize: 'var(--text-body)',
              color: 'var(--text-secondary, var(--ink-secondary))',
              margin: '6px 0 0',
            }}
          >
            Ca thanh toán tiền mặt trực tiếp: điều dưỡng nhận 100% từ khách và tự nộp {COMMISSION_PERCENT}% hoa hồng nền tảng trong {COMMISSION_DUE_HOURS} giờ.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={loadDebts}
          disabled={loading}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 18px',
            fontSize: 'var(--text-body)',
            fontWeight: 700,
            borderRadius: 12,
          }}
        >
          <RefreshCw size={17} className={loading ? 'spin' : ''} aria-hidden="true" />
          <span>Làm mới</span>
        </button>
      </div>

      {/* Thanh Demo Mock Tool (khi bật USE_MOCK_WALLET) */}
      {USE_MOCK_WALLET && (
        <div
          style={{
            padding: '12px 18px',
            background: 'var(--success-soft)',
            border: '1px solid var(--success-border)',
            borderRadius: 14,
            marginBottom: 20,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
            fontSize: 'var(--text-body)',
          }}
        >
          <div style={{ color: 'var(--success)', fontWeight: 800 }}>
            <b>Thử nghiệm kịch bản nộp hoa hồng (W03):</b>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleResetDefault}
              style={{ padding: '4px 10px', fontSize: 'var(--text-caption)', borderRadius: 8 }}
            >
              1. 3 khoản mẫu (1 quá hạn)
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handlePayOverdueQuick}
              disabled={overdueDebts.length === 0}
              style={{
                padding: '4px 10px',
                fontSize: 'var(--text-caption)',
                borderRadius: 8,
                borderColor: 'var(--alert-crimson)',
                color: 'var(--alert-crimson)',
              }}
            >
              2. Nộp nhanh ca quá hạn (Gỡ khóa)
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleAddCashShift}
              style={{ padding: '4px 10px', fontSize: 'var(--text-caption)', borderRadius: 8 }}
            >
              3. Thêm ca tiền mặt 500k
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleClearAll}
              style={{ padding: '4px 10px', fontSize: 'var(--text-caption)', borderRadius: 8 }}
            >
              4. Xóa hết nợ (Trạng thái trống)
            </button>
          </div>
        </div>
      )}

      {/* Thông báo thành công */}
      {successMessage && (
        <div
          className="card"
          style={{
            padding: '14px 18px',
            background: 'var(--success-soft)',
            borderColor: 'var(--success-border)',
            color: 'var(--success)',
            marginBottom: 20,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: 'var(--text-body)',
            fontWeight: 700,
          }}
        >
          <CheckCircle2 size={20} color="var(--success)" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Lỗi tải trang nếu có */}
      {pageError && (
        <div
          className="card"
          style={{
            padding: '16px 20px',
            background: 'var(--alert-crimson-soft)',
            borderColor: 'var(--alert-crimson-border)',
            color: 'var(--alert-crimson)',
            marginBottom: 20,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <AlertCircle size={22} />
            <span style={{ fontWeight: 700 }}>{pageError}</span>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={loadDebts}
            style={{ padding: '6px 14px', fontSize: 'var(--text-caption)' }}
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Banner cảnh báo khóa tài khoản nếu có khoản quá hạn */}
      {overdueDebts.length > 0 && (
        <div
          role="alert"
          style={{
            padding: '16px 20px',
            background: 'var(--alert-crimson-soft)',
            border: '2px solid var(--alert-crimson)',
            borderRadius: 14,
            marginBottom: 22,
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            boxShadow: '0 4px 14px rgba(220, 38, 38, 0.12)',
          }}
        >
          <ShieldAlert size={28} color="var(--alert-crimson)" style={{ flexShrink: 0 }} />
          <div style={{ flex: 1 }}>
            <h4
              style={{
                fontSize: 'var(--text-body-lg)',
                fontWeight: 900,
                color: 'var(--alert-crimson-dark)',
                margin: '0 0 3px',
              }}
            >
              Tài khoản đang bị tạm khóa nhận ca mới!
            </h4>
            <p style={{ fontSize: 'var(--text-body)', color: 'var(--alert-crimson)', margin: 0 }}>
              Bạn có <b>{overdueDebts.length} khoản hoa hồng</b> đã quá hạn 24 giờ kể từ thời điểm kết thúc ca.
              Vui lòng chuyển khoản hoa hồng qua VietQR bên dưới để hệ thống tự động gỡ khóa.
            </p>
          </div>
        </div>
      )}

      {/* Box Nguyên tắc & Pháp lý (Elder-friendly, độ tương phản cao) */}
      <div
        className="card"
        style={{
          padding: '18px 22px',
          background: 'var(--surface-subtle)',
          border: '1px solid var(--border-hairline)',
          borderRadius: 14,
          marginBottom: 24,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <Info size={19} color="var(--brand-jade, var(--brand-jade))" />
          <h3
            style={{
              fontSize: 'var(--text-body-lg)',
              fontWeight: 800,
              color: 'var(--navy, var(--ink-primary))',
              margin: 0,
            }}
          >
            Nguyên tắc minh bạch hoa hồng ca tiền mặt
          </h3>
        </div>
        <ul
          style={{
            margin: 0,
            paddingLeft: 22,
            fontSize: 'var(--text-body)',
            color: 'var(--text-secondary, var(--ink-secondary))',
            lineHeight: 1.6,
          }}
        >
          <li>
            <b>Hoa hồng {COMMISSION_PERCENT}% tính trên giá niêm yết trong app:</b> Mọi khoản tiền tip/bồi dưỡng khách cho thêm ngoài giá thỏa thuận thuộc về điều dưỡng, <b>không tính hoa hồng</b>.
          </li>
          <li>
            <b>Tuyệt đối không trừ vào tiền ký quỹ:</b> Hệ thống <b>không bao giờ</b> trích trừ từ tiền ký quỹ 300.000đ. Khi ví khả dụng còn đủ số dư, bạn có thể chọn <b>trừ thẳng vào ví</b> hoặc <b>chuyển khoản qua VietQR</b>.
          </li>
          <li>
            <b>Thời hạn nộp 24 giờ:</b> Đếm ngược tính từ lúc điều dưỡng bấm check-out. Quá 24 giờ, hệ thống tự động tạm khóa nhận ca mới cho tới khi nộp đủ.
          </li>
        </ul>
      </div>

      {/* 3 Thẻ thống kê nhanh */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 16,
          marginBottom: 24,
        }}
      >
        {/* Thẻ 1: Tổng nợ cần nộp */}
        <div
          className="card"
          style={{
            padding: '16px 20px',
            borderRadius: 14,
            background: totalOwed > 0 ? 'var(--accent-ochre-soft)' : 'var(--surface-subtle)',
            border: totalOwed > 0 ? '1px solid var(--accent-ochre-border)' : '1px solid var(--border-hairline)',
          }}
        >
          <div style={{ fontSize: 'var(--text-caption)', fontWeight: 600, color: 'var(--accent-ochre-dark)' }}>
            Tổng hoa hồng cần nộp
          </div>
          <div
            style={{
              fontSize: 'var(--text-headline)',
              fontWeight: 900,
              color: totalOwed > 0 ? 'var(--accent-ochre)' : 'var(--navy, var(--ink-primary))',
              marginTop: 4,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {formatVND(totalOwed)}
          </div>
          <div style={{ fontSize: 'var(--text-caption)', color: 'var(--accent-ochre)', marginTop: 4 }}>
            {overdueDebts.length + unpaidDebts.length} ca chờ thanh toán
          </div>
        </div>

        {/* Thẻ 2: Khoản quá hạn */}
        <div
          className="card"
          style={{
            padding: '16px 20px',
            borderRadius: 14,
            background: overdueDebts.length > 0 ? 'var(--alert-crimson-soft)' : 'var(--surface-subtle)',
            border: overdueDebts.length > 0 ? '1px solid var(--alert-crimson-border)' : '1px solid var(--border-hairline)',
          }}
        >
          <div
            style={{
              fontSize: 'var(--text-caption)',
              fontWeight: 600,
              color: overdueDebts.length > 0 ? 'var(--alert-crimson-dark)' : 'var(--text-secondary, var(--ink-secondary))',
            }}
          >
            Khoản quá hạn (&gt; {COMMISSION_DUE_HOURS}h)
          </div>
          <div
            style={{
              fontSize: 'var(--text-headline)',
              fontWeight: 900,
              color: overdueDebts.length > 0 ? 'var(--alert-crimson)' : 'var(--navy, var(--ink-primary))',
              marginTop: 4,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {overdueDebts.length} ca
          </div>
          <div
            style={{
              fontSize: 'var(--text-caption)',
              color: overdueDebts.length > 0 ? 'var(--alert-crimson)' : 'var(--text-secondary, var(--ink-secondary))',
              marginTop: 4,
            }}
          >
            {overdueDebts.length > 0 ? 'Gây khóa nhận ca' : 'Không có khoản quá hạn'}
          </div>
        </div>

        {/* Thẻ 3: Đã hoàn tất nộp */}
        <div
          className="card"
          style={{
            padding: '16px 20px',
            borderRadius: 14,
            background: 'var(--success-soft)',
            border: '1px solid var(--success-border)',
          }}
        >
          <div style={{ fontSize: 'var(--text-caption)', fontWeight: 600, color: 'var(--success)' }}>
            Đã nộp thành công
          </div>
          <div
            style={{
              fontSize: 'var(--text-headline)',
              fontWeight: 900,
              color: 'var(--success)',
              marginTop: 4,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {paidDebts.length} ca
          </div>
          <div style={{ fontSize: 'var(--text-caption)', color: 'var(--success)', marginTop: 4 }}>
            Đã quyết toán &amp; tích lũy điểm uy tín
          </div>
        </div>

        {/* Thẻ 4: Số dư ví khả dụng */}
        <div
          className="card"
          style={{
            padding: '16px 20px',
            borderRadius: 14,
            background: 'var(--brand-jade-soft)',
            border: '1px solid var(--success-border)',
          }}
        >
          <div style={{ fontSize: 'var(--text-caption)', fontWeight: 600, color: 'var(--brand-jade-hover)' }}>
            Ví khả dụng hiện có
          </div>
          <div
            style={{
              fontSize: 'var(--text-headline)',
              fontWeight: 900,
              color: 'var(--brand-jade)',
              marginTop: 4,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {availableBalance !== null ? formatVND(availableBalance) : '—'}
          </div>
          <div style={{ fontSize: 'var(--text-caption)', color: 'var(--brand-jade-hover)', marginTop: 4 }}>
            {availableBalance === null
              ? 'Đang kiểm tra số dư ví'
              : totalOwed > 0 && availableBalance >= totalOwed
              ? 'Đủ số dư — có thể trừ thẳng từ ví'
              : availableBalance > 0
              ? 'Có thể dùng trừ các ca đủ số dư'
              : 'Chưa có số dư khả dụng — nộp qua VietQR'}
          </div>
        </div>
      </div>

      {/* Modal/Panel VietQR khi bấm Nộp */}
      {paymentLink && payingDebt && (
        <div style={{ marginBottom: 26 }}>
          <VietQrPanel
            paymentLink={{
              amount: paymentLink.amount || payingDebt.commissionAmount,
              transferContent: paymentLink.transferContent,
              bankName: paymentLink.bankName ?? '',
              accountNumber: paymentLink.accountNumber ?? '',
              expiresAt: paymentLink.dueTime || payingDebt.dueAt,
              qrImageUrl: paymentLink.qrCode,
            }}
            title={`Mã VietQR nộp hoa hồng · Ca ${payingDebt.bookingCode}`}
            successTitle="Nộp hoa hồng thành công!"
            successMessage={`Hệ thống đã nhận ${formatVND(
              payingDebt.commissionAmount
            )} và gạch nợ hoa hồng cho ca ${payingDebt.bookingCode}.`}
            onSuccess={handlePaymentSuccess}
            onClose={() => {
              setPaymentLink(null);
              setPayingDebt(null);
            }}
            onRecreate={() => openVietQrForDebt(payingDebt)}
            onPollStatus={handlePollStatus}
            allowOverdue
            onManualConfirm={
              USE_MOCK_WALLET || ENABLE_PAYMENT_SIMULATOR ? handleManualConfirm : undefined
            }
          />
        </div>
      )}

      {/* Danh sách các khoản nợ hoa hồng */}
      <div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 16,
          }}
        >
          <h2
            style={{
              fontSize: 'var(--text-title)',
              fontWeight: 900,
              color: 'var(--navy, var(--ink-primary))',
              margin: 0,
            }}
          >
            Danh sách khoản nộp ({debts.length})
          </h2>
          <span style={{ fontSize: 'var(--text-caption)', color: 'var(--text-secondary, var(--ink-secondary))' }}>
            Sắp xếp: Quá hạn → Sắp hết hạn → Đã hoàn tất
          </span>
        </div>

        {loading ? (
          <div
            className="card"
            role="status"
            style={{
              padding: '48px 24px',
              textAlign: 'center',
              borderRadius: 16,
              background: '#ffffff',
              color: 'var(--ink-secondary, var(--ink-secondary))',
            }}
          >
            Đang tải danh sách khoản nộp hoa hồng...
          </div>
        ) : debts.length === 0 ? (
          /* Trạng thái trống (Test #5) */
          <div
            className="card"
            style={{
              padding: '48px 24px',
              textAlign: 'center',
              borderRadius: 16,
              background: '#ffffff',
              border: '1px dashed var(--border-strong)',
            }}
          >
            <CheckCircle2 size={54} color="#16A34A" style={{ margin: '0 auto 16px' }} />
            <h3
              style={{
                fontSize: 'var(--text-title)',
                fontWeight: 900,
                color: 'var(--navy, var(--ink-primary))',
                margin: '0 0 8px',
              }}
            >
              Không có khoản hoa hồng nào cần nộp!
            </h3>
            <p
              style={{
                fontSize: 'var(--text-body)',
                color: 'var(--text-secondary, var(--ink-secondary))',
                maxWidth: 520,
                margin: '0 auto 20px',
                lineHeight: 1.5,
              }}
            >
              Bạn đã hoàn thành mọi nghĩa vụ hoa hồng ca tiền mặt. Tài khoản đang ở trạng thái tốt và sẵn sàng nhận mọi ca mới trên hệ thống.
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 12 }}>
              <Link to="/jobs" className="btn btn-primary" style={{ padding: '10px 22px' }}>
                <span>Xem ca trực mới</span>
              </Link>
              <Link to="/wallet" className="btn btn-secondary" style={{ padding: '10px 22px' }}>
                <span>Về ví chính</span>
              </Link>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {debts.map((debt) => (
              <CommissionDebtCard
                key={debt.bookingId}
                debt={debt}
                onPay={handleOpenPay}
                availableBalance={availableBalance}
                isPaying={loadingLink && payingDebt?.bookingId === debt.bookingId}
              />
            ))}
          </div>
        )}
      </div>

      {/* Modal chọn hình thức nộp hoa hồng khi ví khả dụng đủ tiền */}
      <Modal
        open={Boolean(methodPickerDebt)}
        onClose={() => {
          if (!walletPaying) {
            setMethodPickerDebt(null);
            setWalletPayError(null);
          }
        }}
        titleId="commission-method-title"
        maxWidth={540}
        closeOnBackdrop={!walletPaying}
      >
        {methodPickerDebt && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <div>
                <h2
                  id="commission-method-title"
                  style={{
                    margin: 0,
                    fontSize: 'var(--text-title)',
                    fontWeight: 900,
                    color: 'var(--ink-primary)',
                  }}
                >
                  Chọn cách nộp hoa hồng
                </h2>
                <p
                  style={{
                    margin: '4px 0 0',
                    fontSize: 'var(--text-body)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  Ca <b>{methodPickerDebt.bookingCode}</b> · Cần nộp{' '}
                  <b style={{ color: 'var(--brand-jade)' }}>
                    {formatVND(methodPickerDebt.commissionAmount)}
                  </b>
                </p>
              </div>
              <ModalCloseButton
                onClick={() => {
                  if (!walletPaying) {
                    setMethodPickerDebt(null);
                    setWalletPayError(null);
                  }
                }}
              />
            </div>

            <div
              role="radiogroup"
              aria-label="Phương thức nộp hoa hồng"
              style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
            >
              <button
                type="button"
                role="radio"
                aria-checked={selectedMethod === 'WALLET'}
                disabled={walletPaying}
                onClick={() => {
                  setSelectedMethod('WALLET');
                  setWalletPayError(null);
                }}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  justifyContent: 'flex-start',
                  alignItems: 'flex-start',
                  padding: '14px 16px',
                  borderRadius: 12,
                  border:
                    selectedMethod === 'WALLET'
                      ? '2px solid var(--brand-jade)'
                      : '1px solid var(--border-hairline)',
                  background:
                    selectedMethod === 'WALLET'
                      ? 'var(--brand-jade-soft)'
                      : 'var(--surface-paper)',
                  display: 'flex',
                  gap: 12,
                }}
              >
                <Wallet
                  size={22}
                  color={
                    selectedMethod === 'WALLET'
                      ? 'var(--brand-jade)'
                      : 'var(--ink-secondary)'
                  }
                  style={{ marginTop: 2 }}
                />
                <div style={{ flex: 1 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      flexWrap: 'wrap',
                    }}
                  >
                    <span
                      style={{
                        fontSize: 'var(--text-body-lg)',
                        fontWeight: 800,
                        color: 'var(--ink-primary)',
                      }}
                    >
                      Trừ thẳng từ ví khả dụng
                    </span>
                    <span className="status-pill status-pill--jade">Khuyên dùng</span>
                  </div>
                  <div
                    style={{
                      fontSize: 'var(--text-caption)',
                      color: 'var(--ink-secondary)',
                      marginTop: 4,
                      lineHeight: 1.5,
                      fontWeight: 500,
                    }}
                  >
                    Số dư hiện tại: <b>{formatVND(availableBalance ?? 0)}</b> → Sau khi trừ còn{' '}
                    <b>
                      {formatVND(
                        Math.max(0, (availableBalance ?? 0) - methodPickerDebt.commissionAmount)
                      )}
                    </b>
                    . Gạch nợ ngay lập tức, không đụng tiền ký quỹ.
                  </div>
                </div>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={selectedMethod === 'VIETQR'}
                disabled={walletPaying}
                onClick={() => {
                  setSelectedMethod('VIETQR');
                  setWalletPayError(null);
                }}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  justifyContent: 'flex-start',
                  alignItems: 'flex-start',
                  padding: '14px 16px',
                  borderRadius: 12,
                  border:
                    selectedMethod === 'VIETQR'
                      ? '2px solid var(--brand-jade)'
                      : '1px solid var(--border-hairline)',
                  background:
                    selectedMethod === 'VIETQR'
                      ? 'var(--brand-jade-soft)'
                      : 'var(--surface-paper)',
                  display: 'flex',
                  gap: 12,
                }}
              >
                <QrCode
                  size={22}
                  color={
                    selectedMethod === 'VIETQR'
                      ? 'var(--brand-jade)'
                      : 'var(--ink-secondary)'
                  }
                  style={{ marginTop: 2 }}
                />
                <div style={{ flex: 1 }}>
                  <div
                    style={{
                      fontSize: 'var(--text-body-lg)',
                      fontWeight: 800,
                      color: 'var(--ink-primary)',
                    }}
                  >
                    Chuyển khoản qua mã VietQR
                  </div>
                  <div
                    style={{
                      fontSize: 'var(--text-caption)',
                      color: 'var(--ink-secondary)',
                      marginTop: 4,
                      lineHeight: 1.5,
                      fontWeight: 500,
                    }}
                  >
                    Giữ nguyên số dư ví khả dụng và chuyển khoản từ ứng dụng ngân hàng với mã ca{' '}
                    <b>{methodPickerDebt.bookingCode}</b>.
                  </div>
                </div>
              </button>
            </div>

            {walletPayError && (
              <div className="ui-alert-banner ui-alert-banner--danger" role="alert" style={{ marginBottom: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1 }}>
                  <AlertCircle size={18} />
                  <span>{walletPayError}</span>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    const target = methodPickerDebt;
                    setMethodPickerDebt(null);
                    setWalletPayError(null);
                    void openVietQrForDebt(target);
                  }}
                >
                  Chuyển sang VietQR
                </button>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={walletPaying}
                onClick={() => {
                  setMethodPickerDebt(null);
                  setWalletPayError(null);
                }}
              >
                Hủy
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={walletPaying}
                onClick={() => void handleConfirmPaymentMethod()}
              >
                {walletPaying
                  ? 'Đang trừ từ ví...'
                  : selectedMethod === 'WALLET'
                  ? `Xác nhận trừ ${formatVND(methodPickerDebt.commissionAmount)}`
                  : 'Tiếp tục mở mã VietQR'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
