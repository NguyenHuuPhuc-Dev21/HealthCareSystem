import Geolocation from 'react-native-geolocation-service';
import { apiClient } from './api-client';
import { ensureLocationPermission } from './hardware-providers';

/** Gửi vị trí lên tối đa mỗi 30 giây khi đang theo dõi liên tục (gia đình / Admin xem trên bản đồ). */
const LIVE_SEND_INTERVAL_MS = 30 * 1000;

export interface NursePosition {
  lat: number;
  lng: number;
  at: number;
}

export type LocationErrorKind = 'denied' | 'unavailable' | 'unsupported' | null;

let lastPosition: NursePosition | null = null;
let lastError: LocationErrorKind = null;
let activeStop: (() => void) | null = null;

const positionListeners = new Set<(p: NursePosition) => void>();
const errorListeners = new Set<(err: LocationErrorKind) => void>();

/** Vị trí gần nhất thiết bị báo (null nếu chưa có hoặc bị từ chối quyền). */
export function getLastPosition(): NursePosition | null {
  return lastPosition;
}

/** Trạng thái lỗi định vị gần nhất (null nếu bình thường). */
export function getLastLocationError(): LocationErrorKind {
  return lastError;
}

/** Nghe vị trí mới. Trả về hàm huỷ. */
export function subscribeLiveLocation(cb: (p: NursePosition) => void): () => void {
  positionListeners.add(cb);
  if (lastPosition) cb(lastPosition);
  return () => {
    positionListeners.delete(cb);
  };
}

/** Nghe thay đổi trạng thái lỗi định vị (từ chối quyền / tắt GPS). Trả về hàm huỷ. */
export function subscribeLocationError(cb: (err: LocationErrorKind) => void): () => void {
  errorListeners.add(cb);
  cb(lastError);
  return () => {
    errorListeners.delete(cb);
  };
}

function publishPosition(p: NursePosition): void {
  lastPosition = p;
  publishError(null);
  for (const cb of positionListeners) cb(p);
}

function publishError(err: LocationErrorKind): void {
  if (lastError === err) return;
  lastError = err;
  for (const cb of errorListeners) cb(err);
}

function sendToServer(lat: number, lng: number) {
  return apiClient('/nurse/location', {
    method: 'PUT',
    body: JSON.stringify({ lat, lng }),
  }).catch(() => ({ success: false as const }));
}

function hasGeolocationApi(): boolean {
  return Boolean(
    Geolocation &&
      typeof Geolocation.getCurrentPosition === 'function' &&
      typeof Geolocation.watchPosition === 'function'
  );
}

function mapGeoError(code?: number): LocationErrorKind {
  // PositionError.PERMISSION_DENIED === 1
  if (code === 1) return 'denied';
  return lastPosition ? null : 'unavailable';
}

/**
 * Lấy GPS ngay và gửi lên server (vd. lúc bấm "Bắt đầu di chuyển" hoặc bấm "Thử lại" trên LocationBanner)
 * — không chờ nhịp 30 giây.
 */
export async function requestLocationNow(): Promise<NursePosition | null> {
  if (!Geolocation || typeof Geolocation.getCurrentPosition !== 'function') {
    publishError('unsupported');
    return null;
  }

  const granted = await ensureLocationPermission();
  if (!granted) {
    publishError('denied');
    return null;
  }

  return new Promise<NursePosition | null>((resolve) => {
    try {
      Geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos?.coords?.latitude;
          const lng = pos?.coords?.longitude;
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
            resolve(null);
            return;
          }
          const next: NursePosition = { lat, lng, at: Date.now() };
          publishPosition(next);
          void sendToServer(lat, lng);
          resolve(next);
        },
        (err) => {
          const mapped = mapGeoError(err?.code);
          if (mapped) publishError(mapped);
          resolve(null);
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 5000,
          forceRequestLocation: true,
          showLocationDialog: true,
        }
      );
    } catch {
      publishError('unavailable');
      resolve(null);
    }
  });
}

/** Dừng theo dõi vị trí liên tục hiện tại (nếu có). */
export function stopLiveLocation(): void {
  if (activeStop) {
    const stop = activeStop;
    activeStop = null;
    stop();
  }
}

/**
 * Theo dõi vị trí liên tục khi điều dưỡng đã đăng nhập: mỗi lần GPS đổi thì cập nhật state trong app ngay,
 * và gửi lên backend (PUT /nurse/location) tối đa mỗi 30 giây.
 * Trả về hàm dừng theo dõi.
 */
export function startLiveLocation(): () => void {
  stopLiveLocation();

  if (!hasGeolocationApi()) {
    publishError('unsupported');
    return () => undefined;
  }

  let cancelled = false;
  let watchId: number | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let lastSentAt = 0;
  let pending: { lat: number; lng: number } | null = null;

  const flush = () => {
    if (!pending) return;
    const { lat, lng } = pending;
    pending = null;
    lastSentAt = Date.now();
    void sendToServer(lat, lng);
  };

  const cleanup = () => {
    cancelled = true;
    if (watchId !== null && typeof Geolocation.clearWatch === 'function') {
      try {
        Geolocation.clearWatch(watchId);
      } catch {
        // ignore native cleanup errors
      }
      watchId = null;
    }
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };

  activeStop = cleanup;

  void ensureLocationPermission().then((granted) => {
    if (cancelled) return;
    if (!granted) {
      publishError('denied');
      return;
    }

    try {
      watchId = Geolocation.watchPosition(
        (pos) => {
          if (cancelled) return;
          const lat = pos?.coords?.latitude;
          const lng = pos?.coords?.longitude;
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
          publishPosition({ lat, lng, at: Date.now() });
          pending = { lat, lng };
          if (Date.now() - lastSentAt >= LIVE_SEND_INTERVAL_MS) flush();
        },
        (err) => {
          if (cancelled) return;
          const mapped = mapGeoError(err?.code);
          if (mapped) publishError(mapped);
        },
        {
          enableHighAccuracy: true,
          distanceFilter: 10,
          interval: 15000,
          fastestInterval: 10000,
          forceRequestLocation: true,
          showLocationDialog: true,
        }
      );

      // Đứng yên thì GPS ít báo — vẫn gửi lại vị trí cuối mỗi 30 giây để gia đình biết vị trí còn mới.
      timer = setInterval(() => {
        if (cancelled) return;
        if (!pending && lastPosition) {
          pending = { lat: lastPosition.lat, lng: lastPosition.lng };
        }
        if (Date.now() - lastSentAt >= LIVE_SEND_INTERVAL_MS) flush();
      }, LIVE_SEND_INTERVAL_MS);
    } catch {
      publishError('unavailable');
    }
  });

  return () => {
    if (activeStop === cleanup) {
      activeStop = null;
    }
    cleanup();
  };
}

/** Chỉ dùng cho unit test để reset trạng thái module. */
export function __resetLocationStateForTest(): void {
  stopLiveLocation();
  lastPosition = null;
  lastError = null;
  positionListeners.clear();
  errorListeners.clear();
}
