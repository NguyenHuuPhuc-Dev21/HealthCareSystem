import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, MessageSquare, RefreshCw, Search, X } from 'lucide-react';
import { CardListSkeleton } from '../../components/Skeleton';
import { ChatPanel } from './ChatPanel';
import { getConversations, type ConversationSummary } from './conversations.api';
import { setUnreadMessages } from './useUnreadMessages';
import './MessagesPage.css';

type LoadState =
  | { state: 'loading' }
  | { state: 'error'; message: string }
  | { state: 'ready'; items: ConversationSummary[] };

const vnTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const vnDate = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
});

function cleanCounterpartName(raw: string): string {
  const cleaned = raw.replace(/\s*\((?:Người nhà[^)]*)\)\s*$/i, '').trim();
  return cleaned || raw;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || 'KH';
}

function shortBookingCode(code: string): string {
  if (!code.includes('-')) return code;
  const segments = code.split('-').filter(Boolean);
  return segments[segments.length - 1] || code;
}

function normalizeText(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();
}

function formatWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return vnDate.format(d) === vnDate.format(new Date()) ? vnTime.format(d) : vnDate.format(d);
}

/**
 * Hộp thư Tin nhắn điều dưỡng (GET /api/v1/conversations).
 * Trái: danh sách cuộc trò chuyện theo ca trực (số chưa đọc, tin gần nhất).
 * Phải: khung chat inline của ca đang chọn (`?booking=<id>`).
 */
export const MessagesPage: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const [load, setLoad] = useState<LoadState>({ state: 'loading' });
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const selectedId = params.get('booking');

  const refresh = useCallback(async () => {
    const res = await getConversations();
    if (res.success && res.data) {
      setLoad({ state: 'ready', items: res.data.items });
      setUnreadMessages(res.data.unreadTotal);
    } else {
      setLoad((prev) =>
        prev.state === 'ready'
          ? prev
          : {
              state: 'error',
              message: res.error?.message ?? 'Không tải được danh sách tin nhắn.',
            },
      );
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refresh();
      }
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const items = load.state === 'ready' ? load.items : [];
  const unreadThreadCount = useMemo(
    () => items.filter((i) => i.unreadCount > 0).length,
    [items],
  );
  const filteredItems = useMemo(() => {
    const q = normalizeText(query.trim());
    return items.filter((c) => {
      if (filter === 'unread' && c.unreadCount === 0) return false;
      if (!q) return true;
      const haystack = normalizeText(
        [
          c.counterpartName,
          c.patientName,
          c.bookingCode,
          c.serviceName,
          c.lastMessage?.preview ?? '',
        ].join(' '),
      );
      return haystack.includes(q);
    });
  }, [items, filter, query]);
  const selected = useMemo(
    () => items.find((i) => i.bookingId === selectedId) ?? null,
    [items, selectedId],
  );

  // Mở sẵn cuộc trò chuyện đầu tiên trên màn hình rộng
  useEffect(() => {
    if (!selectedId && items.length > 0 && window.matchMedia('(min-width: 900px)').matches) {
      setParams({ booking: items[0].bookingId }, { replace: true });
    }
  }, [items, selectedId, setParams]);

  // Đánh dấu đã đọc tức thì trên danh sách khi mở hội thoại
  useEffect(() => {
    if (!selected || selected.unreadCount === 0) return;
    setLoad((prev) => {
      if (prev.state !== 'ready') return prev;
      const next = prev.items.map((i) =>
        i.bookingId === selected.bookingId ? { ...i, unreadCount: 0 } : i,
      );
      setUnreadMessages(next.reduce((sum, i) => sum + i.unreadCount, 0));
      return { state: 'ready', items: next };
    });
  }, [selected]);

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Tin nhắn</h1>
          <p>Trao đổi với gia đình người bệnh theo từng ca trực. Số điện thoại hai bên luôn được ẩn.</p>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => void refresh()}
        >
          <RefreshCw size={15} strokeWidth={1.75} aria-hidden="true" />
          <span>Làm mới</span>
        </button>
      </div>

      {load.state === 'loading' && (
        <CardListSkeleton count={3} label="Đang tải danh sách tin nhắn" />
      )}

      {load.state === 'error' && (
        <div className="ui-alert-banner ui-alert-banner--danger" role="alert">
          <span>{load.message}</span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => void refresh()}
          >
            Thử lại
          </button>
        </div>
      )}

      {load.state === 'ready' && items.length === 0 && (
        <div className="ledger-panel" style={{ textAlign: 'center', padding: '48px 24px' }}>
          <MessageSquare
            size={32}
            strokeWidth={1.75}
            color="var(--ink-muted)"
            aria-hidden="true"
            style={{ margin: '0 auto 10px' }}
          />
          <h2 className="font-display" style={{ margin: '0 0 8px', fontSize: 'var(--text-title)', color: 'var(--ink-primary)' }}>
            Chưa có cuộc trò chuyện nào
          </h2>
          <p className="ui-muted-note" style={{ margin: '0 auto 16px', maxWidth: 460 }}>
            Khung nhắn tin tự mở khi bạn nhận ca trực mới. Bạn có thể nhắn tin và gọi ẩn danh trực tiếp với gia đình ngay trong ứng dụng.
          </p>
          <Link to="/shifts" className="btn btn-primary btn-sm" style={{ textDecoration: 'none' }}>
            Xem ca của tôi
          </Link>
        </div>
      )}

      {load.state === 'ready' && items.length > 0 && (
        <div className={`msg-layout${selected ? ' has-selection' : ''}`}>
          <aside className="msg-sidebar" aria-label="Danh sách và lọc cuộc trò chuyện">
            <div className="msg-sidebar__head">
              <div className="msg-search">
                <Search size={16} strokeWidth={1.75} className="msg-search__icon" aria-hidden="true" />
                <input
                  type="search"
                  className="msg-search__input"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm tên, mã ca, dịch vụ..."
                  aria-label="Tìm kiếm cuộc trò chuyện"
                />
                {query && (
                  <button
                    type="button"
                    className="msg-search__clear"
                    onClick={() => setQuery('')}
                    aria-label="Xóa tìm kiếm"
                  >
                    <X size={14} strokeWidth={2} />
                  </button>
                )}
              </div>

              <div className="msg-filter-tabs" role="tablist" aria-label="Lọc cuộc trò chuyện">
                <button
                  type="button"
                  role="tab"
                  aria-selected={filter === 'all'}
                  className={`msg-filter-tab${filter === 'all' ? ' is-active' : ''}`}
                  onClick={() => setFilter('all')}
                >
                  <span>Tất cả</span>
                  <span className="msg-filter-tab__count">{items.length}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={filter === 'unread'}
                  className={`msg-filter-tab${filter === 'unread' ? ' is-active' : ''}`}
                  onClick={() => setFilter('unread')}
                >
                  <span>Chưa đọc</span>
                  <span className="msg-filter-tab__count">{unreadThreadCount}</span>
                </button>
              </div>
            </div>

            {filteredItems.length === 0 ? (
              <div className="msg-list-empty">
                <span>
                  {filter === 'unread' && !query.trim()
                    ? 'Không có cuộc trò chuyện nào chưa đọc.'
                    : 'Không tìm thấy hội thoại phù hợp.'}
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setFilter('all');
                    setQuery('');
                  }}
                >
                  Xóa bộ lọc
                </button>
              </div>
            ) : (
              <ul className="msg-list" aria-label="Danh sách cuộc trò chuyện">
                {filteredItems.map((c) => {
                  const active = c.bookingId === selectedId;
                  const displayName = cleanCounterpartName(c.counterpartName);
                  return (
                    <li key={c.bookingId}>
                      <button
                        type="button"
                        className={`msg-item${active ? ' is-active' : ''}${
                          c.unreadCount > 0 ? ' is-unread' : ''
                        }${!c.isOpen ? ' is-closed' : ''}`}
                        aria-current={active ? 'true' : undefined}
                        onClick={() => setParams({ booking: c.bookingId })}
                      >
                        <span className="msg-avatar" aria-hidden="true">
                          {getInitials(displayName)}
                          {c.unreadCount > 0 && <span className="msg-avatar__dot" />}
                        </span>

                        <span className="msg-item__body">
                          <span className="msg-item__top">
                            <span className="msg-item__name" title={c.counterpartName}>
                              {displayName}
                            </span>
                            {c.lastMessage && (
                              <time className="msg-item__time tabular-nums" dateTime={c.lastMessage.createdAt}>
                                {formatWhen(c.lastMessage.createdAt)}
                              </time>
                            )}
                          </span>

                          <span className="msg-item__meta">
                            <span className="msg-item__code tabular-nums" title={`Mã đơn ${c.bookingCode}`}>
                              {shortBookingCode(c.bookingCode)}
                            </span>
                            <span className="msg-item__service" title={`${c.serviceName} · ${c.patientName}`}>
                              {c.serviceName}
                            </span>
                            {!c.isOpen && <span className="msg-closed-pill">Đã đóng</span>}
                          </span>

                          <span className="msg-item__last">
                            <span className={`msg-item__preview${!c.lastMessage ? ' is-placeholder' : ''}`}>
                              {c.lastMessage
                                ? `${c.lastMessage.fromMe ? 'Bạn: ' : ''}${c.lastMessage.preview}`
                                : 'Chưa có tin nhắn — bấm để bắt đầu'}
                            </span>
                            {c.unreadCount > 0 && (
                              <span className="msg-badge" aria-label={`${c.unreadCount} tin chưa đọc`}>
                                {c.unreadCount > 99 ? '99+' : c.unreadCount}
                              </span>
                            )}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>

          <div className="msg-thread">
            {selected ? (
              <>
                <div className="msg-mobile-bar">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm msg-back"
                    onClick={() => setParams({})}
                  >
                    <ArrowLeft size={15} strokeWidth={1.75} aria-hidden="true" />
                    <span>Tất cả tin nhắn</span>
                  </button>
                </div>
                <ChatPanel
                  key={selected.bookingId}
                  bookingId={selected.bookingId}
                  bookingCode={selected.bookingCode}
                  isOpen
                  onClose={() => setParams({})}
                  variant="inline"
                />
              </>
            ) : (
              <div className="msg-empty">
                <MessageSquare size={28} strokeWidth={1.6} color="var(--ink-muted)" aria-hidden="true" />
                <span>Chọn một cuộc trò chuyện bên trái để xem và nhắn tin với gia đình.</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
