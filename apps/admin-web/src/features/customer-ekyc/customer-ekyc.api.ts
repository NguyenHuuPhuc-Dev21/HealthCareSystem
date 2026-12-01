import { apiClient } from '../../lib/api-client';
import type { ApiResponse } from '../../lib/api-client';

/**
 * Duyệt eKYC khách hàng (FR-AUTH-03 §2) — backend: module patient-profiles (BE-2 · Phase 1),
 * contract docs/api/patient-profiles.api.md §2:
 *   GET   /admin/customers/ekyc-queue?limit&offset   hồ sơ PENDING, cũ nhất trước
 *   GET   /admin/customers/:id/ekyc                  số CCCD đầy đủ + link ảnh tạm (10 phút)
 *   PATCH /admin/customers/:id/ekyc                  { decision: APPROVED } | { decision: REJECTED, rejectionReason }
 * Khách chưa VERIFIED không đặt được ca chăm sóc tại nhà (403 EKYC_REQUIRED).
 */

export interface CustomerEkycQueueItem {
  customerId: string;
  fullName: string;
  phone: string;
  submittedAt: string;
}

export interface CustomerEkycQueue {
  items: CustomerEkycQueueItem[];
  limit: number;
  offset: number;
}

export type CustomerKycStatus = 'UNVERIFIED' | 'PENDING' | 'VERIFIED';

export interface CustomerEkycDetail {
  customerId: string;
  fullName: string;
  phone: string;
  kycStatus: CustomerKycStatus;
  cccdNumber: string | null;
  submittedAt: string | null;
  identityFiles: { cccdFrontUrl: string | null; cccdBackUrl: string | null; portraitUrl: string | null } | null;
  linksExpireInSeconds?: number;
}

export type EkycDecision = { decision: 'APPROVED' } | { decision: 'REJECTED'; rejectionReason: string };

export function getCustomerEkycQueue(limit = 50, offset = 0): Promise<ApiResponse<CustomerEkycQueue>> {
  return apiClient<CustomerEkycQueue>(`/admin/customers/ekyc-queue?limit=${limit}&offset=${offset}`);
}

export function getCustomerEkyc(customerId: string): Promise<ApiResponse<CustomerEkycDetail>> {
  return apiClient<CustomerEkycDetail>(`/admin/customers/${encodeURIComponent(customerId)}/ekyc`);
}

export function reviewCustomerEkyc(customerId: string, body: EkycDecision): Promise<ApiResponse<unknown>> {
  return apiClient<unknown>(`/admin/customers/${encodeURIComponent(customerId)}/ekyc`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}
