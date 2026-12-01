import { apiClient } from '../../lib/api-client';
import type { ApiResponse } from '../../lib/api-client';

/**
 * Yêu cầu xoá / ẩn danh dữ liệu người bệnh (NĐ 13/2023, US-HP-03) — backend privacy-consent (BE-3),
 * contract docs/api/privacy-consent.api.md §4:
 *   GET   /admin/privacy-requests?status&limit&offset   cũ nhất trước (hàng đợi công việc)
 *   PATCH /admin/privacy-requests/:id                    { decision: DONE | REJECTED, note? }
 * DONE = ẩn danh hồ sơ ngay (không hoàn tác), ghi audit DELETE_PATIENT_DATA; đơn đặt ca / sổ tiền vẫn giữ.
 * Bị từ chối (409 PROFILE_UNDER_DISPUTE) khi hồ sơ còn khiếu nại đang mở.
 */

export type PrivacyRequestStatus = 'PENDING' | 'DONE' | 'REJECTED';
export type PrivacyRequestType = 'DELETE' | 'ANONYMIZE';

export interface AdminPrivacyRequest {
  requestId: string;
  customerId: string;
  patientProfileId: string;
  requestType: PrivacyRequestType;
  status: PrivacyRequestStatus;
  createdAt: string;
  processedAt: string | null;
  customerName: string | null;
  customerPhone: string | null;
  patientProfileName: string | null;
  profileDeleted: boolean;
  hasOpenDispute: boolean;
}

export interface PrivacyRequestPage {
  items: AdminPrivacyRequest[];
  total: number;
  limit: number;
  offset: number;
}

export const PRIVACY_PAGE_SIZE = 20;

export function getPrivacyRequests(status: PrivacyRequestStatus | '', offset = 0): Promise<ApiResponse<PrivacyRequestPage>> {
  const q = new URLSearchParams({ limit: String(PRIVACY_PAGE_SIZE), offset: String(offset) });
  if (status) q.set('status', status);
  return apiClient<PrivacyRequestPage>(`/admin/privacy-requests?${q.toString()}`);
}

export function decidePrivacyRequest(
  requestId: string,
  decision: 'DONE' | 'REJECTED',
  note?: string,
): Promise<ApiResponse<{ requestId: string; status: PrivacyRequestStatus }>> {
  const body: { decision: string; note?: string } = { decision };
  if (note && note.trim()) body.note = note.trim();
  return apiClient(`/admin/privacy-requests/${requestId}`, { method: 'PATCH', body: JSON.stringify(body) });
}

export const PRIVACY_ERROR_MESSAGES: Record<string, string> = {
  PROFILE_UNDER_DISPUTE: 'Hồ sơ này đang có khiếu nại chưa giải quyết xong — xử lý khiếu nại trước rồi mới thực hiện xoá.',
  REQUEST_NOT_PENDING: 'Yêu cầu này đã được xử lý trước đó.',
  REQUEST_NOT_FOUND: 'Không tìm thấy yêu cầu.',
};
