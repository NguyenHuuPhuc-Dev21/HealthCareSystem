import React, { useState } from 'react';
import { PhoneCall, AlertOctagon, RefreshCw, FileText, CheckCircle2 } from 'lucide-react';
import { submitSosIncidentReport, triggerSosAlert } from '../shift.api';
import { VitalSignRecord } from '../shift.types';

interface SosEmergencyButtonProps {
  bookingId: string;
  latitude: number;
  longitude: number;
  latestVitals?: VitalSignRecord;
}

type SosDispatchStatus = 'idle' | 'sending' | 'sent' | 'failed';

export const SosEmergencyButton: React.FC<SosEmergencyButtonProps> = ({
  bookingId,
  latitude,
  longitude,
  latestVitals,
}) => {
  const [sosStatus, setSosStatus] = useState<SosDispatchStatus>('idle');
  const [emergencyId, setEmergencyId] = useState<string | null>(null);
  const [sosError, setSosError] = useState<string | null>(null);
  const [showReportForm, setShowReportForm] = useState(false);
  const [reportNote, setReportNote] = useState('');
  const [called115, setCalled115] = useState(true);
  const [hospital, setHospital] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [reportSent, setReportSent] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emergencyId || reportBusy) return;
    if (reportNote.trim().length < 5) {
      setReportError('Vui lòng mô tả ngắn gọn diễn biến sự cố (tối thiểu 5 ký tự).');
      return;
    }
    setReportBusy(true);
    setReportError(null);
    const res = await submitSosIncidentReport(emergencyId, {
      note: reportNote,
      called115,
      hospital: hospital || null,
    });
    setReportBusy(false);
    if (res.success) {
      setReportSent(true);
      setShowReportForm(false);
    } else {
      setReportError(res.message ?? 'Không gửi được báo cáo sự cố SOS.');
    }
  };

  const dispatchSystemAlert = async () => {
    setSosStatus('sending');
    setSosError(null);
    try {
      const res = await triggerSosAlert({
        bookingId,
        latitude,
        longitude,
        currentVitals: latestVitals,
        incidentDetails: 'Kích hoạt SOS khẩn cấp trong ca trực',
      });
      if (res.success) {
        setEmergencyId(res.emergencyId || null);
        setSosStatus('sent');
      } else {
        setSosStatus('failed');
        setSosError(res.message || 'Không thể gửi cảnh báo hệ thống tới Admin & người nhà.');
      }
    } catch {
      setSosStatus('failed');
      setSosError('Mất kết nối mạng khi gửi GPS & sinh tồn tới Admin. Vui lòng thử gửi lại.');
    }
  };

  const activateSos = async () => {
    // 1. Step 1 (On-Site): Call 115 immediately with ZERO network latency (BR-23 §2.2)
    window.location.href = 'tel:115';

    // 2. Step 2 (System Alert): Concurrently dispatches GPS coordinates & vitals and reports actual status
    await dispatchSystemAlert();
  };

  if (sosStatus === 'idle') {
    return (
      <div>
        <button
          type="button"
          onClick={activateSos}
          style={{
            width: '100%',
            height: 52,
            borderRadius: 12,
            backgroundColor: 'var(--alert-crimson)',
            color: '#ffffff',
            border: 'none',
            fontSize: 'var(--text-body-lg)',
            fontWeight: 800,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            cursor: 'pointer',
            boxShadow: '0 4px 6px -1px rgba(220, 38, 38, 0.3)',
          }}
        >
          <AlertOctagon size={22} />
          BÁO ĐỘNG SOS KHẨN CẤP (GỌI 115 NGAY LẬP TỨC)
        </button>
      </div>
    );
  }

  return (
    <div
      role={sosStatus === 'failed' ? 'alert' : 'status'}
      style={{
        padding: '14px 16px',
        borderRadius: 12,
        background: sosStatus === 'failed' ? 'var(--alert-crimson-soft)' : 'var(--alert-crimson-soft)',
        border: `2px solid ${sosStatus === 'failed' ? 'var(--alert-crimson)' : '#EF4444'}`,
        color: 'var(--alert-crimson-dark)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        flexWrap: 'wrap',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
        <AlertOctagon size={24} color="#EF4444" style={{ flexShrink: 0 }} />
        <div>
          <div style={{ fontWeight: 800, fontSize: 'var(--text-body)' }}>
            {sosStatus === 'sending'
              ? 'ĐANG GỌI 115 & GỬI TÍN HIỆU KHẨN CẤP...'
              : sosStatus === 'sent'
              ? 'ĐÃ PHÁT TÍN HIỆU CẤP CỨU KHẨN CẤP (115)!'
              : 'CHƯA GỬI ĐƯỢC CẢNH BÁO GPS TỚI HỆ THỐNG'}
          </div>
          <div style={{ fontSize: 'var(--text-caption)', marginTop: 2 }}>
            {sosStatus === 'sending'
              ? 'Đang đồng bộ tọa độ GPS & chỉ số sinh tồn tới Admin và người nhà...'
              : sosStatus === 'sent'
              ? `Đã gửi GPS + chỉ số sinh tồn tới Admin & người nhà${emergencyId ? ` (${emergencyId})` : ''}.`
              : sosError}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {sosStatus === 'failed' && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ minHeight: 44 }}
            onClick={dispatchSystemAlert}
          >
            <RefreshCw size={15} aria-hidden="true" /> Thử gửi lại cảnh báo GPS
          </button>
        )}
        {sosStatus === 'sent' && emergencyId && !reportSent && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ minHeight: 44 }}
            onClick={() => setShowReportForm((v) => !v)}
          >
            <FileText size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>{showReportForm ? 'Ẩn biểu mẫu báo cáo' : 'Gửi báo cáo sự cố'}</span>
          </button>
        )}
        <button
          type="button"
          className="btn btn-sm"
          style={{ background: 'var(--alert-crimson)', color: '#fff', border: 'none', minHeight: 44 }}
          onClick={() => (window.location.href = 'tel:115')}
        >
          <PhoneCall size={16} style={{ marginRight: 4 }} /> Gọi lại 115
        </button>
      </div>

      {reportSent && (
        <div
          className="inline-icon-text"
          style={{ width: '100%', color: 'var(--success)', fontWeight: 700, fontSize: 'var(--text-body)' }}
        >
          <CheckCircle2 size={16} strokeWidth={1.75} aria-hidden="true" />
          <span>Đã gửi báo cáo diễn biến sự cố SOS tới điều phối viên CareNest.</span>
        </div>
      )}

      {showReportForm && emergencyId && !reportSent && (
        <form
          onSubmit={handleSubmitReport}
          className="ui-stack-sm"
          style={{
            width: '100%',
            marginTop: 8,
            padding: 14,
            borderRadius: 10,
            background: 'var(--surface-paper)',
            border: '1px solid var(--alert-crimson-border)',
          }}
        >
          <div style={{ fontWeight: 700, color: 'var(--ink-primary)' }}>
            Báo cáo diễn biến sau SOS (POST /sos-alerts/:id/report)
          </div>
          <textarea
            rows={3}
            value={reportNote}
            onChange={(e) => setReportNote(e.target.value)}
            placeholder="Mô tả tình trạng bệnh nhân, xử trí ban đầu và hướng chuyển viện..."
            style={{
              width: '100%',
              padding: '8px 10px',
              borderRadius: 8,
              border: '1px solid var(--border-hairline)',
              fontSize: 'var(--text-body)',
              fontFamily: 'inherit',
            }}
          />
          <input
            type="text"
            value={hospital}
            onChange={(e) => setHospital(e.target.value)}
            placeholder="Tên bệnh viện tiếp nhận (nếu có chuyển viện)"
            style={{
              width: '100%',
              padding: '8px 10px',
              borderRadius: 8,
              border: '1px solid var(--border-hairline)',
              fontSize: 'var(--text-body)',
            }}
          />
          <label className="ui-row" style={{ fontSize: 'var(--text-body)', color: 'var(--ink-primary)', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={called115}
              onChange={(e) => setCalled115(e.target.checked)}
              style={{ width: 18, height: 18, accentColor: 'var(--brand-jade)' }}
            />
            <span>Đã liên hệ cấp cứu 115</span>
          </label>
          {reportError && <div className="alert-error">{reportError}</div>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowReportForm(false)}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={reportBusy}
            >
              {reportBusy ? 'Đang gửi…' : 'Gửi báo cáo'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
