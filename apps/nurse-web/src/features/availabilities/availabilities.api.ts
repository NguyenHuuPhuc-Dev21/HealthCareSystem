import { apiClient } from '../../lib/api-client';
import type { ApiResponse } from '../../lib/api-client';
import { USE_MOCK_AVAILABILITY } from '../../lib/mock-flags';
import type {
  AvailabilityData,
  ConfirmedBooking,
  DateAvailability,
  RecurringWindow,
  TimeOffException,
  UpdateAvailabilityInput,
} from './availability.types';
import { mockGetAvailabilities, mockUpdateAvailabilities } from './availabilities.mock';

/**
 * Lịch rảnh & Ngày nghỉ (FR-SCHED-01, màn N13).
 *
 * Nối trực tiếp API thật BE-2 (services/api/src/modules/nurse-availabilities):
 * - GET /api/v1/nurse/availabilities -> { recurringWindows, timeOffExceptions, dateAvailabilities, bookings }
 * - PUT /api/v1/nurse/availabilities — ghi đè toàn bộ lịch; hỗ trợ khung qua đêm (endTime < startTime)
 *   và dateAvailabilities; từ chối 409 nếu xóa/sửa khung đang bao trọn ca CONFIRMED/IN_PROGRESS.
 */

function currentSession(): { phone: string } {
  try {
    const raw = localStorage.getItem('carenest_nurse_session');
    const s = raw ? JSON.parse(raw) : null;
    return { phone: s?.user?.phone ?? '' };
  } catch {
    return { phone: '' };
  }
}

function fail<T>(code: string, message: string): ApiResponse<T> {
  return { success: false, data: null as unknown as T, error: { code, message } };
}

interface AvailabilityDto {
  recurringWindows: RecurringWindow[];
  timeOffExceptions: TimeOffException[];
  dateAvailabilities: DateAvailability[];
  bookings: ConfirmedBooking[];
}

function fromDto(dto: AvailabilityDto): AvailabilityData {
  return {
    recurring: dto.recurringWindows ?? [],
    timeOff: dto.timeOffExceptions ?? [],
    dateAvailability: dto.dateAvailabilities ?? [],
    bookings: dto.bookings ?? [],
  };
}

export async function getAvailabilities(): Promise<ApiResponse<AvailabilityData>> {
  if (USE_MOCK_AVAILABILITY) {
    const data = await mockGetAvailabilities(currentSession().phone);
    return { success: true, data };
  }
  const res = await apiClient<AvailabilityDto>('/nurse/availabilities', { method: 'GET' });
  if (!res.success) return res as unknown as ApiResponse<AvailabilityData>;
  return { success: true, data: fromDto(res.data) };
}

export async function updateAvailabilities(
  input: UpdateAvailabilityInput,
): Promise<ApiResponse<AvailabilityData>> {
  if (USE_MOCK_AVAILABILITY) {
    const r = await mockUpdateAvailabilities(currentSession().phone, input);
    if (!r.ok) return fail(r.code, r.message);
    return { success: true, data: r.data };
  }
  const res = await apiClient<AvailabilityDto>('/nurse/availabilities', {
    method: 'PUT',
    body: JSON.stringify({
      recurringWindows: input.recurring,
      timeOffExceptions: input.timeOff,
      dateAvailabilities: input.dateAvailability,
    }),
  });
  if (!res.success) return res as unknown as ApiResponse<AvailabilityData>;
  return { success: true, data: fromDto(res.data) };
}