import { apiClient } from '../../lib/api-client';
import { env } from '../../lib/env';

/*
 * Điều dưỡng trả lại ca đã nhận (cancellation-policy, docs/api/cancellation-policy.api.md):
 *   GET  /bookings/:id/nurse-cancel-preview → mức phạt & điểm uy tín sẽ bị trừ (server tính theo giờ hiện tại)
 *   POST /bookings/:id/nurse-cancel { reason } → hủy thật: trừ ký quỹ (nếu sát giờ), trừ TrustScore,
 *        đơn quay lại tìm điều dưỡng thay thế (khoản phạt thành thưởng nóng cho người nhận thay).
 * Chỉ hủy được khi ca đang CONFIRMED và chưa tới giờ bắt đầu; ca đã bắt đầu thì kết thúc sớm ở màn hình ca trực.
 */

export interface NurseCancelPreview {
  bookingId: string;
  bookingCode: string;
  scenario: string;
  hoursBeforeStart: number;
  freeHours: number;
  fine: number;
  finePercent: number;
  trustScoreDelta: number;
}

export interface NurseCancelResult extends NurseCancelPreview {
  cancellationId: string;
  trustScore: number;
  suspended: boolean;
  penaltyTransactionId: string | null;
}

type Result<T> = { success: true; data: T } | { success: false; message: string };

function mockPreview(bookingId: string): NurseCancelPreview {
  return {
    bookingId,
    bookingCode: 'MOCK',
    scenario: 'EARLY',
    hoursBeforeStart: 24,
    freeHours: 12,
    fine: 0,
    finePercent: 0,
    trustScoreDelta: -5,
  };
}

export async function getNurseCancelPreview(
  bookingId: string
): Promise<Result<NurseCancelPreview>> {
  if (env.useMockShifts) {
    return { success: true, data: mockPreview(bookingId) };
  }
  const res = await apiClient<NurseCancelPreview>(`/bookings/${bookingId}/nurse-cancel-preview`);
  return res.success
    ? { success: true, data: res.data }
    : { success: false, message: res.error?.message || 'Không lấy được mức phạt hủy ca.' };
}

export async function nurseCancelBooking(
  bookingId: string,
  reason: string
): Promise<Result<NurseCancelResult>> {
  if (env.useMockShifts) {
    return {
      success: true,
      data: {
        ...mockPreview(bookingId),
        cancellationId: 'mock',
        trustScore: 95,
        suspended: false,
        penaltyTransactionId: null,
      },
    };
  }
  const res = await apiClient<NurseCancelResult>(`/bookings/${bookingId}/nurse-cancel`, {
    method: 'POST',
    body: JSON.stringify({ reason: reason.trim().slice(0, 500) }),
  });
  return res.success
    ? { success: true, data: res.data }
    : { success: false, message: res.error?.message || 'Hủy ca thất bại.' };
}
