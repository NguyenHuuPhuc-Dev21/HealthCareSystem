import React, { useCallback, useEffect, useId, useState } from 'react';
import { Camera, CheckCircle2, MapPin, AlertTriangle, RefreshCw, XCircle } from 'lucide-react';
import { ShiftExecutionState } from '../shift.types';
import { submitCheckIn } from '../shift.api';
import { haversineDistanceMeters, CHECKIN_MAX_RADIUS_METERS } from '@healthcare-system/shared';
import { Modal, ModalCloseButton } from '../../../components';
import { LiveCamera } from '../../../components/LiveCamera';
import { USE_MOCK_SHIFTS } from '../../../lib/mock-flags';

interface CheckInModalProps {
  shift: ShiftExecutionState;
  onSuccess: (updated: ShiftExecutionState) => void;
  onClose: () => void;
}

const ALLOW_GPS_SIMULATOR = USE_MOCK_SHIFTS && import.meta.env.DEV;

export const CheckInModal: React.FC<CheckInModalProps> = ({ shift, onSuccess, onClose }) => {
  const titleId = useId();
  const selfieLabelId = useId();

  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string>('Đang đọc vị trí GPS từ trình duyệt...');
  const [gpsLoading, setGpsLoading] = useState<boolean>(false);
  const [isMockLocation, setIsMockLocation] = useState<boolean>(false);
  const [selfieBase64, setSelfieBase64] = useState<string | null>(null);
  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [capturedAt, setCapturedAt] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  /** Đang mở camera trực tiếp (getUserMedia) để chụp selfie — không cho chọn ảnh có sẵn trong máy. */
  const [cameraOpen, setCameraOpen] = useState(false);

  const requestRealGps = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsStatus('Trình duyệt không hỗ trợ định vị GPS.');
      return;
    }
    setGpsLoading(true);
    setGpsStatus('Đang xác định vị trí GPS...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude);
        setLng(pos.coords.longitude);
        setGpsStatus('Đã đồng bộ tọa độ GPS thiết bị.');
        setGpsLoading(false);
      },
      () => {
        setGpsStatus('Chưa lấy được GPS (hãy cấp quyền vị trí cho trình duyệt và thử lại).');
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, []);

  useEffect(() => {
    requestRealGps();
  }, [requestRealGps]);

  const distance =
    lat !== null && lng !== null
      ? Math.round(haversineDistanceMeters(lat, lng, shift.patientLatitude, shift.patientLongitude))
      : null;
  const isWithinRadius = distance !== null && distance <= CHECKIN_MAX_RADIUS_METERS;

  const handleCaptured = (file: File, dataUrl: string) => {
    setSelfieFile(file);
    setSelfieBase64(dataUrl);
    setCapturedAt(new Date().toLocaleTimeString('vi-VN'));
    setCameraOpen(false);
  };

  const handleCheckInSubmit = async () => {
    setErrorMessage(null);

    // 1. Check Anti-Mock Location (BR-07 §2.1)
    if (isMockLocation) {
      setErrorMessage('Hệ thống phát hiện định vị giả lập (Mock Location). Không thể check-in.');
      return;
    }

    if (lat === null || lng === null || distance === null) {
      setErrorMessage('Chưa có tọa độ GPS thiết bị. Vui lòng cấp quyền định vị và bấm Cập nhật GPS.');
      return;
    }

    // 2. Check Distance <= 200m
    if (!isWithinRadius) {
      setErrorMessage(`Bạn đang cách địa chỉ ca trực ${distance}m (> ${CHECKIN_MAX_RADIUS_METERS}m). Hãy di chuyển tới nơi trước khi check-in.`);
      return;
    }

    // 3. Check Live Selfie
    if (!selfieBase64 || !selfieFile) {
      setErrorMessage('Vui lòng chụp ảnh selfie nhận diện trực tiếp bằng camera thiết bị.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await submitCheckIn({
        bookingId: shift.bookingId,
        latitude: lat,
        longitude: lng,
        isMockLocation,
        selfieImageBase64: selfieBase64,
        selfieFile,
        timestamp: new Date().toISOString(),
      });
      if (res.success && res.data) {
        onSuccess(res.data);
      } else {
        setErrorMessage(res.message || 'Check-in thất bại.');
      }
    } catch {
      setErrorMessage('Lỗi kết nối máy chủ khi điểm danh. Vui lòng thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal open onClose={onClose} titleId={titleId} maxWidth={540}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div>
            <h2 id={titleId} style={{ margin: 0, fontSize: 'var(--text-title)', color: 'var(--navy)', fontWeight: 800 }}>
              Điểm Danh Bắt Đầu Ca (Check-In)
            </h2>
            <p style={{ margin: '4px 0 0 0', color: 'var(--slate)', fontSize: 'var(--text-body)' }}>
              Đơn {shift.bookingCode} · Bán kính quy định ≤ {CHECKIN_MAX_RADIUS_METERS}m
            </p>
          </div>
          <ModalCloseButton onClick={onClose} />
        </div>

        {errorMessage && (
          <div
            role="alert"
            style={{
              padding: '12px 16px',
              borderRadius: 10,
              backgroundColor: '#FDE8E8',
              color: '#9B1C1C',
              fontSize: 'var(--text-body)',
              marginBottom: 16,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <AlertTriangle size={18} />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Section 1: GPS Distance Verification */}
        <div
          style={{
            padding: 16,
            borderRadius: 12,
            backgroundColor: isWithinRadius && !isMockLocation ? 'var(--success-soft)' : 'var(--alert-crimson-soft)',
            border: `1.5px solid ${isWithinRadius && !isMockLocation ? 'var(--success-border)' : 'var(--alert-crimson-border)'}`,
            marginBottom: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <MapPin size={24} color={isWithinRadius && !isMockLocation ? 'var(--teal)' : 'var(--red)'} />
            <div style={{ flex: 1 }}>
              <div className="inline-icon-text" style={{ fontWeight: 700, fontSize: 'var(--text-body-lg)', color: 'var(--ink-primary)' }}>
                {isMockLocation ? (
                  <>
                    <XCircle size={18} strokeWidth={1.75} color="var(--alert-crimson)" aria-hidden="true" />
                    <span>Phát hiện định vị giả lập — Bị chặn điểm danh</span>
                  </>
                ) : distance === null ? (
                  <span>{gpsStatus}</span>
                ) : isWithinRadius ? (
                  <>
                    <CheckCircle2 size={18} strokeWidth={1.75} color="var(--success)" aria-hidden="true" />
                    <span>Đang ở trong bán kính ({distance}m / {CHECKIN_MAX_RADIUS_METERS}m)</span>
                  </>
                ) : (
                  <>
                    <XCircle size={18} strokeWidth={1.75} color="var(--alert-crimson)" aria-hidden="true" />
                    <span>Ngoài bán kính quy định ({distance}m &gt; {CHECKIN_MAX_RADIUS_METERS}m)</span>
                  </>
                )}
              </div>
              <p style={{ margin: '2px 0 0 0', fontSize: 'var(--text-caption)', color: 'var(--slate)' }}>
                Điểm đến: {shift.patientAddress}
              </p>
            </div>
          </div>

          <div style={{ marginTop: 10 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={requestRealGps}
              disabled={gpsLoading}
              style={{ fontSize: 'var(--text-caption)' }}
            >
              <RefreshCw size={14} aria-hidden="true" />
              {gpsLoading ? 'Đang lấy GPS...' : 'Cập nhật GPS hiện tại'}
            </button>
          </div>

          {/* Dev Test GPS Simulator Controls — gated strictly to DEV + mock mode */}
          {ALLOW_GPS_SIMULATOR && (
            <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px dashed var(--border-strong)', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 'var(--text-caption)', color: 'var(--muted)', alignSelf: 'center' }}>[Dev GPS Test]:</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ fontSize: 'var(--text-caption)' }}
                onClick={() => {
                  setLat(shift.patientLatitude + 0.0002);
                  setLng(shift.patientLongitude + 0.0002);
                }}
              >
                Ở tại chỗ (35m)
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ fontSize: 'var(--text-caption)' }}
                onClick={() => {
                  setLat(shift.patientLatitude + 0.004);
                  setLng(shift.patientLongitude + 0.004);
                }}
              >
                Ở xa (450m)
              </button>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 'var(--text-caption)', color: 'var(--red)', cursor: 'pointer', marginLeft: 'auto', minHeight: 48 }}>
                <input
                  type="checkbox"
                  checked={isMockLocation}
                  onChange={(e) => setIsMockLocation(e.target.checked)}
                />
                Giả lập Mock GPS
              </label>
            </div>
          )}
        </div>

        {/* Section 2: Camera Live Selfie Capture */}
        <div style={{ marginBottom: 20 }}>
          <div
            id={selfieLabelId}
            style={{ display: 'block', fontWeight: 700, fontSize: 'var(--text-body)', color: 'var(--navy)', marginBottom: 8 }}
          >
            Chụp ảnh selfie trực tiếp tại chỗ (Camera thiết bị):
          </div>
          <p style={{ fontSize: 'var(--text-caption)', color: 'var(--slate)', margin: '0 0 10px 0' }}>
            Trên điện thoại hệ thống ưu tiên mở camera trước trực tiếp. Ảnh sẽ được gắn dấu GPS + thời gian để gửi người nhà đối chiếu.
          </p>

          {cameraOpen ? (
            <LiveCamera
              facingMode="user"
              fileName={`checkin_${shift.bookingCode}.jpg`}
              onCapture={handleCaptured}
              onCancel={() => setCameraOpen(false)}
            />
          ) : selfieBase64 ? (
            <div style={{ position: 'relative', borderRadius: 12, overflow: 'hidden', border: '2px solid var(--teal)' }}>
              <img
                src={selfieBase64}
                alt="Ảnh selfie điểm danh tại nhà người bệnh"
                style={{ width: '100%', height: 240, objectFit: 'cover', display: 'block' }}
              />
              {/* Watermark Overlay */}
              <div
                style={{
                  position: 'absolute',
                  bottom: 0,
                  left: 0,
                  right: 0,
                  background: 'rgba(15, 23, 42, 0.8)',
                  color: '#ffffff',
                  padding: '8px 12px',
                  fontSize: 'var(--text-caption)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <div className="tabular-nums">
                  <div style={{ fontWeight: 700 }}>CareNest Verified Presence</div>
                  <div>GPS: {lat !== null && lng !== null ? `${lat.toFixed(4)}, ${lng.toFixed(4)}` : 'Chờ GPS'} · {capturedAt}</div>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: 'var(--text-caption)', background: 'rgba(255,255,255,0.2)', color: '#fff', border: '1px solid rgba(255,255,255,0.35)' }}
                  onClick={() => setCameraOpen(true)}
                >
                  <RefreshCw size={14} aria-hidden="true" /> Chụp lại
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="camera-dropzone"
              aria-describedby={selfieLabelId}
              onClick={() => setCameraOpen(true)}
            >
              <div
                style={{
                  width: 54,
                  height: 54,
                  borderRadius: '50%',
                  backgroundColor: '#ffffff',
                  display: 'grid',
                  placeItems: 'center',
                  color: 'var(--teal)',
                  marginBottom: 8,
                }}
                aria-hidden="true"
              >
                <Camera size={28} />
              </div>
              <strong style={{ color: 'var(--navy)', fontSize: 'var(--text-body-lg)' }}>Bấm để mở Camera selfie</strong>
              <span style={{ fontSize: 'var(--text-caption)', color: 'var(--slate)' }}>Chụp khuôn mặt rõ nét trước cửa/phòng bệnh nhân</span>
            </button>
          )}
        </div>

        {/* Action Button */}
        <div style={{ display: 'flex', gap: 12 }}>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ flex: 1, minHeight: 50 }}
            onClick={onClose}
          >
            Đóng
          </button>
          <button
            type="button"
            className="btn btn-primary"
            style={{ flex: 2, minHeight: 50, fontSize: 'var(--text-body-lg)', fontWeight: 700 }}
            onClick={handleCheckInSubmit}
            disabled={isSubmitting || !isWithinRadius || isMockLocation || !selfieBase64}
          >
            {isSubmitting ? 'Đang xác thực GPS...' : 'Xác nhận Điểm danh (Bắt đầu ca)'}
          </button>
        </div>
    </Modal>
  );
};
