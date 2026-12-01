/**
 * Unified API Client for Admin Web Portal
 * Base URL: /api/v1
 */

import { getAccessToken, getRefreshToken, notifyUnauthorized, saveAccessToken, saveRefreshToken } from './session';

const API_BASE_URL = '/api/v1';

let refreshing: Promise<string | null> | null = null;

/**
 * POST /auth/refresh — đổi refresh token lấy cặp token mới (refresh token dùng một lần, backend xoay vòng).
 * Gọi đồng thời nhiều lần chỉ gửi một request. Trả access token mới, hoặc null nếu phiên đã hết / bị thu hồi.
 */
export function refreshSession(): Promise<string | null> {
  if (refreshing) return refreshing;
  const refreshToken = getRefreshToken();
  if (!refreshToken) return Promise.resolve(null);
  refreshing = (async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) return null;
      const body = (await res.json()) as { data?: { tokens?: { accessToken: string; refreshToken: string } } };
      const tokens = body.data?.tokens;
      if (!tokens) return null;
      saveAccessToken(tokens.accessToken);
      saveRefreshToken(tokens.refreshToken);
      return tokens.accessToken;
    } catch {
      return null;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

export interface ApiError {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  error?: ApiError;
}

export async function apiClient<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const token = getAccessToken();
  const headers = new Headers(options.headers || {});

  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });
  } catch {
    // Mất mạng, backend chưa chạy, CORS...
    return {
      success: false,
      data: null as unknown as T,
      error: {
        code: 'NETWORK_ERROR',
        message: 'Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.',
      },
    };
  }

  // Access token (15 phút) hết hạn → làm mới bằng refresh token rồi thử lại 1 lần (không áp dụng cho API đăng nhập)
  if (response.status === 401 && token && !endpoint.startsWith('/auth/')) {
    const fresh = await refreshSession();
    if (fresh) {
      headers.set('Authorization', `Bearer ${fresh}`);
      try {
        response = await fetch(`${API_BASE_URL}${endpoint}`, { ...options, headers });
      } catch {
        return {
          success: false,
          data: null as unknown as T,
          error: { code: 'NETWORK_ERROR', message: 'Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.' },
        };
      }
    }
  }

  if (!response.ok) {
    // Vẫn 401 sau khi đã thử làm mới → phiên hết hạn / bị thu hồi, báo cho AuthProvider đăng xuất
    if (response.status === 401 && token) {
      notifyUnauthorized();
    }

    const errorBody = await response.json().catch(() => ({}));
    return {
      success: false,
      data: null as unknown as T,
      error: {
        code: errorBody.error?.code || `HTTP_${response.status}`,
        message: errorBody.error?.message || response.statusText,
        details: errorBody.error?.details,
      },
    };
  }

  return response.json();
}
