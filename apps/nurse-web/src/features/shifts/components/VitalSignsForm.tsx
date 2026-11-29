import React, { useId, useState } from 'react';
import { formatClock } from '../../../lib/formatters';
import { HeartPulse, Plus, AlertTriangle, Clock } from 'lucide-react';
import { getVitalSignsWarnings, VITAL_ALERT_THRESHOLDS } from '@healthcare-system/shared';
import { VitalSignRecord } from '../shift.types';
import { addVitalSigns } from '../shift.api';

interface VitalSignsFormProps {
  bookingId: string;
  vitalsList: VitalSignRecord[];
  onVitalsAdded: (newRecord: VitalSignRecord) => void;
}

export const VitalSignsForm: React.FC<VitalSignsFormProps> = ({
  bookingId,
  vitalsList,
  onVitalsAdded,
}) => {
  const baseId = useId();
  const [showAddForm, setShowAddForm] = useState(false);
  const [heartRate, setHeartRate] = useState<number>(78);
  const [bpSystolic, setBpSystolic] = useState<number>(120);
  const [bpDiastolic, setBpDiastolic] = useState<number>(80);
  const [temperature, setTemperature] = useState<number>(36.8);
  const [spo2, setSpo2] = useState<number>(98);
  const [respiratoryRate, setRespiratoryRate] = useState<number>(18);
  const [glucose, setGlucose] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const currentWarnings = getVitalSignsWarnings({
    heartRate,
    bloodPressureSystolic: bpSystolic,
    bloodPressureDiastolic: bpDiastolic,
    temperature,
    spo2,
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);

    const newRecord: VitalSignRecord = {
      timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      heartRate,
      bloodPressureSystolic: bpSystolic,
      bloodPressureDiastolic: bpDiastolic,
      temperature,
      spo2,
      respiratoryRate: respiratoryRate || undefined,
      bloodGlucose: glucose ? Number(glucose) : undefined,
      notes: notes || undefined,
    };

    try {
      const res = await addVitalSigns({ bookingId, vitals: newRecord });
      if (res.success) {
        onVitalsAdded(newRecord);
        setShowAddForm(false);
        setNotes('');
        setFeedback('✓ Đã lưu chỉ số sinh tồn và đồng bộ thời gian thực');
        setTimeout(() => setFeedback(null), 3000);
      } else {
        setErrorMsg(res.message || 'Không thể lưu chỉ số sinh tồn. Vui lòng thử lại.');
      }
    } catch {
      setErrorMsg('Lỗi kết nối máy chủ khi lưu chỉ số sinh tồn. Vui lòng thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="card" style={{ padding: '20px 22px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <h3 style={{ margin: 0, fontSize: 'var(--text-title)', color: 'var(--navy)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <HeartPulse size={20} color="var(--red)" />
          Nhật ký chỉ số sinh tồn (Vital Signs)
        </h3>
        {!showAddForm && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              setErrorMsg(null);
              setShowAddForm(true);
            }}
            style={{ fontSize: 'var(--text-body)' }}
          >
            <Plus size={16} style={{ marginRight: 4 }} /> Đo mới
          </button>
        )}
      </div>

      {feedback && (
        <div role="status" style={{ padding: '8px 12px', background: '#DEF7EC', color: '#03543F', borderRadius: 8, fontSize: 'var(--text-body)', marginBottom: 12 }}>
          {feedback}
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="alert-error" style={{ marginTop: 0, marginBottom: 12, fontSize: 'var(--text-body)' }}>
          {errorMsg}
        </div>
      )}

      {showAddForm && (
        <form
          onSubmit={handleSave}
          style={{
            padding: 16,
            borderRadius: 12,
            background: 'var(--brand-jade-soft)',
            border: '1px solid var(--success-border)',
            marginBottom: 16,
          }}
        >
          <div className="vitals-form-grid">
            <div>
              <label htmlFor={`${baseId}-hr`} className="vitals-field-label">Mạch (bpm)</label>
              <input
                id={`${baseId}-hr`}
                type="number"
                className="input input-numeric"
                value={heartRate}
                onChange={(e) => setHeartRate(Number(e.target.value))}
                required
              />
            </div>
            <div>
              <label htmlFor={`${baseId}-sbp`} className="vitals-field-label">Huyết áp (mmHg)</label>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  id={`${baseId}-sbp`}
                  aria-label="Huyết áp tâm thu (mmHg)"
                  type="number"
                  className="input input-numeric"
                  value={bpSystolic}
                  onChange={(e) => setBpSystolic(Number(e.target.value))}
                  required
                />
                <span style={{ fontWeight: 700, color: 'var(--ink-secondary)' }}>/</span>
                <input
                  id={`${baseId}-dbp`}
                  aria-label="Huyết áp tâm trương (mmHg)"
                  type="number"
                  className="input input-numeric"
                  value={bpDiastolic}
                  onChange={(e) => setBpDiastolic(Number(e.target.value))}
                  required
                />
              </div>
            </div>
            <div>
              <label htmlFor={`${baseId}-temp`} className="vitals-field-label">Thân nhiệt (°C)</label>
              <input
                id={`${baseId}-temp`}
                type="number"
                step="0.1"
                className="input input-numeric"
                value={temperature}
                onChange={(e) => setTemperature(Number(e.target.value))}
                required
              />
            </div>
            <div>
              <label htmlFor={`${baseId}-spo2`} className="vitals-field-label">SpO2 (%)</label>
              <input
                id={`${baseId}-spo2`}
                type="number"
                className="input input-numeric"
                value={spo2}
                onChange={(e) => setSpo2(Number(e.target.value))}
                required
              />
            </div>
            <div>
              <label htmlFor={`${baseId}-rr`} className="vitals-field-label">Nhịp thở (lần/phút)</label>
              <input
                id={`${baseId}-rr`}
                type="number"
                className="input input-numeric"
                value={respiratoryRate}
                onChange={(e) => setRespiratoryRate(Number(e.target.value))}
              />
            </div>
            <div>
              <label htmlFor={`${baseId}-glu`} className="vitals-field-label">Đường huyết (mmol/L)</label>
              <input
                id={`${baseId}-glu`}
                type="number"
                step="0.1"
                className="input input-numeric"
                value={glucose}
                placeholder="Tùy chọn"
                onChange={(e) => setGlucose(e.target.value)}
              />
            </div>
          </div>

          {currentWarnings.length > 0 && (
            <div style={{ padding: '10px 14px', background: 'var(--accent-ochre-soft)', color: 'var(--accent-ochre-dark)', borderRadius: 10, fontSize: 'var(--text-caption)', marginBottom: 14 }}>
              <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                <AlertTriangle size={15} /> Cảnh báo chỉ số sinh lý:
              </div>
              <ul style={{ margin: '4px 0 0 16px', padding: 0 }}>
                {currentWarnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          <label htmlFor={`${baseId}-notes`} className="sr-only">
            Ghi chú lâm sàng kèm theo
          </label>
          <input
            id={`${baseId}-notes`}
            type="text"
            className="input"
            style={{ marginBottom: 14, fontSize: 'var(--text-body)' }}
            placeholder="Ghi chú lâm sàng kèm theo (ví dụ: đo sau khi uống thuốc 15 phút)..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowAddForm(false)}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Đang lưu...' : 'Lưu chỉ số sinh tồn'}
            </button>
          </div>
        </form>
      )}

      {/* Vitals History List */}
      {vitalsList.length === 0 ? (
        <p style={{ color: 'var(--slate)', fontSize: 'var(--text-body)', margin: 0, fontStyle: 'italic' }}>
          Chưa ghi nhận chỉ số sinh tồn nào trong ca. Hãy bấm "Đo mới" để ghi nhận.
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {vitalsList.map((item, index) => {
            const warnings = getVitalSignsWarnings({
              heartRate: item.heartRate,
              bloodPressureSystolic: item.bloodPressureSystolic,
              bloodPressureDiastolic: item.bloodPressureDiastolic,
              temperature: item.temperature,
              spo2: item.spo2,
            });
            const hasWarning = warnings.length > 0;

            return (
              <div
                key={index}
                style={{
                  padding: '10px 14px',
                  borderRadius: 10,
                  backgroundColor: hasWarning ? 'var(--alert-crimson-soft)' : 'var(--surface-subtle)',
                  border: `1px solid ${hasWarning ? 'var(--alert-crimson-border)' : 'var(--line)'}`,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <span style={{ fontSize: 'var(--text-caption)', fontWeight: 700, color: 'var(--navy)', display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Clock size={14} color="var(--slate)" /> {formatClock(item.timestamp)}
                    {index === 0 && <span className="chip teal" style={{ fontSize: 'var(--text-caption)', padding: '1px 6px' }}>Mới nhất</span>}
                  </span>
                  {hasWarning && (
                    <span className="chip red" style={{ fontSize: 'var(--text-caption)', padding: '1px 8px' }}>
                      Cần lưu ý
                    </span>
                  )}
                </div>

                <div className="vitals-history-grid tabular-nums">
                  <div>Mạch: <strong>{item.heartRate}</strong> bpm</div>
                  <div>HA: <strong>{item.bloodPressureSystolic}/{item.bloodPressureDiastolic}</strong> mmHg</div>
                  <div>Nhiệt độ: <strong>{item.temperature}</strong>°C</div>
                  <div>SpO2: <strong style={{ color: item.spo2 < VITAL_ALERT_THRESHOLDS.SPO2_MIN ? 'var(--red)' : 'inherit' }}>{item.spo2}%</strong></div>
                </div>

                {item.notes && (
                  <p style={{ fontSize: 'var(--text-caption)', color: 'var(--slate)', margin: '4px 0 0 0', fontStyle: 'italic' }}>
                    "{item.notes}"
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
