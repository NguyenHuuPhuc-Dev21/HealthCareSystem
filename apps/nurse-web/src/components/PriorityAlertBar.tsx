import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Info,
  MapPinOff,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { DepositRefundStatus, type DepositStatusDto } from '@healthcare-system/shared';
import { getCommissionDebts } from '../features/commission-payment/commission-payment.api';
import { getDepositStatus, getRefundRequest } from '../features/wallet/deposit.api';
import { getWalletSummary } from '../features/wallet/wallet.api';
import { getLastPosition, subscribeLiveLocation } from '../lib/location';
import { COMMISSION_DUE_HOURS } from '../lib/policy-text';

type LocationProblem = 'denied' | 'unavailable' | 'unsupported' | null;
type AlertTone = 'critical' | 'warning' | 'info' | 'neutral';

interface PriorityAlertItem {
  id: string;
  tone: AlertTone;
  role: 'alert' | 'status';
  icon: React.ReactNode;
  message: React.ReactNode;
  action?: React.ReactNode;
  dismissible?: {
    label: string;
    onDismiss: () => void;
  };
}

const DISMISS_GRACE_KEY = 'carenest_dismiss_grace_banner_session';

/**
 * Thanh cảnh báo toàn cục hợp nhất (PriorityAlertBar):
 * - Chỉ hiển thị 1 cảnh báo ưu tiên cao nhất (Nợ hoa hồng quá hạn -> Đóng tài khoản -> Ký quỹ thiếu -> Tắt GPS -> Giai đoạn làm quen)
 * - Khi có nhiều cảnh báo đồng thời, hiển thị nút "+N cảnh báo khác" để mở rộng khi cần, tránh chồng 3-4 banner che màn hình.
 */
export const PriorityAlertBar: React.FC = () => {
  const location = useLocation();
  const [hasOverdue, setHasOverdue] = useState(false);
  const [overdueCount, setOverdueCount] = useState(0);
  const [depositStatus, setDepositStatus] = useState<DepositStatusDto | null>(null);
  const [hasClosingRequest, setHasClosingRequest] = useState(false);
  const [dismissedGrace, setDismissedGrace] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return sessionStorage.getItem(DISMISS_GRACE_KEY) === 'true';
  });
  const [locationProblem, setLocationProblem] = useState<LocationProblem>(null);
  const [locationCheckKey, setLocationCheckKey] = useState(0);
  const [expanded, setExpanded] = useState(false);

  // 1. Kiểm tra nợ hoa hồng & trạng thái ký quỹ khi đổi route
  useEffect(() => {
    let cancelled = false;

    Promise.all([getCommissionDebts(), getWalletSummary(), getDepositStatus(), getRefundRequest()])
      .then(([debtsRes, walletRes, depositRes, refundRes]) => {
        if (cancelled) return;

        let overdueFound = false;
        let count = 0;
        if (debtsRes.success && debtsRes.data) {
          const overdues = debtsRes.data.filter((d) => d.status === 'OVERDUE');
          if (overdues.length > 0) {
            overdueFound = true;
            count = overdues.length;
          }
        }
        if (walletRes.success && walletRes.data?.suspendedReason === 'COMMISSION_OVERDUE') {
          overdueFound = true;
        }
        setHasOverdue(overdueFound);
        setOverdueCount(count);

        if (depositRes.success && depositRes.data) {
          setDepositStatus(depositRes.data);
        }
        setHasClosingRequest(
          Boolean(
            refundRes.success &&
              refundRes.data &&
              refundRes.data.status !== DepositRefundStatus.CANCELLED,
          ),
        );
      })
      .catch(() => {
        // Bỏ qua lỗi nền để không chặn thao tác chính
      });

    return () => {
      cancelled = true;
    };
  }, [location.pathname]);

  // 2. Theo dõi trạng thái GPS / quyền vị trí
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationProblem('unsupported');
      return;
    }
    let alive = true;
    const unsubscribe = subscribeLiveLocation(() => {
      if (alive) setLocationProblem(null);
    });

    let permStatus: PermissionStatus | null = null;
    const onChange = () => {
      if (!alive || !permStatus) return;
      if (permStatus.state === 'denied') setLocationProblem('denied');
      else setLocationCheckKey((k) => k + 1);
    };
    navigator.permissions
      ?.query({ name: 'geolocation' as PermissionName })
      .then((s) => {
        permStatus = s;
        if (!alive) return;
        if (s.state === 'denied') setLocationProblem('denied');
        s.addEventListener('change', onChange);
      })
      .catch(() => undefined);

    navigator.geolocation.getCurrentPosition(
      () => {
        if (alive) setLocationProblem(null);
      },
      (err) => {
        if (!alive) return;
        if (err.code === err.PERMISSION_DENIED) setLocationProblem('denied');
        else if (!getLastPosition()) setLocationProblem('unavailable');
      },
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 5 * 60_000 },
    );

    return () => {
      alive = false;
      unsubscribe();
      permStatus?.removeEventListener('change', onChange);
    };
  }, [locationCheckKey]);

  const alerts = useMemo<PriorityAlertItem[]>(() => {
    const list: PriorityAlertItem[] = [];

    // Ưu tiên 1: Nợ hoa hồng quá hạn (khóa nhận ca)
    if (hasOverdue) {
      list.push({
        id: 'commission-overdue',
        tone: 'critical',
        role: 'alert',
        icon: <ShieldAlert size={19} strokeWidth={1.75} aria-hidden="true" />,
        message: (
          <>
            Quá hạn nộp hoa hồng — tài khoản tạm khóa nhận ca
            {overdueCount > 0 ? ` (${overdueCount} ca quá hạn ${COMMISSION_DUE_HOURS}h)` : ''}.
          </>
        ),
        action: (
          <Link to="/wallet/commission" className="priority-alert-cta">
            <span>Nộp ngay</span>
            <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
          </Link>
        ),
      });
    }

    // Ưu tiên 2: Đang đóng tài khoản / ngừng hợp tác
    if (depositStatus && hasClosingRequest) {
      list.push({
        id: 'account-closing',
        tone: 'neutral',
        role: 'alert',
        icon: <Info size={18} strokeWidth={1.75} aria-hidden="true" />,
        message: 'Bạn đã gửi yêu cầu ngừng hợp tác và hiện không nhận ca mới.',
        action: (
          <Link to="/wallet/deposit" className="priority-alert-link">
            <span>Xem tiến độ hoàn ký quỹ</span>
            <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" />
          </Link>
        ),
      });
    } else if (depositStatus && !depositStatus.canAcceptTransfer && depositStatus.shortfall > 0) {
      // Ưu tiên 3: Thiếu ký quỹ
      list.push({
        id: 'deposit-shortfall',
        tone: 'critical',
        role: 'alert',
        icon: <ShieldAlert size={19} strokeWidth={1.75} aria-hidden="true" />,
        message: 'Chưa đủ ký quỹ — bạn chưa thể nhận thêm ca mới trên hệ thống.',
        action: (
          <Link to="/wallet/deposit" className="priority-alert-cta">
            <span>Nạp ngay</span>
            <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
          </Link>
        ),
      });
    }

    // Ưu tiên 4: Chưa bật định vị / chặn quyền vị trí
    if (locationProblem) {
      const hint =
        locationProblem === 'denied'
          ? 'Bấm biểu tượng ổ khóa trên thanh địa chỉ → Vị trí → Cho phép, rồi bấm "Thử lại".'
          : locationProblem === 'unsupported'
            ? 'Trình duyệt không hỗ trợ định vị — hãy dùng Chrome, Edge hoặc Safari bản mới.'
            : 'Kiểm tra đã bật định vị (GPS / Location) trên thiết bị rồi bấm "Thử lại".';

      list.push({
        id: 'location-off',
        tone: 'warning',
        role: 'alert',
        icon: <MapPinOff size={19} strokeWidth={1.75} aria-hidden="true" />,
        message: (
          <>
            Chưa có vị trí GPS (Bảng việc chỉ hiện ca trong 10 km). {hint}
          </>
        ),
        action:
          locationProblem !== 'unsupported' ? (
            <button
              type="button"
              className="priority-alert-cta"
              onClick={() => setLocationCheckKey((k) => k + 1)}
            >
              <RefreshCw size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>Thử lại</span>
            </button>
          ) : undefined,
      });
    }

    // Ưu tiên 5: Giai đoạn làm quen (ân hạn ký quỹ, có thể ẩn theo phiên)
    if (
      depositStatus &&
      !hasClosingRequest &&
      !(!depositStatus.canAcceptTransfer && depositStatus.shortfall > 0) &&
      depositStatus.grace.active &&
      !dismissedGrace
    ) {
      const remainingShifts = Math.max(
        0,
        depositStatus.grace.maxShifts - depositStatus.grace.shiftsUsed,
      );
      list.push({
        id: 'deposit-grace',
        tone: 'info',
        role: 'status',
        icon: <Sparkles size={18} strokeWidth={1.75} aria-hidden="true" />,
        message: (
          <>
            Giai đoạn làm quen: còn <strong>{remainingShifts} ca chuyển khoản</strong> (trích 30%
            vào ký quỹ).
          </>
        ),
        action: (
          <Link to="/wallet/deposit" className="priority-alert-link">
            <span>Xem chi tiết</span>
            <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" />
          </Link>
        ),
        dismissible: {
          label: 'Ẩn thông báo giai đoạn làm quen',
          onDismiss: () => {
            setDismissedGrace(true);
            if (typeof window !== 'undefined') {
              sessionStorage.setItem(DISMISS_GRACE_KEY, 'true');
            }
          },
        },
      });
    }

    return list;
  }, [hasOverdue, overdueCount, depositStatus, hasClosingRequest, locationProblem, dismissedGrace]);

  // Nếu số cảnh báo rút về <= 1 thì tự động đóng danh sách mở rộng
  useEffect(() => {
    if (alerts.length <= 1 && expanded) {
      setExpanded(false);
    }
  }, [alerts.length, expanded]);

  if (alerts.length === 0) return null;

  const [primary, ...secondary] = alerts;

  const renderAlertRow = (item: PriorityAlertItem, isPrimary: boolean) => (
    <div
      key={item.id}
      role={item.role}
      className={`priority-alert-row priority-alert-row--${item.tone}${
        isPrimary ? '' : ' priority-alert-row--secondary'
      }`}
    >
      <div className="priority-alert-inner">
        <div className="priority-alert-body">
          <span className="priority-alert-icon">{item.icon}</span>
          <span className="priority-alert-text">{item.message}</span>
        </div>

        <div className="priority-alert-actions">
          {item.action}

          {isPrimary && secondary.length > 0 && (
            <button
              type="button"
              className="priority-alert-more-btn"
              aria-expanded={expanded}
              aria-controls="priority-alert-secondary-list"
              onClick={() => setExpanded((v) => !v)}
            >
              <span>
                {expanded ? 'Thu gọn' : `+${secondary.length} cảnh báo khác`}
              </span>
              {expanded ? (
                <ChevronUp size={15} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <ChevronDown size={15} strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
          )}

          {item.dismissible && (
            <button
              type="button"
              className="priority-alert-dismiss"
              onClick={item.dismissible.onDismiss}
              aria-label={item.dismissible.label}
            >
              <X size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="priority-alert-bar" aria-label="Cảnh báo hệ thống">
      {renderAlertRow(primary, true)}
      {expanded && secondary.length > 0 && (
        <div id="priority-alert-secondary-list" className="priority-alert-secondary-list">
          {secondary.map((item) => renderAlertRow(item, false))}
        </div>
      )}
    </div>
  );
};
