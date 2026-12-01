import { useCallback, useEffect, useState } from 'react';
import { MapPin, Navigation } from 'lucide-react';
import { haversineDistanceMeters } from '@healthcare-system/shared';
import { LiveMap } from '../../../components/LiveMap';
import { usePolling } from '../../../lib/usePolling';
import { formatRoute, useRoute } from '../../../lib/route';
import { getNurseLocation } from '../booking-tracking.api';
import type { NurseLocation } from '../booking-tracking.types';

/** Hỏi lại vị trí mỗi 30 giây — nhịp ứng dụng điều dưỡng gửi vị trí lên. */
const POLL_MS = 30_000;

const clock = (iso: string) =>
  new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

/**
 * Vị trí điều dưỡng trên bản đồ thật (GET /bookings/:id/nurse-location). Chỉ hiện khi ca đã xác nhận hoặc đang
 * thực hiện — ngoài khoảng đó backend không trả vị trí (bảo vệ quyền riêng tư của điều dưỡng).
 */
export function LiveLocationCard({ bookingId, live }: { bookingId: string; live: boolean }) {
  const [data, setData] = useState<NurseLocation | null>(null);
  const [failed, setFailed] = useState(false);

  const refresh = useCallback(async () => {
    const res = await getNurseLocation(bookingId);
    if (res.success) {
      setData(res.data);
      setFailed(false);
    } else {
      setFailed(true);
    }
  }, [bookingId]);

  usePolling(refresh, POLL_MS, live);

  const nurse = data?.nurse ?? null;
  const care = data?.care ?? null;
  const onTheWay = data?.onTheWay ?? false;
  // Lộ trình (OSRM) — chỉ khi điều dưỡng đã bấm "Bắt đầu di chuyển" và vị trí còn mới.
  const route = useRoute(live && onTheWay && nurse && !nurse.stale ? nurse : null, care);
  const loaded = data !== null;
  // Mở từ link "…#map" (vd. banner SOS) → cuộn tới bản đồ khi đã có dữ liệu.
  useEffect(() => {
    if (live && loaded && window.location.hash === '#map') {
      document.getElementById('map')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [live, loaded]);
  if (!live) return null;
  const km = nurse && care ? haversineDistanceMeters(nurse.lat, nurse.lng, care.lat, care.lng) / 1000 : null;

  let status: string;
  if (failed && !data) status = 'Chưa tải được vị trí. Đang thử lại…';
  else if (!data) status = 'Đang tải vị trí…';
  else if (data.executionStatus === 'CONFIRMED' && !onTheWay)
    status = 'Điều dưỡng chưa bắt đầu di chuyển. Vị trí và lộ trình sẽ hiện ngay khi điều dưỡng bấm "Bắt đầu di chuyển".';
  else if (!nurse) status = 'Điều dưỡng chưa chia sẻ vị trí. Vị trí sẽ hiện khi ứng dụng điều dưỡng đang mở.';
  else if (nurse.stale) status = `Vị trí cập nhật lần cuối lúc ${clock(nurse.updatedAt)} — có thể điều dưỡng đã tắt ứng dụng.`;
  else if (onTheWay && route)
    status = `Điều dưỡng đang trên đường tới (xuất phát lúc ${clock(data.travelStartedAt!)}) · còn ${formatRoute(route)} · cập nhật lúc ${clock(nurse.updatedAt)}`;
  else if (onTheWay) status = `Điều dưỡng đang trên đường tới (xuất phát lúc ${clock(data.travelStartedAt!)}) · cập nhật lúc ${clock(nurse.updatedAt)}`;
  else if (data.executionStatus === 'IN_PROGRESS') status = `Điều dưỡng đang ở ca · vị trí cập nhật lúc ${clock(nurse.updatedAt)}`;
  else status = `Cập nhật lúc ${clock(nurse.updatedAt)}${km !== null ? ` · cách nơi chăm sóc khoảng ${km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`} (đường chim bay)` : ''}`;

  return (
    <section id="map" className="card step-card bt-card" aria-labelledby="bt-loc-title">
      <h3 id="bt-loc-title" className="step-card__title">
        <Navigation size={18} aria-hidden="true" /> Vị trí điều dưỡng
      </h3>
      <p className="bt-sub" role="status">{status}</p>
      <LiveMap
        nurse={nurse ? { lat: nurse.lat, lng: nurse.lng, stale: nurse.stale, label: 'Điều dưỡng' } : null}
        care={care ? { lat: care.lat, lng: care.lng, label: 'Nơi chăm sóc' } : null}
        route={route?.coords ?? null}
        ariaLabel="Bản đồ vị trí điều dưỡng và nơi chăm sóc"
      />
      {care?.addressText && (
        <p className="bt-sub">
          <MapPin size={14} aria-hidden="true" /> {care.addressText}
        </p>
      )}
    </section>
  );
}
