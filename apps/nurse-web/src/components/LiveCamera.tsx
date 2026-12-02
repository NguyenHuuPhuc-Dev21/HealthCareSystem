import React, { useEffect, useRef, useState } from 'react';
import { Camera, ImageUp, RefreshCw, X } from 'lucide-react';

interface LiveCameraProps {
  /** 'user' = camera trước (selfie) · 'environment' = camera sau (chụp giấy tờ, thuốc). */
  facingMode?: 'user' | 'environment';
  /** Ảnh vừa chụp: file JPEG + data URL để xem trước / gửi lên. */
  onCapture: (file: File, dataUrl: string) => void;
  onCancel: () => void;
  fileName?: string;
  /** Lật ngang khung xem trước (giống gương) — chỉ hợp với camera trước. Ảnh lưu vẫn không lật. */
  mirror?: boolean;
  height?: number;
}

/**
 * Mở camera trực tiếp ngay trong trang (getUserMedia) rồi chụp một khung hình.
 * Thay cho <input type="file" capture>: trên máy tính trình duyệt bỏ qua `capture` và mở thư mục ảnh,
 * nên điều dưỡng có thể chọn ảnh cũ thay vì chụp tại chỗ.
 * Không mở được camera (chưa cấp quyền, không có camera, trang không chạy HTTPS/localhost) → báo lỗi, cho thử lại;
 * chỉ khi trình duyệt hoàn toàn không hỗ trợ camera mới cho chọn tệp ảnh.
 */
export const LiveCamera: React.FC<LiveCameraProps> = ({
  facingMode = 'user',
  onCapture,
  onCancel,
  fileName = 'camera.jpg',
  mirror = facingMode === 'user',
  height = 260,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [streamKey, setStreamKey] = useState(0);
  const supported = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

  useEffect(() => {
    if (!supported) {
      setError('Trình duyệt này không mở được camera trực tiếp.');
      return;
    }
    let cancelled = false;
    setReady(false);
    setError(null);
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        setStreamKey((k) => k + 1); // gắn vào <video> sau khi phần tử chắc chắn đã có trên trang
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        const name = (e as { name?: string }).name;
        setError(
          name === 'NotAllowedError'
            ? 'Bạn chưa cho phép dùng camera. Bấm biểu tượng ổ khoá cạnh thanh địa chỉ → Camera → Cho phép, rồi bấm "Thử lại".'
            : name === 'NotFoundError' || name === 'OverconstrainedError'
              ? 'Không tìm thấy camera trên thiết bị này.'
              : name === 'NotReadableError'
                ? 'Camera đang được ứng dụng khác sử dụng. Đóng ứng dụng đó rồi bấm "Thử lại".'
                : 'Không mở được camera. Vui lòng thử lại.',
        );
      });
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [facingMode, supported, attempt]);

  useEffect(() => {
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!streamKey || !video || !stream) return;
    video.srcObject = stream;
    video.onloadedmetadata = () => {
      void video.play().catch(() => undefined);
      setReady(true);
    };
  }, [streamKey]);

  const shoot = () => {
    const video = videoRef.current;
    if (!video || !ready || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        onCapture(new File([blob], fileName, { type: 'image/jpeg', lastModified: Date.now() }), dataUrl);
      },
      'image/jpeg',
      0.9,
    );
  };

  const onPickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => onCapture(file, reader.result as string);
    reader.readAsDataURL(file);
  };

  return (
    <div style={{ borderRadius: 12, overflow: 'hidden', border: '2px solid var(--teal)', background: '#0f172a' }}>
      {error ? (
        <div role="alert" style={{ minHeight: height, display: 'grid', placeItems: 'center', padding: 16, textAlign: 'center', color: '#fff' }}>
          <div>
            <Camera size={30} aria-hidden="true" />
            <p style={{ margin: '8px 0 12px', fontSize: 'var(--text-body)' }}>{error}</p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
              {supported && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAttempt((a) => a + 1)}>
                  <RefreshCw size={14} aria-hidden="true" /> Thử lại
                </button>
              )}
              {!supported && (
                <>
                  <input ref={fileRef} type="file" accept="image/*" capture={facingMode} className="sr-only" onChange={onPickFile} />
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => fileRef.current?.click()}>
                    <ImageUp size={14} aria-hidden="true" /> Chụp / chọn ảnh
                  </button>
                </>
              )}
              <button type="button" className="btn btn-secondary btn-sm" onClick={onCancel}>
                <X size={14} aria-hidden="true" /> Huỷ
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div style={{ position: 'relative' }}>
          <video
            ref={videoRef}
            playsInline
            muted
            aria-label="Khung hình camera trực tiếp"
            style={{ width: '100%', height, objectFit: 'cover', display: 'block', transform: mirror ? 'scaleX(-1)' : undefined }}
          />
          {!ready && (
            <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: '#fff', fontSize: 'var(--text-body)' }}>
              Đang mở camera…
            </div>
          )}
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 10, display: 'flex', gap: 8, justifyContent: 'center', background: 'linear-gradient(transparent, rgba(15,23,42,0.85))' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onCancel} style={{ minHeight: 48 }}>
              <X size={16} aria-hidden="true" /> Huỷ
            </button>
            <button type="button" className="btn btn-primary" onClick={shoot} disabled={!ready} style={{ minHeight: 48, fontWeight: 700 }}>
              <Camera size={18} aria-hidden="true" /> Chụp ảnh
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
