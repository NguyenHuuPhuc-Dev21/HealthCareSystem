import type {
  AvailabilityData,
  TimeOffException,
  UpdateAvailabilityInput,
} from '@healthcare-system/shared';
import { apiClient, type ApiResponse } from '../../lib/api-client';
import { env } from '../../lib/env';
import {
  mockGetAvailabilities,
  mockUpdateAvailabilities,
} from './availability.mock';

export async function getAvailabilities(): Promise<ApiResponse<AvailabilityData>> {
  if (env.useMockAvailability) {
    const data = await mockGetAvailabilities();
    return {
      success: true,
      data,
    };
  }

  const res = await apiClient<any>('/nurse/availabilities');
  if (!res.success || !res.data) {
    return res as ApiResponse<AvailabilityData>;
  }
  const raw = res.data;
  return {
    success: true,
    data: {
      recurring: raw.recurring ?? raw.recurringWindows ?? [],
      timeOff: raw.timeOff ?? raw.timeOffExceptions ?? [],
      dateAvailability: raw.dateAvailability ?? raw.dateAvailabilities ?? [],
      bookings: raw.bookings ?? [],
    },
  };
}

export async function updateAvailabilities(
  input: UpdateAvailabilityInput
): Promise<ApiResponse<AvailabilityData>> {
  if (env.useMockAvailability) {
    const res = await mockUpdateAvailabilities(input);
    if (!res.success) {
      return {
        success: false,
        data: null as unknown as AvailabilityData,
        error: {
          code: res.code,
          message: res.message,
        },
      };
    }
    return {
      success: true,
      data: res.data,
    };
  }

  const res = await apiClient<AvailabilityData>('/nurse/availabilities', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

  if (!res.success && res.error?.code === 'AVAILABILITY_LOCKED') {
    return {
      success: false,
      data: null as unknown as AvailabilityData,
      error: {
        code: 'AVAILABILITY_LOCKED',
        message: res.error.message || 'Khung giờ đang có ca trực đã nhận, không thể xóa hoặc sửa.',
      },
    };
  }

  return res;
}

function getVietnamDateAndClock(now: Date): { vnDate: string; vnClock: string } {
  try {
    const vnDate = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
    const vnClock = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(now);
    return { vnDate, vnClock };
  } catch {
    const vnMs = now.getTime() + 7 * 60 * 60 * 1000;
    const d = new Date(vnMs);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    const hh = String(d.getUTCHours()).padStart(2, '0');
    const min = String(d.getUTCMinutes()).padStart(2, '0');
    return { vnDate: `${yyyy}-${mm}-${dd}`, vnClock: `${hh}:${min}` };
  }
}

/**
 * Tìm khung ngày/giờ nghỉ TIME_OFF_EXCEPTION đang có hiệu lực tại thời điểm hiện tại (giờ VN).
 * Trả về null nếu hiện tại không nằm trong khung giờ nghỉ nào.
 */
export function findActiveTimeOff(
  timeOff: TimeOffException[],
  now: Date = new Date()
): TimeOffException | null {
  if (!timeOff.length) return null;
  const { vnDate, vnClock } = getVietnamDateAndClock(now);

  return (
    timeOff.find((t) => {
      if (t.specificDate !== vnDate) return false;
      const start = t.startTime.slice(0, 5);
      const end = t.endTime.slice(0, 5);
      if (start === '00:00' && (end === '23:59' || end === '24:00')) return true;
      return vnClock >= start && vnClock < end;
    }) ?? null
  );
}

/** Alias của findActiveTimeOff. */
export const getActiveTimeOff = findActiveTimeOff;

/** Kiểm tra thời điểm hiện tại (giờ VN) có rơi vào ngày/khung giờ nghỉ TIME_OFF_EXCEPTION hay không. */
export function isTimeOffNow(
  timeOff: TimeOffException[],
  now: Date = new Date()
): boolean {
  return findActiveTimeOff(timeOff, now) !== null;
}
