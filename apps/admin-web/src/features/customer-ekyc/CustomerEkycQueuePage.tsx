import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Alert, Button } from '../../components';
import { AdminLayout } from '../../components/layout/AdminLayout';
import { getErrorMessage } from '../../lib/errors';
import { formatDateTime } from '../../lib/formatters';
import { useAuth } from '../auth';
import { useQueueSummary } from '../nurse-verification/useQueueSummary';
import { getCustomerEkycQueue } from './customer-ekyc.api';
import type { CustomerEkycQueueItem } from './customer-ekyc.api';
import { ReviewKindTabs } from './ReviewKindTabs';

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; items: CustomerEkycQueueItem[] };

function waitingFor(iso: string): string {
  const hours = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000));
  if (hours < 1) return 'Dưới 1 giờ';
  if (hours < 24) return `${hours} giờ`;
  return `${Math.floor(hours / 24)} ngày`;
}

/** Hàng đợi eKYC khách hàng — khách đã nộp CCCD 2 mặt + ảnh chân dung, chờ Admin đối chiếu (FR-AUTH-03). */
export function CustomerEkycQueuePage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const flash = (location.state as { flash?: string } | null)?.flash;
  const { total } = useQueueSummary();
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoad({ state: 'loading' });
    getCustomerEkycQueue().then((res) => {
      if (cancelled) return;
      setLoad(res.success ? { state: 'ready', items: res.data.items } : { state: 'error', message: getErrorMessage(res.error) });
    });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  return (
    <AdminLayout fullName={user?.full_name} badges={{ nurseQueue: total }} onSignOut={signOut}>
      <div className="page-head">
        <h1>Duyệt hồ sơ</h1>
        <p>Đối chiếu CCCD và ảnh chân dung của khách hàng — khách chỉ đặt được ca chăm sóc tại nhà sau khi được duyệt</p>
      </div>

      <ReviewKindTabs />

      {flash && <Alert tone="success">{flash}</Alert>}

      <div className="card table-card">
        {load.state === 'loading' && <div className="table-empty">Đang tải hồ sơ…</div>}
        {load.state === 'error' && (
          <div className="table-empty">
            <Alert title="Không tải được hàng đợi eKYC.">{load.message}</Alert>
            <Button variant="secondary" onClick={() => setReloadKey((k) => k + 1)}>Thử lại</Button>
          </div>
        )}
        {load.state === 'ready' && load.items.length === 0 && (
          <div className="table-empty">Không còn hồ sơ eKYC nào chờ duyệt.</div>
        )}
        {load.state === 'ready' && load.items.length > 0 && (
          <table className="data-table">
            <thead>
              <tr>
                <th>Khách hàng</th>
                <th>Điện thoại</th>
                <th>Nộp lúc</th>
                <th>Đã chờ</th>
                <th aria-label="Thao tác" />
              </tr>
            </thead>
            <tbody>
              {load.items.map((item, i) => (
                <tr key={item.customerId}>
                  <td><b className="cell-title">{item.fullName}</b></td>
                  <td className="nowrap">{item.phone}</td>
                  <td className="nowrap">{formatDateTime(item.submittedAt)}</td>
                  <td className="nowrap">{waitingFor(item.submittedAt)}</td>
                  <td>
                    <Button size="sm" variant={i === 0 ? 'primary' : 'secondary'} onClick={() => navigate(`/customer-ekyc/${item.customerId}`)}>
                      Thẩm định
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <p className="footnote">
        Hồ sơ cũ nhất ở trên cùng. Mỗi quyết định duyệt / từ chối được ghi vào nhật ký kiểm toán (REVIEW_CUSTOMER_KYC).
      </p>
    </AdminLayout>
  );
}
