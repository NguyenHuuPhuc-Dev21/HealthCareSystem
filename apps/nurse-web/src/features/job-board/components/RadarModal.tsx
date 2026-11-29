import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Radio, MapPin, Clock, CreditCard, Zap, Check, X } from 'lucide-react';
import { RadarJob } from '../job-board.types';
import { useDialogA11y } from '../../../components';

interface RadarModalProps {
  radarJob: RadarJob;
  onAccept: (jobId: string) => void;
  onDismiss: (jobId: string) => void;
  isProcessing?: boolean;
}

function computeRemainingSeconds(expiresAt?: string, expiresInSeconds?: number): number {
  if (expiresAt) {
    const expiryMs = Date.parse(expiresAt);
    if (!Number.isNaN(expiryMs)) {
      return Math.max(0, Math.floor((expiryMs - Date.now()) / 1000));
    }
  }
  return Math.max(0, expiresInSeconds ?? 45);
}

export const RadarModal: React.FC<RadarModalProps> = ({
  radarJob,
  onAccept,
  onDismiss,
  isProcessing = false,
}) => {
  const [secondsLeft, setSecondsLeft] = useState<number>(() =>
    computeRemainingSeconds(radarJob.radarExpiresAt, radarJob.expiresInSeconds)
  );
  const totalSecondsRef = useRef<number>(
    Math.max(1, computeRemainingSeconds(radarJob.radarExpiresAt, radarJob.expiresInSeconds))
  );
  const dismissedRef = useRef(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  const triggerDismiss = useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    onDismiss(radarJob.id);
  }, [onDismiss, radarJob.id]);

  useDialogA11y({ open: true, onClose: triggerDismiss, containerRef: dialogRef });

  useEffect(() => {
    const initial = computeRemainingSeconds(radarJob.radarExpiresAt, radarJob.expiresInSeconds);
    totalSecondsRef.current = Math.max(1, initial);
    setSecondsLeft(initial);
    if (initial <= 0) {
      triggerDismiss();
      return;
    }

    const interval = setInterval(() => {
      if (radarJob.radarExpiresAt && !Number.isNaN(Date.parse(radarJob.radarExpiresAt))) {
        const next = Math.max(0, Math.floor((Date.parse(radarJob.radarExpiresAt) - Date.now()) / 1000));
        setSecondsLeft(next);
        if (next <= 0) {
          clearInterval(interval);
          triggerDismiss();
        }
      } else {
        setSecondsLeft((prev: number) => {
          if (prev <= 1) {
            clearInterval(interval);
            triggerDismiss();
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [radarJob.id, radarJob.radarExpiresAt, radarJob.expiresInSeconds, triggerDismiss]);

  const percentage = Math.max(0, (secondsLeft / totalSecondsRef.current) * 100);
  const ringGradient = `conic-gradient(var(--red) 0% ${percentage}%, #DCEBE3 ${percentage}% 100%)`;

  return (
    <div className="radar-modal-overlay">
      <div
        ref={dialogRef}
        className="phone-frame"
        role="dialog"
        aria-modal="true"
        aria-labelledby="radar-modal-title"
        tabIndex={-1}
      >
        <div className="phone-inner">
          {/* Radar Animation Area */}
          <div className="radar-zone">
            <span className="ring" style={{ width: 90, height: 90 }} />
            <span className="ring" style={{ width: 170, height: 170 }} />
            <span className="ring" style={{ width: 250, height: 250 }} />
            <span className="me" />
            <span className="job-dot" title="Vị trí ca">
              <MapPin size={28} color="#EF4444" fill="#EF4444" />
            </span>
            <span
              className="chip"
              style={{
                position: 'absolute',
                top: 14,
                left: 14,
                background: 'rgba(255,255,255,0.95)',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                zIndex: 5,
              }}
            >
              <Radio size={16} color="var(--teal)" />
              Radar · Ca mới gần bạn
            </span>
          </div>

          {/* Job Details Area */}
          <div style={{ padding: '20px 22px 24px', flex: 1, display: 'flex', flexDirection: 'column' }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span className="chip">
                  {radarJob.isInvasive ? 'Xâm lấn · Cấp 2' : 'Không xâm lấn · Cấp 1 & 2'}
                </span>
                {radarJob.hasPrescription && (
                  <span className="chip teal">Có y lệnh</span>
                )}
                {(radarJob.urgentBonus ?? 0) > 0 && (
                  <span className="chip red">
                    <Zap size={13} style={{ marginRight: 3, verticalAlign: 'middle' }} />
                    Ca gấp
                  </span>
                )}
              </div>

              <h2
                id="radar-modal-title"
                style={{ color: 'var(--navy)', fontSize: 'var(--text-headline)', marginTop: 10, marginBottom: 4, fontWeight: 800 }}
              >
                {radarJob.serviceName}
              </h2>

              <div style={{ fontSize: 'var(--text-hero)', fontWeight: 900, color: 'var(--navy)', lineHeight: 1.15 }}>
                {radarJob.totalAmount.toLocaleString('vi-VN')}đ
              </div>

              {(radarJob.urgentBonus ?? 0) > 0 && (
                <div style={{ marginTop: 4 }}>
                  <span className="chip red" style={{ fontSize: 'var(--text-caption)', padding: '3px 8px', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Zap size={13} />
                    Thưởng nóng +{radarJob.urgentBonus?.toLocaleString('vi-VN')}đ
                  </span>
                </div>
              )}

              <p style={{ color: 'var(--slate)', fontSize: 'var(--text-body)', marginTop: 8, marginBottom: 0, lineHeight: 1.45 }}>
                {radarJob.patientName}, {radarJob.patientAge} tuổi — {radarJob.district} · cách {radarJob.distanceKm} km
                <br />
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 4 }}>
                  <Clock size={15} color="var(--teal)" />
                  {radarJob.date} · {radarJob.startTime} – {radarJob.endTime}
                </span>
              </p>

              <div style={{ marginTop: 8 }}>
                <span className="chip teal" style={{ fontSize: 'var(--text-caption)', padding: '4px 10px' }}>
                  <CreditCard size={13} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                  {radarJob.paymentStatus === 'ESCROW_HELD' ? 'Chuyển khoản · Đã tạm giữ' : 'Tiền mặt'}
                </span>
              </div>
            </div>

            {/* 45s Countdown Circular Indicator */}
            <div style={{ margin: '18px 0 10px', textAlign: 'center' }}>
              <div className="count-ring" style={{ background: ringGradient }}>
                <span className="in">
                  00:{secondsLeft.toString().padStart(2, '0')}
                </span>
              </div>
              <p style={{ color: 'var(--muted)', fontSize: 'var(--text-caption)', marginTop: 6, marginBottom: 0 }}>
                Thời gian phản hồi còn lại ({secondsLeft}s)
              </p>
            </div>

            {/* Action Buttons */}
            <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                className="btn btn-primary"
                type="button"
                style={{
                  height: 58,
                  fontSize: 'var(--text-title)',
                  fontWeight: 800,
                  borderRadius: 16,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                }}
                onClick={() => onAccept(radarJob.id)}
                disabled={isProcessing}
              >
                <Check size={22} />
                {isProcessing ? 'ĐANG NHẬN...' : 'NHẬN CA NGAY'}
              </button>

              <button
                className="btn btn-secondary"
                type="button"
                style={{
                  height: 48,
                  fontSize: 'var(--text-body-lg)',
                  borderRadius: 16,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
                onClick={triggerDismiss}
                disabled={isProcessing}
              >
                <X size={18} />
                Bỏ qua
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
