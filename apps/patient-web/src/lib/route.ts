import { useEffect, useRef, useState } from 'react';
import { haversineDistanceMeters } from '@healthcare-system/shared';

/**
 * Đường đi thật trên bản đồ (OSRM — Open Source Routing Machine, dữ liệu OpenStreetMap, miễn phí, không cần key).
 * Mặc định dùng máy chủ demo công khai; triển khai thật nên tự dựng OSRM và đặt VITE_OSRM_URL.
 * Lưu ý: máy chủ demo chỉ có hồ sơ "driving" (ô tô) → thời gian là ước lượng.
 */
const OSRM_URL = ((import.meta.env.VITE_OSRM_URL as string | undefined) ?? 'https://router.project-osrm.org').replace(/\/+$/, '');

/** Chỉ tính lại đường khi điều dưỡng đã đi xa hơn ngưỡng này so với lần tính trước. */
const REROUTE_METERS = 80;
/** Khoảng cách tối thiểu giữa hai lần gọi OSRM (tôn trọng giới hạn của máy chủ demo). */
const MIN_INTERVAL_MS = 30_000;

export interface LatLng {
  lat: number;
  lng: number;
}

export interface RouteResult {
  /** Toạ độ đường đi [lat, lng] — vẽ thẳng bằng Leaflet polyline. */
  coords: [number, number][];
  distanceM: number;
  durationS: number;
}

interface OsrmResponse {
  code: string;
  routes?: { distance: number; duration: number; geometry: { coordinates: [number, number][] } }[];
}

export async function fetchRoute(from: LatLng, to: LatLng): Promise<RouteResult | null> {
  const url = `${OSRM_URL}/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const body = (await res.json()) as OsrmResponse;
    const r = body.code === 'Ok' ? body.routes?.[0] : undefined;
    if (!r) return null;
    return {
      coords: r.geometry.coordinates.map(([lng, lat]) => [lat, lng] as [number, number]),
      distanceM: r.distance,
      durationS: r.duration,
    };
  } catch {
    return null; // mất mạng / OSRM lỗi → giao diện quay về khoảng cách đường chim bay
  }
}

/**
 * Đường đi từ `from` (điều dưỡng) tới `to` (nơi chăm sóc). Không gọi lại OSRM khi điểm đầu chỉ xê dịch ít
 * hoặc vừa gọi chưa đủ 30 giây. Trả null khi thiếu điểm hoặc OSRM không trả được đường.
 */
export function useRoute(from: LatLng | null | undefined, to: LatLng | null | undefined): RouteResult | null {
  const [route, setRoute] = useState<RouteResult | null>(null);
  const last = useRef<{ from: LatLng; to: LatLng; at: number } | null>(null);
  const seq = useRef(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const fLat = from?.lat;
  const fLng = from?.lng;
  const tLat = to?.lat;
  const tLng = to?.lng;

  useEffect(() => {
    if (fLat === undefined || fLng === undefined || tLat === undefined || tLng === undefined) {
      last.current = null;
      seq.current += 1;
      setRoute(null);
      return;
    }
    const prev = last.current;
    const sameTo = prev !== null && prev.to.lat === tLat && prev.to.lng === tLng;
    if (sameTo && prev) {
      const moved = haversineDistanceMeters(prev.from.lat, prev.from.lng, fLat, fLng);
      if (moved < REROUTE_METERS || Date.now() - prev.at < MIN_INTERVAL_MS) return;
    }
    const f = { lat: fLat, lng: fLng };
    const t = { lat: tLat, lng: tLng };
    last.current = { from: f, to: t, at: Date.now() };
    const mine = ++seq.current;
    void fetchRoute(f, t).then((r) => {
      if (!mounted.current || mine !== seq.current) return;
      if (!r) last.current = null; // lần sau thử lại
      setRoute(r);
    });
  }, [fLat, fLng, tLat, tLng]);

  return route;
}

/** "3,2 km · khoảng 12 phút" */
export function formatRoute(r: RouteResult): string {
  const dist = r.distanceM < 1000 ? `${Math.round(r.distanceM)} m` : `${(r.distanceM / 1000).toFixed(1).replace('.', ',')} km`;
  const min = Math.max(1, Math.round(r.durationS / 60));
  const time = min < 60 ? `${min} phút` : `${Math.floor(min / 60)} giờ ${min % 60} phút`;
  return `${dist} · khoảng ${time}`;
}
