import { apiClient } from '../../lib/api-client';
import { USE_MOCK_SHIFTS } from '../../lib/mock-flags';

/*
 * "Bắt đầu di chuyển" (nurse-location, docs/api/nurse-location.api.md):
 *   GET  /bookings/:id/nurse-location → travelStartedAt (điều dưỡng đã bấm chưa)
 *   POST /bookings/:id/start-travel   → ghi giờ xuất phát; người nhà nhận thông báo và thấy lộ trình trên bản đồ.
 * Chỉ bấm được khi ca đã xác nhận (CONFIRMED) và chưa điểm danh.
 */

export interface TravelState {
  travelStartedAt: string | null;
  onTheWay: boolean;
}

type Result<T> = { success: true; data: T } | { success: false; message: string };

let mockStartedAt: string | null = null;

export async function getTravelState(bookingId: string): Promise<Result<TravelState>> {
  if (USE_MOCK_SHIFTS) return { success: true, data: { travelStartedAt: mockStartedAt, onTheWay: mockStartedAt !== null } };
  const res = await apiClient<TravelState>(`/bookings/${bookingId}/nurse-location`);
  return res.success
    ? { success: true, data: { travelStartedAt: res.data.travelStartedAt, onTheWay: res.data.onTheWay } }
    : { success: false, message: res.error?.message || 'Không tải được trạng thái di chuyển.' };
}

export async function startTravel(bookingId: string): Promise<Result<TravelState>> {
  if (USE_MOCK_SHIFTS) {
    mockStartedAt = mockStartedAt ?? new Date().toISOString();
    return { success: true, data: { travelStartedAt: mockStartedAt, onTheWay: true } };
  }
  const res = await apiClient<TravelState>(`/bookings/${bookingId}/start-travel`, { method: 'POST' });
  return res.success
    ? { success: true, data: { travelStartedAt: res.data.travelStartedAt, onTheWay: res.data.onTheWay } }
    : { success: false, message: res.error?.message || 'Chưa bắt đầu di chuyển được, thử lại sau.' };
}
