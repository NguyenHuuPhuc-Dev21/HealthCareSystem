import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileText, Send } from 'lucide-react';
import { formatClock } from '../../../lib/formatters';
import { addShiftNote, type ShiftNoteRecord } from '../shift.api';

interface ShiftNotesPanelProps {
  bookingId: string;
}

const storageKeyFor = (bookingId: string) => `carenest_shift_notes_${bookingId}`;

function loadCachedNotes(bookingId: string): ShiftNoteRecord[] {
  try {
    const raw = sessionStorage.getItem(storageKeyFor(bookingId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Ghi chú diễn tiến lâm sàng trong ca trực (POST /api/v1/bookings/:id/notes).
 */
export const ShiftNotesPanel: React.FC<ShiftNotesPanelProps> = ({ bookingId }) => {
  const [text, setText] = useState('');
  const [notes, setNotes] = useState<ShiftNoteRecord[]>(() => loadCachedNotes(bookingId));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setNotes(loadCachedNotes(bookingId));
  }, [bookingId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    setError(null);
    setSavedNotice(false);

    const res = await addShiftNote(bookingId, trimmed);
    setSubmitting(false);
    if (res.success && res.data) {
      setNotes((prev) => {
        const next = [res.data!, ...prev];
        try {
          sessionStorage.setItem(storageKeyFor(bookingId), JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
        return next;
      });
      setText('');
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } else {
      setError(res.message ?? 'Không lưu được ghi chú.');
    }
  };

  return (
    <div className="card ui-card-pad">
      <h4 className="ui-section-heading">
        <FileText size={18} strokeWidth={1.75} color="var(--brand-jade)" aria-hidden="true" />
        <span>Ghi chú diễn tiến trong ca</span>
      </h4>
      <p className="ui-muted-note" style={{ marginBottom: 12 }}>
        Ghi lại phản ứng thuốc, diễn biến triệu chứng hoặc lưu ý bất thường để đồng bộ hồ sơ ca trực.
      </p>

      <form onSubmit={handleSubmit} className="ui-stack-sm">
        <textarea
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Ví dụ: Bệnh nhân ăn hết 1 bát cháo, tinh thần tỉnh táo, không khó thở..."
          maxLength={1000}
          aria-label="Nội dung ghi chú diễn tiến"
          style={{
            width: '100%',
            padding: '10px 12px',
            borderRadius: 10,
            border: '1px solid var(--border-hairline)',
            fontSize: 'var(--text-body)',
            fontFamily: 'inherit',
            resize: 'vertical',
          }}
        />
        {error && (
          <div className="alert-error" role="alert">
            {error}
          </div>
        )}
        {savedNotice && (
          <div className="inline-icon-text" style={{ color: 'var(--success)', fontSize: 'var(--text-caption)', fontWeight: 600 }}>
            <CheckCircle2 size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>Đã lưu ghi chú diễn tiến.</span>
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="submit"
            className="btn btn-primary btn-sm"
            disabled={!text.trim() || submitting}
          >
            <Send size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>{submitting ? 'Đang lưu…' : 'Lưu ghi chú'}</span>
          </button>
        </div>
      </form>

      {notes.length > 0 && (
        <div className="ui-stack-sm" style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border-hairline)' }}>
          {notes.map((n) => (
            <div
              key={n.id}
              style={{
                padding: '10px 12px',
                borderRadius: 10,
                background: 'var(--surface-canvas)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <div className="ui-muted-note" style={{ marginBottom: 4 }}>
                {formatClock(n.createdAt)}
              </div>
              <div style={{ fontSize: 'var(--text-body)', color: 'var(--ink-primary)', whiteSpace: 'pre-wrap' }}>
                {n.text}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
