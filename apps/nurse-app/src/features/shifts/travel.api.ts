import { apiClient } from '../../lib/api-client';
import { env } from '../../lib/env';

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

const mockStartedByBooking = new Map<string, string>();

export function __resetMockTravelStateForTest(): void {
  mockStartedByBooking.clear();
}

export async function getTravelState(bookingId: string): Promise<Result<TravelState>> {
  if (env.useMockShifts) {
    const startedAt = mockStartedByBooking.get(bookingId) ?? null;
    return {
      success: true,
      data: { travelStartedAt: startedAt, onTheWay: startedAt !== null },
    };
  }
  const res = await apiClient<TravelState>(`/bookings/${bookingId}/nurse-location`);
  return res.success && res.data
    ? {
        success: true,
        data: {
          travelStartedAt: res.data.travelStartedAt ?? null,
          onTheWay: Boolean(res.data.onTheWay),
        },
      }
    : {
        success: false,
        message: res.error?.message || 'Không tải được trạng thái di chuyển.',
      };
}

export async function startTravel(bookingId: string): Promise<Result<TravelState>> {
  if (env.useMockShifts) {
    const existing = mockStartedByBooking.get(bookingId);
    const startedAt = existing ?? new Date().toISOString();
    mockStartedByBooking.set(bookingId, startedAt);
    return {
      success: true,
      data: { travelStartedAt: startedAt, onTheWay: true },
    };
  }
  const res = await apiClient<TravelState>(`/bookings/${bookingId}/start-travel`, {
    method: 'POST',
  });
  return res.success && res.data
    ? {
        success: true,
        data: {
          travelStartedAt: res.data.travelStartedAt ?? null,
          onTheWay: Boolean(res.data.onTheWay),
        },
      }
    : {
        success: false,
        message: res.error?.message || 'Chưa bắt đầu di chuyển được, thử lại sau.',
      };
}
