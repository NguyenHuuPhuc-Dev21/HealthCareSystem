export function formatVND(amount: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateTime(isoString: string): string {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(isoString));
}

const CLOCK_ONLY = /^\d{1,2}:\d{2}$/;
const VN_TZ = 'Asia/Ho_Chi_Minh';

/**
 * Giờ ca trực dạng "HH:mm" theo giờ Việt Nam.
 * API trả ISO ("2026-11-29T12:38:00.000Z"); dữ liệu mock trả sẵn "08:00" — giữ nguyên.
 */
export function formatClock(value?: string | null): string {
  if (!value) return '';
  if (CLOCK_ONLY.test(value)) return value;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat('vi-VN', { timeZone: VN_TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
}

/** "29/11" — ngày của ca theo giờ Việt Nam; rỗng khi dữ liệu chỉ có giờ (mock). */
export function formatShortDate(value?: string | null): string {
  if (!value || CLOCK_ONLY.test(value)) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const [, m, day] = vnDayKey(d).split('-'); // vi-VN Intl cho "29-11"; quy ước hiển thị là "29/11"
  return `${day}/${m}`;
}

function vnDayKey(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: VN_TZ }).format(d); // YYYY-MM-DD
}

/** Ca có rơi vào hôm nay (giờ VN) không. Dữ liệu mock chỉ có "HH:mm" luôn được coi là hôm nay. */
export function isTodayVn(value?: string | null, now: Date = new Date()): boolean {
  if (!value) return false;
  if (CLOCK_ONLY.test(value)) return true;
  const d = new Date(value);
  return !Number.isNaN(d.getTime()) && vnDayKey(d) === vnDayKey(now);
}

/** "2026-12-03" → "03/12/2026" (ngày ca từ API job-board); giá trị khác giữ nguyên. */
export function formatIsoDate(value?: string | null): string {
  const m = value?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : value ?? '';
}

export function maskPhone(phone?: string | null): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length >= 10) {
    return `${digits.slice(0, 4)} ••• ${digits.slice(-3)}`;
  }
  return phone;
}


