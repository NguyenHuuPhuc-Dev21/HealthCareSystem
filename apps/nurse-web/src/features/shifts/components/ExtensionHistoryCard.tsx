import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { formatDateTime, formatVND } from '../../../lib/formatters';
import {
  getBookingExtensions,
  type ExtensionHistoryItem,
  type ExtensionHistoryStatus,
} from '../shift.api';

interface ExtensionHistoryCardProps {
  bookingId: string;
  refreshKey?: number;
}

function statusMeta(status: ExtensionHistoryStatus): { label: string; chipClass: string } {
  switch (status) {
    case 'CONFIRMED':
      return { label: 'Đã xác nhận', chipClass: 'chip teal' };
    case 'AWAITING_PAYMENT':
      return { label: 'Chờ khách thanh toán', chipClass: 'chip amber' };
    case 'AWAITING_NURSE':
      return { label: 'Chờ điều dưỡng phản hồi', chipClass: 'chip amber' };
    case 'DECLINED':
      return { label: 'Đã từ chối', chipClass: 'chip red' };
    case 'EXPIRED':
      return { label: 'Hết hạn', chipClass: 'chip grey' };
  }
}

/**
 * Lịch sử các lần gia hạn ca trực (GET /api/v1/bookings/:id/extensions).
 */
export const ExtensionHistoryCard: React.FC<ExtensionHistoryCardProps> = ({
  bookingId,
  refreshKey = 0,
}) => {
  const [items, setItems] = useState<ExtensionHistoryItem[]>([]);

  useEffect(() => {
    let alive = true;
    void getBookingExtensions(bookingId).then((res) => {
      if (alive && res.success) {
        setItems(res.data);
      }
    });
    return () => {
      alive = false;
    };
  }, [bookingId, refreshKey]);

  if (items.length === 0) return null;

  return (
    <div className="card ui-card-pad">
      <h4 className="ui-section-heading">
        <Clock size={18} strokeWidth={1.75} color="var(--brand-jade)" aria-hidden="true" />
        <span>Lịch sử gia hạn ca ({items.length})</span>
      </h4>
      <div className="ui-stack-sm">
        {items.map((ext) => {
          const meta = statusMeta(ext.status);
          return (
            <div
              key={ext.id}
              style={{
                padding: '10px 12px',
                borderRadius: 10,
                background: 'var(--surface-canvas)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <div className="ui-row-between">
                <strong style={{ color: 'var(--ink-primary)', fontSize: 'var(--text-body)' }}>
                  +{ext.hours} giờ · <span className="tabular-nums">{formatVND(ext.amount)}</span>
                </strong>
                <span className={meta.chipClass} style={{ fontSize: 'var(--text-caption)' }}>
                  {meta.label}
                </span>
              </div>
              <div className="ui-muted-note" style={{ marginTop: 4 }}>
                Tạo lúc {formatDateTime(ext.createdAt)}
                {ext.declineReason ? ` · Lý do: ${ext.declineReason}` : ''}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
