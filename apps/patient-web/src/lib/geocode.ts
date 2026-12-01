/**
 * Đổi toạ độ GPS → địa chỉ chữ (reverse geocoding) để điền sẵn ô "Địa chỉ nơi chăm sóc".
 *
 * Mặc định dùng Nominatim (OpenStreetMap) — miễn phí, gọi thẳng từ trình duyệt, đủ cho dev/demo
 * (giới hạn ~1 yêu cầu/giây, chỉ gọi khi người dùng bấm "Ghim vị trí"). Bản chạy thật nên đổi sang
 * dịch vụ có hợp đồng (Goong, VietMap, Google…) hoặc một endpoint của backend:
 * đặt VITE_REVERSE_GEOCODE_URL (cùng tham số lat/lon, trả JSON dạng Nominatim jsonv2).
 *
 * Địa chỉ trả về chỉ là GỢI Ý: GPS lệch vài chục mét, số nhà/ngõ/hẻm thường thiếu — người dùng luôn
 * phải kiểm tra lại. Toạ độ ghim (lat/lng) mới là thứ dùng để ghép điều dưỡng và check-in.
 */

const DEFAULT_URL = 'https://nominatim.openstreetmap.org/reverse';

interface NominatimAddress {
  house_number?: string;
  road?: string;
  hamlet?: string;
  neighbourhood?: string;
  quarter?: string;
  suburb?: string;
  village?: string;
  city_district?: string;
  district?: string;
  county?: string;
  town?: string;
  city?: string;
  state?: string;
}

interface NominatimReverse {
  display_name?: string;
  address?: NominatimAddress;
}

/** Ghép địa chỉ kiểu Việt Nam: "Số nhà Đường, Phường/Xã, Quận/Huyện, Tỉnh/Thành phố". */
export function formatVietnameseAddress(r: NominatimReverse): string | null {
  const a = r.address ?? {};
  const street = [a.house_number, a.road].filter(Boolean).join(' ');
  const parts = [
    street,
    a.quarter ?? a.suburb ?? a.village ?? a.neighbourhood ?? a.hamlet,
    a.city_district ?? a.district ?? a.county,
    a.city ?? a.town ?? a.state,
  ]
    .map((p) => (p ?? '').trim())
    .filter((p, i, all) => p.length > 0 && all.indexOf(p) === i);
  if (parts.length >= 2) return parts.join(', ');

  // Ít thông tin → dùng display_name, bỏ mã bưu chính và "Việt Nam".
  const fallback = (r.display_name ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p && !/^\d{5,6}$/.test(p) && !/^vi[eệ]t nam$/i.test(p))
    .join(', ');
  return fallback || null;
}

/** null khi không tìm được địa chỉ (mất mạng, dịch vụ lỗi, vị trí ngoài bản đồ…) — không bao giờ ném lỗi. */
export async function reverseGeocode(lat: number, lng: number, signal?: AbortSignal): Promise<string | null> {
  const base = import.meta.env.VITE_REVERSE_GEOCODE_URL || DEFAULT_URL;
  const url = new URL(base);
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('lat', String(lat));
  url.searchParams.set('lon', String(lng));
  url.searchParams.set('zoom', '18');
  url.searchParams.set('addressdetails', '1');
  url.searchParams.set('accept-language', 'vi');
  try {
    const res = await fetch(url.toString(), { signal, headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const address = formatVietnameseAddress((await res.json()) as NominatimReverse);
    return address ? address.slice(0, 255) : null;
  } catch {
    return null;
  }
}
