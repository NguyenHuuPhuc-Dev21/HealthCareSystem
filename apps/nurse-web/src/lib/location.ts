import { apiClient } from './api-client';

const LOCATION_SYNC_KEY = 'carenest_nurse_location_synced_at';
const LOCATION_SYNC_TTL_MS = 5 * 60 * 1000;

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

      void apiClient('/nurse/location', {
        method: 'PUT',
        body: JSON.stringify({ lat, lng }),
      }).then((res) => {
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
