import { useState } from 'react';
import { CheckCircle2, FileCheck2, LogOut, ShieldCheck, X } from 'lucide-react';
import {
  PLATFORM_POLICIES,
  PLATFORM_POLICY_VERSION,
} from '@healthcare-system/shared';

interface PolicyGateModalProps {
  open: boolean;
  mode: 'gate' | 'preview';
  onAccept: () => void;
  onClose?: () => void;
  onLogout?: () => void;
}

export function PolicyGateModal({
  open,
  mode,
  onAccept,
  onClose,
  onLogout,
}: PolicyGateModalProps) {
  const [checked, setChecked] = useState(false);

  if (!open) return null;

  const isGate = mode === 'gate';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="patient-policy-gate-title"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        background: 'rgba(16, 42, 36, 0.58)',
        display: 'grid',
        placeItems: 'center',
        padding: 16,
      }}
      onClick={(e) => {
        if (!isGate && e.target === e.currentTarget) {
          onClose?.();
        }
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 740,
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          background: 'var(--paper, #ffffff)',
          borderRadius: 16,
          border: '1px solid var(--line, #d8e0dc)',
          boxShadow: '0 24px 48px -16px rgba(16, 42, 36, 0.25)',
        }}
      >
        <div
          style={{
            padding: '18px 22px',
            borderBottom: '1px solid var(--line, #d8e0dc)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                background: 'var(--mint, #e6f2ee)',
                color: 'var(--teal, #166b58)',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
              }}
            >
              <ShieldCheck size={20} aria-hidden="true" />
            </span>
            <div>
              <h2
                id="patient-policy-gate-title"
                style={{ margin: 0, fontSize: 19, color: 'var(--ink, #102a24)' }}
              >
                Chính sách &amp; Điều khoản nền tảng CareNest
              </h2>
              <div style={{ fontSize: 13, color: 'var(--muted, #526862)' }}>
                Phiên bản {PLATFORM_POLICY_VERSION} · Bắt buộc chấp thuận trước khi sử dụng nền tảng
              </div>
            </div>
          </div>

          {!isGate && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng chính sách"
              style={{
                border: 0,
                background: 'transparent',
                cursor: 'pointer',
                color: 'var(--muted, #526862)',
                padding: 6,
              }}
            >
              <X size={20} />
            </button>
          )}
        </div>

        <div
          style={{
            padding: '18px 22px',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          {PLATFORM_POLICIES.map((section) => (
            <section
              key={section.id}
              style={{
                padding: '14px 16px',
                borderRadius: 12,
                background: 'var(--bg, #f5f6f2)',
                border: '1px solid var(--line, #d8e0dc)',
              }}
            >
              <h3 style={{ margin: '0 0 6px', fontSize: 16, color: 'var(--ink, #102a24)' }}>
                {section.title}
              </h3>
              <p style={{ margin: '0 0 8px', fontSize: 14, color: 'var(--muted, #526862)', lineHeight: 1.5 }}>
                {section.summary}
              </p>
              <ul
                style={{
                  margin: 0,
                  paddingLeft: 18,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  fontSize: 14,
                  color: 'var(--ink, #102a24)',
                  lineHeight: 1.5,
                }}
              >
                {section.items.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div
          style={{
            padding: '16px 22px',
            borderTop: '1px solid var(--line, #d8e0dc)',
            background: 'var(--paper, #ffffff)',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          {isGate && (
            <label
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 10,
                cursor: 'pointer',
                fontSize: 14,
                color: 'var(--ink, #102a24)',
                fontWeight: 600,
              }}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => setChecked(e.target.checked)}
                style={{ width: 18, height: 18, marginTop: 2, accentColor: 'var(--teal, #166b58)' }}
              />
              <span>
                Tôi đã đọc, hiểu rõ và đồng ý tuân thủ toàn bộ Điều khoản sử dụng, Chính sách bảo mật
                (Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 và Nghị định 356/2025/NĐ-CP) và Quy tắc an toàn/SLA của CareNest.
              </span>
            </label>
          )}

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: isGate ? 'space-between' : 'flex-end',
              gap: 10,
            }}
          >
            {isGate && onLogout && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onLogout}
                style={{ color: '#b91c1c' }}
              >
                <LogOut size={16} aria-hidden="true" />
                Đăng xuất
              </button>
            )}

            <div style={{ display: 'flex', gap: 10 }}>
              {!isGate && onClose && (
                <button type="button" className="btn btn-secondary" onClick={onClose}>
                  Đóng
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary"
                disabled={isGate && !checked}
                onClick={() => {
                  onAccept();
                  if (!isGate) onClose?.();
                }}
              >
                {isGate ? (
                  <>
                    <CheckCircle2 size={16} aria-hidden="true" />
                    Tôi đồng ý và tiếp tục
                  </>
                ) : (
                  <>
                    <FileCheck2 size={16} aria-hidden="true" />
                    Tôi đã đọc &amp; Đồng ý
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
