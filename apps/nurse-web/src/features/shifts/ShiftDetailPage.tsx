import React, { useId, useState, useEffect } from 'react';
import { mobilityLabel } from '../../lib/clinical-labels';
import { formatIsoDate } from '../../lib/formatters';
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  MapPin,
  FileText,
  Phone,
  MessageSquare,
  AlertTriangle,
  CreditCard,
  Lock,
  Check,
  Copy,
  Scale,
  ShieldAlert,
  Navigation,
} from 'lucide-react';
import { DisputeDto, DisputeStatus } from '@healthcare-system/shared';
import { getMyDisputes } from '../disputes/disputes.api';
import { OpenDisputeModal } from '../disputes/components/OpenDisputeModal';
import { getJobById, acceptJob } from '../job-board/job-board.api';
import { JobItem } from '../job-board/job-board.types';
import { CheckInModal } from './components/CheckInModal';
import { InvalidPrescriptionModal } from './components/InvalidPrescriptionModal';
import { MedicalRecordModal } from './components/MedicalRecordModal';
import { getBookingPrescription } from './medical-record.api';
import { getMyShifts, getShiftExecutionState } from './shift.api';
import { cancelShiftAsNurse, getNurseCancelPreview } from './nurse-cancel.api';
import type { NurseCancelPreview } from './nurse-cancel.api';
import { ShiftExecutionState } from './shift.types';
import { useAuth } from '../auth/AuthContext';
import { USE_MOCK_AUTH } from '../../lib/mock-flags';
import { Modal, ModalCloseButton } from '../../components';
import { LiveMap } from '../../components/LiveMap';
import { sendLocationNow, subscribeLiveLocation, type NursePosition } from '../../lib/location';
import { getTravelState, startTravel } from './travel.api';
import { formatRoute, useRoute } from '../../lib/route';
import { ChatPanel } from '../chat/ChatPanel';
import { useConversation } from '../chat/useConversation';
import {
  DEFAULT_PLATFORM_COMMISSION_RATE,
  DEFAULT_MIN_NURSE_DEPOSIT_VND,
  DEFAULT_CANCELLATION_PENALTY_RATE,
  DEFAULT_RECORD_ACCESS_EXPIRY_HOURS,
  DEFAULT_SETTLEMENT_COOLING_HOURS,
  ExecutionStatus,
  haversineDistanceMeters,
} from '@healthcare-system/shared';
import { CANCEL_FREE_HOURS, TRUST_CANCEL_EARLY, TRUST_CANCEL_LATE } from '../../lib/policy-text';

function formatVnClock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false });
}

function formatVnDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('vi-VN');
}

function shiftExecStateToJobItem(s: ShiftExecutionState): JobItem {
  const mappedStatus: JobItem['status'] =
    s.executionStatus === ExecutionStatus.IN_PROGRESS
      ? 'IN_PROGRESS'
      : s.executionStatus === ExecutionStatus.CONFIRMED
      ? 'CONFIRMED'
      : 'CONFIRMED';

  return {
    id: s.bookingId,
    code: s.bookingCode,
    serviceName: s.serviceName,
    serviceType: s.scheduledHours >= 4 ? 'shift' : 'procedure',
    requiredTier: s.isInvasive ? 'TIER_2_SPECIALIST' : 'TIER_1_BASIC',
    isInvasive: s.isInvasive,
    hasPrescription: s.isInvasive,
    date: formatVnDate(s.startTime),
    startTime: formatVnClock(s.startTime),
    endTime: formatVnClock(s.endTime),
    district: '',
    distanceKm: s.checkInDistanceMeters ? Math.round((s.checkInDistanceMeters / 1000) * 10) / 10 : 0,
    patientName: s.patientName,
    patientAge: s.patientAge,
    mobilityStatus: s.mobilityStatus,
    fullAddress: s.patientAddress,
    totalAmount: s.totalAmount,
    baseAmount: s.totalAmount,
    durationHours: s.scheduledHours,
    netAmount: Math.round(s.totalAmount * (1 - DEFAULT_PLATFORM_COMMISSION_RATE)),
    paymentMethod: s.paymentMethod === 'CASH' ? 'CASH' : 'BANK_TRANSFER',
    paymentStatus: s.paymentStatus === 'ESCROW_HELD' ? 'ESCROW_HELD' : 'UNPAID',
    matchingMode: 'JOB_BOARD',
    status: mappedStatus,
  };
}

export const ShiftDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { session } = useAuth();

  const nurseTier = session?.profile?.tier || 'TIER_1_BASIC';
  const rawDeposit = (session?.profile as any)?.deposit_balance;
  const nurseDeposit =
    typeof rawDeposit === 'number'
      ? rawDeposit
      : USE_MOCK_AUTH
      ? DEFAULT_MIN_NURSE_DEPOSIT_VND
      : 0;

  const [job, setJob] = useState<JobItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [check1, setCheck1] = useState(false);
  const [check2, setCheck2] = useState(false);
  const [reportedMismatch, setReportedMismatch] = useState(false);
  const [showInvalidRxModal, setShowInvalidRxModal] = useState(false);
  const [showMedicalRecordModal, setShowMedicalRecordModal] = useState(false);
  const [rxImageUrl, setRxImageUrl] = useState<string | null>(null);
  const [rxLoading, setRxLoading] = useState(false);
  const [rxError, setRxError] = useState<string | null>(null);
  const [isAccepting, setIsAccepting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showCheckInModal, setShowCheckInModal] = useState(false);
  const [shiftExecState, setShiftExecState] = useState<ShiftExecutionState | null>(null);
  const [loadingCheckIn, setLoadingCheckIn] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showChatPanel, setShowChatPanel] = useState(false);
  const { unreadCount } = useConversation(id, showChatPanel);
  const [cancelReason, setCancelReason] = useState('Lý do sức khỏe / việc gia đình đột xuất');
  const [cancelNote, setCancelNote] = useState('');
  const [cancelNotice, setCancelNotice] = useState<string | null>(null);
  const [cancelPreview, setCancelPreview] = useState<NurseCancelPreview | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [existingDispute, setExistingDispute] = useState<DisputeDto | null>(null);
  const [showOpenDisputeModal, setShowOpenDisputeModal] = useState(false);
  const [copiedAddress, setCopiedAddress] = useState(false);
  const [liveDistanceKm, setLiveDistanceKm] = useState<number | null>(null);
  // Vị trí của chính điều dưỡng (GPS trình duyệt, cập nhật liên tục) để vẽ trên bản đồ cùng nhà bệnh nhân.
  const [myPosition, setMyPosition] = useState<NursePosition | null>(null);
  useEffect(() => subscribeLiveLocation(setMyPosition), []);
  // Đường đi thật (OSRM) từ vị trí hiện tại tới nhà bệnh nhân — vẽ trên bản đồ + số km, thời gian dự kiến.
  const patientPoint =
    shiftExecState?.patientLatitude && shiftExecState?.patientLongitude
      ? { lat: shiftExecState.patientLatitude, lng: shiftExecState.patientLongitude }
      : null;
  // "Bắt đầu di chuyển": chỉ khi ca đã xác nhận. Sau khi bấm, người nhà thấy vị trí + lộ trình của bạn.
  const isConfirmed = shiftExecState?.executionStatus === ExecutionStatus.CONFIRMED;
  const [travelStartedAt, setTravelStartedAt] = useState<string | null>(null);
  const [travelBusy, setTravelBusy] = useState(false);
  const [travelError, setTravelError] = useState<string | null>(null);
  useEffect(() => {
    if (!id || !isConfirmed) return;
    let alive = true;
    void getTravelState(id).then((res) => {
      if (alive && res.success) setTravelStartedAt(res.data.travelStartedAt);
    });
    return () => {
      alive = false;
    };
  }, [id, isConfirmed]);
  const onTheWay = isConfirmed && travelStartedAt !== null;
  const handleStartTravel = async () => {
    if (!id || travelBusy) return;
    setTravelBusy(true);
    setTravelError(null);
    sendLocationNow();
    const res = await startTravel(id);
    setTravelBusy(false);
    if (res.success) {
      setTravelStartedAt(res.data.travelStartedAt);
      setToastMessage('Đã bắt đầu di chuyển — người nhà đang theo dõi lộ trình của bạn.');
    } else {
      setTravelError(res.message);
    }
  };
  // Lộ trình chỉ vẽ khi đang di chuyển tới nhà bệnh nhân (chưa bấm thì chỉ hiện hai điểm).
  const routeToPatient = useRoute(onTheWay ? myPosition : null, patientPoint);
  const hasPatientPoint = patientPoint !== null;
  // Mở từ nút "Xem đường đi" (…#map) ở trang chủ → cuộn tới bản đồ khi đã có toạ độ nhà bệnh nhân.
  useEffect(() => {
    if (hasPatientPoint && window.location.hash === '#map') {
      document.getElementById('map')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [hasPatientPoint]);
  const cancelModalTitleId = useId();
  const cancelBaseId = useId();

  useEffect(() => {
    let alive = true;
    async function fetchDetail() {
      if (!id) return;
      setLoading(true);
      try {
        const [jobRes, execRes, disputesRes] = await Promise.all([
          getJobById(id).catch(() => ({ success: false as const, data: null, message: undefined })),
          getShiftExecutionState(id).catch(() => ({ success: false as const, data: undefined, message: undefined })),
          getMyDisputes().catch(() => ({ success: false as const, data: [] })),
        ]);
        if (!alive) return;

        if (execRes.success && execRes.data) {
          setShiftExecState(execRes.data);
        }

        let resolvedJob: JobItem | null = jobRes.success && jobRes.data ? jobRes.data : null;
        if (!resolvedJob && execRes.success && execRes.data) {
          resolvedJob = shiftExecStateToJobItem(execRes.data);
        }
        if (!resolvedJob) {
          const shiftsRes = await getMyShifts().catch(() => ({ success: false as const, data: [] as ShiftExecutionState[] }));
          const matched = shiftsRes.success ? shiftsRes.data.find((s) => s.bookingId === id) : undefined;
          if (matched) {
            setShiftExecState(matched);
            resolvedJob = shiftExecStateToJobItem(matched);
          }
        }

        if (resolvedJob) {
          setJob(resolvedJob);
          setError(null);

          if (disputesRes.success && disputesRes.data) {
            const found = disputesRes.data.find(
              (d) => d.bookingId === id || d.bookingCode === resolvedJob?.code
            );
            if (found) {
              setExistingDispute(found);
            }
          }
        } else {
          setJob(null);
          setError(jobRes.message || execRes.message || 'Không tìm thấy ca làm việc. Ca có thể đã bị hủy hoặc không còn khả dụng.');
        }
      } catch {
        if (alive) {
          setJob(null);
          setError('Không thể tải thông tin chi tiết ca trực. Vui lòng thử lại.');
        }
      } finally {
        if (alive) setLoading(false);
      }
    }
    fetchDetail();
    return () => {
      alive = false;
    };
  }, [id]);

  // Tự động mở khung chat khi đường dẫn có query ?chat=1 (từ thông báo tin nhắn mới - W09)
  useEffect(() => {
    if (searchParams.get('chat') === '1') {
      setShowChatPanel(true);
    }
  }, [searchParams]);

  // Tính khoảng cách thực tế từ GPS trình duyệt tới vị trí bệnh nhân nếu chưa có distanceKm
  useEffect(() => {
    if (
      !shiftExecState?.patientLatitude ||
      !shiftExecState?.patientLongitude ||
      (job && job.distanceKm > 0) ||
      typeof navigator === 'undefined' ||
      !navigator.geolocation
    ) {
      return;
    }
    let alive = true;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!alive) return;
        const meters = haversineDistanceMeters(
          pos.coords.latitude,
          pos.coords.longitude,
          shiftExecState.patientLatitude,
          shiftExecState.patientLongitude
        );
        setLiveDistanceKm(Math.round((meters / 1000) * 10) / 10);
      },
      () => {
        // Bỏ qua nếu người dùng chưa cấp quyền vị trí
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
    );
    return () => {
      alive = false;
    };
  }, [shiftExecState?.patientLatitude, shiftExecState?.patientLongitude, job]);

  const handleOpenCheckIn = async () => {
    if (shiftExecState) {
      setShowCheckInModal(true);
      return;
    }
    if (!job) return;
    setLoadingCheckIn(true);
    setError(null);
    try {
      const res = await getShiftExecutionState(job.id);
      if (res.success && res.data) {
        setShiftExecState(res.data);
        setShowCheckInModal(true);
      } else {
        setError(res.message || 'Chưa tải được trạng thái điểm danh của ca này. Vui lòng thử lại.');
      }
    } catch {
      setError('Không thể kết nối máy chủ để mở điểm danh. Vui lòng thử lại.');
    } finally {
      setLoadingCheckIn(false);
    }
  };

  const handleAccept = async () => {
    if (!job) return;
    setIsAccepting(true);
    setError(null);
    try {
      const result = await acceptJob(job.id, nurseTier, nurseDeposit);
      if (result.success) {
        setToastMessage(result.message ?? 'Đã nhận ca thành công!');
        setJob({ ...job, status: 'CONFIRMED' });
      } else {
        setError(result.message ?? 'Không thể nhận ca lúc này.');
      }
    } catch {
      setError('Lỗi kết nối khi nhận ca. Vui lòng kiểm tra mạng và thử lại.');
    } finally {
      setIsAccepting(false);
    }
  };

  const getInitials = (name: string) => {
    const parts = name.trim().split(' ');
    if (parts.length >= 2) {
      return (parts[parts.length - 2][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '60px 0' }}>
        <p style={{ fontSize: 'var(--text-title)', color: 'var(--ink-secondary)' }}>Đang tải thông tin chi tiết ca trực...</p>
      </div>
    );
  }

  if (!job) {
    return (
      <div>
        <Link to="/shifts" className="btn btn-secondary btn-sm" style={{ marginBottom: 16 }}>
          <ArrowLeft size={16} aria-hidden="true" /> Về danh sách ca của tôi
        </Link>
        <div className="ledger-panel" style={{ padding: 30, textAlign: 'center' }}>
          <h3 style={{ color: 'var(--ink-primary)' }}>Không tìm thấy thông tin ca làm việc</h3>
          <p style={{ color: 'var(--ink-secondary)' }}>Ca này có thể đã được giao hoặc không còn tồn tại trên hệ thống.</p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', marginTop: 14 }}>
            <Link to="/shifts" className="btn btn-secondary">
              Về Ca của tôi
            </Link>
            <Link to="/jobs" className="btn btn-primary">
              Về Bảng việc làm
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const netEarnings =
    job.netAmount ?? Math.round(job.totalAmount * (1 - DEFAULT_PLATFORM_COMMISSION_RATE));
  const penaltyPercent =
    job.cancellationPenaltyPercent ?? Math.round(DEFAULT_CANCELLATION_PENALTY_RATE * 100);
  const penaltyAmount = Math.round(job.totalAmount * (penaltyPercent / 100));
  const backPath = job.status === 'MATCHING' ? '/jobs' : '/shifts';
  const backLabel = job.status === 'MATCHING' ? 'Quay lại Bảng việc làm' : 'Về danh sách ca của tôi';

  const isConfirmedOrInProgress =
    job.status === 'CONFIRMED' || job.status === 'IN_PROGRESS';

  const isDisputeEligible = Boolean(
    job &&
      (!existingDispute ||
        (existingDispute.status !== DisputeStatus.OPEN &&
          existingDispute.status !== DisputeStatus.UNDER_REVIEW)) &&
      (job.status === 'IN_PROGRESS' ||
        shiftExecState?.executionStatus === ExecutionStatus.IN_PROGRESS ||
        (shiftExecState?.executionStatus === ExecutionStatus.COMPLETED &&
          (() => {
            const checkedOutAt = shiftExecState?.checkedOutAt;
            if (!checkedOutAt) return true;
            const hoursSince = (Date.now() - new Date(checkedOutAt).getTime()) / (1000 * 3600);
            return hoursSince <= 24;
          })()))
  );

  return (
    <div>
      {/* Navigation Breadcrumb */}
      <div style={{ marginBottom: 14 }}>
        <Link
          to={backPath}
          className="btn btn-secondary btn-sm"
          style={{ fontSize: 'var(--text-body)' }}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          {backLabel}
        </Link>
      </div>

      {/* Banner cảnh báo ca trực đang có khiếu nại (FR-DISP-01) */}
      {existingDispute &&
        (existingDispute.status === DisputeStatus.OPEN ||
          existingDispute.status === DisputeStatus.UNDER_REVIEW) && (
          <div
            role="alert"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              padding: '14px 18px',
              borderRadius: 12,
              background: 'var(--accent-ochre-soft)',
              border: '1.5px solid var(--accent-ochre)',
              color: 'var(--accent-ochre-dark)',
              marginBottom: 18,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Scale size={22} style={{ flexShrink: 0, color: 'var(--accent-ochre)' }} aria-hidden="true" />
              <div>
                <b style={{ fontSize: 'var(--text-body)' }}>Ca trực đang có khiếu nại ({existingDispute.id})</b>
                <div style={{ fontSize: 'var(--text-caption)', marginTop: 2 }}>
                  Theo quy định, việc quyết toán thù lao ca trực đang được{' '}
                  <b>tạm dừng đóng băng</b> cho đến khi Ban quản trị hoàn tất thẩm tra.
                </div>
              </div>
            </div>
            <Link
              to={`/disputes/${existingDispute.id}`}
              className="btn btn-secondary btn-sm"
              style={{
                background: '#fff',
                borderColor: 'var(--accent-ochre)',
                color: 'var(--accent-ochre-dark)',
                fontSize: 'var(--text-caption)',
              }}
            >
              <span>Xem chi tiết khiếu nại</span>
            </Link>
          </div>
        )}

      {/* Toast Feedback */}
      {toastMessage && (
        <div className="ui-alert-banner ui-alert-banner--success" role="status">
          <div className="ui-row">
            <Check size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>{toastMessage}</span>
          </div>
        </div>
      )}

      {error && (
        <div className="ui-alert-banner ui-alert-banner--danger" role="alert">
          <div className="ui-row">
            <AlertTriangle size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>{error}</span>
          </div>
        </div>
      )}

      {/* Page Head matching Screen N5 */}
      <div className="page-head" style={{ marginBottom: 20 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 'var(--text-headline)', fontWeight: 800 }}>{job.serviceName}</h1>
          <p style={{ margin: '6px 0 0 0', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span>Đơn {job.code}</span> ·
            <span>{job.date} {job.startTime} – {job.endTime}</span> ·
            {job.isInvasive ? (
              <span className="chip" style={{ marginLeft: 4 }}>Xâm lấn · Chỉ Cấp 2</span>
            ) : (
              <span className="chip teal">Không xâm lấn</span>
            )}
            {existingDispute &&
            (existingDispute.status === DisputeStatus.OPEN ||
              existingDispute.status === DisputeStatus.UNDER_REVIEW) ? (
              <span className="chip" style={{ background: 'var(--alert-crimson-soft)', color: 'var(--alert-crimson-dark)', fontWeight: 700 }}>
                Đang có khiếu nại
              </span>
            ) : null}
            {job.status === 'IN_PROGRESS' || shiftExecState?.executionStatus === 'IN_PROGRESS' ? (
              <span className="chip teal" style={{ fontWeight: 700 }}>● Đang diễn ra</span>
            ) : job.status === 'CONFIRMED' ? (
              <span className="chip teal">Đã xác nhận</span>
            ) : (
              <span className="chip" style={{ background: 'var(--accent-ochre-soft)', color: 'var(--accent-ochre-dark)' }}>Đang mở nhận</span>
            )}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexShrink: 0, flexWrap: 'wrap' }}>
          {isDisputeEligible && (
            <button
              type="button"
              className="btn btn-secondary btn-lg"
              onClick={() => setShowOpenDisputeModal(true)}
              style={{
                height: 52,
                color: 'var(--alert-crimson)',
                borderColor: 'var(--alert-crimson-border)',
                background: 'var(--alert-crimson-soft)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 'var(--text-body)',
                fontWeight: 600,
              }}
            >
              <ShieldAlert size={18} aria-hidden="true" />
              <span>Mở khiếu nại ca</span>
            </button>
          )}

          {job.status === 'IN_PROGRESS' || shiftExecState?.executionStatus === 'IN_PROGRESS' ? (
            <button
              className="btn btn-primary btn-lg"
              type="button"
              style={{ fontSize: 'var(--text-body-lg)', height: 52 }}
              onClick={() => navigate(`/shifts/${job.id}/execute`)}
            >
              Mở bảng điều hành ca trực
            </button>
          ) : job.status === 'CONFIRMED' ? (
            <button
              className="btn btn-primary btn-lg"
              type="button"
              style={{ fontSize: 'var(--text-body-lg)', minHeight: 52 }}
              disabled={loadingCheckIn}
              onClick={handleOpenCheckIn}
            >
              {loadingCheckIn ? 'Đang mở điểm danh...' : 'Điểm danh khi tới nơi'}
            </button>
          ) : (
            <button
              className="btn btn-primary btn-lg tabular-nums"
              type="button"
              style={{ fontSize: 'var(--text-body-lg)', height: 52, minWidth: 180 }}
              onClick={handleAccept}
              disabled={isAccepting}
            >
              {isAccepting ? 'Đang nhận...' : `Nhận ca (${job.totalAmount.toLocaleString('vi-VN')} đ)`}
            </button>
          )}
        </div>
      </div>

        {/* 2-Column Layout */}
        <div className="cols-2" style={{ gap: 22, alignItems: 'flex-start' }}>
          {/* Left Column: Patient Profile & Prescription */}
          <div className="ui-stack-lg">
            {/* Patient Card */}
            <div className="card ui-card-pad-lg">
              <div className="ui-row" style={{ gap: 14, marginBottom: 14 }}>
                <span className="avatar lg" style={{ background: 'var(--brand-jade-soft)', color: 'var(--success)', fontWeight: 800 }}>
                  {getInitials(job.patientName)}
                </span>
                <div>
                  <h3 style={{ color: 'var(--navy)', fontSize: 'var(--text-title)', margin: 0, fontWeight: 800 }}>
                    {job.patientName} · {job.patientAge} tuổi
                  </h3>
                  <p style={{ color: 'var(--slate)', margin: '3px 0 0 0' }}>
                    Vận động: <strong style={{ color: 'var(--navy)' }}>{mobilityLabel(job.mobilityStatus)}</strong>
                    {job.patientWeight ? ` · Cân nặng ${job.patientWeight} kg` : ''}
                  </p>
                </div>
              </div>

              {/* Không điền chữ mẫu cho dữ liệu y tế ("Không có dị ứng ghi nhận"…): thiếu thì nói là chưa có. */}
              {(
                [
                  ['Tình trạng', job.medicalCondition || job.note],
                  ['Tiền sử', job.medicalHistory],
                  ['Dị ứng', job.allergies],
                  ['Nguy cơ truyền nhiễm', job.contagionRisk],
                ] as Array<[string, string | undefined]>
              ).map(([label, value]) => (
                <div className="kv" key={label}>
                  <span>{label}</span>
                  {value ? (
                    <b style={label === 'Dị ứng' ? { color: 'var(--red)' } : undefined}>{value}</b>
                  ) : (
                    <span style={{ color: 'var(--ink-secondary)' }}>
                      {isConfirmedOrInProgress ? 'Chưa có thông tin — hỏi người nhà khi tới nơi' : 'Hiển thị sau khi nhận ca'}
                    </span>
                  )}
                </div>
              ))}

              <div className="ui-row-between" style={{ marginTop: 14 }}>
                <span className="chip amber" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Lock size={13} />
                  Xem được tới {DEFAULT_RECORD_ACCESS_EXPIRY_HOURS} giờ sau khi kết thúc ca
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setShowMedicalRecordModal(true)}
                >
                  <FileText size={15} strokeWidth={1.75} aria-hidden="true" />
                  <span>Xem hồ sơ bệnh án</span>
                </button>
              </div>
            </div>

            {/* Doctor Prescription — chỉ khi ca thật sự có y lệnh */}
            {job.hasPrescription ? (
            <div className="card" style={{ padding: '22px 24px' }}>
              <h3 style={{ color: 'var(--navy)', fontSize: 'var(--text-title)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 8 }}>
                <FileText size={18} color="var(--blue)" />
                Y lệnh bác sĩ đính kèm
              </h3>
              <p style={{ color: 'var(--slate)', fontSize: 'var(--text-body)', marginBottom: 13 }}>
                Ảnh y lệnh do khách tải lên khi đặt ca. Đối chiếu bản gốc tại chỗ trước khi can thiệp.
              </p>

              <div className="upload filled ui-row" style={{ textAlign: 'left', gap: 14 }}>
                <div className="ui-icon-tile ui-icon-tile--info">
                  <FileText size={24} strokeWidth={1.75} aria-hidden="true" />
                </div>
                <div style={{ flex: 1 }}>
                  <h4 style={{ margin: 0, fontSize: 'var(--text-body)', color: 'var(--navy)' }}>
                    {job.prescriptionFileName || 'Ảnh y lệnh người nhà tải lên'}
                  </h4>
                  <p style={{ margin: '2px 0 0 0', fontSize: 'var(--text-caption)', color: 'var(--slate)' }}>
                    {job.prescriptionPrescribedDate
                      ? `Ngày kê đơn: ${formatIsoDate(job.prescriptionPrescribedDate)}`
                      : 'Chưa có ngày kê đơn'}
                    {job.prescriptionExpiryDays ? ` · Còn trong hạn ${job.prescriptionExpiryDays} ngày` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ marginLeft: 'auto' }}
                  disabled={rxLoading}
                  onClick={async () => {
                    if (!job?.id) return;
                    setRxLoading(true);
                    setRxError(null);
                    const res = await getBookingPrescription(job.id);
                    setRxLoading(false);
                    if (res.success && res.data?.url) {
                      setRxImageUrl(res.data.url);
                    } else {
                      setRxError(res.error?.message ?? 'Không thể tải ảnh y lệnh.');
                    }
                  }}
                >
                  {rxLoading ? 'Đang tải…' : rxImageUrl ? 'Tải lại ảnh y lệnh' : 'Xem ảnh y lệnh'}
                </button>
              </div>
              {rxError && (
                <div className="alert-error" style={{ marginTop: 10 }}>
                  {rxError}
                </div>
              )}
              {rxImageUrl && (
                <div style={{ marginTop: 12 }}>
                  <img
                    src={rxImageUrl}
                    alt="Ảnh y lệnh bác sĩ"
                    style={{
                      display: 'block',
                      width: '100%',
                      maxHeight: 360,
                      objectFit: 'contain',
                      borderRadius: 12,
                      border: '1px solid var(--border-hairline)',
                      background: 'var(--surface-canvas)',
                    }}
                  />
                </div>
              )}

              <div style={{ marginTop: 16 }}>
                <b style={{ color: 'var(--navy)' }}>Đối chiếu khi tới nơi (bắt buộc):</b>
                <label className="check-item" style={{ marginTop: 9 }}>
                  <input
                    type="checkbox"
                    checked={check1}
                    onChange={(e) => setCheck1(e.target.checked)}
                  />
                  <span>Thuốc & vật tư khớp với y lệnh giấy bản gốc</span>
                </label>
                <label className="check-item">
                  <input
                    type="checkbox"
                    checked={check2}
                    onChange={(e) => setCheck2(e.target.checked)}
                  />
                  <span>Liều lượng và tên bệnh nhân trùng khớp</span>
                </label>
              </div>

              {reportedMismatch ? (
                <div className="ui-alert-banner ui-alert-banner--danger" style={{ marginTop: 12, marginBottom: 0, fontWeight: 600 }}>
                  <div className="inline-icon-text">
                    <Check size={16} strokeWidth={2} aria-hidden="true" />
                    <span>Đã gửi báo cáo y lệnh không khớp tới đội ngũ điều phối và ghi nhận quyền miễn phạt.</span>
                  </div>
                </div>
              ) : (
                <button
                  className="btn btn-secondary btn-block ui-btn-danger-outline"
                  type="button"
                  style={{ marginTop: 12 }}
                  onClick={() => setShowInvalidRxModal(true)}
                >
                  <AlertTriangle size={16} strokeWidth={1.75} style={{ marginRight: 6 }} aria-hidden="true" />
                  Báo cáo y lệnh không khớp
                </button>
              )}

              <p style={{ fontSize: 'var(--text-body)', color: 'var(--muted)', marginTop: 9, marginBottom: 0 }}>
                Nếu y lệnh giả mạo, hết hạn hoặc thuốc không khớp: ca hủy ngay, bạn <b>không bị phạt</b> và được hỗ trợ chi phí đi lại.
              </p>
            </div>
            ) : null}
          </div>

          {/* Right Column: Address, Map, Financials & Cancel Policy */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {/* Address */}
            <div className="card" style={{ padding: '22px 24px' }}>
              <h3 style={{ color: 'var(--navy)', fontSize: 'var(--text-title)', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                <MapPin size={18} color="var(--teal)" />
                Địa chỉ làm ca
              </h3>
              {job.fullAddress ? (
                <p style={{ fontSize: 'var(--text-body-lg)', margin: '0 0 12px 0' }}>
                  <strong style={{ color: 'var(--navy)' }}>{job.fullAddress}</strong>
                </p>
              ) : (
                <p style={{ fontSize: 'var(--text-body)', color: 'var(--ink-secondary)', margin: '0 0 12px 0' }}>
                  {isConfirmedOrInProgress
                    ? 'Chưa có địa chỉ chi tiết — liên hệ người nhà qua tin nhắn trong ca.'
                    : 'Địa chỉ đầy đủ được bảo mật và hiển thị sau khi bạn nhận ca.'}
                </p>
              )}

              {shiftExecState?.patientLatitude && shiftExecState?.patientLongitude ? (
                <div id="map" style={{ position: 'relative', borderRadius: 12, overflow: 'hidden', border: '1px solid var(--border-hairline)', scrollMarginTop: 96 }}>
                  <LiveMap
                    care={{ lat: shiftExecState.patientLatitude, lng: shiftExecState.patientLongitude, label: `Nhà ${job.patientName}` }}
                    nurse={myPosition ? { lat: myPosition.lat, lng: myPosition.lng, label: 'Bạn' } : null}
                    route={routeToPatient?.coords ?? null}
                    height={220}
                    ariaLabel={`Bản đồ vị trí của bạn và nhà ${job.patientName}`}
                  />
                  {routeToPatient ? (
                    <span className="gps-chip" style={{ position: 'absolute', top: 10, left: 10 }}>
                      <span className="gps-dot" />
                      Đường đi {formatRoute(routeToPatient)}
                    </span>
                  ) : ((job.distanceKm > 0 ? job.distanceKm : liveDistanceKm) ?? 0) > 0 && (
                    <span className="gps-chip" style={{ position: 'absolute', top: 10, left: 10 }}>
                      <span className="gps-dot" />
                      Cách bạn {job.distanceKm > 0 ? job.distanceKm : liveDistanceKm} km
                    </span>
                  )}
                </div>
              ) : (
                <div className="map-ph" style={{ height: 180 }}>
                  {job.distanceKm > 0 && (
                    <span className="gps-chip">
                      <span className="gps-dot" />
                      Cách bạn {job.distanceKm} km
                    </span>
                  )}
                  <div className="pin">
                    <MapPin size={32} color="var(--alert-crimson)" fill="var(--alert-crimson)" />
                  </div>
                  <div className="pin-label">Khu vực nhà bệnh nhân {job.patientName}</div>
                </div>
              )}

              {isConfirmed && !onTheWay && (
                <div style={{ display: 'grid', gap: 6, marginTop: 14 }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-block"
                    style={{ minHeight: 52, width: '100%', justifyContent: 'center' }}
                    onClick={() => void handleStartTravel()}
                    disabled={travelBusy}
                  >
                    <Navigation size={18} aria-hidden="true" style={{ marginRight: 6, flexShrink: 0 }} />
                    <span>{travelBusy ? 'Đang bắt đầu…' : 'Bắt đầu di chuyển'}</span>
                  </button>
                  <p style={{ fontSize: 'var(--text-caption)', color: 'var(--muted)', margin: 0 }}>
                    Bấm khi bạn chuẩn bị đi: bản đồ hiện lộ trình tới nhà bệnh nhân, người nhà nhận thông báo và theo dõi được
                    vị trí của bạn tới khi điểm danh.
                  </p>
                  {travelError && (
                    <p role="alert" style={{ fontSize: 'var(--text-caption)', color: 'var(--red)', margin: 0 }}>
                      {travelError}
                    </p>
                  )}
                </div>
              )}
              {onTheWay && travelStartedAt && (
                <p role="status" className="gps-chip" style={{ marginTop: 14, display: 'inline-flex' }}>
                  <span className="gps-dot" />
                  Đang di chuyển từ {formatVnClock(travelStartedAt)} — người nhà đang xem lộ trình của bạn
                </p>
              )}

              {job.fullAddress || job.district ? (
                <div style={{ display: 'grid', gap: 10, marginTop: 14 }}>
                  {job.fullAddress && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-block"
                      style={{ minHeight: 48, width: '100%', justifyContent: 'center' }}
                      onClick={() => {
                        void navigator.clipboard?.writeText(job.fullAddress!).then(() => {
                          setCopiedAddress(true);
                          setTimeout(() => setCopiedAddress(false), 2500);
                        });
                      }}
                    >
                      {copiedAddress ? (
                        <>
                          <Check size={16} aria-hidden="true" style={{ marginRight: 6, flexShrink: 0, color: 'var(--brand-jade)' }} />
                          <span>Đã sao chép</span>
                        </>
                      ) : (
                        <>
                          <Copy size={16} aria-hidden="true" style={{ marginRight: 6, flexShrink: 0 }} />
                          <span>Sao chép địa chỉ</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              ) : null}

              <div className="contact-person-card">
                <div className="contact-person-card__info">
                  <div className="avatar" style={{ background: 'var(--border-hairline)', color: 'var(--navy)' }}>
                    {job.customerName ? getInitials(job.customerName) : 'KH'}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <strong style={{ color: 'var(--navy)', display: 'block', fontSize: 'var(--text-body-lg)' }}>
                      {job.customerName || 'Người nhà bệnh nhân'}
                    </strong>
                    <span style={{ color: 'var(--slate)', fontSize: 'var(--text-body)', display: 'block', marginTop: 2 }}>
                      {isConfirmedOrInProgress
                        ? `Người đặt ca · SĐT: ${job.customerPhoneMasked || '•••• ••• •••'}`
                        : 'Người đặt ca · SĐT được bảo mật cho tới khi nhận ca'}
                    </span>
                  </div>
                </div>

                {isConfirmedOrInProgress ? (
                  <div className="contact-person-card__actions">
                    <button
                      className="btn btn-secondary btn-sm"
                      type="button"
                      onClick={() => setShowChatPanel(true)}
                      style={{ position: 'relative' }}
                    >
                      <MessageSquare size={15} aria-hidden="true" />
                      <span>Nhắn tin</span>
                      {unreadCount > 0 && <span className="chat-badge">{unreadCount}</span>}
                    </button>
                    <button
                      className="btn btn-secondary btn-sm"
                      type="button"
                      disabled
                      aria-disabled="true"
                      title="Cuộc gọi trong ứng dụng sẽ có ở bản cập nhật sau — hiện hãy nhắn tin"
                    >
                      <Phone size={15} aria-hidden="true" /> Gọi (sắp có)
                    </button>
                  </div>
                ) : (
                  <div
                    style={{
                      marginTop: 10,
                      fontSize: 'var(--text-caption)',
                      color: 'var(--muted)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <Lock size={13} aria-hidden="true" />
                    <span>Kênh nhắn tin &amp; gọi thoại sẽ mở sau khi bạn nhận ca.</span>
                  </div>
                )}
              </div>
            </div>

            {/* Financials */}
            <div className="card" style={{ padding: '22px 24px' }}>
              <h3 style={{ color: 'var(--navy)', fontSize: 'var(--text-title)', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                <CreditCard size={18} color="var(--teal)" />
                Chi tiết tiền ca
              </h3>
              <div className="pay-line">
                <span>Giá dịch vụ cơ bản</span>
                <b>{job.baseAmount.toLocaleString('vi-VN')}đ</b>
              </div>
              {(job.urgentBonus ?? 0) > 0 && (
                <div className="pay-line">
                  <span style={{ color: 'var(--red)' }}>Thưởng nóng ca gấp</span>
                  <b style={{ color: 'var(--red)' }}>+{job.urgentBonus?.toLocaleString('vi-VN')}đ</b>
                </div>
              )}
              {(job.nightSurcharge ?? 0) > 0 && (
                <div className="pay-line">
                  <span>Phụ phí ca đêm</span>
                  <b>+{job.nightSurcharge?.toLocaleString('vi-VN')}đ</b>
                </div>
              )}
              <div className="pay-line">
                <span>Hình thức</span>
                <b>{job.paymentStatus === 'ESCROW_HELD' ? 'Chuyển khoản · Đã tạm giữ' : 'Tiền mặt'}</b>
              </div>
              <div className="pay-line total">
                <span>Bạn nhận sau quyết toán</span>
                <span style={{ color: 'var(--teal)' }}>{netEarnings.toLocaleString('vi-VN')}đ</span>
              </div>
              <p style={{ fontSize: 'var(--text-body)', color: 'var(--muted)', marginTop: 9, marginBottom: 0 }}>
                Quyết toán sau khi kết thúc ca {DEFAULT_SETTLEMENT_COOLING_HOURS} giờ nếu không có khiếu nại, hoặc sớm hơn khi khách xác nhận.
              </p>
            </div>

            {/* Cancellation Rule — chỉ huỷ được ca đã nhận, chưa bắt đầu (cancellation-policy) */}
            {job.status === 'CONFIRMED' && shiftExecState?.executionStatus !== 'IN_PROGRESS' && (
            <div className="card" style={{ padding: '20px 24px', borderColor: '#F3C2C2' }}>
              <h3 style={{ color: 'var(--red)', fontSize: 'var(--text-body-lg)', marginBottom: 5 }}>Hủy ca này</h3>
              <p style={{ color: 'var(--slate)', fontSize: 'var(--text-body)', margin: 0 }}>
                Hủy bây giờ (trước giờ hẹn trên {CANCEL_FREE_HOURS} giờ): <b style={{ color: 'var(--navy)' }}>−{TRUST_CANCEL_EARLY} điểm uy tín</b>, không phạt tiền.
                <br />
                Hủy trong vòng {CANCEL_FREE_HOURS} giờ trước ca: <b style={{ color: 'var(--navy)' }}>−{TRUST_CANCEL_LATE} điểm uy tín, trừ {penaltyPercent}% giá trị ca ({penaltyAmount.toLocaleString('vi-VN')}đ) từ ký quỹ</b> — khoản phạt chuyển thành thưởng nóng cho điều dưỡng thay thế.
              </p>
              {cancelNotice ? (
                <div className="alert-info" style={{ marginTop: 12, marginBottom: 0 }}>
                  {cancelNotice}
                </div>
              ) : (
                <button
                  className="btn btn-secondary"
                  type="button"
                  style={{ minHeight: 48, color: 'var(--red)', borderColor: '#F3C2C2', marginTop: 12 }}
                  onClick={() => {
                    setShowCancelModal(true);
                    setCancelError(null);
                    setCancelPreview(null);
                    void getNurseCancelPreview(job.id).then((r) => {
                      if (r.success) setCancelPreview(r.data);
                      else setCancelError(r.message);
                    });
                  }}
                >
                  Hủy ca này
                </button>
              )}
            </div>
            )}
          </div>
        </div>

        {/* Cancel Shift Confirmation Modal */}
        <Modal open={showCancelModal} onClose={() => setShowCancelModal(false)} titleId={cancelModalTitleId} maxWidth={500}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h2 id={cancelModalTitleId} style={{ margin: 0, fontSize: 'var(--text-title)', color: 'var(--red)', fontWeight: 800 }}>
              Xác nhận hủy ca
            </h2>
            <ModalCloseButton onClick={() => setShowCancelModal(false)} />
          </div>

          <div
            style={{
              padding: 12,
              borderRadius: 10,
              background: 'var(--alert-crimson-soft)',
              border: '1px solid var(--alert-crimson-border)',
              color: 'var(--alert-crimson-dark)',
              fontSize: 'var(--text-body)',
              marginBottom: 16,
              lineHeight: 1.5,
            }}
          >
            {cancelPreview ? (
              <>
                Còn khoảng <strong>{Math.max(0, Math.floor(cancelPreview.hoursBeforeStart))} giờ</strong> tới giờ hẹn. Hủy bây giờ:{' '}
                <strong>{cancelPreview.trustScoreDelta} điểm uy tín</strong>
                {cancelPreview.fine > 0 ? (
                  <>
                    {' '}và bị trừ <strong>{cancelPreview.finePercent}% ({cancelPreview.fine.toLocaleString('vi-VN')}đ)</strong> từ ký quỹ.
                  </>
                ) : (
                  <>, <strong>không phạt tiền</strong> (hủy trước {cancelPreview.freeHours} giờ).</>
                )}
              </>
            ) : (
              <>
                Hủy ca sau khi đã xác nhận sẽ ảnh hưởng tới <strong>Điểm uy tín (−{TRUST_CANCEL_EARLY} đến −{TRUST_CANCEL_LATE} điểm)</strong> và có thể bị trừ <strong>{penaltyPercent}% ({penaltyAmount.toLocaleString('vi-VN')}đ)</strong> nếu hủy trong vòng {CANCEL_FREE_HOURS} giờ trước giờ hẹn.
              </>
            )}
          </div>
          {cancelError && (
            <div className="alert-error" role="alert" style={{ marginBottom: 12 }}>
              {cancelError}
            </div>
          )}

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (cancelBusy) return;
              setCancelBusy(true);
              setCancelError(null);
              const reason = `${cancelReason}${cancelNote.trim() ? ` — ${cancelNote.trim()}` : ''}`;
              const res = await cancelShiftAsNurse(job.id, reason);
              setCancelBusy(false);
              if (!res.success) {
                setCancelError(res.message);
                return;
              }
              const r = res.data;
              setCancelNotice(
                `Đã hủy ca ${r.bookingCode}. Điểm uy tín ${r.trustScoreDelta} (còn ${r.trustScore})` +
                  (r.fine > 0 ? `, trừ ${r.fine.toLocaleString('vi-VN')}đ từ ký quỹ.` : ', không phạt tiền.') +
                  (r.suspended ? ' Tài khoản tạm ngưng nhận ca vì điểm uy tín dưới ngưỡng — liên hệ CSKH.' : ' Hệ thống đang tìm điều dưỡng thay thế.')
              );
              setShowCancelModal(false);
            }}
          >
            <div style={{ marginBottom: 14 }}>
              <label
                htmlFor={`${cancelBaseId}-reason`}
                style={{ display: 'block', fontSize: 'var(--text-body)', fontWeight: 700, color: 'var(--navy)', marginBottom: 6 }}
              >
                Lý do hủy ca
              </label>
              <select
                id={`${cancelBaseId}-reason`}
                className="input"
                style={{ width: '100%', minHeight: 48 }}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
              >
                <option value="Lý do sức khỏe / việc gia đình đột xuất">Lý do sức khỏe / việc gia đình đột xuất</option>
                <option value="Trùng lịch ca làm việc khác">Trùng lịch ca làm việc khác</option>
                <option value="Khoảng cách di chuyển không phù hợp">Khoảng cách di chuyển không phù hợp</option>
                <option value="Lý do khác">Lý do khác</option>
              </select>
            </div>

            <div style={{ marginBottom: 18 }}>
              <label
                htmlFor={`${cancelBaseId}-note`}
                style={{ display: 'block', fontSize: 'var(--text-body)', fontWeight: 700, color: 'var(--navy)', marginBottom: 6 }}
              >
                Ghi chú thêm cho điều phối viên (tùy chọn)
              </label>
              <textarea
                id={`${cancelBaseId}-note`}
                className="input"
                style={{ width: '100%', minHeight: 80, padding: 10, fontSize: 'var(--text-body)' }}
                placeholder="Mô tả ngắn để bộ phận điều phối sắp xếp điều dưỡng thay thế..."
                value={cancelNote}
                onChange={(e) => setCancelNote(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ flex: 1, minHeight: 48 }}
                onClick={() => setShowCancelModal(false)}
              >
                Giữ lại ca này
              </button>
              <button
                type="submit"
                className="btn btn-danger"
                style={{ flex: 1, minHeight: 48 }}
                disabled={cancelBusy}
              >
                {cancelBusy ? 'Đang hủy…' : 'Xác nhận hủy ca'}
              </button>
            </div>
          </form>
        </Modal>

        {/* Check-In Modal (Dual check-in: GPS + Camera live capture) */}
        {showCheckInModal && shiftExecState && (
          <CheckInModal
            shift={shiftExecState}
            onSuccess={(updated) => {
              setShowCheckInModal(false);
              setShiftExecState(updated);
              setJob({ ...job, status: 'IN_PROGRESS' });
              navigate(`/shifts/${job.id}/execute`);
            }}
            onClose={() => setShowCheckInModal(false)}
          />
        )}

        {/* Invalid Prescription Report Modal (routes to rejectInvalidPrescription API) */}
        {showInvalidRxModal && (
          <InvalidPrescriptionModal
            bookingId={job.id}
            bookingCode={job.code}
            onSuccess={() => {
              setShowInvalidRxModal(false);
              setReportedMismatch(true);
              setToastMessage('Đã gửi báo cáo y lệnh không khớp và ghi nhận bảo vệ miễn phạt tới hệ thống.');
            }}
            onClose={() => setShowInvalidRxModal(false)}
          />
        )}

        {/* Chat Drawer Panel (W08) */}
        {id && (
          <ChatPanel
            bookingId={id}
            bookingCode={job?.code}
            isOpen={showChatPanel}
            onClose={() => setShowChatPanel(false)}
          />
        )}

        {/* Medical Record Modal (GET /nurse/bookings/:id/medical-record) */}
        {job && (
          <MedicalRecordModal
            bookingId={job.id}
            bookingCode={job.code}
            open={showMedicalRecordModal}
            onClose={() => setShowMedicalRecordModal(false)}
          />
        )}

        {/* Modal Mở khiếu nại ca trực (W07) */}
        {showOpenDisputeModal && job && (
          <OpenDisputeModal
            bookingId={job.id}
            bookingCode={job.code}
            patientName={job.patientName}
            isOpen={true}
            onClose={() => setShowOpenDisputeModal(false)}
            onSuccess={(disputeId) => {
              setShowOpenDisputeModal(false);
              navigate(`/disputes/${disputeId}`);
            }}
          />
        )}
    </div>
  );
};
export default ShiftDetailPage;
