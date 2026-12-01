import { NativeModules, Platform } from 'react-native';

const DEFAULT_API_BASE_URL =
  Platform.OS === 'android'
    ? 'http://10.0.2.2:3000/api/v1'
    : 'http://localhost:3000/api/v1';

let nativeConfig: Record<string, string | undefined> = {};
try {
  const RNCConfig = NativeModules.RNCConfig;
  if (RNCConfig) {
    nativeConfig = RNCConfig;
  }
} catch {
  // fallback if native module is not yet compiled
}

export const env = {
  get apiBaseUrl(): string {
    return nativeConfig.API_BASE_URL?.trim() || process.env.API_BASE_URL || DEFAULT_API_BASE_URL;
  },
  get useMockAuth(): boolean {
    return nativeConfig.USE_MOCK_AUTH === 'true' || process.env.USE_MOCK_AUTH === 'true';
  },
  get useMockOnboarding(): boolean {
    return (
      nativeConfig.USE_MOCK_ONBOARDING === 'true' ||
      process.env.USE_MOCK_ONBOARDING === 'true' ||
      this.useMockAuth
    );
  },
  get useMockShifts(): boolean {
    return nativeConfig.USE_MOCK_SHIFTS === 'true' || process.env.USE_MOCK_SHIFTS === 'true';
  },
  get useMockAvailability(): boolean {
    return nativeConfig.USE_MOCK_AVAILABILITY === 'true' || process.env.USE_MOCK_AVAILABILITY === 'true';
  },
  get useMockJobBoard(): boolean {
    return nativeConfig.USE_MOCK_JOB_BOARD === 'true' || process.env.USE_MOCK_JOB_BOARD === 'true';
  },
  get useMockWallet(): boolean {
    return nativeConfig.USE_MOCK_WALLET === 'true' || process.env.USE_MOCK_WALLET === 'true';
  },
  get useMockTrustScore(): boolean {
    return (
      nativeConfig.USE_MOCK_TRUST_SCORE === 'true' ||
      process.env.USE_MOCK_TRUST_SCORE === 'true'
    );
  },
  get useMockReviews(): boolean {
    return (
      nativeConfig.USE_MOCK_REVIEWS === 'true' ||
      process.env.USE_MOCK_REVIEWS === 'true'
    );
  },
  get useMockDisputes(): boolean {
    return (
      nativeConfig.USE_MOCK_DISPUTES === 'true' ||
      process.env.USE_MOCK_DISPUTES === 'true'
    );
  },
  get useMockChat(): boolean {
    return (
      nativeConfig.USE_MOCK_CHAT === 'true' ||
      process.env.USE_MOCK_CHAT === 'true'
    );
  },
  get useMockNotifications(): boolean {
    return (
      nativeConfig.USE_MOCK_NOTIFICATIONS === 'true' ||
      process.env.USE_MOCK_NOTIFICATIONS === 'true'
    );
  },
  get useMockCredentials(): boolean {
    return (
      nativeConfig.USE_MOCK_CREDENTIALS === 'true' ||
      process.env.USE_MOCK_CREDENTIALS === 'true' ||
      this.useMockOnboarding
    );
  },
  get mockDepositScenario(): 'full' | 'grace' | 'expired' | 'closing' {
    const s = nativeConfig.MOCK_DEPOSIT_SCENARIO || process.env.MOCK_DEPOSIT_SCENARIO;
    if (s === 'full' || s === 'grace' || s === 'expired' || s === 'closing') {
      return s;
    }
    return 'grace';
  },
  get supportHotline(): string {
    // Không có số mặc định (số bịa khiến điều dưỡng gọi nhầm): chưa cấu hình → '' và màn hình ẩn mục hotline.
    return nativeConfig.SUPPORT_HOTLINE?.trim() || process.env.SUPPORT_HOTLINE?.trim() || '';
  },
  get supportHours(): string {
    return nativeConfig.SUPPORT_HOURS?.trim() || process.env.SUPPORT_HOURS?.trim() || '';
  },
};
