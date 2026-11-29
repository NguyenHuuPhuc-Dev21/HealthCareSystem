import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, RotateCcw } from 'lucide-react';
import type { DepositPenaltyDto } from '@healthcare-system/shared';
import { formatDateTime, formatVND } from '../../../lib/formatters';
import { PENALTY_REASON_LABELS } from '../deposit-labels';
import { AppealPenaltyModal } from './AppealPenaltyModal';

export interface PenaltyListProps {
  penalties: DepositPenaltyDto[];
  onAppealSubmit: (txId: string, reason: string, evidenceKeys?: string[]) => Promise<void>;
}

function formatRemainingTime(deadlineIso: string | null): { text: string; isExpired: boolean } {
  if (!deadlineIso) return { text: '', isExpired: true };
  const diffMs = new Date(deadlineIso).getTime() - Date.now();
  if (diffMs <= 0) return { text: 'Hết hạn khiếu nại', isExpired: true };

  const days = Math.floor(diffMs / (24 * 3600 * 1000));
  const hours = Math.floor((diffMs % (24 * 3600 * 1000)) / (3600 * 1000));

  if (days > 0) {
    return { text: `còn ${days} ngày ${hours} giờ`, isExpired: false };
  }
  return { text: `còn ${hours} giờ`, isExpired: false };
}

export const PenaltyList: React.FC<PenaltyListProps> = ({ penalties, onAppealSubmit }) => {
  const [selectedPenalty, setSelectedPenalty] = useState<DepositPenaltyDto | null>(null);

  return (
    <div className="card" style={{ padding: '22px 24px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h3 style={{ color: 'var(--navy, var(--ink-primary))', fontSize: 'var(--text-title)', margin: 0, fontWeight: 800 }}>
            Lịch sử khấu trừ &amp; Quyền khiếu nại
          </h3>
          <p style={{ fontSize: 'var(--text-body)', color: 'var(--text-secondary, var(--ink-secondary))', margin: '4px 0 0' }}>
            Minh bạch mọi khoản trừ SLA · Quyền khiếu nại trong vòng 3 ngày làm việc (ADR-0004 D3)
          </p>
        </div>
      </div>

      {penalties.length === 0 ? (
        <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--text-secondary, var(--ink-secondary))' }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: '50%',
              background: 'var(--brand-jade-soft, #E6F4F1)',
              display: 'grid',
              placeItems: 'center',
              margin: '0 auto 10px',
              color: 'var(--brand-jade, var(--brand-jade))',
            }}
          >
            <CheckCircle2 size={28} />
          </div>
          <p style={{ fontWeight: 800, fontSize: 'var(--text-body-lg)', color: 'var(--navy, var(--ink-primary))', margin: 0 }}>
            Không có khoản khấu trừ phạt nào
          </p>
          <p style={{ fontSize: 'var(--text-body)', margin: '4px 0 0' }}>
            Bạn luôn duy trì chất lượng ca trực xuất sắc và tuân thủ đúng cam kết dịch vụ.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 14 }}>
          {penalties.map((item) => {
            const timeInfo = formatRemainingTime(item.appealDeadline);

            return (
              <div
                key={item.transactionId}
                className="tx-row"
                style={{ padding: '16px 4px', alignItems: 'flex-start' }}
              >
                <span className={`tic ${item.reversed ? '' : 'rejected'}`} aria-hidden="true" style={{ marginTop: 2 }}>
                  {item.reversed ? (
                    <RotateCcw size={20} color="var(--brand-jade, var(--brand-jade))" />
                  ) : (
                    <AlertTriangle size={20} color="var(--alert-crimson)" />
                  )}
                </span>

                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <b style={{ color: 'var(--navy, var(--ink-primary))', fontSize: 'var(--text-body)' }}>
                      {PENALTY_REASON_LABELS[item.reason] || item.reason}
                    </b>

                    <span
                      style={{
                        fontSize: 'var(--text-caption)',
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: 6,
                        background: 'var(--surface-subtle, var(--surface-subtle))',
                        color: 'var(--text-secondary, var(--ink-secondary))',
                      }}
                    >
                      {item.slaRuleRef}
                    </span>

                    {item.reversed && (
                      <span
                        style={{
                          fontSize: 'var(--text-caption)',
                          fontWeight: 800,
                          padding: '2px 8px',
                          borderRadius: 6,
                          background: 'var(--success-soft)',
                          color: 'var(--success)',
                        }}
                      >
                        Đã hoàn lại (Reversed)
                      </span>
                    )}

                    {item.appealDisputeId && !item.reversed && (
                      <span
                        style={{
                          fontSize: 'var(--text-caption)',
                          fontWeight: 800,
                          padding: '2px 8px',
                          borderRadius: 6,
                          background: 'var(--accent-ochre-soft)',
                          color: 'var(--accent-ochre-dark)',
                        }}
                      >
                        Đang khiếu nại ({item.appealDisputeId})
                      </span>
                    )}
                  </div>

                  {item.bookingCode && (
                    <div style={{ marginTop: 4, fontSize: 'var(--text-body)' }}>
                      <span style={{ color: 'var(--text-secondary, var(--ink-secondary))' }}>Ca trực liên quan: </span>
                      <Link
                        to={`/shifts/${item.bookingId || item.bookingCode}`}
                        style={{
                          color: 'var(--brand-jade, var(--brand-jade))',
                          fontWeight: 700,
                          textDecoration: 'none',
                        }}
                      >
                        {item.bookingCode}
                      </Link>
                    </div>
                  )}

                  {item.note && (
                    <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, var(--ink-secondary))', fontSize: 'var(--text-body)' }}>
                      {item.note}
                    </p>
                  )}

                  <div
                    style={{
                      marginTop: 6,
                      fontSize: 'var(--text-caption)',
                      color: 'var(--muted, var(--border-strong))',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 14,
                      flexWrap: 'wrap',
                    }}
                  >
                    <span>{formatDateTime(item.createdAt)}</span>

                    {/* Hạn khiếu nại & Nút khiếu nại */}
                    {!item.reversed && !item.appealDisputeId && (
                      <>
                        {item.appealDeadline && !timeInfo.isExpired ? (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ color: 'var(--accent-ochre)', fontWeight: 600 }}>
                              Hạn khiếu nại: {timeInfo.text}
                            </span>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              onClick={() => setSelectedPenalty(item)}
                              style={{
                                padding: '3px 10px',
                                fontSize: 'var(--text-caption)',
                                fontWeight: 800,
                                borderRadius: 6,
                                borderColor: 'var(--brand-jade, var(--brand-jade))',
                                color: 'var(--brand-jade, var(--brand-jade))',
                              }}
                            >
                              Khiếu nại
                            </button>
                          </div>
                        ) : item.appealDeadline && timeInfo.isExpired ? (
                          <span style={{ color: 'var(--muted, var(--border-strong))' }}>Hết hạn khiếu nại</span>
                        ) : (
                          <span style={{ color: 'var(--text-secondary, var(--ink-secondary))', fontSize: 'var(--text-caption)' }}>
                            Đã phân xử qua khiếu nại, không khiếu nại lại
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Số tiền phạt */}
                <div
                  className="amt neg"
                  style={{
                    fontSize: 'var(--text-body-lg)',
                    fontWeight: 900,
                    textDecoration: item.reversed ? 'line-through' : 'none',
                    opacity: item.reversed ? 0.5 : 1,
                  }}
                >
                  -{formatVND(item.amount)}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal khiếu nại */}
      {selectedPenalty && (
        <AppealPenaltyModal
          penalty={selectedPenalty}
          onClose={() => setSelectedPenalty(null)}
          onSubmit={async (reason, evidenceKeys) => {
            await onAppealSubmit(selectedPenalty.transactionId, reason, evidenceKeys);
          }}
        />
      )}
    </div>
  );
};
