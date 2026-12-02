import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Radio,
  AlertTriangle,
  CheckCircle2,
  Filter,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Zap,
  Wallet,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { JobItem, DirectInvitation, RadarJob, JobBoardFilter } from './job-board.types';
import {
  getJobBoard,
  getDirectInvitation,
  getRadarJob,
  acceptJob,
  acceptDirectInvite,
  declineDirectInvite,
  acceptRadarJob,
  dismissRadarJob,
  getJobById,
} from './job-board.api';
import { getWalletSummary } from '../wallet/wallet.api';
import { getAvailabilities, isTimeOffNow } from '../availabilities/availabilities.api';
import { JobCard } from './components/JobCard';
import { DirectInviteCard } from './components/DirectInviteCard';
import { RadarModal } from './components/RadarModal';
import { JobDetailModal } from './components/JobDetailModal';
import { useAuth } from '../auth/AuthContext';
import { USE_MOCK_AUTH, USE_MOCK_JOB_BOARD } from '../../lib/mock-flags';
import { DEFAULT_MIN_NURSE_DEPOSIT_VND } from '@healthcare-system/shared';

const SHOW_DEV_SANDBOX = import.meta.env.DEV && USE_MOCK_JOB_BOARD;

export const JobBoardPage: React.FC = () => {
  const { session } = useAuth();
  const rawDeposit = (session?.profile as any)?.deposit_balance;
  const initialDeposit: number | null =
    typeof rawDeposit === 'number'
      ? rawDeposit
      : USE_MOCK_AUTH || USE_MOCK_JOB_BOARD
      ? DEFAULT_MIN_NURSE_DEPOSIT_VND
      : null;
  const initialTier: 1 | 2 = session?.profile?.tier === 'TIER_1_BASIC' ? 1 : 2;

  const [filter, setFilter] = useState<JobBoardFilter>('all');
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [selectedJobForDetail, setSelectedJobForDetail] = useState<JobItem | null>(null);
  // true khi modal chi tiết đang mở cho LỜI MỜI TRỰC TIẾP: nút nhận ca phải đi luồng chấp nhận lời mời.
  const [detailIsInvite, setDetailIsInvite] = useState<boolean>(false);
  const [directInvite, setDirectInvite] = useState<DirectInvitation | null>(null);
  const [radarJob, setRadarJob] = useState<RadarJob | null>(null);
  const [depositAmount, setDepositAmount] = useState<number | null>(initialDeposit);
  const [userTier, setUserTier] = useState<1 | 2>(initialTier);
  const [loading, setLoading] = useState<boolean>(true);
  const [walletSuspension, setWalletSuspension] = useState<{
    isSuspended: boolean;
    reason: string | null;
    depositGraceActive: boolean;
  }>({
    isSuspended: false,
    reason: null,
    depositGraceActive: false,
  });
  const [feedbackMessage, setFeedbackMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [sandboxOpen, setSandboxOpen] = useState<boolean>(false);

  const tierCode = userTier === 2 ? 'TIER_2_SPECIALIST' : 'TIER_1_BASIC';

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [boardRes, inviteRes, walletRes] = await Promise.all([
        getJobBoard(),
        getDirectInvitation(),
        getWalletSummary(),
      ]);

      if (walletRes.success && walletRes.data) {
        // Ký quỹ thật từ GET /wallets/me (session.profile không mang deposit_balance khi chạy API thật).
        setDepositAmount(walletRes.data.depositBalance);
        setWalletSuspension({
          isSuspended: !!walletRes.data.isSuspended,
          reason: walletRes.data.suspendedReason || null,
          depositGraceActive: !!walletRes.data.depositGraceActive,
        });
      }

      if (boardRes.success) {
        let list = boardRes.data.map((job) => ({
          ...job,
          isLockedForTier1: userTier === 1 && job.isInvasive,
        }));

        if (filter === 'shift') {
          list = list.filter((j) => j.serviceType === 'shift');
        } else if (filter === 'task') {
          list = list.filter((j) => j.serviceType === 'procedure');
        } else if (filter === 'near') {
          list = list.filter((j) => j.distanceKm <= 3);
        } else if (filter === 'bonus') {
          list = list.filter((j) => (j.urgentBonus ?? 0) > 0);
        }

        setJobs(list);
      }

      setDirectInvite(inviteRes.data ?? null);
    } catch {
      setFeedbackMessage({ type: 'error', text: 'Không thể tải danh sách việc làm. Vui lòng thử lại.' });
    } finally {
      setLoading(false);
    }
  }, [filter, userTier]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Poll Radar khẩn cấp khi điều dưỡng đang bật Radar (carenest_radar_active !== 'false')
  useEffect(() => {
    if (USE_MOCK_JOB_BOARD || radarJob) return;
    let radarEnabled = true;
    try {
      const saved = localStorage.getItem('carenest_radar_active');
      if (saved !== null) radarEnabled = JSON.parse(saved) !== false;
    } catch {
      radarEnabled = true;
    }
    if (!radarEnabled) return;

    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | null = null;
    const pollRadar = async () => {
      const res = await getRadarJob();
      if (!cancelled && res.success && res.data) {
        setRadarJob(res.data);
      }
    };

    void getAvailabilities().then((availRes) => {
      if (cancelled) return;
      if (availRes.success && availRes.data && isTimeOffNow(availRes.data.timeOff)) {
        return;
      }
      void pollRadar();
      timer = setInterval(() => {
        void pollRadar();
      }, 15000);
    });

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, [radarJob]);

  const showToast = (type: 'success' | 'error', text: string) => {
    setFeedbackMessage({ type, text });
    setTimeout(() => {
      setFeedbackMessage(null);
    }, 4000);
  };

  const handleAcceptJob = async (jobId: string): Promise<boolean> => {
    setIsProcessing(true);
    const result = await acceptJob(jobId, tierCode, depositAmount ?? 0);
    setIsProcessing(false);
    if (result.success) {
      showToast('success', result.message ?? 'Đã nhận ca thành công!');
      await loadData();
      return true;
    } else {
      showToast('error', result.message ?? 'Không thể nhận ca. Vui lòng thử lại.');
      return false;
    }
  };

  const handleAcceptDirectInvite = async (bookingId: string) => {
    setIsProcessing(true);
    const result = await acceptDirectInvite(bookingId, tierCode, depositAmount ?? 0);
    setIsProcessing(false);
    if (result.success) {
      showToast('success', result.message ?? 'Đã chấp nhận lời mời thành công!');
      setDirectInvite(null);
      await loadData();
    } else {
      showToast('error', result.message ?? 'Không thể chấp nhận lời mời.');
    }
  };

  const handleViewInviteDetail = async (bookingId: string) => {
    setIsProcessing(true);
    const res = await getJobById(bookingId);
    setIsProcessing(false);
    if (res.success && res.data) {
      setDetailIsInvite(true);
      setSelectedJobForDetail(res.data);
    } else {
      showToast('error', res.message ?? 'Không tải được chi tiết ca. Lời mời có thể đã hết hạn.');
    }
  };

  const handleDeclineDirectInvite = async (bookingId: string) => {
    setIsProcessing(true);
    const result = await declineDirectInvite(bookingId);
    setIsProcessing(false);
    if (result.success) {
      showToast('success', 'Đã từ chối lời mời trực tiếp.');
      setDirectInvite(null);
    } else {
      showToast('error', 'Không thể từ chối lời mời lúc này.');
    }
  };

  const handleTriggerRadar = async () => {
    const res = await getRadarJob();
    if (res.success && res.data) {
      setRadarJob(res.data);
      setSandboxOpen(false);
    } else {
      showToast('error', 'Hiện không có ca phát sóng khẩn cấp nào.');
    }
  };

  const handleAcceptRadar = async (jobId: string) => {
    setIsProcessing(true);
    const result = await acceptRadarJob(jobId, tierCode, depositAmount ?? 0);
    setIsProcessing(false);
    setRadarJob(null);
    if (result.success) {
      showToast('success', result.message ?? 'Đã nhận ca khẩn cấp thành công!');
      await loadData();
    } else {
      showToast('error', result.message ?? 'Không thể nhận ca.');
    }
  };

  const handleDismissRadar = async () => {
    await dismissRadarJob();
    setRadarJob(null);
    showToast('success', 'Đã bỏ qua ca khẩn cấp. Ca sẽ chuyển tới điều dưỡng khác.');
  };

  const isDepositSufficient = depositAmount !== null && depositAmount >= DEFAULT_MIN_NURSE_DEPOSIT_VND;

  return (
    <div>
      {/* Page Header thuần khiết cho Điều dưỡng */}
      <div className="page-head">
        <div>
          <h1>Bảng việc làm</h1>
          <p>Các ca chăm sóc đang tìm điều dưỡng, lọc theo cấp bậc chuyên môn và lịch rảnh của bạn.</p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="status-pill status-pill--jade">
            {userTier === 2 ? 'Chuyên môn Cấp 2' : 'Chăm sóc Cấp 1'}
          </span>
        </div>
      </div>

      {/* Toast Feedback */}
      {feedbackMessage && (
        <div
          style={{
            padding: '14px 18px',
            borderRadius: 12,
            background: feedbackMessage.type === 'success' ? 'var(--brand-jade-soft)' : 'var(--alert-crimson-soft)',
            color: feedbackMessage.type === 'success' ? 'var(--brand-jade)' : 'var(--alert-crimson)',
            border: `1px solid ${feedbackMessage.type === 'success' ? '#A7D7C5' : 'var(--alert-crimson-border)'}`,
            marginBottom: 18,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: 'var(--text-body-lg)',
            fontWeight: 600,
          }}
        >
          {feedbackMessage.type === 'success' ? <CheckCircle2 size={20} /> : <AlertTriangle size={20} />}
          <span>{feedbackMessage.text}</span>
        </div>
      )}

      {/* Cảnh báo tài khoản bị tạm khóa (do quá hạn nộp hoa hồng hoặc TrustScore < 60) */}
      {walletSuspension.isSuspended && (
        <div
          role="alert"
          style={{
            padding: '16px 20px',
            background: 'var(--alert-crimson-soft)',
            border: '2px solid var(--alert-crimson)',
            borderRadius: 14,
            marginBottom: 20,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
            boxShadow: '0 4px 14px rgba(220, 38, 38, 0.12)',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <ShieldAlert size={28} color="#DC2626" style={{ flexShrink: 0 }} />
            <div>
              <h4 style={{ fontSize: 'var(--text-body-lg)', fontWeight: 800, color: 'var(--alert-crimson-dark)', margin: '0 0 3px' }}>
                Tài khoản đang tạm khóa nhận ca mới!
              </h4>
              <p style={{ fontSize: 'var(--text-body)', color: 'var(--alert-crimson)', margin: 0 }}>
                {walletSuspension.reason === 'COMMISSION_OVERDUE'
                  ? 'Bạn có khoản hoa hồng ca tiền mặt đã quá hạn 24 giờ. Vui lòng thanh toán để gỡ khóa tài khoản.'
                  : walletSuspension.reason === 'TRUST_SCORE_LOW'
                  ? 'Điểm uy tín của bạn đang dưới ngưỡng an toàn 60 điểm. Vui lòng kiểm tra trang đánh giá.'
                  : walletSuspension.reason === 'DEPOSIT_BELOW_MIN'
                  ? `Số dư ký quỹ chưa đạt mức tối thiểu ${DEFAULT_MIN_NURSE_DEPOSIT_VND.toLocaleString('vi-VN')} đ (hết thời gian ân hạn). Vui lòng nạp ký quỹ để tiếp tục nhận ca.`
                  : 'Tài khoản đang bị tạm khóa nhận việc theo quy chuẩn an toàn nền tảng.'}
              </p>
            </div>
          </div>
          <Link
            to={
              walletSuspension.reason === 'COMMISSION_OVERDUE'
                ? '/wallet/commission'
                : walletSuspension.reason === 'DEPOSIT_BELOW_MIN'
                ? '/wallet/deposit'
                : '/trust-score'
            }
            className="btn btn-primary btn-sm"
            style={{
              padding: '8px 16px',
              fontSize: 'var(--text-body)',
              fontWeight: 700,
              background: 'var(--alert-crimson)',
              borderColor: 'var(--alert-crimson)',
            }}
          >
            {walletSuspension.reason === 'COMMISSION_OVERDUE'
              ? 'Nộp hoa hồng gỡ khóa'
              : walletSuspension.reason === 'DEPOSIT_BELOW_MIN'
              ? 'Nạp ký quỹ ngay'
              : 'Xem điểm uy tín'}
          </Link>
        </div>
      )}

      {/* Cảnh báo thiếu hoặc chưa đồng bộ ký quỹ */}
      {!isDepositSufficient && (
        <div
          className="ledger-panel"
          style={{
            background: 'var(--accent-ochre-soft)',
            borderColor: 'var(--accent-ochre-border)',
            marginBottom: 20,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            <AlertTriangle size={22} color="var(--accent-ochre)" style={{ marginTop: 2, flexShrink: 0 }} />
            <div>
              <strong style={{ color: 'var(--ink-primary)', fontSize: 'var(--text-body-lg)' }}>
                {depositAmount === null ? (
                  'Chưa đồng bộ được số dư ví ký quỹ'
                ) : (
                  <>
                    Số dư ký quỹ hiện tại: <span className="tabular-nums">{depositAmount.toLocaleString('vi-VN')} đ</span>
                  </>
                )}
              </strong>
              <p style={{ margin: '4px 0 0', fontSize: 'var(--text-body)', color: 'var(--ink-secondary)' }}>
                {walletSuspension.depositGraceActive
                  ? `Đang trong thời gian ân hạn ký quỹ — bạn vẫn nhận được các ca thanh toán chuyển khoản. Cần nạp đủ ${DEFAULT_MIN_NURSE_DEPOSIT_VND.toLocaleString('vi-VN')} đ để mở khóa nhận ca tiền mặt.`
                  : (
                    <>
                      Bạn cần duy trì ký quỹ tối thiểu <span className="tabular-nums">{DEFAULT_MIN_NURSE_DEPOSIT_VND.toLocaleString('vi-VN')} đ</span> để nhận ca chăm sóc mới.
                    </>
                  )}
              </p>
            </div>
          </div>
          {USE_MOCK_JOB_BOARD ? (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setDepositAmount(DEFAULT_MIN_NURSE_DEPOSIT_VND);
                showToast(
                  'success',
                  `[Mô phỏng] Đã bổ sung ký quỹ. Số dư hiện tại: ${DEFAULT_MIN_NURSE_DEPOSIT_VND.toLocaleString('vi-VN')} đ`
                );
              }}
            >
              Mô phỏng bổ sung ký quỹ
            </button>
          ) : (
            <Link to="/wallet/deposit" className="btn btn-secondary btn-sm">
              Nạp ký quỹ
            </Link>
          )}
        </div>
      )}

      {/* Lời mời trực tiếp từ gia đình */}
      {directInvite && (
        <DirectInviteCard
          invite={directInvite}
          onAccept={handleAcceptDirectInvite}
          onDecline={handleDeclineDirectInvite}
          onViewDetail={handleViewInviteDetail}
          isProcessing={isProcessing}
        />
      )}

      {/* Thanh bộ lọc gọn gàng */}
      <div className="toolbar" style={{ borderTop: 0, paddingTop: 0 }}>
        <button type="button" className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>
          <Filter size={15} />
          Tất cả
        </button>
        <button type="button" className={filter === 'shift' ? 'active' : ''} onClick={() => setFilter('shift')}>
          Theo ca dài
        </button>
        <button type="button" className={filter === 'task' ? 'active' : ''} onClick={() => setFilter('task')}>
          Thủ thuật lẻ
        </button>
        <button type="button" className={filter === 'near' ? 'active' : ''} onClick={() => setFilter('near')}>
          Gần khu vực (≤ 3 km)
        </button>
        <button type="button" className={filter === 'bonus' ? 'active' : ''} onClick={() => setFilter('bonus')}>
          <Zap size={14} />
          Có thưởng thêm
        </button>
      </div>

      {/* Danh sách ca */}
      {loading ? (
        <div className="ledger-panel" style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--ink-secondary)' }}>
          Đang tải danh sách việc làm phù hợp...
        </div>
      ) : jobs.length === 0 ? (
        <div className="ledger-panel" style={{ padding: '48px 24px', textAlign: 'center' }}>
          <p className="prose-limit" style={{ fontSize: 'var(--text-body-lg)', color: 'var(--ink-secondary)', margin: '0 auto' }}>
            Hiện chưa có ca nào khớp bộ lọc trong bán kính 10 km. Hãy thử mở rộng lịch rảnh hoặc chuyển sang bộ lọc Tất cả.
          </p>
        </div>
      ) : (
        <div>
          {jobs.map((job) => (
            <JobCard
              key={job.id}
              job={job}
              onAccept={handleAcceptJob}
              onViewDetails={(j) => setSelectedJobForDetail(j)}
              isAccepting={isProcessing}
            />
          ))}
        </div>
      )}

      {/* Ghi chú quy chế chuyên môn gọn nhẹ */}
      <div className="ledger-panel" style={{ marginTop: 28, background: 'var(--surface-subtle)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: 'var(--ink-primary)', marginBottom: 8 }}>
          <ShieldCheck size={18} color="var(--brand-jade)" />
          <span>Phân quyền chuyên môn theo Giấy phép hành nghề</span>
        </div>
        <p className="prose-limit" style={{ margin: 0, fontSize: 'var(--text-body)', color: 'var(--ink-secondary)', lineHeight: 1.6 }}>
          Điều dưỡng Cấp 2 (đã xác thực GPHN) nhận được cả ca chăm sóc cơ bản và thủ thuật xâm lấn có y lệnh. Điều dưỡng Cấp 1 tập trung vào nhóm chăm sóc sinh hoạt và theo dõi sinh hiệu cơ bản để bảo đảm an toàn người bệnh.
        </p>
      </div>

      {/* Job Detail Modal */}
      {selectedJobForDetail && (
        <JobDetailModal
          job={selectedJobForDetail}
          onClose={() => {
            setSelectedJobForDetail(null);
            setDetailIsInvite(false);
          }}
          onAccept={
            detailIsInvite
              ? async (id: string) => {
                  await handleAcceptDirectInvite(id);
                  setDetailIsInvite(false);
                  return true;
                }
              : handleAcceptJob
          }
          isAccepting={isProcessing}
        />
      )}

      {/* Radar Modal Popup */}
      {radarJob && (
        <RadarModal
          radarJob={radarJob}
          onAccept={handleAcceptRadar}
          onDismiss={handleDismissRadar}
          isProcessing={isProcessing}
        />
      )}

      {/* Thanh công cụ kiểm thử — chỉ hiển thị trong DEV + mock mode */}
      {SHOW_DEV_SANDBOX && (
        <div className="dev-sandbox-dock">
          {sandboxOpen && (
            <div className="dev-sandbox-panel">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <strong style={{ fontSize: 'var(--text-body)', color: 'var(--ink-primary)' }}>Công cụ mô phỏng kiểm thử</strong>
                <button
                  type="button"
                  className="btn-close-sm"
                  onClick={() => setSandboxOpen(false)}
                  aria-label="Đóng công cụ mô phỏng"
                >
                  <X size={16} />
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ justifyContent: 'flex-start', fontSize: 'var(--text-caption)' }}
                  onClick={() => setUserTier(userTier === 2 ? 1 : 2)}
                >
                  <UserCheck size={15} />
                  Đổi góc nhìn: {userTier === 2 ? 'Cấp 2 (Đang bật)' : 'Cấp 1 (Khóa xâm lấn)'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ justifyContent: 'flex-start', fontSize: 'var(--text-caption)' }}
                  onClick={() =>
                    setDepositAmount((prev) =>
                      prev !== null && prev >= DEFAULT_MIN_NURSE_DEPOSIT_VND
                        ? Math.round(DEFAULT_MIN_NURSE_DEPOSIT_VND / 2)
                        : DEFAULT_MIN_NURSE_DEPOSIT_VND
                    )
                  }
                >
                  <Wallet size={15} />
                  Ký quỹ: {depositAmount !== null && depositAmount >= DEFAULT_MIN_NURSE_DEPOSIT_VND ? 'Đủ chuẩn' : 'Giả lập thiếu'}
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{ justifyContent: 'flex-start', fontSize: 'var(--text-caption)' }}
                  onClick={handleTriggerRadar}
                >
                  <Radio size={15} />
                  Phát ca khẩn cấp qua Radar
                </button>
              </div>
            </div>
          )}

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ borderRadius: 999, boxShadow: '0 6px 18px rgba(16, 42, 36, 0.14)' }}
            onClick={() => setSandboxOpen((v) => !v)}
          >
            <SlidersHorizontal size={15} />
            Mô phỏng kiểm thử
          </button>
        </div>
      )}
    </div>
  );
};

export default JobBoardPage;
