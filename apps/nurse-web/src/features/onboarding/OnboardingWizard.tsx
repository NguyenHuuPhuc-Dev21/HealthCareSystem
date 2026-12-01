import React, { useEffect, useId, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Modal } from '../../components';
import { useAuth } from '../auth/AuthContext';
import { submitOnboarding } from './onboarding.api';
import {
    GPHN_AUTHORITY_OPTIONS,
    GPHN_SCOPE_OPTIONS,
    gphnDateErrors,
    localTodayIso,
    nextDayIso,
} from '../../lib/gphn-fields';

const DRAFT_KEY = 'onboarding_draft_v1';

const STEPS = [
    'Ảnh CCCD',
    'Ảnh chân dung',
    'Bằng tốt nghiệp',
    'Giấy phép hành nghề (GPHN)',
    'Giấy bổ trợ',
    'Xem lại & nộp',
] as const;

/** Ô chọn một file ảnh/tài liệu, hiện tên file và cho chọn lại. */
const FilePicker: React.FC<{
    label: string;
    file: File | null;
    onChange: (f: File | null) => void;
    accept?: string;
}> = ({ label, file, onChange, accept = 'image/*,.pdf' }) => {
    const inputId = useId();
    return (
        <div className={`file-picker ${file ? 'has-file' : ''}`}>
            <div className="field">
                <label htmlFor={inputId}>{label}</label>
                {file ? (
                    <div className="file-name">Đã chọn: {file.name}</div>
                ) : (
                    <div className="hint">Chưa chọn file nào</div>
                )}
                <input id={inputId} type="file" accept={accept} onChange={(e) => onChange(e.target.files?.[0] ?? null)} />
            </div>
        </div>
    );
};

/** Chụp chân dung trực tiếp bằng camera — không cho chọn ảnh từ thư viện (FR-AUTH-01). */
const CameraCapture: React.FC<{ file: File | null; onCapture: (f: File | null) => void }> = ({
    file,
    onCapture,
}) => {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const [running, setRunning] = useState(false);
    const [ready, setReady] = useState(false);
    const [camError, setCamError] = useState('');
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);

    const start = async () => {
        setCamError('');
        setReady(false);
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
                audio: false,
            });
            streamRef.current = stream;
            setRunning(true); // <video> chỉ được render sau bước này → gắn stream trong useEffect bên dưới
        } catch {
            setCamError('Không mở được camera. Vui lòng cho phép quyền camera (biểu tượng ổ khoá cạnh địa chỉ trang) rồi thử lại.');
        }
    };

    // Gắn stream vào <video> sau khi phần tử đã có trên trang. Trước đây gán srcObject lúc videoRef còn null
    // (video chưa render) nên khung hình đen và ảnh chụp ra cũng đen.
    useEffect(() => {
        const video = videoRef.current;
        const stream = streamRef.current;
        if (!running || !video || !stream) return;
        video.srcObject = stream;
        video.onloadedmetadata = () => {
            void video.play().catch(() => undefined);
            setReady(true);
        };
    }, [running]);

    const stop = () => {
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        if (videoRef.current) videoRef.current.srcObject = null;
        setRunning(false);
        setReady(false);
    };

    // Ảnh xem trước của ảnh đã chụp
    useEffect(() => {
        if (!file) {
            setPreviewUrl(null);
            return;
        }
        const url = URL.createObjectURL(file);
        setPreviewUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [file]);

    const capture = () => {
        const video = videoRef.current;
        if (!video || !ready || video.videoWidth === 0) {
            setCamError('Camera chưa sẵn sàng, đợi một chút rồi bấm chụp lại.');
            return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => {
            if (blob) onCapture(new File([blob], `chan-dung-${Date.now()}.jpg`, { type: 'image/jpeg' }));
            stop();
        }, 'image/jpeg', 0.9);
    };

    useEffect(() => stop, []);

    return (
        <div className="camera-box">
            {file && !running && (
                <>
                    {previewUrl && (
                        <img
                            src={previewUrl}
                            alt="Ảnh chân dung vừa chụp"
                            style={{ width: '100%', maxWidth: 480, borderRadius: 12, display: 'block', marginBottom: 8 }}
                        />
                    )}
                    <div className="alert-info">Đã chụp ảnh chân dung — chụp lại nếu ảnh chưa rõ mặt.</div>
                </>
            )}
            {!running && (
                <Button type="button" variant="secondary" onClick={start}>
                    {file ? 'Mở camera chụp lại' : 'Mở camera để chụp'}
                </Button>
            )}
            {running && (
                <>
                    <video ref={videoRef} autoPlay playsInline muted />
                    <div className="actions-row">
                        <Button type="button" onClick={capture} disabled={!ready}>
                            {ready ? 'Chụp ảnh chân dung' : 'Đang mở camera…'}
                        </Button>
                        <Button type="button" variant="secondary" onClick={stop}>
                            Tắt camera
                        </Button>
                    </div>
                </>
            )}
            {camError && <div className="alert-error">{camError}</div>}
        </div>
    );
};

interface DraftText {
    fullName: string;
    cccdNumber: string;
    gphnNumber: string;
    gphnIssuedDate: string;
    gphnExpiryDate: string;
    gphnAuthority: string;
    scopeOfPractice: string;
    yearsOfExp: string;
    isRetired: boolean;
}

const EMPTY_DRAFT: DraftText = {
    fullName: '',
    cccdNumber: '',
    gphnNumber: '',
    gphnIssuedDate: '',
    gphnExpiryDate: '',
    gphnAuthority: '',
    scopeOfPractice: '',
    yearsOfExp: '',
    isRetired: false,
};

/**
 * SH4 — Wizard đăng ký hồ sơ eKYC (layout SETUP của NAV-0 được gắn ở routes).
 * 6 bước: CCCD -> chân dung -> bằng -> GPHN -> giấy bổ trợ (bỏ qua được) -> nộp.
 */
export const OnboardingWizard: React.FC = () => {
    const { session, updateProfile, logout } = useAuth();
    const navigate = useNavigate();
    const [params] = useSearchParams();

    const [step, setStep] = useState<number>(() => {
        const fromUrl = Number(params.get('step'));
        if (Number.isInteger(fromUrl) && fromUrl >= 1 && fromUrl <= STEPS.length) return fromUrl - 1;
        try {
            return Number(JSON.parse(localStorage.getItem(DRAFT_KEY) ?? '{}').step ?? 0);
        } catch {
            return 0;
        }
    });
    const [text, setText] = useState<DraftText>(() => {
        try {
            return { ...EMPTY_DRAFT, ...(JSON.parse(localStorage.getItem(DRAFT_KEY) ?? '{}').text ?? {}) };
        } catch {
            return EMPTY_DRAFT;
        }
    });
    const [cccdFront, setCccdFront] = useState<File | null>(null);
    const [cccdBack, setCccdBack] = useState<File | null>(null);
    const [selfie, setSelfie] = useState<File | null>(null);
    const [degree, setDegree] = useState<File | null>(null);
    const [gphnFile, setGphnFile] = useState<File | null>(null);
    const [retirementFile, setRetirementFile] = useState<File | null>(null);
    const [confirmCancel, setConfirmCancel] = useState(false);
    const [error, setError] = useState('');
    const [submitting, setSubmitting] = useState(false);

    // Lưu nháp: chỉ bước + phần chữ (file không lưu được vào localStorage).
    useEffect(() => {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ step, text }));
    }, [step, text]);

    const today = localTodayIso();
    const gphnErr = gphnDateErrors(text.gphnIssuedDate, text.gphnExpiryDate, today);
    const canNext = (): boolean => {
        switch (step) {
            case 0:
                return !!cccdFront && !!cccdBack && text.cccdNumber.trim().length === 12;
            case 1:
                return !!selfie;
            case 2:
                return !!degree;
            case 3:
                // Không có GPHN vẫn qua được bước này — hồ sơ sẽ chỉ xét Tier 1.
                if (!gphnFile) return true;
                return (
                    !!text.gphnNumber &&
                    !!text.gphnIssuedDate &&
                    !!text.gphnExpiryDate &&
                    !gphnErr.issued &&
                    !gphnErr.expiry &&
                    !!text.gphnNumber.trim() &&
                    !!text.gphnAuthority.trim() &&
                    !!text.scopeOfPractice.trim()
                );
            default:
                return true;
        }
    };

    const handleSubmit = async () => {
        if (!session) return;
        setError('');
        setSubmitting(true);
        const form = new FormData();
        if (cccdFront) form.append('cccdFront', cccdFront);
        if (cccdBack) form.append('cccdBack', cccdBack);
        if (selfie) form.append('selfie', selfie);
        if (degree) form.append('degree', degree);
        if (gphnFile) form.append('gphn', gphnFile);
        if (retirementFile) form.append('retirementDecision', retirementFile);
        form.append('cccdNumber', text.cccdNumber.trim());
        form.append('gphnNumber', text.gphnNumber);
        form.append('gphnIssuedDate', text.gphnIssuedDate);
        form.append('gphnExpiryDate', text.gphnExpiryDate);
        form.append('gphnAuthority', text.gphnAuthority);
        form.append('scopeOfPractice', text.scopeOfPractice);
        form.append('yearsOfExp', text.yearsOfExp || '0');
        form.append('isRetiredMedicalStaff', String(text.isRetired));

        const res = await submitOnboarding(session.user.phone, form);
        setSubmitting(false);
        if (!res.success) {
            setError(res.error?.message ?? 'Nộp hồ sơ thất bại. Vui lòng thử lại');
            return;
        }
        localStorage.removeItem(DRAFT_KEY);
        updateProfile(res.data.profile, res.data.credentials);
        navigate('/pending', { replace: true });
    };

    // Hủy tạo hồ sơ khi CHƯA nộp: lúc này chưa có hồ sơ nào trên hệ thống,
    // chỉ có tài khoản SĐT + bản nháp ở máy người dùng -> xóa nháp, đăng xuất là xong.
    // Lần đăng nhập sau vẫn vào lại wizard từ đầu vì profile vẫn là null.
    const handleCancel = () => {
        localStorage.removeItem(DRAFT_KEY);
        logout();
        navigate('/login', { replace: true });
    };

    const setField = (k: keyof DraftText, v: string | boolean) =>
        setText((prev) => ({ ...prev, [k]: v }));

    return (
        <div>
            <div className="stepper">
                {STEPS.map((s, i) => (
                    <span key={s} className={`step ${i === step ? 'current' : i < step ? 'done' : ''}`}>
                        {i + 1}. {s}
                    </span>
                ))}
            </div>

            <div className="card">
                {step === 0 && (
                    <>
                        <h2>Bước 1 — Ảnh căn cước công dân</h2>
                        <p>Chụp/tải ảnh rõ nét cả hai mặt CCCD và nhập số CCCD 12 số.</p>
                        <div className="field">
                            <label htmlFor="cccd-number">Số Căn cước công dân (12 chữ số) *</label>
                            <input
                                id="cccd-number"
                                type="text"
                                maxLength={12}
                                placeholder="079123456789"
                                value={text.cccdNumber}
                                onChange={(e) => setField('cccdNumber', e.target.value.replace(/\D/g, ''))}
                            />
                        </div>
                        <FilePicker label="CCCD mặt trước" file={cccdFront} onChange={setCccdFront} accept="image/*" />
                        <FilePicker label="CCCD mặt sau" file={cccdBack} onChange={setCccdBack} accept="image/*" />
                    </>
                )}

                {step === 1 && (
                    <>
                        <h2>Bước 2 — Ảnh chân dung chụp trực tiếp</h2>
                        <p>
                            Ảnh phải chụp ngay bằng camera để đối chiếu với CCCD. Không chấp nhận ảnh chọn từ thư
                            viện.
                        </p>
                        <CameraCapture file={selfie} onCapture={setSelfie} />
                    </>
                )}

                {step === 2 && (
                    <>
                        <h2>Bước 3 — Bằng tốt nghiệp</h2>
                        <p>Bằng điều dưỡng / y sĩ / bác sĩ (ảnh hoặc PDF).</p>
                        <FilePicker label="Bằng chuyên môn" file={degree} onChange={setDegree} />
                        <div className="field">
                            <label htmlFor="years-exp">Số năm kinh nghiệm làm việc</label>
                            <input
                                id="years-exp"
                                type="number"
                                min="0"
                                max="70"
                                placeholder="Ví dụ: 5"
                                value={text.yearsOfExp}
                                onChange={(e) => setField('yearsOfExp', e.target.value)}
                            />
                        </div>
                    </>
                )}

                {step === 3 && (
                    <>
                        <h2>Bước 4 — Giấy phép hành nghề (GPHN)</h2>
                        <p>
                            Có GPHN còn hạn sẽ được duyệt vào <strong>Tier 2 (chuyên môn cao)</strong>. Nếu chưa
                            có hoặc GPHN đã hết hạn, bạn vẫn có thể bỏ qua bước này để vào{' '}
                            <strong>Tier 1 (chăm sóc cơ bản)</strong>.
                        </p>
                        <FilePicker label="Ảnh / file GPHN" file={gphnFile} onChange={setGphnFile} />
                        {gphnFile && (
                            <>
                                <div className="field">
                                    <label htmlFor="gphn-num">Số GPHN *</label>
                                    <input
                                        id="gphn-num"
                                        type="text"
                                        placeholder="01284/GPHN-ĐN"
                                        value={text.gphnNumber}
                                        onChange={(e) => setField('gphnNumber', e.target.value)}
                                    />
                                </div>
                                <div className="field">
                                    <label htmlFor="gphn-issued">Ngày cấp *</label>
                                    <input
                                        id="gphn-issued"
                                        type="date"
                                        max={today}
                                        value={text.gphnIssuedDate}
                                        onChange={(e) => setField('gphnIssuedDate', e.target.value)}
                                        aria-invalid={!!gphnErr.issued}
                                    />
                                    {gphnErr.issued && <div className="alert-error" role="alert">{gphnErr.issued}</div>}
                                </div>
                                <div className="field">
                                    <label htmlFor="gphn-authority">Cơ quan cấp GPHN *</label>
                                    <input
                                        id="gphn-authority"
                                        type="text"
                                        list="gphn-authority-options"
                                        autoComplete="off"
                                        placeholder="Gõ hoặc chọn, vd. Sở Y tế TP. Đà Nẵng"
                                        value={text.gphnAuthority}
                                        onChange={(e) => setField('gphnAuthority', e.target.value)}
                                    />
                                    <datalist id="gphn-authority-options">
                                        {GPHN_AUTHORITY_OPTIONS.map((o) => (
                                            <option key={o} value={o} />
                                        ))}
                                    </datalist>
                                </div>
                                <div className="field">
                                    <label htmlFor="gphn-scope">Phạm vi hành nghề *</label>
                                    <input
                                        id="gphn-scope"
                                        type="text"
                                        list="gphn-scope-options"
                                        autoComplete="off"
                                        placeholder="Gõ hoặc chọn, vd. Điều dưỡng đa khoa"
                                        value={text.scopeOfPractice}
                                        onChange={(e) => setField('scopeOfPractice', e.target.value)}
                                    />
                                    <datalist id="gphn-scope-options">
                                        {GPHN_SCOPE_OPTIONS.map((o) => (
                                            <option key={o} value={o} />
                                        ))}
                                    </datalist>
                                </div>
                                <div className="field">
                                    <label htmlFor="gphn-exp">Ngày hết hạn của GPHN *</label>
                                    <input
                                        id="gphn-exp"
                                        type="date"
                                        min={nextDayIso(
                                            text.gphnIssuedDate && text.gphnIssuedDate > today ? text.gphnIssuedDate : today
                                        )}
                                        value={text.gphnExpiryDate}
                                        onChange={(e) => setField('gphnExpiryDate', e.target.value)}
                                        aria-invalid={!!gphnErr.expiry}
                                    />
                                    {gphnErr.expiry && gphnErr.expiry.startsWith('Ngày hết hạn phải sau ngày cấp') && (
                                        <div className="alert-error" role="alert">{gphnErr.expiry}</div>
                                    )}
                                </div>
                                {text.gphnExpiryDate && text.gphnExpiryDate <= today && (
                                    <div className="alert-error">
                                        GPHN đã hết hạn — vui lòng bỏ file này ra nếu chưa gia hạn xong. Bạn vẫn được
                                        xét Tier 1 và có thể tải GPHN mới sau.
                                    </div>
                                )}
                            </>
                        )}
                    </>
                )}

                {step === 4 && (
                    <>
                        <h2>Bước 5 — Giấy tờ bổ trợ (không bắt buộc)</h2>
                        <p>Dành cho điều dưỡng / bác sĩ đã về hưu muốn nhận huy hiệu kinh nghiệm.</p>
                        <FilePicker
                            label="Quyết định nghỉ hưu"
                            file={retirementFile}
                            onChange={setRetirementFile}
                        />
                        <div className="field checkbox-row">
                            <label>
                                <input
                                    type="checkbox"
                                    checked={text.isRetired}
                                    onChange={(e) => setField('isRetired', e.target.checked)}
                                />
                                Tôi là nhân viên y tế đã về hưu
                            </label>
                        </div>
                    </>
                )}

                {step === 5 && (
                    <>
                        <h2>Bước 6 — Xem lại hồ sơ trước khi nộp</h2>
                        <p>Kiểm tra kỹ các thông tin. Sau khi nộp, Admin sẽ thẩm định từng giấy tờ.</p>
                        <div className="cred-row">
                            <span>Số CCCD</span>
                            <span>{text.cccdNumber || 'Chưa nhập'}</span>
                        </div>
                        <div className="cred-row">
                            <span>Ảnh CCCD 2 mặt</span>
                            <span>{cccdFront && cccdBack ? '✓ Đã chọn đủ' : 'Thiếu ảnh'}</span>
                        </div>
                        <div className="cred-row">
                            <span>Ảnh chân dung chụp camera</span>
                            <span>{selfie ? '✓ Đã chụp' : 'Chưa chụp'}</span>
                        </div>
                        <div className="cred-row">
                            <span>Bằng chuyên môn</span>
                            <span>{degree ? `✓ ${degree.name}` : 'Chưa chọn'}</span>
                        </div>
                        <div className="cred-row">
                            <span>Kinh nghiệm</span>
                            <span>{text.yearsOfExp || 0} năm</span>
                        </div>
                        <div className="cred-row">
                            <span>GPHN</span>
                            <span>
                                {gphnFile
                                    ? `✓ ${text.gphnNumber} — hết hạn ${text.gphnExpiryDate}`
                                    : 'Không nộp (xét Tier 1)'}
                            </span>
                        </div>
                        <div className="cred-row">
                            <span>Quyết định nghỉ hưu</span>
                            <span>{retirementFile ? `✓ ${retirementFile.name}` : 'Không nộp'}</span>
                        </div>
                        <div className="alert-info">
                            Hồ sơ nộp xong sẽ ở trạng thái <strong>Chờ duyệt</strong>. Bạn chỉ có thể nhận ca sau
                            khi Admin duyệt và gán Tier.
                        </div>
                    </>
                )}

                {error && <div className="alert-error">{error}</div>}

                <div className="actions-row">
                    {step > 0 && (
                        <Button type="button" variant="secondary" onClick={() => setStep((s) => s - 1)}>
                            ← Quay lại
                        </Button>
                    )}
                    {step < STEPS.length - 1 && (
                        <Button type="button" onClick={() => setStep((s) => s + 1)} disabled={!canNext()}>
                            Tiếp theo →
                        </Button>
                    )}
                    {step === STEPS.length - 1 && (
                        <Button type="button" onClick={handleSubmit} disabled={submitting}>
                            {submitting ? 'Đang nộp hồ sơ…' : 'Nộp hồ sơ để duyệt'}
                        </Button>
                    )}
                    <button
                        type="button"
                        className="btn-cancel-draft"
                        onClick={() => setConfirmCancel(true)}
                        disabled={submitting}
                    >
                        Hủy tạo hồ sơ
                    </button>
                </div>
            </div>

            <Modal
                open={confirmCancel}
                onClose={() => setConfirmCancel(false)}
                titleId="modal-cancel-title"
                maxWidth={460}
            >
                <h3 id="modal-cancel-title" style={{ marginTop: 0 }}>Hủy tạo hồ sơ?</h3>
                <p>
                    Mọi thông tin bạn đã nhập và các ảnh đã chọn sẽ bị xóa. Lần sau đăng nhập, bạn sẽ tạo lại
                    hồ sơ từ đầu.
                </p>
                <div className="actions-row">
                    <Button type="button" variant="secondary" onClick={() => setConfirmCancel(false)}>
                        Tiếp tục tạo hồ sơ
                    </Button>
                    <Button type="button" className="btn-danger" onClick={handleCancel}>
                        Xác nhận hủy
                    </Button>
                </div>
            </Modal>
        </div>
    );
};
