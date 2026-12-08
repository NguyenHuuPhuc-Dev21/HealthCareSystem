import { apiClient, type ApiResponse } from '../../lib/api-client';
import { USE_MOCK_SHIFTS } from '../../lib/mock-flags';

export type RecordAccessBasis = 'ACTIVE_BOOKING' | 'POST_CHECKOUT_WINDOW' | 'ADMIN_GRANT';

export interface MedicalRecordView {
  bookingId: string;
  access: {
    basis: RecordAccessBasis;
    accessUntil: string | null;
  };
  patient: {
    fullName: string;
    dob: string | null;
    gender: string | null;
    weightKg: number | null;
    mobilityStatus: string;
    medicalHistory: string | null;
    isInfectious: boolean;
    addressText: string | null;
    lat: number | null;
    lng: number | null;
  };
  prescription: {
    issuedDate: string | null;
    imageUrl: string;
    imageUrlExpiresInSeconds: number;
  } | null;
}

export interface PrescriptionViewDto {
  url: string;
  expiresInSeconds: number;
  basis: string;
  issuedDate: string | null;
}

/**
 * GET /api/v1/nurse/bookings/:bookingId/medical-record
 * Mỗi lượt gọi thành công được BE ghi nhận vào audit_logs (VIEW_MEDICAL_RECORD)
 * và tự khóa sau 12h kể từ lúc check-out (trừ khi Admin cấp quyền gia hạn).
 */
export async function getBookingMedicalRecord(
  bookingId: string,
): Promise<ApiResponse<MedicalRecordView>> {
  if (USE_MOCK_SHIFTS) {
    return {
      success: true,
      data: {
        bookingId,
        access: { basis: 'ACTIVE_BOOKING', accessUntil: null },
        patient: {
          fullName: 'Bệnh nhân mẫu',
          dob: '1952-05-14',
          gender: 'MALE',
          weightKg: 62,
          mobilityStatus: 'WHEELCHAIR',
          medicalHistory: 'Tăng huyết áp, đái tháo đường type 2 — dữ liệu mẫu.',
          isInfectious: false,
          addressText: 'Đà Nẵng',
          lat: null,
          lng: null,
        },
        prescription: null,
      },
    };
  }
  return apiClient<MedicalRecordView>(
    `/nurse/bookings/${encodeURIComponent(bookingId)}/medical-record`,
  );
}

/**
 * GET /api/v1/bookings/:id/prescription — lấy presigned URL ảnh y lệnh/đơn thuốc.
 */
export async function getBookingPrescription(
  bookingId: string,
): Promise<ApiResponse<PrescriptionViewDto>> {
  if (USE_MOCK_SHIFTS) {
    return {
      success: false,
      data: null as unknown as PrescriptionViewDto,
      error: { code: 'MOCK_NO_IMAGE', message: 'Chế độ dữ liệu mẫu không có ảnh y lệnh thật.' },
    };
  }
  return apiClient<PrescriptionViewDto>(
    `/bookings/${encodeURIComponent(bookingId)}/prescription`,
  );
}
