import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Award,
  Calendar,
  ChevronRight,
  FileText,
  LogOut,
  Phone,
  Scale,
  ShieldCheck,
  Star,
  Type,
  User,
  Wallet,
} from 'lucide-react';
import { NurseTier, ProfileStatus } from '@healthcare-system/shared';
import { useAuth } from '../auth/AuthContext';
import { PolicyGateModal } from '../../components/PolicyGateModal';
import { initialsOf } from '../../components/layout/NurseLayout';
import { maskPhone } from '../../lib/formatters';
import { getLargeFontEnabled, setLargeFontEnabled } from '../../lib/preferences';
import { SUPPORT_HOTLINE, SUPPORT_HOURS, SUPPORT_TEL_HREF } from '../../lib/support';

function statusMeta(status?: string): { label: string; toneClass: string; desc: string } {
  switch (status) {
    case ProfileStatus.ACTIVE:
      return {
        label: 'Đang hoạt động',
        toneClass: 'status-pill status-pill--jade',
        desc: 'Hồ sơ đã xác thực, đủ điều kiện nhận ca và thực hiện chăm sóc.',
      };
    case ProfileStatus.PENDING_VERIFICATION:
      return {
        label: 'Chờ duyệt hồ sơ',
        toneClass: 'status-pill status-pill--ochre',
        desc: 'Bộ phận chuyên môn đang kiểm tra giấy tờ hành nghề của bạn.',
      };
    case ProfileStatus.SUSPENDED:
      return {
        label: 'Đang tạm khóa',
        toneClass: 'status-pill status-pill--crimson',
        desc: 'Tài khoản tạm khóa nhận ca mới. Kiểm tra Ví ký quỹ, Hoa hồng hoặc Điểm uy tín.',
      };
    case ProfileStatus.BANNED:
      return {
        label: 'Ngừng hợp tác',
        toneClass: 'status-pill status-pill--crimson',
        desc: 'Tài khoản đã bị khóa vĩnh viễn theo quy định nền tảng.',
      };
    default:
      return {
        label: status || 'Chưa xác định',
        toneClass: 'status-pill',
        desc: 'Liên hệ hỗ trợ nếu trạng thái hồ sơ chưa chính xác.',
      };
  }
}

export const ProfilePage: React.FC = () => {
  const { session, logout } = useAuth();
  const navigate = useNavigate();
  const [largeFont, setLargeFont] = useState<boolean>(() => getLargeFontEnabled());
  const [showPolicies, setShowPolicies] = useState(false);

  const user = session?.user;
  const profile = session?.profile;
  const fullName = user?.full_name ?? 'Điều dưỡng viên';
  const phone = user?.phone ?? '';
  const isTier2 = profile?.tier === NurseTier.TIER_2_SPECIALIST;
  const isRetired = Boolean((profile as Record<string, unknown> | undefined)?.is_retired_medical_staff);
  const statusInfo = statusMeta(profile?.profile_status);

  const handleToggleLargeFont = () => {
    const next = !largeFont;
    setLargeFont(next);
    setLargeFontEnabled(next);
  };

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const quickLinks = [
    {
      to: '/credentials',
      icon: <FileText size={20} />,
      title: 'Giấy tờ & Chứng chỉ hành nghề (GPHN)',
      subtitle: 'Xem trạng thái duyệt CCCD, bằng cấp, gia hạn GPHN',
    },
    {
      to: '/schedule',
      icon: <Calendar size={20} />,
      title: 'Lịch rảnh & Ngày nghỉ',
      subtitle: 'Cấu hình khung giờ làm việc cố định và ngày nghỉ phép',
    },
    {
      to: '/wallet',
      icon: <Wallet size={20} />,
      title: 'Ví & Thu nhập',
      subtitle: 'Số dư khả dụng, tiền giữ chờ quyết toán, rút tiền ngân hàng',
    },
    {
      to: '/wallet/deposit',
      icon: <ShieldCheck size={20} />,
      title: 'Ký quỹ & Yêu cầu đóng tài khoản',
      subtitle: 'Quản lý ký quỹ bảo chứng và yêu cầu hoàn trả khi ngừng hoạt động',
    },
    {
      to: '/trust-score',
      icon: <Star size={20} />,
      title: 'Đánh giá & Điểm uy tín (TrustScore)',
      subtitle: 'Theo dõi điểm uy tín hiện tại, lịch sử cộng/trừ và đánh giá',
    },
    {
      to: '/disputes',
      icon: <Scale size={20} />,
      title: 'Khiếu nại & Phản hồi',
      subtitle: 'Gửi phản hồi giải trình hoặc theo dõi các vụ việc cần xử lý',
    },
  ];

  return (
    <div style={{ maxWidth: 880, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-head">
        <div>
          <h1 className="font-display" style={{ margin: 0, fontSize: 'var(--text-headline)', color: 'var(--ink-primary)' }}>
            Hồ sơ cá nhân &amp; Cài đặt
          </h1>
          <p style={{ margin: '6px 0 0', fontSize: 'var(--text-body-lg)', color: 'var(--ink-secondary)' }}>
            Quản lý thông tin tài khoản, trạng thái hành nghề và tùy chỉnh hiển thị dễ đọc.
          </p>
        </div>
      </div>

      {/* Thẻ thông tin cá nhân + trạng thái tài khoản */}
      <section className="ledger-panel" style={{ padding: 24 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 18, justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <span
              className="avatar lg"
              style={{ width: 64, height: 64, fontSize: 'var(--text-title)', flexShrink: 0 }}
              aria-hidden="true"
            >
              {initialsOf(fullName)}
            </span>
            <div>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                <h2 style={{ margin: 0, fontSize: 'var(--text-title)', color: 'var(--ink-primary)' }}>
                  {fullName}
                </h2>
                <span className={statusInfo.toneClass}>{statusInfo.label}</span>
              </div>
              <div style={{ marginTop: 6, fontSize: 'var(--text-body)', color: 'var(--ink-secondary)' }}>
                <span className="tabular-nums">{phone ? maskPhone(phone) : 'Chưa cập nhật SĐT'}</span>
                {' · '}
                <span>{isTier2 ? 'Điều dưỡng Cấp 2 — Chuyên môn' : 'Điều dưỡng Cấp 1 — Cơ bản'}</span>
              </div>
              {isRetired && (
                <div
                  style={{
                    marginTop: 8,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 10px',
                    borderRadius: 999,
                    background: 'var(--brand-jade-soft)',
                    color: 'var(--brand-jade)',
                    fontSize: 'var(--text-caption)',
                    fontWeight: 700,
                  }}
                >
                  <Award size={15} aria-hidden="true" />
                  <span>Cán bộ y tế nghỉ hưu đã xác thực</span>
                </div>
              )}
            </div>
          </div>
        </div>

        <div
          style={{
            marginTop: 18,
            padding: '14px 16px',
            borderRadius: 12,
            background: 'var(--surface-subtle)',
            border: '1px solid var(--border-hairline)',
            fontSize: 'var(--text-body)',
            color: 'var(--ink-primary)',
            display: 'flex',
            alignItems: 'flex-start',
            gap: 10,
          }}
        >
          <User size={18} style={{ flexShrink: 0, marginTop: 3, color: 'var(--brand-jade)' }} aria-hidden="true" />
          <div>
            <strong>Trạng thái hành nghề:</strong> {statusInfo.desc}
          </div>
        </div>
      </section>

      {/* Cài đặt hiển thị Elder-Friendly */}
      <section className="ledger-panel" style={{ padding: 24 }}>
        <h3 style={{ margin: '0 0 14px', fontSize: 'var(--text-title)', color: 'var(--ink-primary)' }}>
          Cài đặt hiển thị
        </h3>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            padding: '14px 16px',
            borderRadius: 12,
            border: '1px solid var(--border-hairline)',
            background: 'var(--surface-paper)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            <Type size={22} style={{ color: 'var(--brand-jade)', flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <div>
              <div style={{ fontWeight: 700, fontSize: 'var(--text-body-lg)', color: 'var(--ink-primary)' }}>
                Chế độ chữ lớn (Elder-Friendly)
              </div>
              <div style={{ fontSize: 'var(--text-body)', color: 'var(--ink-secondary)', marginTop: 2 }}>
                Phóng to cỡ chữ nội dung, mô tả và nhãn trên toàn bộ cổng web để dễ đọc hơn.
              </div>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={largeFont}
            onClick={handleToggleLargeFont}
            className={`btn ${largeFont ? 'btn-primary' : 'btn-secondary'}`}
            style={{ minWidth: 120, flexShrink: 0 }}
          >
            {largeFont ? 'Đang BẬT' : 'Đang TẮT'}
          </button>
        </div>
      </section>

      {/* Liên kết nhanh quản lý hồ sơ */}
      <section className="ledger-panel" style={{ padding: 24 }}>
        <h3 style={{ margin: '0 0 14px', fontSize: 'var(--text-title)', color: 'var(--ink-primary)' }}>
          Quản lý tài khoản &amp; nghiệp vụ
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {quickLinks.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 14,
                padding: '14px 16px',
                borderRadius: 12,
                border: '1px solid var(--border-hairline)',
                background: 'var(--surface-paper)',
                textDecoration: 'none',
                color: 'var(--ink-primary)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <span
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 10,
                    background: 'var(--brand-jade-soft)',
                    color: 'var(--brand-jade)',
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  {item.icon}
                </span>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 'var(--text-body-lg)' }}>{item.title}</div>
                  <div style={{ fontSize: 'var(--text-body)', color: 'var(--ink-secondary)', marginTop: 2 }}>
                    {item.subtitle}
                  </div>
                </div>
              </div>
              <ChevronRight size={20} style={{ color: 'var(--ink-muted)', flexShrink: 0 }} aria-hidden="true" />
            </Link>
          ))}
        </div>
      </section>

      {/* Hỗ trợ & Đăng xuất */}
      <section className="ledger-panel" style={{ padding: 24, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 'var(--text-body-lg)', color: 'var(--ink-primary)' }}>
            Hỗ trợ điều dưỡng CareNest
          </div>
          {SUPPORT_HOTLINE ? (
            <div style={{ fontSize: 'var(--text-body)', color: 'var(--ink-secondary)', marginTop: 4 }}>
              Tổng đài:{' '}
              <a href={SUPPORT_TEL_HREF} style={{ color: 'var(--brand-jade)', fontWeight: 700 }}>
                <Phone size={14} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
                {SUPPORT_HOTLINE}
              </a>
              {SUPPORT_HOURS ? ` (${SUPPORT_HOURS})` : ''}
            </div>
          ) : (
            <div style={{ fontSize: 'var(--text-body)', color: 'var(--ink-secondary)', marginTop: 4 }}>
              Khi cần hỗ trợ ca trực hoặc đối soát, vui lòng gửi yêu cầu tại mục Khiếu nại &amp; Phản hồi.
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setShowPolicies(true)}
          >
            <FileText size={18} aria-hidden="true" />
            Xem Chính sách &amp; Điều khoản
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleLogout} style={{ color: 'var(--alert-crimson)' }}>
            <LogOut size={18} aria-hidden="true" />
            Đăng xuất tài khoản
          </button>
        </div>
      </section>

      <PolicyGateModal
        open={showPolicies}
        mode="preview"
        onAccept={() => setShowPolicies(false)}
        onClose={() => setShowPolicies(false)}
      />
    </div>
  );
};
