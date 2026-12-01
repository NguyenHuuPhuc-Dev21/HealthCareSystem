import type { ShiftExecutionState } from '@healthcare-system/shared';
import { apiClient, ApiResponse } from '../../lib/api-client';
import { env } from '../../lib/env';
import { CHECKIN_RADIUS_M } from '../../lib/policy-text';
import { putFileToPresignedUrl } from '../../lib/upload';

/*
 * Check-in (FR-SHIFT-01) — contract docs/api/shift-execution.api.md §2 (BE-2 check-in):
 *   1. POST /bookings/:id/check-in/selfie-upload-url { contentType } → { objectKey, uploadUrl }
 *   2. PUT ảnh selfie lên uploadUrl (MinIO / S3)
 *   3. POST /bookings/:id/check-in { latitude, longitude, isMockLocation, selfieKey, accuracyMeters? } (JSON)
 * Backend tự tính lại khoảng cách tới địa chỉ chăm sóc, kiểm tra ảnh (của chính điều dưỡng, còn mới) và đóng
 * dấu giờ + toạ độ lên ảnh. Kiểm tra ở app chỉ để báo sớm cho người dùng.
 */

export interface CheckInResponseData {
  execution_status: string;
  checked_in_at: string;
}

export interface CheckInInput {
  latitude: number;
  longitude: number;
  isMockLocation: boolean;
  accuracyMeters?: number;
  /** Ảnh chụp trực tiếp bằng camera trước (file://…) */
  selfieUri: string;
}

const SELFIE_CONTENT_TYPE = 'image/jpeg';

function fail(code: string, message: string): ApiResponse<CheckInResponseData> {
  return { success: false, data: null as unknown as CheckInResponseData, error: { code, message } };
}

export async function submitCheckIn(bookingId: string, input: CheckInInput): Promise<ApiResponse<CheckInResponseData>> {
  if (env.useMockShifts) {
    if (input.isMockLocation) {
      return fail('MOCK_LOCATION_DETECTED', 'Hệ thống phát hiện định vị giả lập. Không thể điểm danh vào ca.');
    }
    return { success: true, data: { execution_status: 'IN_PROGRESS', checked_in_at: new Date().toISOString() } };
  }

  // 1. Xin URL ký trước để tải ảnh selfie
  const urlRes = await apiClient<{ objectKey: string; uploadUrl: string }>(
    `/bookings/${bookingId}/check-in/selfie-upload-url`,
    { method: 'POST', body: JSON.stringify({ contentType: SELFIE_CONTENT_TYPE }) }
  );
  if (!urlRes.success || !urlRes.data) {
    return fail(urlRes.error?.code || 'SELFIE_UPLOAD_URL_FAILED', urlRes.error?.message || 'Không thể tạo liên kết tải ảnh selfie.');
  }

  // 2. Đẩy ảnh lên kho lưu trữ
  const uploaded = await putFileToPresignedUrl(urlRes.data.uploadUrl, input.selfieUri, SELFIE_CONTENT_TYPE);
  if (!uploaded) {
    return fail('SELFIE_UPLOAD_FAILED', 'Tải ảnh selfie lên hệ thống thất bại. Vui lòng thử lại.');
  }

  // 3. Điểm danh (JSON, không gửi multipart)
  const body: Record<string, unknown> = {
    latitude: input.latitude,
    longitude: input.longitude,
    isMockLocation: input.isMockLocation,
    selfieKey: urlRes.data.objectKey,
  };
  if (input.accuracyMeters !== undefined) body.accuracyMeters = input.accuracyMeters;

  const res = await apiClient<ShiftExecutionState>(`/bookings/${bookingId}/check-in`, {
    method: 'POST',
    body: JSON.stringify(body),
  });

  if (!res.success) {
    if (res.error?.code === 'OUT_OF_RADIUS') {
      return fail('OUT_OF_RADIUS', `Vị trí hiện tại của bạn cách điểm hẹn vượt quá bán kính cho phép (${CHECKIN_RADIUS_M}m).`);
    }
    if (res.error?.code === 'MOCK_LOCATION_DETECTED') {
      return fail('MOCK_LOCATION_DETECTED', 'Hệ thống phát hiện vị trí giả lập (Fake GPS). Vui lòng tắt ứng dụng giả lập định vị.');
    }
    return fail(res.error?.code || 'CHECK_IN_FAILED', res.error?.message || 'Điểm danh thất bại.');
  }

  return {
    success: true,
    data: {
      execution_status: String(res.data.executionStatus),
      checked_in_at: res.data.checkedInAt || new Date().toISOString(),
    },
  };
}
