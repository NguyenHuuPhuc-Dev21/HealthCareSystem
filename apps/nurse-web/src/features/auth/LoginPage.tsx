import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isPolicyAcceptedInStorage, savePolicyAcceptanceInStorage } from '@healthcare-system/shared';
import { Button } from '../../components';
import { PolicyGateModal } from '../../components/PolicyGateModal';
import { requestOtp, USE_MOCK } from './auth.api';
import { AlertTriangle, ArrowLeft, Info } from 'lucide-react';

export const NURSE_PENDING_POLICY_KEY = 'carenest_nurse_policy_pending';

/** Logo CareNest: ô gạch teal + glyph nhà/trái tim y tế trắng (theo board SH). */
export const CareNestLogo: React.FC = () => (
    <div className="logo-c">
        <div className="logo-mark" aria-hidden="true">
            <svg width="30" height="30" viewBox="0 0 32 32" style={{ display: 'block' }}>
                <path d="M5 14 L16 5 L27 14" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M8.5 20.5 Q16 25.5 23.5 20.5" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
                <rect x="14.9" y="12.6" width="2.2" height="7" fill="#fff" />
                <rect x="12.5" y="15" width="7" height="2.2" fill="#fff" />
            </svg>
        </div>
        <div className="logo-name">CareNest</div>
        <div className="logo-tagline">YOUR HOME, OUR CARE</div>
    </div>
);

/** SH1 — Đăng nhập bằng số điện thoại. Màn chromeless (không navbar, theo NAV-0), giao diện theo board SH-design. */
export const LoginPage: React.FC = () => {
    const navigate = useNavigate();
    const [phone, setPhone] = useState('');
    const [policyAccepted, setPolicyAccepted] = useState(() =>
        isPolicyAcceptedInStorage(NURSE_PENDING_POLICY_KEY),
    );
    const [showPolicyModal, setShowPolicyModal] = useState(false);
    const [error, setError] = useState('');
    const [errorKind, setErrorKind] = useState<'policy' | 'network' | 'otp' | null>(null);
    const [loading, setLoading] = useState(false);
    // localhost chỉ dùng khi chạy dev; bản build thiếu VITE_LANDING_URL thì ẩn nút thay vì trỏ về localhost.
    const landingUrl: string = import.meta.env.VITE_LANDING_URL ?? (import.meta.env.DEV ? 'http://localhost:5177' : '');

    const phoneValid = /^0\d{9}$/.test(phone.replace(/\s/g, ''));

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!policyAccepted) {
            setError('Bạn cần đọc và đồng ý với Chính sách & Điều khoản nền tảng trước khi tiếp tục.');
            setErrorKind('policy');
            return;
        }
        setError('');
        setErrorKind(null);
        setLoading(true);
        const clean = phone.replace(/\s/g, '');
        savePolicyAcceptanceInStorage(NURSE_PENDING_POLICY_KEY);
        try {
            const res = await requestOtp(clean);
            if (!res.success) {
                setError(res.error?.message ?? 'Không gửi được mã OTP. Vui lòng thử lại');
                setErrorKind('otp');
                return;
            }
            sessionStorage.setItem('pending_phone', clean);
            sessionStorage.setItem('otp_resend_after', String(res.data.resendAfterSeconds));
            navigate('/login/otp');
        } catch {
            setError('Không thể kết nối tới máy chủ. Vui lòng kiểm tra kết nối mạng và thử lại.');
            setErrorKind('network');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="auth-zone">
            <div className="auth-card">
                {landingUrl ? (
                    <div className="auth-back-row">
                        <a href={landingUrl} className="auth-back-btn" title="Quay lại trang chủ CareNest">
                            <ArrowLeft size={16} aria-hidden="true" />
                            <span>Quay lại trang chủ</span>
                        </a>
                    </div>
                ) : null}
                <CareNestLogo />
                <div className="auth-badge-wrap">
                    <span className="auth-badge">CỔNG ĐIỀU DƯỠNG</span>
                </div>
                <h1 className="auth-title">Đăng nhập điều dưỡng</h1>
                <p className="sub">Nhập số điện thoại để nhận mã OTP</p>
                <form onSubmit={handleSubmit}>
                    <div className="field">
                        <label htmlFor="phone">Số điện thoại di động</label>
                        <div className="phone-wrap">
                            <span className="prefix">VN +84</span>
                            <input
                                id="phone"
                                type="tel"
                                inputMode="numeric"
                                autoComplete="tel"
                                placeholder="0905 123 456"
                                value={phone}
                                onChange={(e) => setPhone(e.target.value.replace(/[^\d\s]/g, ''))}
                            />
                        </div>
                        <div className="hint auth-hint-row">
                            <Info size={16} strokeWidth={1.75} aria-hidden="true" />
                            <span>Mã OTP gồm 6 chữ số sẽ được gửi qua SMS hoặc Zalo ZNS.</span>
                        </div>
                    </div>
                    {error && (
                        <div className="alert-error" role="alert">
                            <div className="inline-icon-text">
                                <AlertTriangle size={18} strokeWidth={1.75} aria-hidden="true" />
                                <strong>{error}</strong>
                            </div>
                            {errorKind === 'otp' && (
                                <p className="auth-error-sub">
                                    Vui lòng kiểm tra lại số điện thoại và thử lại sau ít phút.
                                </p>
                            )}
                        </div>
                    )}
                    <div className="auth-policy-box">
                        <label className="auth-policy-label">
                            <input
                                type="checkbox"
                                className="auth-policy-checkbox"
                                checked={policyAccepted}
                                onChange={(e) => {
                                    const next = e.target.checked;
                                    setPolicyAccepted(next);
                                    if (next) {
                                        savePolicyAcceptanceInStorage(NURSE_PENDING_POLICY_KEY);
                                        if (errorKind === 'policy') {
                                            setError('');
                                            setErrorKind(null);
                                        }
                                    }
                                }}
                            />
                            <span className="auth-policy-text">
                                Tôi đã đọc và đồng ý với{' '}
                                <button
                                    type="button"
                                    className="auth-policy-link"
                                    onClick={(e) => {
                                        e.preventDefault();
                                        setShowPolicyModal(true);
                                    }}
                                >
                                    Điều khoản sử dụng, Chính sách bảo mật (Luật BVDLCN 91/2025 &amp; NĐ 356/2025) &amp; Quy tắc SLA.
                                </button>
                            </span>
                        </label>
                    </div>
                    <Button type="submit" className="btn-block btn-lg" disabled={!phoneValid || !policyAccepted || loading}>
                        {loading ? 'Đang gửi mã…' : 'Nhận mã OTP →'}
                    </Button>
                </form>
                <p className="auth-footnote">
                    Chưa có tài khoản? Chỉ cần nhập số điện thoại và nhận OTP — hệ thống sẽ hướng dẫn bạn
                    đăng ký hồ sơ điều dưỡng ngay sau đó.
                </p>
            </div>
            <PolicyGateModal
                open={showPolicyModal}
                mode="preview"
                onAccept={() => {
                    setPolicyAccepted(true);
                    savePolicyAcceptanceInStorage(NURSE_PENDING_POLICY_KEY);
                }}
                onClose={() => setShowPolicyModal(false)}
            />

            {USE_MOCK && (
                <div className="auth-card mock-card">
                    <h2>Dữ liệu mẫu (chỉ hiện khi bật mock)</h2>
                    <p>
                        Mã OTP cho mọi số: <strong>123456</strong>. Dùng các số sau để thử từng trạng thái:
                    </p>
                    <table className="mock-table">
                        <thead>
                            <tr>
                                <th>Số điện thoại</th>
                                <th>Trạng thái</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr><td><strong>0901 111 111</strong></td><td>Chưa có hồ sơ → đi đăng ký (wizard)</td></tr>
                            <tr><td><strong>0902 222 222</strong></td><td>Trần Thị Mai — ACTIVE, Tier 2, điểm uy tín 92</td></tr>
                            <tr><td><strong>0903 333 333</strong></td><td>Phạm Thu Hà — đang chờ duyệt</td></tr>
                            <tr><td><strong>0906 666 666</strong></td><td>Đỗ Văn Bình — chờ duyệt, GPHN bị từ chối</td></tr>
                            <tr><td><strong>0904 444 444</strong></td><td>Nguyễn Văn An — bị tạm khoá (SUSPENDED)</td></tr>
                            <tr><td><strong>0905 555 555</strong></td><td>Lê Thị Hoa — ACTIVE Tier 1, GPHN đã hết hạn</td></tr>
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
};
