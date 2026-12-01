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
    return nativeConfig.USE_MOCK_SHIFTS !== 'false' && process.env.USE_MOCK_SHIFTS !== 'false';
  },
  get useMockAvailability(): boolean {
    return nativeConfig.USE_MOCK_AVAILABILITY !== 'false' && process.env.USE_MOCK_AVAILABILITY !== 'false';
  },
  get useMockJobBoard(): boolean {
    return nativeConfig.USE_MOCK_JOB_BOARD !== 'false' && process.env.USE_MOCK_JOB_BOARD !== 'false';
  },
  get useMockWallet(): boolean {
    return nativeConfig.USE_MOCK_WALLET !== 'false' && process.env.USE_MOCK_WALLET !== 'false';
  },
  get useMockTrustScore(): boolean {
    return (
      nativeConfig.USE_MOCK_TRUST_SCORE !== 'false' &&
      process.env.USE_MOCK_TRUST_SCORE !== 'false'
    );
  },
  get useMockReviews(): boolean {
    return (
      nativeConfig.USE_MOCK_REVIEWS !== 'false' &&
      process.env.USE_MOCK_REVIEWS !== 'false'
    );
  },
  get useMockDisputes(): boolean {
    return (
      nativeConfig.USE_MOCK_DISPUTES !== 'false' &&
      process.env.USE_MOCK_DISPUTES !== 'false'
    );
  },
  get useMockChat(): boolean {
    return (
      nativeConfig.USE_MOCK_CHAT !== 'false' &&
      process.env.USE_MOCK_CHAT !== 'false'
    );
  },
  get useMockNotifications(): boolean {
    return (
      nativeConfig.USE_MOCK_NOTIFICATIONS !== 'false' &&
      process.env.USE_MOCK_NOTIFICATIONS !== 'false'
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
