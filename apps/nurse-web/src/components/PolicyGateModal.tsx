import React, { useState } from 'react';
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

export const PolicyGateModal: React.FC<PolicyGateModalProps> = ({
  open,
  mode,
  onAccept,
  onClose,
  onLogout,
}) => {
  const [checked, setChecked] = useState(false);

  if (!open) return null;

  const isGate = mode === 'gate';

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="policy-gate-title"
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
        className="ledger-panel"
        style={{
          width: '100%',
          maxWidth: 740,
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          background: 'var(--surface-paper)',
        }}
      >
        <div
          style={{
            padding: '18px 22px',
            borderBottom: '1px solid var(--border-hairline)',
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
                background: 'var(--brand-jade-soft)',
                color: 'var(--brand-jade)',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
              }}
            >
              <ShieldCheck size={20} aria-hidden="true" />
            </span>
            <div>
              <h2
                id="policy-gate-title"
                style={{
                  margin: 0,
                  fontSize: 'var(--text-title)',
                  color: 'var(--ink-primary)',
                }}
              >
                Chính sách &amp; Điều khoản nền tảng CareNest
              </h2>
              <div style={{ fontSize: 'var(--text-caption)', color: 'var(--ink-secondary)' }}>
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
                color: 'var(--ink-secondary)',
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
            gap: 16,
          }}
        >
          {PLATFORM_POLICIES.map((section) => (
            <section
              key={section.id}
              style={{
                padding: '14px 16px',
                borderRadius: 12,
                background: 'var(--surface-subtle)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <h3
                style={{
                  margin: '0 0 6px',
                  fontSize: 'var(--text-body-lg)',
                  color: 'var(--ink-primary)',
                }}
              >
                {section.title}
              </h3>
              <p
                style={{
                  margin: '0 0 10px',
                  fontSize: 'var(--text-body)',
                  color: 'var(--ink-secondary)',
                  lineHeight: 1.5,
                }}
              >
                {section.summary}
              </p>
              <ul
                style={{
                  margin: 0,
                  paddingLeft: 18,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  fontSize: 'var(--text-body)',
                  color: 'var(--ink-primary)',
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
            borderTop: '1px solid var(--border-hairline)',
            background: 'var(--surface-paper)',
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
                fontSize: 'var(--text-body)',
                color: 'var(--ink-primary)',
                fontWeight: 600,
              }}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => setChecked(e.target.checked)}
                style={{ width: 20, height: 20, marginTop: 2, accentColor: 'var(--brand-jade)' }}
              />
              <span>
                Tôi đã đọc, hiểu rõ và đồng ý tuân thủ toàn bộ Điều khoản sử dụng, Chính sách bảo mật
                (Luật BVDLCN 91/2025 &amp; NĐ 356/2025) và Quy tắc an toàn/SLA của CareNest.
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
                style={{ color: 'var(--alert-crimson)' }}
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
                    <CheckCircle2 size={18} aria-hidden="true" />
                    Tôi đồng ý và tiếp tục
                  </>
                ) : (
                  <>
                    <FileCheck2 size={18} aria-hidden="true" />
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
};
