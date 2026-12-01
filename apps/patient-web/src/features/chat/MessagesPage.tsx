import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MessageSquare } from 'lucide-react';
import { Alert, Button } from '../../components';
import { PatientLayout } from '../../components/layout/PatientLayout';
import { getErrorMessage } from '../../lib/errors';
import { usePolling } from '../../lib/usePolling';
import { useAuth } from '../auth';
import { ChatPanel } from './ChatPanel';
import { getConversations } from './conversations.api';
import type { ConversationSummary } from './conversations.api';
import { setUnreadMessages } from './useUnreadMessages';

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; items: ConversationSummary[] };

const vnTime = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const vnDate = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit' });

/** Giờ nếu là hôm nay, ngày/tháng nếu cũ hơn. */
function when(iso: string): string {
  const d = new Date(iso);
  return vnDate.format(d) === vnDate.format(new Date()) ? vnTime.format(d) : vnDate.format(d);
}

/**
 * Tin nhắn (FR-CHAT-01) — mọi cuộc trò chuyện với điều dưỡng ở một chỗ, thay cho thông báo từng tin.
 * Trái: danh sách (tin mới nhất, số chưa đọc) · phải: khung chat của ca đang chọn. `?booking=<id>` mở sẵn một ca.
 */
export function MessagesPage() {
  const { user, signOut } = useAuth();
  const [params, setParams] = useSearchParams();
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const selectedId = params.get('booking');

  const refresh = useCallback(async () => {
    const res = await getConversations();
    if (res.success) {
      setLoad({ state: 'ready', items: res.data.items });
      setUnreadMessages(res.data.unreadTotal);
    } else {
      setLoad((prev) => (prev.state === 'ready' ? prev : { state: 'error', message: getErrorMessage(res.error) }));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);
  usePolling(refresh, 15_000, true);

  const items = load.state === 'ready' ? load.items : [];
  const selected = useMemo(() => items.find((i) => i.bookingId === selectedId) ?? null, [items, selectedId]);

  // Mở sẵn cuộc trò chuyện mới nhất trên màn rộng
  useEffect(() => {
    if (!selectedId && items.length > 0 && window.matchMedia('(min-width: 900px)').matches) {
      setParams({ booking: items[0].bookingId }, { replace: true });
    }
  }, [items, selectedId, setParams]);

  // Mở một cuộc trò chuyện → coi như đã đọc trên danh sách (khung chat gửi báo đã đọc lên máy chủ)
  useEffect(() => {
    if (!selected || selected.unreadCount === 0) return;
    setLoad((prev) => {
      if (prev.state !== 'ready') return prev;
      const next = prev.items.map((i) => (i.bookingId === selected.bookingId ? { ...i, unreadCount: 0 } : i));
      setUnreadMessages(next.reduce((n, i) => n + i.unreadCount, 0));
      return { state: 'ready', items: next };
    });
  }, [selected]);

  const open = (id: string) => setParams({ booking: id });

  return (
    <PatientLayout fullName={user?.full_name} phone={user?.phone} onSignOut={signOut}>
      <div className="page-head">
        <h1>Tin nhắn</h1>
        <p>Trò chuyện với điều dưỡng của từng ca. Số điện thoại của hai bên luôn được ẩn.</p>
      </div>

      {load.state === 'loading' && <div className="card step-card skeleton">Đang tải tin nhắn…</div>}
      {load.state === 'error' && (
        <Alert title="Không tải được tin nhắn.">
          {load.message}{' '}
          <Button type="button" variant="secondary" size="sm" onClick={() => void refresh()}>Thử lại</Button>
        </Alert>
      )}

      {load.state === 'ready' && items.length === 0 && (
        <div className="card step-card text-center">
          <MessageSquare size={28} aria-hidden="true" />
          <b className="text-navy" style={{ display: 'block', marginTop: 8 }}>Chưa có cuộc trò chuyện nào</b>
          <p className="step-card__sub" style={{ marginTop: 6 }}>
            Khung nhắn tin mở khi có điều dưỡng nhận ca của bạn. <Link to="/bookings">Xem đơn của tôi</Link>
          </p>
        </div>
      )}

      {load.state === 'ready' && items.length > 0 && (
        <div className={`msg-layout${selected ? ' has-selection' : ''}`}>
          <ul className="msg-list card" aria-label="Danh sách cuộc trò chuyện">
            {items.map((c) => (
              <li key={c.bookingId}>
                <button
                  type="button"
                  className={`msg-item${c.bookingId === selectedId ? ' is-active' : ''}${c.unreadCount > 0 ? ' is-unread' : ''}`}
                  aria-current={c.bookingId === selectedId ? 'true' : undefined}
                  onClick={() => open(c.bookingId)}
                >
                  <span className="msg-item__top">
                    <b>{c.counterpartName}</b>
                    {c.lastMessage && <time dateTime={c.lastMessage.createdAt}>{when(c.lastMessage.createdAt)}</time>}
                  </span>
                  <span className="msg-item__sub">
                    {c.bookingCode} · {c.serviceName} · {c.patientName}
                    {!c.isOpen && ' · đã đóng'}
                  </span>
                  <span className="msg-item__last">
                    <span>
                      {c.lastMessage ? `${c.lastMessage.fromMe ? 'Bạn: ' : ''}${c.lastMessage.preview}` : 'Chưa có tin nhắn — bấm để bắt đầu'}
                    </span>
                    {c.unreadCount > 0 && (
                      <span className="msg-badge" aria-label={`${c.unreadCount} tin chưa đọc`}>
                        {c.unreadCount > 99 ? '99+' : c.unreadCount}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>

          <div className="msg-thread">
            {selected ? (
              <>
                <button type="button" className="link-button msg-back" onClick={() => setParams({})}>
                  ← Tất cả tin nhắn
                </button>
                <ChatPanel
                  key={selected.bookingId}
                  bookingId={selected.bookingId}
                  bookingCode={selected.bookingCode}
                  isOpen
                  onClose={() => setParams({})}
                  viewerRole="PATIENT"
                  variant="inline"
                />
              </>
            ) : (
              <div className="card step-card text-center msg-empty">Chọn một cuộc trò chuyện để xem tin nhắn.</div>
            )}
          </div>
        </div>
      )}
    </PatientLayout>
  );
}
