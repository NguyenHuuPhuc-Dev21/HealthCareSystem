import type { ConditionSurchargeView, MobileShiftSummary } from '@healthcare-system/shared';
import { apiClient, ApiResponse } from '../../lib/api-client';
import { env } from '../../lib/env';
import { putFileToPresignedUrl } from '../../lib/upload';
import { mockGetShiftById, mockGetShifts } from '../shifts/shifts.mock';
import {
  enqueueAction,
  isNetworkConnected,
  validateCheckOutPrerequisites,
  type QueuedAction,
} from './offline-queue';

export type { ConditionSurchargeView, MobileShiftSummary };

export interface GetMyShiftsParams {
  status?: 'upcoming' | 'in_progress' | 'completed';
}

export interface PendingExtensionDto {
  id: string;
  hours: number;
  extraAmount: number;
}

export interface MobileShiftExecutionState {
  executionStatus?: string;
  assessmentCompleted?: boolean;
  mobilityStatus?: string;
  mismatchReported?: boolean;
  conditionSurcharge?: ConditionSurchargeView | null;
  pendingExtension?: PendingExtensionDto | null;
  careActivities?: Array<{ id: string; title: string; completed: boolean }>;
  vitalSigns?: Array<{
    id?: string;
    timestamp?: string;
    heartRate: number;
    bloodPressureSystolic: number;
    bloodPressureDiastolic: number;
    temperature: number;
    spo2: number;
  }>;
}

export interface MobileAssessmentPayload {
  actualMobility: string;
  mentalStatus: string;
  isConditionMatched: boolean;
  mismatchReason?: string;
  requestedAction?: 'SURCHARGE' | 'REFUSE';
}

export interface MobileVitalSignPayload {
  timestamp: string;
  heartRate: number;
  bloodPressureSystolic: number;
  bloodPressureDiastolic: number;
  temperature: number;
  spo2: number;
}

export interface MobileRejectPrescriptionPayload {
  reason: string;
  evidencePhotoUri: string;
}

export interface MobileCheckOutPayload {
  checkoutTime: string;
  finalVitals: MobileVitalSignPayload;
  completedActivityIds: string[];
  handoverNote: string;
}

export interface ShiftMutationResult<T = MobileShiftExecutionState> {
  success: boolean;
  data?: T;
  isOfflineQueued?: boolean;
  error?: {
    code?: string;
    message: string;
  };
}

export async function getMyShifts(
  params?: GetMyShiftsParams
): Promise<ApiResponse<MobileShiftSummary[]>> {
  if (env.useMockShifts) {
    const list = mockGetShifts(params);
    return { success: true, data: list };
  }

  const query = params?.status ? `?status=${params.status}` : '';
  return apiClient<MobileShiftSummary[]>(`/nurse/shifts${query}`);
}

export async function getShiftState(
  bookingId: string
): Promise<ApiResponse<MobileShiftSummary | null>> {
  if (env.useMockShifts) {
    const item = mockGetShiftById(bookingId);
    return { success: true, data: item };
  }

  return apiClient<MobileShiftSummary>(`/bookings/${bookingId}/shift-state`);
}

export async function getShiftExecutionState(
  bookingId: string
): Promise<ApiResponse<MobileShiftExecutionState>> {
  if (env.useMockShifts) {
    return {
      success: true,
      data: {
        assessmentCompleted: false,
        mobilityStatus: 'PARTIAL',
        mismatchReported: false,
        careActivities: [
          { id: '1', title: 'Đo sinh tồn ban đầu (Mạch, Huyết áp, Thân nhiệt, SpO2)', completed: false },
          { id: '2', title: 'Đối chiếu y lệnh gốc và thuốc, vật tư tại chỗ', completed: false },
          { id: '3', title: 'Thực hiện quy trình chăm sóc điều dưỡng', completed: false },
          { id: '4', title: 'Đo sinh tồn cuối ca và hướng dẫn người nhà theo dõi', completed: false },
        ],
        vitalSigns: [],
      },
    };
  }

  return apiClient<MobileShiftExecutionState>(`/bookings/${bookingId}/shift-state`);
}

export async function getSurchargeStatus(
  bookingId: string
): Promise<ApiResponse<ConditionSurchargeView | null>> {
  const res = await getShiftExecutionState(bookingId);
  if (!res.success) {
    return {
      success: false,
      data: null,
      error: res.error,
    };
  }
  return {
    success: true,
    data: res.data?.conditionSurcharge ?? null,
  };
}

/**
 * Submits initial 30-min clinical assessment.
 * Automatically saves to offline queue when disconnected.
 */
export async function submitInitialAssessment(
  bookingId: string,
  payload: MobileAssessmentPayload
): Promise<ShiftMutationResult> {
  const online = await isNetworkConnected();

  if (!online) {
    await enqueueAction({
      bookingId,
      type: 'SUBMIT_ASSESSMENT',
      payload,
    });
    return {
      success: true,
      isOfflineQueued: true,
      data: {
        assessmentCompleted: true,
        mobilityStatus: payload.actualMobility,
        mismatchReported: !payload.isConditionMatched,
      },
    };
  }

  if (env.useMockShifts) {
    return {
      success: true,
      data: {
        assessmentCompleted: true,
        mobilityStatus: payload.actualMobility,
        mismatchReported: !payload.isConditionMatched,
      },
    };
  }

  try {
    const res = await apiClient<MobileShiftExecutionState>(`/bookings/${bookingId}/assessment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bookingId, ...payload }),
    });

    if (!res.success && (!res.error?.code || res.error?.code === 'NETWORK_ERROR')) {
      await enqueueAction({
        bookingId,
        type: 'SUBMIT_ASSESSMENT',
        payload,
      });
      return {
        success: true,
        isOfflineQueued: true,
        data: {
          assessmentCompleted: true,
          mobilityStatus: payload.actualMobility,
          mismatchReported: !payload.isConditionMatched,
        },
      };
    }

    return res;
  } catch {
    await enqueueAction({
      bookingId,
      type: 'SUBMIT_ASSESSMENT',
      payload,
    });
    return {
      success: true,
      isOfflineQueued: true,
      data: {
        assessmentCompleted: true,
        mobilityStatus: payload.actualMobility,
        mismatchReported: !payload.isConditionMatched,
      },
    };
  }
}

/**
 * Adds vital signs log entry.
 * Enqueues to offline queue if device is offline or network fails.
 */
export async function addVitalSigns(
  bookingId: string,
  vitals: MobileVitalSignPayload
): Promise<ShiftMutationResult> {
  const online = await isNetworkConnected();

  if (!online) {
    await enqueueAction({
      bookingId,
      type: 'ADD_VITALS',
      payload: vitals,
    });
    return {
      success: true,
      isOfflineQueued: true,
      data: {
        vitalSigns: [vitals],
      },
    };
  }

  if (env.useMockShifts) {
    return {
      success: true,
      data: {
        vitalSigns: [vitals],
      },
    };
  }

  try {
    // Backend shift-logs (BE-2): body `{ vitals }` (schema strict)
    const res = await apiClient<MobileShiftExecutionState>(`/bookings/${bookingId}/vitals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vitals }),
    });

    if (!res.success && (!res.error?.code || res.error?.code === 'NETWORK_ERROR')) {
      await enqueueAction({
        bookingId,
        type: 'ADD_VITALS',
        payload: vitals,
      });
      return {
        success: true,
        isOfflineQueued: true,
        data: {
          vitalSigns: [vitals],
        },
      };
    }

    return res;
  } catch {
    await enqueueAction({
      bookingId,
      type: 'ADD_VITALS',
      payload: vitals,
    });
    return {
      success: true,
      isOfflineQueued: true,
      data: {
        vitalSigns: [vitals],
      },
    };
  }
}

/**
 * Toggles a care activity checkbox.
 * Enqueues to offline queue if offline or network fails.
 */
export async function toggleCareActivity(
  bookingId: string,
  activityId: string,
  completed: boolean
): Promise<ShiftMutationResult> {
  const online = await isNetworkConnected();

  if (!online) {
    await enqueueAction({
      bookingId,
      type: 'TOGGLE_ACTIVITY',
      payload: { activityId, completed },
    });
    return { success: true, isOfflineQueued: true };
  }

  if (env.useMockShifts) {
    return { success: true };
  }

  try {
    const res = await apiClient<MobileShiftExecutionState>(
      `/bookings/${bookingId}/activities/${activityId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ completed }),
      }
    );

    if (!res.success && (!res.error?.code || res.error?.code === 'NETWORK_ERROR')) {
      await enqueueAction({
        bookingId,
        type: 'TOGGLE_ACTIVITY',
        payload: { activityId, completed },
      });
      return { success: true, isOfflineQueued: true };
    }

    return res;
  } catch {
    await enqueueAction({
      bookingId,
      type: 'TOGGLE_ACTIVITY',
      payload: { activityId, completed },
    });
    return { success: true, isOfflineQueued: true };
  }
}

export async function respondToExtension(
  bookingId: string,
  extensionId: string,
  approved: boolean
): Promise<ShiftMutationResult> {
  const online = await isNetworkConnected();

  if (!online) {
    await enqueueAction({
      bookingId,
      type: 'RESPOND_EXTENSION',
      payload: { extensionId, approved },
    });
    return { success: true, isOfflineQueued: true };
  }

  if (env.useMockShifts) {
    return { success: true };
  }

  try {
    const res = await apiClient<MobileShiftExecutionState>(`/bookings/${bookingId}/extend/respond`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bookingId, extensionId, approved }),
    });

    if (!res.success && (!res.error?.code || res.error?.code === 'NETWORK_ERROR')) {
      await enqueueAction({
        bookingId,
        type: 'RESPOND_EXTENSION',
        payload: { extensionId, approved },
      });
      return { success: true, isOfflineQueued: true };
    }

    return res;
  } catch {
    await enqueueAction({
      bookingId,
      type: 'RESPOND_EXTENSION',
      payload: { extensionId, approved },
    });
    return { success: true, isOfflineQueued: true };
  }
}

function inferEvidenceContentType(uri: string): string {
  const clean = uri.split('?')[0].toLowerCase();
  if (clean.endsWith('.png')) return 'image/png';
  if (clean.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

export async function rejectInvalidPrescription(
  bookingId: string,
  payload: MobileRejectPrescriptionPayload
): Promise<ShiftMutationResult> {
  if (!payload.evidencePhotoUri) {
    return {
      success: false,
      error: {
        code: 'EVIDENCE_PHOTO_REQUIRED',
        message: 'Bắt buộc phải chụp ảnh bằng chứng y lệnh không hợp lệ.',
      },
    };
  }

  const online = await isNetworkConnected();

  if (!online) {
    await enqueueAction({
      bookingId,
      type: 'REJECT_PRESCRIPTION',
      payload,
    });
    return { success: true, isOfflineQueued: true };
  }

  if (env.useMockShifts) {
    return { success: true };
  }

  try {
    const contentType = inferEvidenceContentType(payload.evidencePhotoUri);

    // 1. Xin presigned URL để tải ảnh bằng chứng y lệnh không hợp lệ
    const urlRes = await apiClient<{ objectKey: string; uploadUrl: string }>(
      `/bookings/${bookingId}/reject-invalid-prescription/evidence-upload-url`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contentType }),
      }
    );

    if (!urlRes.success || !urlRes.data) {
      if (!urlRes.error?.code || urlRes.error?.code === 'NETWORK_ERROR') {
        await enqueueAction({
          bookingId,
          type: 'REJECT_PRESCRIPTION',
          payload,
        });
        return { success: true, isOfflineQueued: true };
      }
      return {
        success: false,
        error: {
          code: urlRes.error.code,
          message: urlRes.error.message || 'Không thể tạo liên kết tải ảnh bằng chứng.',
        },
      };
    }

    // 2. Đẩy ảnh bằng chứng lên kho lưu trữ qua presigned URL
    const uploaded = await putFileToPresignedUrl(
      urlRes.data.uploadUrl,
      payload.evidencePhotoUri,
      contentType
    );
    if (!uploaded) {
      return {
        success: false,
        error: {
          code: 'EVIDENCE_UPLOAD_FAILED',
          message: 'Tải ảnh bằng chứng lên hệ thống thất bại. Vui lòng thử lại.',
        },
      };
    }

    // 3. Gửi báo cáo từ chối y lệnh với objectKey (không gửi raw URI)
    const res = await apiClient<MobileShiftExecutionState>(
      `/bookings/${bookingId}/reject-invalid-prescription`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: payload.reason,
          evidenceKey: urlRes.data.objectKey,
        }),
      }
    );

    if (!res.success && (!res.error?.code || res.error?.code === 'NETWORK_ERROR')) {
      await enqueueAction({
        bookingId,
        type: 'REJECT_PRESCRIPTION',
        payload: { reason: payload.reason, evidenceKey: urlRes.data.objectKey },
      });
      return { success: true, isOfflineQueued: true };
    }

    return res;
  } catch {
    await enqueueAction({
      bookingId,
      type: 'REJECT_PRESCRIPTION',
      payload,
    });
    return { success: true, isOfflineQueued: true };
  }
}

/**
 * POST /bookings/:id/condition-mismatch/refuse — dừng ca không bị phạt sau khi đã báo tình trạng thực tế khác khai báo
 * (gia đình từ chối phụ phí / quá hạn). Gia đình được hoàn 100%, điều dưỡng nhận hỗ trợ đi lại.
 */
export async function refuseAfterMismatch(
  bookingId: string,
  reason?: string
): Promise<{ success: boolean; message: string; data?: MobileShiftExecutionState }> {
  if (env.useMockShifts) {
    return { success: true, message: 'Đã dừng ca (mock).' };
  }
  const res = await apiClient<MobileShiftExecutionState>(
    `/bookings/${bookingId}/condition-mismatch/refuse`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(
        reason && reason.trim().length >= 5 ? { reason: reason.trim() } : {}
      ),
    }
  );
  return {
    success: res.success,
    message: res.success ? 'Đã dừng ca, không bị phạt.' : res.error?.message || 'Dừng ca thất bại',
    data: res.data,
  };
}

/**
 * Submits shift check-out.
 * Hard requirement: online network connection AND empty offline queue.
 */
export async function submitCheckOut(
  bookingId: string,
  payload: MobileCheckOutPayload
): Promise<ApiResponse<MobileShiftExecutionState>> {
  // Step 1: Validate online and queue empty
  const prereq = await validateCheckOutPrerequisites(bookingId);
  if (!prereq.allowed) {
    return {
      success: false,
      data: null as unknown as MobileShiftExecutionState,
      error: {
        code: 'CHECKOUT_PRECONDITION_FAILED',
        message: prereq.reason || 'Chưa đủ điều kiện kết thúc ca trực.',
      },
    };
  }

  if (env.useMockShifts) {
    return {
      success: true,
      data: {
        assessmentCompleted: true,
        careActivities: payload.completedActivityIds.map((id) => ({
          id,
          title: `Việc #${id}`,
          completed: true,
        })),
        vitalSigns: [payload.finalVitals],
      },
    };
  }

  const res = await apiClient<MobileShiftExecutionState>(`/bookings/${bookingId}/check-out`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ bookingId, ...payload }),
  });

  if (!res.success) {
    if (res.error?.code === 'CHECKOUT_REPORT_REQUIRED') {
      return {
        success: false,
        data: null as unknown as MobileShiftExecutionState,
        error: {
          code: 'CHECKOUT_REPORT_REQUIRED',
          message: 'Bắt buộc nhập ghi chú bàn giao và sinh hiệu cuối ca để kết thúc ca trực.',
        },
      };
    }
  }

  return res;
}

/**
 * Executes a single queued item against the server with Idempotency-Key.
 */
export async function executeQueuedShiftAction(action: QueuedAction): Promise<boolean> {
  if (env.useMockShifts) {
    return true;
  }

  try {
    const headers = {
      'Content-Type': 'application/json',
      'Idempotency-Key': action.idempotencyKey,
    };

    switch (action.type) {
      case 'ADD_VITALS': {
        // Hàng đợi offline lưu object chỉ số → gửi lại đúng dạng `{ vitals }` của backend
        const res = await apiClient(`/bookings/${action.bookingId}/vitals`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ vitals: action.payload }),
        });
        return res.success;
      }
      case 'TOGGLE_ACTIVITY': {
        const { activityId, completed } = action.payload;
        const res = await apiClient(
          `/bookings/${action.bookingId}/activities/${activityId}`,
          {
            method: 'PATCH',
            headers,
            body: JSON.stringify({ completed }),
          }
        );
        return res.success;
      }
      case 'SUBMIT_ASSESSMENT': {
        const res = await apiClient(`/bookings/${action.bookingId}/assessment`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ bookingId: action.bookingId, ...action.payload }),
        });
        return res.success;
      }
      case 'RESPOND_EXTENSION': {
        const { extensionId, approved } = action.payload;
        const res = await apiClient(`/bookings/${action.bookingId}/extend/respond`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ bookingId: action.bookingId, extensionId, approved }),
        });
        return res.success;
      }
      case 'REJECT_PRESCRIPTION': {
        let evidenceKey: string | undefined = action.payload?.evidenceKey;
        if (!evidenceKey && action.payload?.evidencePhotoUri) {
          const contentType = inferEvidenceContentType(action.payload.evidencePhotoUri);
          const urlRes = await apiClient<{ objectKey: string; uploadUrl: string }>(
            `/bookings/${action.bookingId}/reject-invalid-prescription/evidence-upload-url`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ contentType }),
            }
          );
          if (!urlRes.success || !urlRes.data) {
            return false;
          }
          const uploaded = await putFileToPresignedUrl(
            urlRes.data.uploadUrl,
            action.payload.evidencePhotoUri,
            contentType
          );
          if (!uploaded) {
            return false;
          }
          evidenceKey = urlRes.data.objectKey;
        }
        if (!evidenceKey) {
          return false;
        }
        const res = await apiClient(
          `/bookings/${action.bookingId}/reject-invalid-prescription`,
          {
            method: 'POST',
            headers,
            body: JSON.stringify({
              reason: action.payload.reason,
              evidenceKey,
            }),
          }
        );
        return res.success;
      }
      case 'TRIGGER_SOS': {
        const res = await apiClient(`/bookings/${action.bookingId}/sos`, {
          method: 'POST',
          headers,
          body: JSON.stringify(action.payload),
        });
        return res.success;
      }
      default:
        return true;
    }
  } catch {
    return false;
  }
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
): Promise<ApiResponse<ExtensionHistoryItem[]>> {
  if (env.useMockShifts) {
    return { success: true, data: [] };
  }
  const res = await apiClient<{ extensions?: ExtensionHistoryItem[] }>(
    `/bookings/${encodeURIComponent(bookingId)}/extensions`,
  );
  if (!res.success) {
    return {
      success: false,
      data: [],
      error: res.error ?? {
        code: 'UNKNOWN_ERROR',
        message: 'Không tải được lịch sử gia hạn ca.',
      },
    };
  }
  return { success: true, data: res.data?.extensions ?? [] };
}

/**
 * POST /api/v1/bookings/:id/notes — ghi chú diễn tiến lâm sàng trong ca trực.
 * Backend trả về ShiftExecutionState sau khi ghi, nên FE chuẩn hóa thành ShiftNoteRecord.
 */
export async function addShiftNote(
  bookingId: string,
  text: string,
): Promise<ApiResponse<ShiftNoteRecord>> {
  const clean = text.trim();
  if (!clean) {
    return {
      success: false,
      data: null as unknown as ShiftNoteRecord,
      error: { code: 'VALIDATION_ERROR', message: 'Vui lòng nhập nội dung ghi chú.' },
    };
  }
  const createdAt = new Date().toISOString();
  const clientId = `note-${Date.now()}`;

  if (env.useMockShifts) {
    return {
      success: true,
      data: { id: clientId, text: clean, createdAt },
    };
  }
  const res = await apiClient<unknown>(`/bookings/${encodeURIComponent(bookingId)}/notes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: clientId, text: clean }),
  });
  if (!res.success) {
    return {
      success: false,
      data: null as unknown as ShiftNoteRecord,
      error: res.error ?? {
        code: 'UNKNOWN_ERROR',
        message: 'Không thể lưu ghi chú diễn tiến.',
      },
    };
  }
  return {
    success: true,
    data: { id: clientId, text: clean, createdAt },
  };
}
