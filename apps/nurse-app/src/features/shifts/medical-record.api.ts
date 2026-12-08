import { apiClient, type ApiResponse } from '../../lib/api-client';
import { env } from '../../lib/env';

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

export async function getBookingMedicalRecord(
  bookingId: string,
): Promise<ApiResponse<MedicalRecordView>> {
  if (env.useMockShifts) {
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

export async function getBookingPrescription(
  bookingId: string,
): Promise<ApiResponse<PrescriptionViewDto>> {
  if (env.useMockShifts) {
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
