import { apiClient } from './api-client';

const LOCATION_SYNC_KEY = 'carenest_nurse_location_synced_at';
const LOCATION_SYNC_TTL_MS = 5 * 60 * 1000;
/** Gửi vị trí lên tối đa mỗi 30 giây khi đang theo dõi liên tục (gia đình / Admin xem trên bản đồ). */
const LIVE_SEND_INTERVAL_MS = 30 * 1000;

export interface NursePosition {
  lat: number;
  lng: number;
  at: number;
}

let lastPosition: NursePosition | null = null;
const listeners = new Set<(p: NursePosition) => void>();

/** Vị trí gần nhất trình duyệt báo (null nếu chưa có hoặc bị từ chối quyền). */
export function getLastPosition(): NursePosition | null {
  return lastPosition;
}

/** Nghe vị trí mới (bản đồ trong ứng dụng điều dưỡng). Trả về hàm huỷ. */
export function subscribeLiveLocation(cb: (p: NursePosition) => void): () => void {
  listeners.add(cb);
  if (lastPosition) cb(lastPosition);
  return () => listeners.delete(cb);
}

function publish(p: NursePosition): void {
  lastPosition = p;
  for (const cb of listeners) cb(p);
}

function sendToServer(lat: number, lng: number) {
  return apiClient('/nurse/location', { method: 'PUT', body: JSON.stringify({ lat, lng }) });
}

/**
 * Lấy tọa độ GPS trình duyệt khi điều dưỡng vào hệ thống và đồng bộ lên backend
 * (PUT /nurse/location) để Job Board & Radar tính khoảng cách chính xác.
 */
export function syncBrowserLocationOnce(): void {
  if (typeof window === 'undefined' || !navigator?.geolocation) return;

  try {
    const last = Number(sessionStorage.getItem(LOCATION_SYNC_KEY) ?? '0');
    if (last > 0 && Date.now() - last < LOCATION_SYNC_TTL_MS) {
      return;
    }
  } catch {
    // ignore sessionStorage errors
  }

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const lat = pos.coords.latitude;
    
      const lng = pos.coords.longitude;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      publish({ lat, lng, at: Date.now() });

      void sendToServer(lat, lng).then((res) => {
        if (res.success) {
          try {
            sessionStorage.setItem(LOCATION_SYNC_KEY, String(Date.now()));
          } catch {
            // ignore
          }
        }
      });
    },
    () => {
      // Người dùng từ chối quyền vị trí hoặc thiết bị không có GPS — giữ nguyên tọa độ gần nhất trên server
    },
    { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
  );
}

/** Lấy GPS ngay và gửi lên server (vd. lúc bấm "Bắt đầu di chuyển") — không chờ nhịp 30 giây. */
export function sendLocationNow(): void {
  if (typeof window === 'undefined' || !navigator?.geolocation) return;
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      publish({ lat, lng, at: Date.now() });
      void sendToServer(lat, lng);
    },
    () => undefined,
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 },
  );
}

/**
 * Theo dõi vị trí liên tục khi ứng dụng điều dưỡng đang mở: mỗi lần GPS đổi thì cập nhật bản đồ trong app ngay,
 * và gửi lên backend tối đa mỗi 30 giây. Gia đình chỉ thấy vị trí này khi ca đã xác nhận hoặc đang làm
 * (GET /bookings/:id/nurse-location, BE-1). Trả về hàm dừng theo dõi.
 */
export function startLiveLocation(): () => void {
  if (typeof window === 'undefined' || !navigator?.geolocation) return () => undefined;

  let lastSentAt = 0;
  let pending: { lat: number; lng: number } | null = null;

  const flush = () => {
    if (!pending) return;
    const { lat, lng } = pending;
    pending = null;
    lastSentAt = Date.now();
    void sendToServer(lat, lng);
  };

  const watchId = navigator.geolocation.watchPosition(
    (pos) => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      publish({ lat, lng, at: Date.now() });
      pending = { lat, lng };
      if (Date.now() - lastSentAt >= LIVE_SEND_INTERVAL_MS) flush();
    },
    () => {
      // Từ chối quyền / không có GPS: gia đình sẽ thấy "điều dưỡng chưa chia sẻ vị trí"
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 },
  );

  // Đứng yên thì GPS ít báo — vẫn gửi lại vị trí cuối mỗi 30 giây để gia đình biết vị trí còn mới.
  const timer = window.setInterval(() => {
    if (!pending && lastPosition) pending = { lat: lastPosition.lat, lng: lastPosition.lng };
    if (Date.now() - lastSentAt >= LIVE_SEND_INTERVAL_MS) flush();
  }, LIVE_SEND_INTERVAL_MS);

  return () => {
    navigator.geolocation.clearWatch(watchId);
    window.clearInterval(timer);
  };
}
