import { apiClient } from '../../lib/api-client';
import { USE_MOCK_SHIFTS } from '../../lib/mock-flags';
import { putToPresignedUrl } from '../onboarding/onboarding.api';
import {
  ShiftExecutionState,
  CheckInRequest,
  InitialAssessmentRequest,
  AddVitalSignsRequest,
  ToggleCareActivityRequest,
  RespondExtensionRequest,
  RejectPrescriptionRequest,
  CheckOutRequest,
  SosAlertRequest,
} from './shift.types';
import * as mockShift from './shift.mock';

export async function getMyShifts(): Promise<{ success: boolean; data: ShiftExecutionState[]; message?: string }> {
  if (USE_MOCK_SHIFTS) {
    const data = await mockShift.mockGetMyShifts();
    return { success: true, data };
  }
  const res = await apiClient<ShiftExecutionState[]>('/nurse/shifts');
  return {
    success: res.success,
    data: res.data ?? [],
    message: res.error?.message,
  };
}

export async function getShiftExecutionState(bookingId: string): Promise<{ success: boolean; data?: ShiftExecutionState; message?: string }> {
  if (USE_MOCK_SHIFTS) {
    try {
      const data = await mockShift.mockGetShiftExecutionState(bookingId);
      return { success: true, data };
    } catch (e: any) {
      return { success: false, message: e.message || 'Lỗi tải trạng thái ca' };
    }
  }

  const res = await apiClient<ShiftExecutionState>(`/bookings/${bookingId}/shift-state`);
  return {
    success: res.success,
    data: res.data,
    message: res.error?.message,
  };
}

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function normalizeImageContentType(file: File): string | null {
  if (ALLOWED_IMAGE_TYPES.has(file.type)) return file.type;
  const ext = file.name.split('.').pop()?.toLowerCase();
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  return null;
}

export async function submitCheckIn(
  payload: CheckInRequest & { selfieFile?: File; accuracyMeters?: number }
): Promise<{ success: boolean; message: string; data?: ShiftExecutionState }> {
  if (USE_MOCK_SHIFTS) {
    return mockShift.mockSubmitCheckIn(payload);
  }

  const bookingId = payload.bookingId || '';
  if (!payload.selfieFile) {
    return {
      success: false,
      message: 'Vui lòng chụp ảnh selfie nhận diện trực tiếp trước khi check-in.',
    };
  }

  const contentType = normalizeImageContentType(payload.selfieFile);
  if (!contentType) {
    return {
      success: false,
      message: 'Ảnh selfie chỉ hỗ trợ định dạng JPG, PNG hoặc WEBP.',
    };
  }

  const urlRes = await apiClient<{ objectKey: string; uploadUrl: string }>(
    `/bookings/${bookingId}/check-in/selfie-upload-url`,
    {
      method: 'POST',
      body: JSON.stringify({ contentType }),
    }
  );
  if (!urlRes.success || !urlRes.data) {
    return {
      success: false,
      message: urlRes.error?.message || 'Không thể tạo liên kết tải ảnh selfie.',
    };
  }

  const uploaded = await putToPresignedUrl(
    urlRes.data.uploadUrl,
    new File([payload.selfieFile], payload.selfieFile.name, { type: contentType })
  );
  if (!uploaded) {
    return {
      success: false,
      message: 'Tải ảnh selfie lên hệ thống thất bại. Vui lòng thử lại.',
    };
  }

  const body: Record<string, unknown> = {
    latitude: payload.latitude,
    longitude: payload.longitude,
    isMockLocation: payload.isMockLocation,
    selfieKey: urlRes.data.objectKey,
  };
  if (payload.accuracyMeters !== undefined) {
    body.accuracyMeters = payload.accuracyMeters;
  }

  const res = await apiClient<ShiftExecutionState>(`/bookings/${bookingId}/check-in`, {
    method: 'POST',
    body: JSON.stringify(body),
  });

  return {
    success: res.success,
    message: res.success ? 'Điểm danh thành công!' : (res.error?.message || 'Điểm danh thất bại'),
    data: res.data,
  };
}

export async function submitInitialAssessment(
  payload: InitialAssessmentRequest
): Promise<{ success: boolean; message: string; data?: ShiftExecutionState }> {
  if (USE_MOCK_SHIFTS) {
    return mockShift.mockSubmitInitialAssessment(payload);
  }

  const res = await apiClient<ShiftExecutionState>(`/bookings/${payload.bookingId}/assessment`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  return {
    success: res.success,
    message: res.success ? 'Đã lưu đánh giá ban đầu' : (res.error?.message || 'Lưu đánh giá thất bại'),
    data: res.data,
  };
}

export async function addVitalSigns(
  payload: AddVitalSignsRequest
): Promise<{ success: boolean; message: string; data?: ShiftExecutionState }> {
  if (USE_MOCK_SHIFTS) {
    return mockShift.mockAddVitalSigns(payload);
  }

  const res = await apiClient<ShiftExecutionState>(`/bookings/${payload.bookingId}/vitals`, {
    method: 'POST',
    // Backend shift-logs (BE-2): body `{ vitals: VitalSignRecord }` — schema strict, gửi thẳng object chỉ số sẽ bị 400
    body: JSON.stringify({ vitals: payload.vitals }),
  });

  return {
    success: res.success,
    message: res.success ? 'Đã lưu sinh tồn' : (res.error?.message || 'Lưu sinh tồn thất bại'),
    data: res.data,
  };
}

export async function toggleCareActivity(
  payload: ToggleCareActivityRequest
): Promise<{ success: boolean; data?: ShiftExecutionState }> {
  if (USE_MOCK_SHIFTS) {
    return mockShift.mockToggleCareActivity(payload);
  }

  const res = await apiClient<ShiftExecutionState>(
    `/bookings/${payload.bookingId}/activities/${payload.activityId}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ completed: payload.completed }),
    }
  );

  return {
    success: res.success,
    data: res.data,
  };
}

export async function respondToExtension(
  payload: RespondExtensionRequest
): Promise<{ success: boolean; message: string; data?: ShiftExecutionState }> {
  if (USE_MOCK_SHIFTS) {
    return mockShift.mockRespondExtension(payload);
  }

  const res = await apiClient<ShiftExecutionState>(`/bookings/${payload.bookingId}/extend/respond`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  return {
    success: res.success,
    message: res.success ? 'Đã gửi phản hồi gia hạn' : (res.error?.message || 'Gửi phản hồi thất bại'),
    data: res.data,
  };
}

export async function rejectInvalidPrescription(
  payload: RejectPrescriptionRequest & { evidenceFile?: File }
): Promise<{ success: boolean; message: string; data?: ShiftExecutionState }> {
  if (USE_MOCK_SHIFTS) {
    return mockShift.mockRejectInvalidPrescription(payload);
  }

  if (!payload.evidenceFile) {
    return {
      success: false,
      message: 'Bắt buộc phải chụp ảnh bằng chứng y lệnh không hợp lệ.',
    };
  }

  const contentType = normalizeImageContentType(payload.evidenceFile);
  if (!contentType) {
    return {
      success: false,
      message: 'Ảnh bằng chứng chỉ hỗ trợ định dạng JPG, PNG hoặc WEBP.',
    };
  }

  const urlRes = await apiClient<{ objectKey: string; uploadUrl: string }>(
    `/bookings/${payload.bookingId}/reject-invalid-prescription/evidence-upload-url`,
    {
      method: 'POST',
      body: JSON.stringify({ contentType }),
    }
  );
  if (!urlRes.success || !urlRes.data) {
    return {
      success: false,
      message: urlRes.error?.message || 'Không thể tạo liên kết tải ảnh bằng chứng.',
    };
  }

  const uploaded = await putToPresignedUrl(
    urlRes.data.uploadUrl,
    new File([payload.evidenceFile], payload.evidenceFile.name, { type: contentType })
  );
  if (!uploaded) {
    return {
      success: false,
      message: 'Tải ảnh bằng chứng lên hệ thống thất bại. Vui lòng thử lại.',
    };
  }

  const res = await apiClient<ShiftExecutionState>(
    `/bookings/${payload.bookingId}/reject-invalid-prescription`,
    {
      method: 'POST',
      body: JSON.stringify({
        reason: payload.reason,
        evidenceKey: urlRes.data.objectKey,
      }),
    }
  );

  return {
    success: res.success,
    message: res.success ? 'Đã xử lý từ chối y lệnh' : (res.error?.message || 'Thất bại'),
    data: res.data,
  };
}

/**
 * POST /bookings/:id/condition-mismatch/refuse — dừng ca không bị phạt sau khi đã báo tình trạng thực tế khác khai báo
 * (gia đình từ chối phụ phí / quá hạn). Gia đình được hoàn 100%, điều dưỡng nhận hỗ trợ đi lại.
 */
export async function refuseAfterMismatch(
  bookingId: string,
  reason?: string
): Promise<{ success: boolean; message: string; data?: ShiftExecutionState }> {
  if (USE_MOCK_SHIFTS) {
    return { success: true, message: 'Đã dừng ca (mock).' };
  }
  const res = await apiClient<ShiftExecutionState>(`/bookings/${bookingId}/condition-mismatch/refuse`, {
    method: 'POST',
    body: JSON.stringify(reason && reason.trim().length >= 5 ? { reason: reason.trim() } : {}),
  });
  return {
    success: res.success,
    message: res.success ? 'Đã dừng ca, không bị phạt.' : (res.error?.message || 'Dừng ca thất bại'),
    data: res.data,
  };
}

export async function triggerSosAlert(
  payload: SosAlertRequest
): Promise<{ success: boolean; message: string; emergencyId: string }> {
  if (USE_MOCK_SHIFTS) {
    return mockShift.mockTriggerSos(payload);
  }

  const res = await apiClient<{ emergency_id: string }>(`/bookings/${payload.bookingId}/sos`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  return {
    success: res.success,
    message: res.success ? 'Đã gửi tín hiệu SOS khẩn cấp!' : (res.error?.message || 'Gửi SOS thất bại'),
    emergencyId: res.data?.emergency_id || '',
  };
}

export async function submitCheckOut(
  payload: CheckOutRequest
): Promise<{ success: boolean; message: string; data?: ShiftExecutionState }> {
  if (USE_MOCK_SHIFTS) {
    return mockShift.mockSubmitCheckOut(payload);
  }

  const res = await apiClient<ShiftExecutionState>(`/bookings/${payload.bookingId}/check-out`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  return {
    success: res.success,
    message: res.success ? 'Hoàn tất ca trực thành công!' : (res.error?.message || 'Check-out thất bại'),
    data: res.data,
  };
}



export interface ShiftNoteRecord {
  id: string;
  text: string;
  createdAt: string;
}

export type ExtensionHistoryStatus =
  | 'AWAITING_NURSE'
  | 'AWAITING_PAYMENT'
  | 'CONFIRMED'
  | 'DECLINED'
  | 'EXPIRED';

export interface ExtensionHistoryItem {
  id: string;
  hours: number;
  amount: number;
  paymentMethod: string;
  status: ExtensionHistoryStatus;
  createdAt: string;
  respondedAt: string | null;
  declineReason: string | null;
}

/**
 * GET /api/v1/bookings/:id/extensions — danh sách lịch sử yêu cầu gia hạn ca.
 */
export async function getBookingExtensions(
  bookingId: string,
): Promise<{ success: boolean; data: ExtensionHistoryItem[]; message?: string }> {
  if (USE_MOCK_SHIFTS) {
    return { success: true, data: [] };
  }
  const res = await apiClient<{ extensions?: ExtensionHistoryItem[] }>(
    `/bookings/${encodeURIComponent(bookingId)}/extensions`,
  );
  if (!res.success) {
    return {
      success: false,
      data: [],
      message: res.error?.message || 'Không tải được lịch sử gia hạn ca.',
    };
  }
  return { success: true, data: res.data?.extensions ?? [] };
}

/**
 * POST /api/v1/bookings/:id/notes — ghi chú diễn tiến lâm sàng trong ca trực.
 * Backend trả về ShiftExecutionState sau khi ghi, nên FE chuẩn hóa thành ShiftNoteRecord để hiển thị ngay.
 */
export async function addShiftNote(
  bookingId: string,
  text: string,
): Promise<{ success: boolean; data?: ShiftNoteRecord; message?: string }> {
  const clean = text.trim();
  if (!clean) {
    return { success: false, message: 'Vui lòng nhập nội dung ghi chú.' };
  }
  const createdAt = new Date().toISOString();
  const clientId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `note-${Date.now()}`;

  if (USE_MOCK_SHIFTS) {
    return {
      success: true,
      data: { id: clientId, text: clean, createdAt },
    };
  }
  const res = await apiClient<unknown>(
    `/bookings/${encodeURIComponent(bookingId)}/notes`,
    {
      method: 'POST',
      body: JSON.stringify({ id: clientId, text: clean }),
    },
  );
  if (!res.success) {
    return {
      success: false,
      message: res.error?.message || 'Không thể lưu ghi chú diễn tiến.',
    };
  }
  return { success: true, data: { id: clientId, text: clean, createdAt } };
}

export interface SosIncidentReportPayload {
  note: string;
  called115?: boolean;
  hospital?: string | null;
}

/**
 * POST /api/v1/sos-alerts/:id/report — nộp báo cáo diễn biến sự cố sau khi bấm SOS.
 */
export async function submitSosIncidentReport(
  sosAlertId: string,
  payload: SosIncidentReportPayload,
): Promise<{ success: boolean; message?: string }> {
  if (USE_MOCK_SHIFTS) {
    return { success: true };
  }
  const res = await apiClient<unknown>(
    `/sos-alerts/${encodeURIComponent(sosAlertId)}/report`,
    {
      method: 'POST',
      body: JSON.stringify({
        note: payload.note.trim(),
        called115: payload.called115 ?? true,
        hospital: payload.hospital?.trim() ? payload.hospital.trim() : null,
      }),
    },
  );
  if (!res.success) {
    return {
      success: false,
      message: res.error?.message || 'Không thể gửi báo cáo sự cố SOS.',
    };
  }
  return { success: true };
}
