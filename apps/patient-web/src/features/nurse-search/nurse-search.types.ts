/**
 * Tìm kiếm điều dưỡng (FR-SEARCH-01 · BR-13 §2 · BR-21 · BR-01 §2.3).
 * Contract backend: docs/api/nurse-search.api.md (BE-3) — GET /nurses/search bắt buộc
 * serviceCode + start + end + lat/lng (vị trí chăm sóc), phân trang page/pageSize.
 */

export type NurseTier = 'TIER_1_BASIC' | 'TIER_2_SPECIALIST';
export type NurseGender = 'MALE' | 'FEMALE';

/** Nhóm dịch vụ (BR-15 §2.1). Nhóm 3 (cấm) không bao giờ xuất hiện ở bộ lọc. */
export type ServiceGroup = 'NON_INVASIVE' | 'INVASIVE';

export type ServiceUnit = 'PER_TIME' | 'PER_HOUR' | 'PER_SHIFT';

/** Một dịch vụ đặt được — lấy từ GET /services (backend admin-catalog, bảng service_categories). */
export interface ServiceCategory {
  /** Mã dịch vụ đúng như backend nhận ở POST /bookings và GET /nurses/search (vd. SRV_SHIFT_4H). */
  code: string;
  label: string;
  group: ServiceGroup;
  /** PER_TIME: tính theo lượt (≤ 4 giờ) · PER_HOUR: theo giờ, ca 4/8/12/24 giờ · PER_SHIFT: giá trọn ca */
  unit: ServiceUnit;
  requiredTier: NurseTier;
  /** Giá gốc (VND) — tham khảo; giá thật luôn do backend tính ở bước báo giá. */
  basePrice: number;
  /** Gói ca có độ dài cố định (vd. "Ca 4 giờ" = 4); null = chọn 4/8/12/24 giờ hoặc dịch vụ theo lượt. */
  shiftHours: number | null;
}

/**
 * Danh mục dự phòng = đúng dữ liệu seed `db/seeds/001_reference_and_demo.sql`.
 * Dùng cho mock (VITE_USE_MOCK=true) và khi chưa tải được GET /services. Nguồn chính là API
 * (features/service-catalog), để Admin thêm / ẩn / đổi giá dịch vụ là patient-web thấy ngay.
 */
export const SERVICE_CATEGORIES: ServiceCategory[] = [
  { code: 'SRV_WOUND_CARE', label: 'Thay băng & Chăm sóc vết thương cơ bản', group: 'NON_INVASIVE', unit: 'PER_TIME', requiredTier: 'TIER_1_BASIC', basePrice: 200_000, shiftHours: null },
  { code: 'SRV_ELDER_BATHING', label: 'Tắm gội & Vệ sinh toàn thân người cao tuổi', group: 'NON_INVASIVE', unit: 'PER_TIME', requiredTier: 'TIER_1_BASIC', basePrice: 250_000, shiftHours: null },
  { code: 'SRV_SHIFT_4H', label: 'Ca chăm sóc phục hồi 4 giờ ban ngày', group: 'NON_INVASIVE', unit: 'PER_SHIFT', requiredTier: 'TIER_1_BASIC', basePrice: 400_000, shiftHours: 4 },
  { code: 'SRV_SHIFT_8H', label: 'Ca chăm sóc toàn diện 8 giờ', group: 'NON_INVASIVE', unit: 'PER_SHIFT', requiredTier: 'TIER_1_BASIC', basePrice: 750_000, shiftHours: 8 },
  { code: 'SRV_IV_INJECTION', label: 'Tiêm dưới da / Tiêm bắp theo đơn (insulin, thuốc duy trì)', group: 'INVASIVE', unit: 'PER_TIME', requiredTier: 'TIER_2_SPECIALIST', basePrice: 180_000, shiftHours: null },
  { code: 'SRV_CATHETER_INSERT', label: 'Chăm sóc sonde đã đặt sẵn (vệ sinh/thay sonde tiểu, cho ăn qua sonde dạ dày)', group: 'INVASIVE', unit: 'PER_TIME', requiredTier: 'TIER_2_SPECIALIST', basePrice: 300_000, shiftHours: null },
  { code: 'SRV_IV_INFUSION', label: 'Truyền dịch duy trì tại nhà theo y lệnh (muối / Ringer / Glucose)', group: 'INVASIVE', unit: 'PER_TIME', requiredTier: 'TIER_2_SPECIALIST', basePrice: 350_000, shiftHours: null },
];

/** Quận/huyện — TODO: lấy từ API khi có danh mục địa bàn phục vụ. */
export const DISTRICTS = ['Hải Châu', 'Thanh Khê', 'Sơn Trà', 'Ngũ Hành Sơn', 'Liên Chiểu', 'Cẩm Lệ', 'Hòa Vang']; // chỉ mock dùng

/** Ca làm việc chuẩn (BR-03 §2.1). */
export const SHIFT_HOURS = [4, 8, 12, 24] as const;

/** Độ dài được phép của một dịch vụ: theo lượt → 1 giờ · gói ca cố định → đúng độ dài gói · còn lại → 4/8/12/24. */
export function allowedDurations(s: ServiceCategory | undefined): number[] {
  if (!s) return [...SHIFT_HOURS];
  if (s.unit === 'PER_TIME') return [1];
  if (s.shiftHours) return [s.shiftHours];
  return [...SHIFT_HOURS];
}

/** Giữ độ dài đang chọn nếu dịch vụ cho phép; chỉ có một lựa chọn thì chọn luôn; không thì để trống (0). */
export function fitDuration(s: ServiceCategory | undefined, current: number): number {
  const allowed = allowedDurations(s);
  if (allowed.length === 1) return allowed[0]!;
  return allowed.includes(current) ? current : 0;
}

/** Mô tả cách tính tiền ngắn gọn cho thẻ chọn dịch vụ. */
export function serviceUnitHint(s: ServiceCategory): string {
  if (s.unit === 'PER_TIME') return 'Tính theo lượt · khoảng 1 giờ';
  if (s.shiftHours) return `Trọn gói ca ${s.shiftHours} giờ`;
  if (s.unit === 'PER_SHIFT') return 'Trọn gói ca · 4/8/12/24 giờ';
  return 'Tính theo giờ · ca 4/8/12/24 giờ';
}

export interface NurseSearchFilters {
  /** Mã dịch vụ — chọn dịch vụ xâm lấn thì chỉ còn Tier 2 phù hợp (BR-15). Bắt buộc khi tìm. */
  service: string;
  /** Hồ sơ người được chăm sóc — lấy toạ độ địa chỉ chăm sóc (lat/lng) để tìm theo bán kính. Bắt buộc. */
  profileId: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:mm */
  startTime: string;
  durationHours: number | null;
  tier: NurseTier | '';
  gender: NurseGender | '';
}

export const EMPTY_FILTERS: NurseSearchFilters = {
  service: '',
  profileId: '',
  date: '',
  startTime: '',
  durationHours: null,
  tier: '',
  gender: '',
};

/** Thẻ điều dưỡng như backend trả (GET /nurses/search · NurseCardDto). */
export interface NurseCardDto {
  nurseId: string;
  fullName: string;
  avatarUrl: string | null;
  gender: NurseGender | 'OTHER' | null;
  tier: NurseTier;
  isRetiredMedicalStaff: boolean;
  yearsOfExperience: number;
  ratingAvg: number;
  reviewCount: number;
  distanceKm: number;
  cashAllowed: boolean;
}

/** Một dòng kết quả hiển thị — thông tin công khai, KHÔNG gồm số điện thoại/CCCD/GPHN/vị trí chính xác. */
export interface NurseSummary {
  nurseId: string;
  fullName: string;
  avatarUrl: string | null;
  gender: NurseGender | 'OTHER' | null;
  /** Tier có hiệu lực vào ngày của ca (Tier 2 chỉ khi GPHN còn hạn hôm đó). */
  tier: NurseTier;
  ratingAvg: number | null;
  ratingCount: number;
  yearsExperience: number;
  /** Huy hiệu "Chuyên gia hưu trí giàu kinh nghiệm" (BR-21) — không liên quan đến Tier. */
  isRetiredStaff: boolean;
  /** Khoảng cách tới địa chỉ chăm sóc (km). */
  distanceKm: number | null;
  /** false = điều dưỡng đang trong thời gian ân hạn ký quỹ → chỉ nhận ca chuyển khoản (ADR-0004). */
  cashAllowed: boolean;
  /* Các trường dưới đây backend không trả (chỉ mock có) — thẻ tự ẩn khi thiếu. */
  trustScore?: number;
  completedShifts?: number;
  districts?: string[];
  bio?: string;
}

export function toNurseSummary(d: NurseCardDto): NurseSummary {
  return {
    nurseId: d.nurseId,
    fullName: d.fullName,
    avatarUrl: d.avatarUrl,
    gender: d.gender,
    tier: d.tier,
    ratingAvg: d.reviewCount > 0 ? Number(d.ratingAvg) : null,
    ratingCount: d.reviewCount,
    yearsExperience: d.yearsOfExperience,
    isRetiredStaff: d.isRetiredMedicalStaff,
    distanceKm: d.distanceKm ?? null,
    cashAllowed: d.cashAllowed,
  };
}

export interface NurseSearchResult {
  items: NurseSummary[];
  total: number;
  page: number;
  pageSize: number;
}
