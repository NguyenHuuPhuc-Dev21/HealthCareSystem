import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Image as ImageIcon,
  Lock,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  RefreshCw,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { detectOffPlatformContact, MessageType } from '@healthcare-system/shared';
import { useConversation } from './useConversation';
import { useWebRtcCall } from './useWebRtcCall';
import type { CallErrorEvent, CallSignalEvent } from './chat.api';
import { useDialogA11y } from '../../components/Modal';

export interface ChatPanelProps {
  bookingId: string;
  bookingCode?: string;
  isOpen: boolean;
  onClose: () => void;
  variant?: 'drawer' | 'inline';
}

export const ChatPanel: React.FC<ChatPanelProps> = ({
  bookingId,
  bookingCode,
  isOpen,
  onClose,
  variant = 'drawer',
}) => {
  const signalHandlerRef = useRef<(s: CallSignalEvent) => void>(() => {});
  const callErrorHandlerRef = useRef<(e: CallErrorEvent) => void>(() => {});

  const { conversation, messages, loading, send, sendImage, sendCallSignal, retry, reload } =
    useConversation(bookingId, isOpen, {
      onCallSignal: (s) => signalHandlerRef.current(s),
      onCallError: (e) => callErrorHandlerRef.current(e),
    });

  const call = useWebRtcCall({
    bookingId,
    sendSignal: sendCallSignal,
    onCallLogged: reload,
  });
  signalHandlerRef.current = call.handleSignal;
  callErrorHandlerRef.current = call.handleCallError;

  const [inputText, setInputText] = useState('');
  const [imageError, setImageError] = useState<string | null>(null);
  const [showWarningConfirm, setShowWarningConfirm] = useState(false);
  const [pendingText, setPendingText] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  useDialogA11y({ open: isOpen && variant === 'drawer', onClose, containerRef: drawerRef });

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  if (!isOpen) return null;

  const handleAttemptSend = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed) return;

    // Client-side detection (FR-CHAT-01)
    const scan = detectOffPlatformContact(trimmed);
    if (scan.hasOffPlatformContact) {
      setPendingText(trimmed);
      setShowWarningConfirm(true);
      return;
    }

    send(trimmed);
    setInputText('');
  };

  const handleConfirmSendWarning = () => {
    if (pendingText) {
      send(pendingText);
      setInputText('');
      setPendingText('');
      setShowWarningConfirm(false);
    }
  };

  const handleSelectImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImageError(null);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setImageError('Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setImageError('Ảnh tối đa 10 MB.');
      return;
    }
    await sendImage(file);
  };

  const formatCallTimer = (sec: number) => {
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  };

  const counterpartName = conversation?.counterpartName || 'Khách hàng';
  const counterpartPhone = conversation?.counterpartPhoneMasked || '•••• ••• •••';
  const isConversationOpen = conversation?.isOpen ?? false;

  // Phân tách tên bệnh nhân và thông tin người nhà nếu có dạng "Bà Nguyễn Thị Mai (Người nhà: Anh Tuấn)"
  const match = counterpartName.match(/^(.*?)\s*\((Người nhà:\s*.*?)\)$/);
  const patientNameDisplay = match ? match[1] : counterpartName;
  const relativeInfoDisplay = match ? match[2] : null;

  const getInitials = (name: string) => {
    const parts = name.trim().split(' ');
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  const drawerContent = (
    <div
      className={variant === 'inline' ? 'chat-drawer chat-drawer--inline' : 'chat-drawer'}
      ref={drawerRef}
      tabIndex={variant === 'drawer' ? -1 : undefined}
    >
        {/* 1. Header */}
        <div className="chat-header">
          <div className="chat-header__info">
            <div className="chat-header__avatar" aria-hidden="true">
              {getInitials(patientNameDisplay)}
            </div>
            <div className="chat-header__title-wrap">
              <div className="chat-header__title-row">
                <span className="chat-header__name" title={counterpartName}>
                  {patientNameDisplay}
                </span>
                <span className={`chat-status-pill ${isConversationOpen ? '' : 'closed'}`}>
                  <span className="chat-status-dot" />
                  {isConversationOpen ? 'Đang mở' : 'Đã đóng'}
                </span>
              </div>
              <div className="chat-header__sub">
                {relativeInfoDisplay && <span>{relativeInfoDisplay} · </span>}
                <span className="tabular-nums">{counterpartPhone}</span>
              </div>
            </div>
          </div>

          <div className="chat-header__actions">
            <button
              type="button"
              className="chat-action-btn chat-action-btn--phone"
              title={
                isConversationOpen
                  ? 'Gọi thoại ẩn danh trong ứng dụng'
                  : 'Chỉ gọi được khi ca trực đang mở'
              }
              disabled={!isConversationOpen || call.state !== 'idle'}
              aria-disabled={!isConversationOpen || call.state !== 'idle'}
              aria-label="Gọi thoại trong ứng dụng"
              onClick={() => void call.startCall()}
            >
              <Phone size={17} />
            </button>

            <button
              type="button"
              className="chat-action-btn"
              onClick={onClose}
              aria-label="Đóng bảng chat"
            >
              <X size={19} />
            </button>
          </div>
        </div>

        <audio ref={call.remoteAudioRef} autoPlay playsInline style={{ display: 'none' }} />

        {/* Active WebRTC Call Banner */}
        {call.state !== 'idle' && (
          <div
            role="status"
            style={{
              padding: '10px 14px',
              background: call.state === 'error' ? 'var(--alert-crimson-soft)' : 'var(--brand-jade-soft)',
              borderBottom: '1px solid var(--border-hairline)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              fontSize: 'var(--text-body)',
              color: call.state === 'error' ? 'var(--alert-crimson)' : 'var(--ink-primary)',
            }}
          >
            <div>
              {call.state === 'calling' && <strong>Đang gọi cho người nhà...</strong>}
              {call.state === 'ringing' && <strong>Cuộc gọi đến từ người nhà...</strong>}
              {call.state === 'connected' && (
                <strong>
                  Đang trò chuyện · <span className="tabular-nums">{formatCallTimer(call.durationSec)}</span>
                </strong>
              )}
              {call.state === 'error' && <span>{call.errorMessage || 'Không thể kết nối cuộc gọi.'}</span>}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {call.state === 'ringing' && (
                <>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => void call.acceptCall()}
                    style={{ minHeight: 34, padding: '4px 12px' }}
                  >
                    Nghe máy
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={call.declineCall}
                    style={{ minHeight: 34, padding: '4px 12px', color: 'var(--alert-crimson)' }}
                  >
                    Từ chối
                  </button>
                </>
              )}
              {call.state === 'connected' && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={call.toggleMute}
                  aria-label={call.isMuted ? 'Bật micro' : 'Tắt micro'}
                  style={{ minHeight: 34, padding: '4px 10px' }}
                >
                  {call.isMuted ? <MicOff size={16} /> : <Mic size={16} />}
                </button>
              )}
              {(call.state === 'calling' || call.state === 'connected') && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={call.endCall}
                  style={{ minHeight: 34, padding: '4px 12px', color: 'var(--alert-crimson)' }}
                >
                  <PhoneOff size={15} /> Kết thúc
                </button>
              )}
              {call.state === 'error' && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={call.clearError}
                  style={{ minHeight: 34, padding: '4px 10px' }}
                >
                  Đóng
                </button>
              )}
            </div>
          </div>
        )}

        {/* 2. Top System Security Notice */}
        <div className="chat-system-notice">
          <ShieldCheck size={16} className="chat-system-notice__icon" aria-hidden="true" />
          <div className="chat-system-notice__text">
            <b>Bảo mật CareNest:</b> Số điện thoại được ẩn danh. Giao dịch ngoài ứng dụng sẽ không
            được bảo hiểm ca trực & hỗ trợ đối soát.
          </div>
        </div>

        {/* 3. Messages Body */}
        <div className="chat-body" role="log" aria-live="polite">
          {loading ? (
            <div style={{ textAlign: 'center', padding: '36px 0', color: 'var(--ink-muted)' }}>
              Đang tải lịch sử trao đổi...
            </div>
          ) : messages.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '36px 0', color: 'var(--ink-muted)' }}>
              Chưa có tin nhắn nào trong ca trực này.
            </div>
          ) : (
            messages.map((m) => {
              if (m.senderRole === 'SYSTEM' || m.type === 'SYSTEM_ALERT') {
                return (
                  <div key={m.id} className="chat-bubble--system">
                    <Lock
                      size={13}
                      style={{
                        display: 'inline-block',
                        verticalAlign: '-1px',
                        marginRight: 6,
                        color: 'var(--slate)',
                      }}
                      aria-hidden="true"
                    />
                    <span>{m.content}</span>
                  </div>
                );
              }

              const isMe = m.senderRole === 'NURSE';
              const timeFormatted = new Date(m.createdAt).toLocaleTimeString('vi-VN', {
                hour: '2-digit',
                minute: '2-digit',
              });

              return (
                <div
                  key={m.id}
                  className={`chat-bubble-row ${isMe ? 'chat-bubble-row--me' : 'chat-bubble-row--them'}`}
                >
                  <div
                    className={`chat-bubble ${isMe ? 'chat-bubble--me' : 'chat-bubble--them'}`}
                  >
                    {m.type === MessageType.IMAGE && m.imageUrl ? (
                      <a href={m.imageUrl} target="_blank" rel="noopener noreferrer">
                        <img
                          src={m.imageUrl}
                          alt="Ảnh trao đổi trong ca trực"
                          style={{
                            maxWidth: 220,
                            maxHeight: 220,
                            borderRadius: 8,
                            display: 'block',
                            objectFit: 'cover',
                          }}
                        />
                      </a>
                    ) : m.type === MessageType.VOICE_CALL_LOG ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Phone size={14} aria-hidden="true" />
                        <span>
                          Cuộc gọi thoại:{' '}
                          {m.content === 'COMPLETED'
                            ? 'Đã kết nối'
                            : m.content === 'DECLINED'
                            ? 'Đã từ chối'
                            : 'Nhỡ cuộc gọi'}
                        </span>
                      </div>
                    ) : (
                      <div>{m.content}</div>
                    )}

                    {/* Flagged warning badge */}
                    {m.flagged && (
                      <div className="chat-bubble__flagged" role="alert">
                        <AlertTriangle size={14} style={{ flexShrink: 0 }} aria-hidden="true" />
                        <span>
                          Cảnh báo: Không chia sẻ số điện thoại cá nhân hoặc nhận thanh toán ngoài ứng dụng.
                        </span>
                      </div>
                    )}

                    <div className="chat-bubble__time">
                      {timeFormatted}
                      {isMe && m.status === 'sending' && ' · Đang gửi...'}
                      {isMe && m.status === 'sent' && (m.readAt ? ' · Đã đọc' : ' · Đã gửi')}
                    </div>
                  </div>

                  {/* Error state & Retry */}
                  {isMe && m.status === 'error' && (
                    <div className="chat-bubble__error">
                      <span>Lỗi không thể gửi tin nhắn</span>
                      <button
                        type="button"
                        onClick={() => retry(m.id)}
                        className="btn btn-secondary btn-sm"
                        style={{ minHeight: 26, padding: '2px 8px', fontSize: 'var(--text-caption)' }}
                      >
                        <RefreshCw size={12} />
                        Gửi lại
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* 4. Pre-send Warning Confirmation Modal / Bar */}
        {showWarningConfirm && (
          <div
            style={{
              padding: '12px 16px',
              background: 'var(--accent-ochre-soft)',
              borderTop: '1px solid var(--accent-ochre-border)',
              borderBottom: '1px solid var(--accent-ochre-border)',
              fontSize: 'var(--text-caption)',
              color: 'var(--accent-ochre-dark)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginBottom: 8 }}>
              <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
              <div>
                <b>Cảnh báo an toàn CareNest:</b> Tin nhắn của bạn chứa dãy số giống số điện thoại
                hoặc đề cập thanh toán ngoài ứng dụng. Hệ thống sẽ ghi nhận và kiểm duyệt tin nhắn
                này.
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setShowWarningConfirm(false);
                  setPendingText('');
                }}
                style={{ fontSize: 'var(--text-caption)', minHeight: 32, padding: '4px 10px' }}
              >
                Chỉnh sửa lại
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleConfirmSendWarning}
                style={{ fontSize: 'var(--text-caption)', minHeight: 32, padding: '4px 12px' }}
              >
                Vẫn gửi
              </button>
            </div>
          </div>
        )}

        {/* 5. Footer / Input Row */}
        <div className="chat-footer">
          {!isConversationOpen ? (
            <div className="chat-locked-notice">
              <Lock size={18} style={{ margin: '0 auto 4px', display: 'block', color: 'var(--ink-muted)' }} aria-hidden="true" />
              <b>Kênh nhắn tin đang khóa</b>
              <div>Chỉ nhắn tin được khi ca đã được xác nhận. Hội thoại đóng khi ca trực hoàn tất.</div>
            </div>
          ) : (
            <form onSubmit={handleAttemptSend}>
              {imageError && (
                <div
                  role="alert"
                  style={{
                    fontSize: 'var(--text-caption)',
                    color: 'var(--alert-crimson)',
                    marginBottom: 6,
                  }}
                >
                  {imageError}
                </div>
              )}
              <div className="chat-input-row">
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleSelectImage}
                  style={{ display: 'none' }}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => imageInputRef.current?.click()}
                  title="Gửi ảnh (JPG/PNG/WebP, tối đa 10 MB)"
                  aria-label="Đính kèm ảnh"
                  style={{ minHeight: 40, padding: '6px 10px', flexShrink: 0 }}
                >
                  <ImageIcon size={18} aria-hidden="true" />
                </button>
                <textarea
                  className="chat-input"
                  rows={1}
                  placeholder="Nhắn tin với người nhà/khách hàng..."
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleAttemptSend();
                    }
                  }}
                  aria-label="Nhập nội dung tin nhắn"
                />
                <button
                  type="submit"
                  className="chat-send-btn"
                  disabled={!inputText.trim()}
                  title="Gửi tin nhắn (Enter)"
                  aria-label="Gửi tin nhắn"
                >
                  <Send size={18} aria-hidden="true" />
                </button>
              </div>

              <div className="chat-disclaimer">
                <Lock size={12} aria-hidden="true" />
                <span>Lịch sử chat được lưu trữ đối soát bảo vệ quyền lợi hai bên</span>
              </div>
            </form>
          )}
        </div>
      </div>
  );

  if (variant === 'inline') {
    return drawerContent;
  }

  return (
    <div
      className="chat-drawer-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`Cuộc trò chuyện ca trực ${bookingCode || bookingId} với ${counterpartName}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {drawerContent}
    </div>
  );
};
