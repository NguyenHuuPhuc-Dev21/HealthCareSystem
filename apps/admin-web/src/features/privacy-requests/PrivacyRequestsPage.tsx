import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, ConfirmDialog, Pagination } from '../../components';
import { AdminLayout } from '../../components/layout/AdminLayout';
import { getErrorMessage } from '../../lib/errors';
import { formatDateTime } from '../../lib/formatters';
import { useAuth } from '../auth';
import { ReviewKindTabs } from '../customer-ekyc/ReviewKindTabs';
import { useQueueSummary } from '../nurse-verification/useQueueSummary';
import { PRIVACY_ERROR_MESSAGES, decidePrivacyRequest, getPrivacyRequests } from './privacy-requests.api';
import type { AdminPrivacyRequest, PrivacyRequestPage, PrivacyRequestStatus } from './privacy-requests.api';

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; page: PrivacyRequestPage };
type Pending = { item: AdminPrivacyRequest; decision: 'DONE' | 'REJECTED' } | null;

const STATUS_TABS: Array<{ value: PrivacyRequestStatus | ''; label: string }> = [
  { value: 'PENDING', label: 'Chờ xử lý' },
  { value: 'DONE', label: 'Đã thực hiện' },
  { value: 'REJECTED', label: 'Đã từ chối' },
  { value: '', label: 'Tất cả' },
];

const TYPE_LABEL: Record<AdminPrivacyRequest['requestType'], string> = {
  DELETE: 'Xoá dữ liệu',
  ANONYMIZE: 'Ẩn danh hoá',
};

const STATUS_LABEL: Record<PrivacyRequestStatus, string> = {
  PENDING: 'Chờ xử lý',
  DONE: 'Đã thực hiện',
  REJECTED: 'Đã từ chối',
};

/**
 * Hàng đợi yêu cầu xoá / ẩn danh dữ liệu người bệnh (NĐ 13/2023 · US-HP-03).
 * Khách gửi từ patient-web (POST /privacy-requests) → Admin thực hiện (ẩn danh ngay, không hoàn tác) hoặc từ chối.
 */
export function PrivacyRequestsPage() {
  const { user, signOut } = useAuth();
  const { total: nurseQueue } = useQueueSummary();
  const [status, setStatus] = useState<PrivacyRequestStatus | ''>('PENDING');
  const [offset, setOffset] = useState(0);
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [pending, setPending] = useState<Pending>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoad({ state: 'loading' });
    getPrivacyRequests(status, offset).then((res) => {
      if (cancelled) return;
      setLoad(res.success ? { state: 'ready', page: res.data } : { state: 'error', message: getErrorMessage(res.error) });
    });
    return () => {
      cancelled = true;
    };
  }, [status, offset, reloadKey]);

  const open = (item: AdminPrivacyRequest, decision: 'DONE' | 'REJECTED') => {
    setPending({ item, decision });
    setNote('');
    setActionError(null);
  };
  const close = useCallback(() => {
    if (!busy) setPending(null);
  }, [busy]);

  const confirm = async () => {
    if (!pending) return;
    setBusy(true);
    setActionError(null);
    const res = await decidePrivacyRequest(pending.item.requestId, pending.decision, pending.decision === 'DONE' ? note : undefined);
    setBusy(false);
    if (!res.success) {
      const code = res.error?.code ?? '';
      setActionError(PRIVACY_ERROR_MESSAGES[code] ?? getErrorMessage(res.error));
      if (code === 'REQUEST_NOT_PENDING') setReloadKey((k) => k + 1);
      return;
    }
    const who = pending.item.patientProfileName ?? 'hồ sơ';
    setFlash(pending.decision === 'DONE' ? `Đã ẩn danh dữ liệu của ${who}.` : `Đã từ chối yêu cầu của ${who}.`);
    setPending(null);
    setReloadKey((k) => k + 1);
  };

  return (
    <AdminLayout fullName={user?.full_name} badges={{ nurseQueue }} onSignOut={signOut}>
      <div className="page-head">
        <h1>Duyệt hồ sơ</h1>
        <p>Yêu cầu xoá / ẩn danh dữ liệu người bệnh (Nghị định 13/2023) — khách gửi từ ứng dụng, Admin thực hiện hoặc từ chối</p>
      </div>

      <ReviewKindTabs />

      <div className="tabs" role="tablist" aria-label="Trạng thái yêu cầu" style={{ marginTop: 8 }}>
        {STATUS_TABS.map((t) => (
          <button
            key={t.value || 'all'}
            type="button"
            role="tab"
            aria-selected={status === t.value}
            className={`tab${status === t.value ? ' active' : ''}`}
            onClick={() => {
              setStatus(t.value);
              setOffset(0);
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {flash && <Alert tone="success">{flash}</Alert>}

      <div className="card table-card">
        {load.state === 'loading' && <div className="table-empty">Đang tải yêu cầu…</div>}
        {load.state === 'error' && (
          <div className="table-empty">
            <Alert title="Không tải được danh sách yêu cầu.">{load.message}</Alert>
            <Button variant="secondary" onClick={() => setReloadKey((k) => k + 1)}>Thử lại</Button>
          </div>
        )}
        {load.state === 'ready' && load.page.items.length === 0 && (
          <div className="table-empty">{status === 'PENDING' ? 'Không có yêu cầu nào chờ xử lý.' : 'Không có yêu cầu nào.'}</div>
        )}
        {load.state === 'ready' && load.page.items.length > 0 && (
          <table className="data-table">
            <thead>
              <tr>
                <th>Khách hàng</th>
                <th>Hồ sơ người bệnh</th>
                <th>Loại yêu cầu</th>
                <th>Gửi lúc</th>
                <th>Trạng thái</th>
                <th aria-label="Thao tác" />
              </tr>
            </thead>
            <tbody>
              {load.page.items.map((item) => (
                <tr key={item.requestId}>
                  <td>
                    <b className="cell-title">{item.customerName ?? '—'}</b>
                    <div className="nowrap">{item.customerPhone ?? ''}</div>
                  </td>
                  <td>
                    {item.patientProfileName ?? '—'}
                    {item.hasOpenDispute && item.status === 'PENDING' && (
                      <div className="hint" style={{ color: 'var(--danger, #b91c1c)' }}>Đang có khiếu nại mở</div>
                    )}
                  </td>
                  <td className="nowrap">{TYPE_LABEL[item.requestType]}</td>
                  <td className="nowrap">{formatDateTime(item.createdAt)}</td>
                  <td className="nowrap">
                    {STATUS_LABEL[item.status]}
                    {item.processedAt && <div className="hint">{formatDateTime(item.processedAt)}</div>}
                  </td>
                  <td className="nowrap">
                    {item.status === 'PENDING' && (
                      <div style={{ display: 'flex', gap: 8 }}>
                        <Button size="sm" variant="secondary" onClick={() => open(item, 'REJECTED')}>Từ chối</Button>
                        <Button size="sm" onClick={() => open(item, 'DONE')} disabled={item.hasOpenDispute} title={item.hasOpenDispute ? 'Xử lý xong khiếu nại trước' : undefined}>
                          Thực hiện
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {load.state === 'ready' && (
          <Pagination total={load.page.total} limit={load.page.limit} offset={load.page.offset} onChange={setOffset} />
        )}
      </div>

      <p className="footnote">
        Yêu cầu cũ nhất ở trên cùng. "Thực hiện" ẩn danh hồ sơ ngay: tên thành "Đã ẩn danh", xoá ngày sinh, bệnh sử, địa chỉ,
        toạ độ, cân nặng — không hoàn tác được. Đơn đặt ca, sổ tiền và nhật ký vẫn được giữ theo quy định. Mỗi lần thực hiện
        ghi nhật ký kiểm toán DELETE_PATIENT_DATA.
      </p>

      {pending && (
        <ConfirmDialog
          title={pending.decision === 'DONE' ? 'Thực hiện xoá / ẩn danh dữ liệu?' : 'Từ chối yêu cầu?'}
          confirmLabel={pending.decision === 'DONE' ? 'Ẩn danh ngay' : 'Từ chối yêu cầu'}
          tone={pending.decision === 'DONE' ? 'danger' : 'primary'}
          busy={busy}
          onConfirm={confirm}
          onCancel={close}
        >
          {pending.decision === 'DONE' ? (
            <>
              <p>
                Hồ sơ <b>{pending.item.patientProfileName ?? '—'}</b> của khách <b>{pending.item.customerName ?? '—'}</b> sẽ bị ẩn danh
                ngay và <b>không khôi phục được</b>.
              </p>
              <label htmlFor="privacy-note" className="field-label">Ghi chú (không bắt buộc, lưu trong nhật ký kiểm toán)</label>
              <textarea
                id="privacy-note"
                className="input"
                rows={3}
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </>
          ) : (
            <p>
              Yêu cầu của khách <b>{pending.item.customerName ?? '—'}</b> cho hồ sơ <b>{pending.item.patientProfileName ?? '—'}</b> sẽ
              chuyển sang "Đã từ chối"; dữ liệu giữ nguyên. Hãy liên hệ khách để giải thích lý do.
            </p>
          )}
          {actionError && <Alert title={actionError} />}
        </ConfirmDialog>
      )}
    </AdminLayout>
  );
}
