import {
  getNurseCancelPreview,
  nurseCancelBooking,
} from '../src/features/shifts/nurse-cancel.api';
import {
  getSurchargeStatus,
  refuseAfterMismatch,
  rejectInvalidPrescription,
} from '../src/features/active-shift/active-shift.api';
import { apiClient } from '../src/lib/api-client';
import { putFileToPresignedUrl } from '../src/lib/upload';

jest.mock('../src/lib/api-client', () => ({
  apiClient: jest.fn(),
}));

jest.mock('../src/lib/upload', () => ({
  putFileToPresignedUrl: jest.fn(),
}));

jest.mock('../src/features/active-shift/offline-queue', () => ({
  enqueueAction: jest.fn().mockResolvedValue(undefined),
  isNetworkConnected: jest.fn().mockResolvedValue(true),
  validateCheckOutPrerequisites: jest.fn().mockResolvedValue({ allowed: true }),
}));

jest.mock('react-native-encrypted-storage', () => ({
  setItem: jest.fn().mockResolvedValue(undefined),
  getItem: jest.fn().mockResolvedValue(null),
  removeItem: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('react-native-config', () => ({
  __esModule: true,
  default: {},
  Config: {},
}));

const mockApiClient = apiClient as jest.MockedFunction<typeof apiClient>;
const mockPutFile = putFileToPresignedUrl as jest.MockedFunction<typeof putFileToPresignedUrl>;

describe('shifts-sync APIs (nurse-cancel, surcharge refuse, presigned prescription upload)', () => {
  const originalUseMock = process.env.USE_MOCK_SHIFTS;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.USE_MOCK_SHIFTS = 'false';
  });

  afterAll(() => {
    if (originalUseMock === undefined) {
      delete process.env.USE_MOCK_SHIFTS;
    } else {
      process.env.USE_MOCK_SHIFTS = originalUseMock;
    }
  });

  it('fetches nurse cancel preview from GET /bookings/:id/nurse-cancel-preview', async () => {
    mockApiClient.mockResolvedValueOnce({
      success: true,
      data: {
        bookingId: 'bk-1',
        bookingCode: 'HC-001',
        scenario: 'LATE',
        hoursBeforeStart: 4,
        freeHours: 12,
        fine: 100000,
        finePercent: 20,
        trustScoreDelta: -15,
      },
    });

    const res = await getNurseCancelPreview('bk-1');
    expect(mockApiClient).toHaveBeenCalledWith('/bookings/bk-1/nurse-cancel-preview');
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.fine).toBe(100000);
      expect(res.data.trustScoreDelta).toBe(-15);
    }
  });

  it('posts nurse cancellation to POST /bookings/:id/nurse-cancel', async () => {
    mockApiClient.mockResolvedValueOnce({
      success: true,
      data: {
        bookingId: 'bk-1',
        bookingCode: 'HC-001',
        scenario: 'EARLY',
        hoursBeforeStart: 20,
        freeHours: 12,
        fine: 0,
        finePercent: 0,
        trustScoreDelta: -5,
        cancellationId: 'cancel-1',
        trustScore: 95,
        suspended: false,
        penaltyTransactionId: null,
      },
    });

    const res = await nurseCancelBooking('bk-1', '  Việc gia đình đột xuất  ');
    expect(mockApiClient).toHaveBeenCalledWith('/bookings/bk-1/nurse-cancel', {
      method: 'POST',
      body: JSON.stringify({ reason: 'Việc gia đình đột xuất' }),
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.trustScore).toBe(95);
    }
  });

  it('uploads prescription evidence via presigned URL and sends evidenceKey instead of evidencePhotoUri', async () => {
    mockApiClient
      .mockResolvedValueOnce({
        success: true,
        data: {
          objectKey: 'evidence/bk-2/rx.jpg',
          uploadUrl: 'https://storage.local/presigned-rx',
        },
      })
      .mockResolvedValueOnce({
        success: true,
        data: { executionStatus: 'CANCELLED' },
      });
    mockPutFile.mockResolvedValueOnce(true);

    const res = await rejectInvalidPrescription('bk-2', {
      reason: 'Thuốc không khớp y lệnh gốc',
      evidencePhotoUri: 'file:///tmp/rx-photo.jpg',
    });

    expect(res.success).toBe(true);
    expect(mockApiClient).toHaveBeenNthCalledWith(
      1,
      '/bookings/bk-2/reject-invalid-prescription/evidence-upload-url',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ contentType: 'image/jpeg' }),
      })
    );
    expect(mockPutFile).toHaveBeenCalledWith(
      'https://storage.local/presigned-rx',
      'file:///tmp/rx-photo.jpg',
      'image/jpeg'
    );
    expect(mockApiClient).toHaveBeenNthCalledWith(
      2,
      '/bookings/bk-2/reject-invalid-prescription',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          reason: 'Thuốc không khớp y lệnh gốc',
          evidenceKey: 'evidence/bk-2/rx.jpg',
        }),
      })
    );
  });

  it('calls POST /bookings/:id/condition-mismatch/refuse and returns surcharge status', async () => {
    mockApiClient.mockResolvedValueOnce({
      success: true,
      data: {
        executionStatus: 'CANCELLED',
      },
    });

    const refuseRes = await refuseAfterMismatch('bk-3', 'Gia đình từ chối phụ phí');
    expect(mockApiClient).toHaveBeenCalledWith(
      '/bookings/bk-3/condition-mismatch/refuse',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ reason: 'Gia đình từ chối phụ phí' }),
      })
    );
    expect(refuseRes.success).toBe(true);

    mockApiClient.mockResolvedValueOnce({
      success: true,
      data: {
        conditionSurcharge: {
          id: 'sc-1',
          status: 'DECLINED',
          reason: 'Nằm liệt giường',
          actualMobility: 'BEDRIDDEN',
          amount: 150000,
          paymentMethod: 'BANK_TRANSFER',
          createdAt: '2026-12-08T01:00:00Z',
          respondedAt: '2026-12-08T01:05:00Z',
          paymentCode: null,
          paymentExpiresAt: null,
          bankTransfer: null,
          qrImageUrl: null,
        },
      },
    });

    const surchargeRes = await getSurchargeStatus('bk-3');
    expect(surchargeRes.success).toBe(true);
    expect(surchargeRes.data?.status).toBe('DECLINED');
    expect(surchargeRes.data?.amount).toBe(150000);
  });
});
