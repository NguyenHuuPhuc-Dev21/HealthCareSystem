import { useEffect, useRef } from 'react';
import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  DEFAULT_CENTER,
  MAP_COLORS,
  MAP_MIN_ZOOM,
  OSM_ATTRIBUTION,
  OSM_TILE_URL,
  SOVEREIGNTY_BADGE_CSS,
  SOVEREIGNTY_FLAG_CSS,
  SOVEREIGNTY_LABEL,
  ISLAND_LABEL_CSS,
  ISLAND_LABEL_MAX_ZOOM,
  VIETNAM_ISLANDS,
  VIETNAM_MAINLAND_BOUNDS,
} from '../lib/map-style';

/** Nhãn chủ quyền Việt Nam cố định ở góc dưới trái bản đồ. */
const SovereigntyControl = L.Control.extend({
  onAdd() {
    const el = L.DomUtil.create('div');
    el.style.cssText = SOVEREIGNTY_BADGE_CSS;
    el.setAttribute('role', 'note');
    const flag = L.DomUtil.create('span', '', el);
    flag.style.cssText = SOVEREIGNTY_FLAG_CSS;
    flag.setAttribute('aria-hidden', 'true');
    flag.textContent = '★';
    const text = L.DomUtil.create('span', '', el);
    text.textContent = SOVEREIGNTY_LABEL;
    L.DomEvent.disableClickPropagation(el);
    return el;
  },
});

export interface MapPoint {
  lat: number;
  lng: number;
  label?: string;
}

interface LiveMapProps {
  /** Vị trí điều dưỡng; `stale` = lâu chưa cập nhật (vẽ màu xám). */
  nurse?: (MapPoint & { stale?: boolean }) | null;
  /** Nơi chăm sóc (nhà bệnh nhân / bệnh viện). */
  care?: MapPoint | null;
  /** Đường đi [lat, lng] từ điều dưỡng tới nơi chăm sóc (OSRM); không có thì chỉ vẽ hai điểm. */
  route?: [number, number][] | null;
  height?: number;
  ariaLabel?: string;
}

/**
 * Bản đồ trực tiếp dùng Leaflet + OpenStreetMap. Lần đầu tự căn để thấy cả hai điểm; sau đó chỉ dời điểm
 * điều dưỡng (không giật khung nhìn khi người dùng đang tự kéo / phóng to).
 */
export function LiveMap({ nurse, care, route, height = 260, ariaLabel = 'Bản đồ vị trí' }: LiveMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const fitted = useRef(false);

  useEffect(() => {
    if (!container.current || map.current) return;
    // Phóng to / thu nhỏ: nút +/− ở góc phải (góc trái có nhãn khoảng cách đè lên), con lăn chuột,
    // nhấp đúp hoặc hai ngón tay trên điện thoại.
    // Khung nhìn giới hạn trong Việt Nam + biển Đông (xem map-style.ts — chủ quyền biển đảo).
    const m = L.map(container.current, {
      zoomControl: false,
      scrollWheelZoom: true,
      minZoom: MAP_MIN_ZOOM,
      maxBounds: L.latLngBounds(VIETNAM_MAINLAND_BOUNDS),
      maxBoundsViscosity: 1,
    }).setView(DEFAULT_CENTER, 13);
    L.control.zoom({ position: 'topright', zoomInTitle: 'Phóng to', zoomOutTitle: 'Thu nhỏ' }).addTo(m);
    new SovereigntyControl({ position: 'bottomleft' }).addTo(m);
    // Nhãn Hoàng Sa / Trường Sa (Việt Nam) — chỉ hiện khi thu nhỏ ra tới biển Đông.
    const islands = L.layerGroup(
      VIETNAM_ISLANDS.map((i) =>
        L.marker([i.lat, i.lng], {
          interactive: false,
          keyboard: false,
          icon: L.divIcon({ className: '', iconSize: undefined, html: `<span style="${ISLAND_LABEL_CSS}">${i.name}</span>` }),
        }),
      ),
    );
    const syncIslands = () => {
      if (m.getZoom() <= ISLAND_LABEL_MAX_ZOOM) islands.addTo(m);
      else islands.remove();
    };
    m.on('zoomend', syncIslands);
    L.tileLayer(OSM_TILE_URL, { attribution: OSM_ATTRIBUTION, maxZoom: 19, minZoom: MAP_MIN_ZOOM }).addTo(m);
    syncIslands();
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    // Khung chứa có thể vừa đổi kích thước (thẻ mở ra) — vẽ lại lưới bản đồ cho khớp.
    const t = window.setTimeout(() => m.invalidateSize(), 200);
    return () => {
      window.clearTimeout(t);
      m.remove();
      map.current = null;
      layer.current = null;
      fitted.current = false;
    };
  }, []);

  useEffect(() => {
    const m = map.current;
    const g = layer.current;
    if (!m || !g) return;
    g.clearLayers();
    const points: L.LatLngTuple[] = [];

    if (route && route.length > 1) {
      L.polyline(route, { color: MAP_COLORS.route, weight: 5, opacity: 0.75 }).addTo(g);
      points.push(...route);
    }
    if (care) {
      L.circleMarker([care.lat, care.lng], { radius: 9, color: MAP_COLORS.care, fillColor: MAP_COLORS.care, fillOpacity: 0.85, weight: 2 })
        .bindTooltip(care.label ?? 'Nơi chăm sóc', { permanent: true, direction: 'top', offset: [0, -8] })
        .addTo(g);
      points.push([care.lat, care.lng]);
    }
    if (nurse) {
      const color = nurse.stale ? MAP_COLORS.stale : MAP_COLORS.nurse;
      L.circleMarker([nurse.lat, nurse.lng], { radius: 10, color, fillColor: color, fillOpacity: 0.9, weight: 3 })
        .bindTooltip(nurse.label ?? 'Điều dưỡng', { permanent: true, direction: 'top', offset: [0, -8] })
        .addTo(g);
      points.push([nurse.lat, nurse.lng]);
    }
    if (points.length === 0) return;

    if (!fitted.current) {
      if (points.length === 1) m.setView(points[0]!, 15);
      else m.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 16 });
      fitted.current = true;
    } else if (nurse && !m.getBounds().contains([nurse.lat, nurse.lng])) {
      m.panTo([nurse.lat, nurse.lng]);
    }
  }, [nurse?.lat, nurse?.lng, nurse?.stale, nurse?.label, care?.lat, care?.lng, care?.label, route]);

  return (
    <div
      ref={container}
      role="region"
      aria-label={ariaLabel}
      style={{ height, width: '100%', borderRadius: 12, overflow: 'hidden', position: 'relative', zIndex: 0 }}
    />
  );
}
