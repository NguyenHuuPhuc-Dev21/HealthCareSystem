/**
 * Bản đồ thật (Leaflet + OpenStreetMap): nền bản đồ miễn phí, không cần API key.
 * Màu điểm đánh dấu để ở file .ts (không phải .tsx) cho đúng quy ước design token.
 */
export const OSM_TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
export const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

/** Tâm mặc định khi chưa có điểm nào: trung tâm TP. Đà Nẵng. */
export const DEFAULT_CENTER: [number, number] = [16.0544, 108.2022];

export const MAP_COLORS = {
  /** Điều dưỡng — vị trí đang cập nhật. */
  nurse: '#0F766E',
  /** Điều dưỡng — vị trí cũ (quá hạn cập nhật). */
  stale: '#94A3B8',
  /** Nơi chăm sóc / nhà bệnh nhân. */
  care: '#DC2626',
  /** Đường đi từ điều dưỡng tới nơi chăm sóc (OSRM). */
  route: '#2563EB',
} as const;
