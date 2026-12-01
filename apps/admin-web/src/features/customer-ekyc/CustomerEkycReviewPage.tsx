import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Alert, Button } from '../../components';
import { AdminLayout, initialsOf } from '../../components/layout/AdminLayout';
import { getErrorMessage } from '../../lib/errors';
import { formatDateTime } from '../../lib/formatters';
import { useAuth } from '../auth';
import { useQueueSummary } from '../nurse-verification/useQueueSummary';
import { getCustomerEkyc, reviewCustomerEkyc } from './customer-ekyc.api';
import type { CustomerEkycDetail, CustomerKycStatus } from './customer-ekyc.api';

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; data: CustomerEkycDetail };

const STATUS_CHIP: Record<CustomerKycStatus, { cls: string; text: string }> = {
  PENDING: { cls: 'amber', text: 'Chờ duyệt' },
  VERIFIED: { cls: 'teal', text: 'Đã xác minh' },
  UNVERIFIED: { cls: 'grey', text: 'Chưa xác minh' },
};

const REJECT_PRESETS = [
  'Ảnh CCCD bị mờ, không đọc được thông tin',
  'Ảnh chân dung không khớp với ảnh trên CCCD',
  'CCCD đã hết hạn',
  'Thiếu mặt sau CCCD',
];

function IdentityImage({ label, url }: { label: string; url: string | null }) {
  return (
    <figure className="card doc-card" style={{ flexDirection: 'column', alignItems: 'stretch', margin: 0 }}>
      <b>{label}</b>
      {url ? (
        <a href={url} target="_blank" rel="noreferrer" title="Mở ảnh gốc ở tab mới">
          <img src={url} alt={label} style={{ width: '100%', maxHeight: 260, objectFit: 'contain', borderRadius: 8, background: '#f4f6f8', marginTop: 8 }} />
        </a>
      ) : (
        <p className="muted">Không có ảnh</p>
      )}
    </figure>
  );
}

/** Thẩm định eKYC một khách hàng: xem CCCD 2 mặt + chân dung, duyệt hoặc từ chối có lý do. */
export function CustomerEkycReviewPage() {
  const { customerId = '' } = useParams<{ customerId: string }>();
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const { total } = useQueueSummary();

  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchDetail = useCallback(async () => {
    setLoad({ state: 'loading' });
    const res = await getCustomerEkyc(customerId);
    setLoad(res.success ? { state: 'ready', data: res.data } : { state: 'error', message: getErrorMessage(res.error) });
  }, [customerId]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  const decide = async (approve: boolean) => {
    if (load.state !== 'ready') return;
    const trimmed = reason.trim();
    if (!approve && (trimmed.length < 5 || trimmed.length > 500)) {
      setError('Lý do từ chối cần từ 5 đến 500 ký tự — khách sẽ đọc lý do này để nộp lại.');
      return;
    }
    setSubmitting(true);
    setError(null);
    const res = await reviewCustomerEkyc(
      customerId,
      approve ? { decision: 'APPROVED' } : { decision: 'REJECTED', rejectionReason: trimmed },
    );
    setSubmitting(false);
    if (!res.success) {
      setError(getErrorMessage(res.error, 'Chưa lưu được quyết định. Vui lòng thử lại.'));
      if (res.error?.code === 'EKYC_NOT_PENDING') fetchDetail();
      return;
    }
    const name = load.data.fullName;
    navigate('/customer-ekyc', {
      state: {
        flash: approve
          ? `Đã duyệt eKYC của ${name}. Khách có thể đặt ca chăm sóc tại nhà.`
          : `Đã từ chối eKYC của ${name}. Khách sẽ thấy lý do và nộp lại.`,
      },
    });
  };

  const backLink = <Link to="/customer-ekyc">← Hàng đợi eKYC khách hàng</Link>;

  if (load.state !== 'ready') {
    return (
      <AdminLayout fullName={user?.full_name} badges={{ nurseQueue: total }} onSignOut={signOut}>
        <p className="crumb">{backLink}</p>
        {load.state === 'loading' ? (
          <div className="card step-card skeleton">Đang tải hồ sơ…</div>
        ) : (
          <div className="card step-card">
            <Alert title="Không tải được hồ sơ.">{load.message}</Alert>
            <Button variant="secondary" onClick={fetchDetail}>Thử lại</Button>
          </div>
        )}
      </AdminLayout>
    );
  }

  const d = load.data;
  const status = STATUS_CHIP[d.kycStatus] ?? STATUS_CHIP.UNVERIFIED;
  const files = d.identityFiles;

  return (
    <AdminLayout fullName={user?.full_name} badges={{ nurseQueue: total }} onSignOut={signOut}>
      <div className="page-head page-head--row">
        <div>
          <h1>Thẩm định eKYC · {d.fullName}</h1>
          <p className="crumb">
            {backLink}
            {d.submittedAt && <> · Nộp lúc {formatDateTime(d.submittedAt)}</>}
          </p>
        </div>
        <span className={`chip ${status.cls}`}>{status.text}</span>
      </div>

      <div className="card applicant">
        <span className="avatar avatar--xl" aria-hidden="true">{initialsOf(d.fullName)}</span>
        <div className="applicant__info">
          <b>{d.fullName}</b>
          <p>
            {d.phone} · Số CCCD khai báo: <b>{d.cccdNumber ?? '—'}</b>
          </p>
        </div>
      </div>

      <h2 className="section-title">Giấy tờ đã nộp</h2>
      <p className="muted">
        Đối chiếu số CCCD khai báo với ảnh, và khuôn mặt trên ảnh chân dung với ảnh trên CCCD.
        {d.linksExpireInSeconds ? ` Link ảnh hết hạn sau ${Math.round(d.linksExpireInSeconds / 60)} phút — tải lại trang nếu ảnh không hiện.` : ''}
      </p>
      <div className="doc-cards">
        <IdentityImage label="CCCD mặt trước" url={files?.cccdFrontUrl ?? null} />
        <IdentityImage label="CCCD mặt sau" url={files?.cccdBackUrl ?? null} />
        <IdentityImage label="Ảnh chân dung" url={files?.portraitUrl ?? null} />
      </div>

      {d.kycStatus === 'PENDING' ? (
        <section className="card decision">
          <h3 className="decision__title">Quyết định</h3>
          {error && <Alert>{error}</Alert>}
          {rejecting && (
            <div className="field">
              <label htmlFor="ekyc-reason">Lý do từ chối (khách sẽ thấy) <span className="req">*</span></label>
              <div className="chip-select" style={{ marginBottom: 8 }}>
                {REJECT_PRESETS.map((p) => (
                  <button type="button" key={p} className={reason === p ? 'selected' : ''} onClick={() => setReason(p)}>
                    {p}
                  </button>
                ))}
              </div>
              <textarea
                id="ekyc-reason"
                className="input textarea"
                rows={3}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ví dụ: Ảnh CCCD mặt sau bị mờ, vui lòng chụp lại nơi đủ sáng"
              />
            </div>
          )}
          <div className="decision__actions">
            {rejecting ? (
              <>
                <Button variant="secondary" onClick={() => { setRejecting(false); setError(null); }} disabled={submitting}>
                  Huỷ
                </Button>
                <Button variant="danger" onClick={() => decide(false)} loading={submitting}>
                  Xác nhận từ chối
                </Button>
              </>
            ) : (
              <>
                <Button variant="secondary" onClick={() => setRejecting(true)} disabled={submitting}>
                  Từ chối
                </Button>
                <Button onClick={() => decide(true)} loading={submitting}>
                  Duyệt eKYC
                </Button>
              </>
            )}
          </div>
        </section>
      ) : (
        <section className="card decision">
          <h3 className="decision__title">Kết quả</h3>
          <p>Hồ sơ này không còn chờ duyệt (trạng thái: {status.text}).</p>
        </section>
      )}
    </AdminLayout>
  );
}
