import { apiClient } from '../../lib/api-client';
import type { ApiResponse } from '../../lib/api-client';
import { toNurseSummary } from './nurse-search.types';
import type { NurseCardDto, NurseSearchFilters, NurseSearchResult } from './nurse-search.types';

export const SEARCH_PAGE_SIZE = 12;

/** Ghép ngày + giờ + số giờ ca thành khoảng thời gian ISO; thiếu thông tin thì null. */
export function toTimeWindow(f: NurseSearchFilters): { startAt: string; endAt: string } | null {
  if (!f.date || !f.startTime || !f.durationHours) return null;
  const start = new Date(`${f.date}T${f.startTime}:00`);
  if (Number.isNaN(start.getTime())) return null;
  const end = new Date(start.getTime() + f.durationHours * 3_600_000);
  return { startAt: start.toISOString(), endAt: end.toISOString() };
}

export interface CareLocation {
  lat: number;
  lng: number;
}

/**
 * GET /nurses/search (docs/api/nurse-search.api.md) — chỉ trả điều dưỡng ACTIVE, đủ ký quỹ, đúng Tier
 * cho dịch vụ, còn lịch trống trong khung giờ và trong bán kính quanh địa chỉ chăm sóc.
 * Backend bắt buộc: serviceCode, start, end, lat, lng. Tham số lạ bị từ chối (400).
 */
export async function searchNurses(
  filters: NurseSearchFilters,
  location: CareLocation,
  page = 1,
): Promise<ApiResponse<NurseSearchResult>> {
  const window = toTimeWindow(filters);
  const q = new URLSearchParams();
  q.set('serviceCode', filters.service);
  if (window) {
    q.set('start', window.startAt);
    q.set('end', window.endAt);
  }
  q.set('lat', String(location.lat));
  q.set('lng', String(location.lng));
  if (filters.tier) q.set('tier', filters.tier);
  if (filters.gender) q.set('gender', filters.gender);
  q.set('page', String(page));
  q.set('pageSize', String(SEARCH_PAGE_SIZE));
  const res = await apiClient<{ items: NurseCardDto[]; page: number; pageSize: number; total: number }>(
    `/nurses/search?${q.toString()}`,
  );
  if (!res.success) return res as unknown as ApiResponse<NurseSearchResult>;
  return {
    ...res,
    data: { items: res.data.items.map(toNurseSummary), total: res.data.total, page: res.data.page, pageSize: res.data.pageSize },
  };
}
