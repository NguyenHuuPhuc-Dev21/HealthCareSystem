/**
 * Mock GET /nurses/search (FR-SEARCH-01) — cùng contract backend (docs/api/nurse-search.api.md):
 * bắt buộc serviceCode + start + end + lat/lng; page/pageSize; trả NurseCardDto.
 * Lọc theo dịch vụ (dịch vụ xâm lấn → chỉ Tier 2), Tier, giới tính, khung giờ.
 * Khung giờ: điều dưỡng có `busy` trùng khoảng yêu cầu thì bị loại (giả lập time-off / ca đã nhận).
 */

import type { NurseCardDto, NurseSummary } from '../features/nurse-search/nurse-search.types';
import { SERVICE_CATEGORIES } from '../features/nurse-search/nurse-search.types';
import { fail, ok } from './mock-fetch';
import type { MockHandler } from './mock-fetch';
import { userIdFromHeaders } from './mock-db';

export type MockNurse = Omit<NurseSummary, 'cashAllowed'> & {
  services: string[];
  districts: string[];
  busy: Array<{ from: string; to: string }>;
};

const BASIC = SERVICE_CATEGORIES.filter((s) => s.group === 'NON_INVASIVE').map((s) => s.code);
const ADVANCED = SERVICE_CATEGORIES.map((s) => s.code);

export const NURSES: MockNurse[] = [
  {
    nurseId: 'n-mai', fullName: 'Trần Thị Mai', avatarUrl: null, gender: 'FEMALE', tier: 'TIER_2_SPECIALIST',
    trustScore: 98, ratingAvg: 4.9, ratingCount: 112, completedShifts: 128, yearsExperience: 25, isRetiredStaff: true,
    districts: ['Hải Châu', 'Thanh Khê', 'Sơn Trà'], services: ADVANCED,
    bio: 'Nguyên điều dưỡng trưởng khoa Ngoại, hơn 25 năm kinh nghiệm chăm sóc bệnh nhân hậu phẫu và người cao tuổi.',
    distanceKm: 1.2, busy: [],
  },
  {
    nurseId: 'n-ha', fullName: 'Phạm Thu Hà', avatarUrl: null, gender: 'FEMALE', tier: 'TIER_2_SPECIALIST',
    trustScore: 95, ratingAvg: 4.8, ratingCount: 80, completedShifts: 95, yearsExperience: 9, isRetiredStaff: false,
    districts: ['Hải Châu', 'Cẩm Lệ'], services: ADVANCED,
    bio: 'Cử nhân Điều dưỡng chuyên ngành Phục hồi chức năng, thành thạo thủ thuật y tế tại nhà theo y lệnh.',
    distanceKm: 2.6, busy: [{ from: '2000-01-01T00:00:00Z', to: '2000-01-01T00:00:01Z' }],
  },
  {
    nurseId: 'n-hung', fullName: 'Nguyễn Văn Hùng', avatarUrl: null, gender: 'MALE', tier: 'TIER_1_BASIC',
    trustScore: 90, ratingAvg: 4.7, ratingCount: 31, completedShifts: 42, yearsExperience: 3, isRetiredStaff: false,
    districts: ['Sơn Trà', 'Ngũ Hành Sơn'], services: BASIC,
    bio: 'Tốt nghiệp Trung cấp Điều dưỡng, chu đáo và kiên nhẫn với người bệnh suy giảm vận động.',
    distanceKm: 3.1, busy: [],
  },
  {
    nurseId: 'n-lan', fullName: 'Lê Thị Lan', avatarUrl: null, gender: 'FEMALE', tier: 'TIER_1_BASIC',
    trustScore: 100, ratingAvg: null, ratingCount: 0, completedShifts: 0, yearsExperience: 1, isRetiredStaff: false,
    districts: ['Liên Chiểu', 'Thanh Khê'], services: BASIC,
    bio: 'Vừa tốt nghiệp Cao đẳng Điều dưỡng, nhiệt tình, nhận ca chăm sóc cơ bản.',
    distanceKm: 6.4, busy: [],
  },
  {
    nurseId: 'n-tam', fullName: 'Võ Minh Tâm', avatarUrl: null, gender: 'MALE', tier: 'TIER_2_SPECIALIST',
    trustScore: 82, ratingAvg: 4.5, ratingCount: 24, completedShifts: 40, yearsExperience: 30, isRetiredStaff: true,
    districts: ['Hòa Vang', 'Liên Chiểu', 'Cẩm Lệ'], services: ADVANCED,
    bio: 'Bác sĩ đã nghỉ hưu, nhận chăm sóc hậu phẫu và theo dõi bệnh mạn tính tại nhà.',
    distanceKm: 9.8,
    // Bận cả ngày 2026-12-01 theo giờ địa phương (UTC+7)
    busy: [{ from: '2026-11-30T17:00:00Z', to: '2026-12-01T17:00:00Z' }],
  },
];

const toDto = (n: MockNurse): NurseCardDto => ({
  nurseId: n.nurseId,
  fullName: n.fullName,
  avatarUrl: n.avatarUrl,
  gender: n.gender,
  tier: n.tier,
  isRetiredMedicalStaff: n.isRetiredStaff,
  yearsOfExperience: n.yearsExperience,
  ratingAvg: n.ratingAvg ?? 0,
  reviewCount: n.ratingCount,
  distanceKm: n.distanceKm ?? 0,
  cashAllowed: true,
});

export const nurseSearchHandlers: Record<string, MockHandler> = {
  /** GET /services — danh mục công khai (không cần đăng nhập), cùng hình dạng backend admin-catalog. */
  'GET /api/v1/services': () =>
    ok({
      items: SERVICE_CATEGORIES.map((s) => ({
        code: s.code,
        name: s.label,
        serviceType: s.unit === 'PER_TIME' ? 'TASK_BASED' : 'SHIFT_BASED',
        isInvasive: s.group === 'INVASIVE',
        requiredTier: s.requiredTier,
        basePrice: s.basePrice,
        unit: s.unit,
        shiftHours: s.shiftHours,
      })),
    }),

  'GET /api/v1/nurses/search': (_body, { headers, query }) => {
    if (!userIdFromHeaders(headers)) return fail(401, 'UNAUTHORIZED', 'Phiên đăng nhập đã hết hạn');

    const service = query.get('serviceCode');
    const tier = query.get('tier');
    const gender = query.get('gender');
    const startAt = query.get('start');
    const endAt = query.get('end');
    const lat = query.get('lat');
    const lng = query.get('lng');
    const pageSize = Math.min(Number(query.get('pageSize')) || 20, 50);
    const page = Math.max(Number(query.get('page')) || 1, 1);

    if (!service || !startAt || !endAt || !lat || !lng) {
      return fail(400, 'VALIDATION_ERROR', 'Search query is invalid');
    }
    if (!SERVICE_CATEGORIES.some((s) => s.code === service)) {
      return fail(400, 'SERVICE_NOT_BOOKABLE', 'Dịch vụ không hợp lệ.');
    }
    if (endAt <= startAt) return fail(400, 'INVALID_SLOT', 'Khung giờ không hợp lệ.');

    const result = NURSES.filter((n) => {
      if (!n.services.includes(service)) return false;
      if (tier && n.tier !== tier) return false;
      if (gender && n.gender !== gender) return false;
      if (n.busy.some((b) => b.from < endAt && b.to > startAt)) return false;
      return true;
    }).sort((a, b) => (a.distanceKm ?? 99) - (b.distanceKm ?? 99));

    return ok({
      items: result.slice((page - 1) * pageSize, page * pageSize).map(toDto),
      page,
      pageSize,
      total: result.length,
    });
  },
};
