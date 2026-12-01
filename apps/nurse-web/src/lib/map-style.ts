/**
 * Bản đồ thật (Leaflet + Esri World Street Map): nền bản đồ miễn phí, không cần API key.
 * Đổi nền khác: đặt VITE_MAP_TILE_URL / VITE_MAP_TILE_ATTRIBUTION trong .env của app.
 * Màu điểm đánh dấu để ở file .ts (không phải .tsx) cho đúng quy ước design token.
 */
export const OSM_TILE_URL =
  (import.meta.env.VITE_MAP_TILE_URL as string | undefined) ??
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';
export const OSM_ATTRIBUTION =
  (import.meta.env.VITE_MAP_TILE_ATTRIBUTION as string | undefined) ??
  'Tiles &copy; <a href="https://www.esri.com">Esri</a> — Esri, HERE, Garmin, USGS, NGA, EPA, USDA, NPS';

/**
 * Chủ quyền: nền bản đồ quốc tế có thể ghi tên / ranh giới biển Đông không đúng quan điểm Việt Nam. Ứng dụng
 *  - giới hạn khung nhìn trong Việt Nam + biển Đông (đủ thấy Hoàng Sa, Trường Sa), không cho kéo sang nước khác;
 *  - khi thu nhỏ, tự đặt nhãn "Quần đảo Hoàng Sa / Trường Sa (Việt Nam)" lên đúng vị trí hai quần đảo;
 *  - luôn hiện nhãn chủ quyền ở góc bản đồ.
 */
export const VIETNAM_MAINLAND_BOUNDS: [[number, number], [number, number]] = [
  [6.0, 100.5],
  [24.0, 117.8],
];
/** Nhãn chủ quyền luôn hiện ở góc bản đồ. */
export const SOVEREIGNTY_LABEL = 'Quần đảo Hoàng Sa và Trường Sa thuộc chủ quyền Việt Nam';
export const SOVEREIGNTY_BADGE_CSS = [
  'display:flex',
  'align-items:center',
  'gap:6px',
  'padding:4px 8px',
  'border-radius:8px',
  'background:rgba(255,255,255,0.92)',
  'box-shadow:0 1px 4px rgba(0,0,0,0.25)',
  'font-size:11px',
  'font-weight:600',
  'color:#B91C1C',
  'line-height:1.3',
  'max-width:260px',
].join(';');
/** Lá cờ nhỏ vẽ bằng CSS (Windows không hiển thị emoji cờ). */
export const SOVEREIGNTY_FLAG_CSS = [
  'display:inline-flex',
  'align-items:center',
  'justify-content:center',
  'flex-shrink:0',
  'width:18px',
  'height:12px',
  'background:#DA251D',
  'color:#FFFF00',
  'font-size:9px',
  'line-height:1',
  'border-radius:1px',
].join(';');

/** Mức thu nhỏ tối đa: thấy cả nước Việt Nam và biển Đông. */
export const MAP_MIN_ZOOM = 5;
/** Nhãn quần đảo hiện khi thu nhỏ tới mức này trở xuống (phóng to vào phố thì ẩn). */
export const ISLAND_LABEL_MAX_ZOOM = 9;
export const VIETNAM_ISLANDS: { name: string; lat: number; lng: number }[] = [
  { name: 'Quần đảo Hoàng Sa (Việt Nam)', lat: 16.5, lng: 112.0 },
  { name: 'Quần đảo Trường Sa (Việt Nam)', lat: 10.0, lng: 114.3 },
];
export const ISLAND_LABEL_CSS = [
  'white-space:nowrap',
  'padding:2px 6px',
  'border-radius:6px',
  'background:rgba(255,255,255,0.9)',
  'border:1px solid #DA251D',
  'color:#B91C1C',
  'font-size:11px',
  'font-weight:700',
  'transform:translate(-50%,-50%)',
  'display:inline-block',
].join(';');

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
