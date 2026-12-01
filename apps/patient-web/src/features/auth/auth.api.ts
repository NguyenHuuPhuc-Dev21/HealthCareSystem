import { apiClient } from '../../lib/api-client';
import type { ApiResponse } from '../../lib/api-client';
import type { AuthUser, RequestOtpResponse, SignedInResponse, VerifyOtpRequest, VerifyOtpResponse } from './auth.types';

/*
 * Lớp chuyển đổi giữa màn hình đăng nhập (SH1/SH2) và backend accounts-otp (BE-1).
 * Backend trả camelCase và đăng nhập theo 2 bước cho người mới:
 *   POST /auth/request-otp     → { expiresInSeconds, resendAfterSeconds, devOtp? }
 *   POST /auth/verify-otp      → { status: 'AUTHENTICATED', user, tokens } | { status: 'REGISTRATION_REQUIRED', registrationToken }
 *                                 | { status: 'SECOND_FACTOR_REQUIRED', … } (Admin — không dùng ở cổng Khách hàng)
 *   POST /auth/complete-registration { registrationToken, fullName, role: 'PATIENT' } → như AUTHENTICATED
 * Dữ liệu mock (src/mocks/auth.handlers.ts, dạng snake_case cũ) vẫn được nhận nguyên.
 */

interface BeUser {
  id: string;
  phone: string;
  fullName: string;
  role: AuthUser['role'];
  kycStatus: AuthUser['kyc_status'];
}

interface BeAuthenticated {
  status: 'AUTHENTICATED';
  user: BeUser;
  tokens: { accessToken: string; refreshToken: string };
}

type BeVerify =
  | BeAuthenticated
  | { status: 'REGISTRATION_REQUIRED'; registrationToken: string; expiresInSeconds: number }
  | { status: 'SECOND_FACTOR_REQUIRED'; challengeToken: string };

const DEV_OTP_KEY = 'dev_otp';

function fail<T>(code: string, message: string): ApiResponse<T> {
  return { success: false, data: null as unknown as T, error: { code, message } } as ApiResponse<T>;
}

function toAuthUser(u: BeUser): AuthUser {
  return { id: u.id, role: u.role, status: 'ACTIVE', kyc_status: u.kycStatus, full_name: u.fullName, phone: u.phone };
}

function signedIn(data: BeAuthenticated): SignedInResponse {
  // refresh token giữ để đăng xuất / làm mới phiên (access token do AuthProvider.signIn lưu)
  localStorage.setItem('refresh_token', data.tokens.refreshToken);
  sessionStorage.removeItem(DEV_OTP_KEY);
  return { access_token: data.tokens.accessToken, user: toAuthUser(data.user) };
}

/** Mã OTP backend trả kèm khi chạy dev (OTP_DEV_ECHO=true) — chưa có nhà cung cấp SMS. */
export function getDevOtp(): string | null {
  return sessionStorage.getItem(DEV_OTP_KEY);
}

/** POST /api/v1/auth/request-otp — gửi OTP 6 số qua SMS / Zalo ZNS. */
export async function requestOtp(phone: string): Promise<ApiResponse<RequestOtpResponse>> {
  const res = await apiClient<Record<string, unknown>>('/auth/request-otp', {
    method: 'POST',
    body: JSON.stringify({ phone }),
  });
  if (!res.success) return res as unknown as ApiResponse<RequestOtpResponse>;
  const d = res.data;
  if ('expires_in_sec' in d) return res as unknown as ApiResponse<RequestOtpResponse>; // mock

  const devOtp = typeof d.devOtp === 'string' ? d.devOtp : null;
  if (devOtp) sessionStorage.setItem(DEV_OTP_KEY, devOtp);
  else sessionStorage.removeItem(DEV_OTP_KEY);
  return {
    ...res,
    data: {
      expires_in_sec: Number(d.expiresInSeconds ?? 300),
      resend_after_sec: Number(d.resendAfterSeconds ?? 60),
      // Backend chỉ biết số mới ở bước xác thực (REGISTRATION_REQUIRED) → hỏi vai trò sau khi nhập mã.
      is_new_user: false,
    },
  };
}

/**
 * POST /api/v1/auth/verify-otp — xác thực OTP.
 * Kết quả: đăng nhập xong (`access_token` + `user`), hoặc số mới → `registration_token` để hoàn tất đăng ký.
 */
export async function verifyOtp(payload: VerifyOtpRequest): Promise<ApiResponse<VerifyOtpResponse>> {
  const res = await apiClient<Record<string, unknown>>('/auth/verify-otp', {
    method: 'POST',
    // `role` chỉ dùng cho mock cũ; backend thật hỏi vai trò ở bước complete-registration
    body: JSON.stringify(
      import.meta.env.VITE_USE_MOCK === 'true' ? payload : { phone: payload.phone, otp: payload.otp }
    ),
  });
  if (!res.success) return res as unknown as ApiResponse<VerifyOtpResponse>;
  if ('access_token' in res.data) return res as unknown as ApiResponse<VerifyOtpResponse>; // mock

  const d = res.data as unknown as BeVerify;
  if (d.status === 'AUTHENTICATED') return { ...res, data: signedIn(d) };
  if (d.status === 'REGISTRATION_REQUIRED') return { ...res, data: { registration_token: d.registrationToken } };
  return fail('WRONG_PORTAL_ADMIN', 'Tài khoản Admin vui lòng đăng nhập tại Admin Portal.');
}

/** POST /api/v1/auth/complete-registration — số mới đăng ký làm Khách hàng (cần họ tên, ≥ 2 ký tự). */
export async function completeRegistration(registrationToken: string, fullName: string): Promise<ApiResponse<SignedInResponse>> {
  const res = await apiClient<BeAuthenticated>('/auth/complete-registration', {
    method: 'POST',
    body: JSON.stringify({ registrationToken, fullName: fullName.trim(), role: 'PATIENT' }),
  });
  if (!res.success) return res as unknown as ApiResponse<SignedInResponse>;
  return { ...res, data: signedIn(res.data) };
}
