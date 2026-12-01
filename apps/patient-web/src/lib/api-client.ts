/**
 * Unified API Client for Patient Web
 * Base URL: /api/v1
 */

import { getAccessToken, getRefreshToken, notifyUnauthorized, saveTokens } from './session';

const API_BASE_URL = '/api/v1';

/*
 * Access token sống ACCESS_TOKEN_TTL_MINUTES (mặc định 15 phút). Khi bị 401 mà còn refresh token thì gọi
 * POST /auth/refresh (refresh token dùng 1 lần, backend trả cặp mới) rồi gửi lại request đúng 1 lần.
 * Nhiều request cùng 401 dùng chung một lần refresh.
 */
let refreshing: Promise<string | null> | null = null;

function refreshAccessToken(): Promise<string | null> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    const refreshToken = getRefreshToken();
    if (!refreshToken) return null;
    try {
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as { success?: boolean; data?: { tokens?: { accessToken?: string; refreshToken?: string } } };
      const tokens = json.data?.tokens;
      if (!json.success || !tokens?.accessToken) return null;
      saveTokens(tokens.accessToken, tokens.refreshToken);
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

  // Access token hết hạn → làm mới phiên rồi thử lại 1 lần (không áp dụng cho các API đăng nhập)
  if (response.status === 401 && token && !endpoint.startsWith('/auth/')) {
    const fresh = await refreshAccessToken();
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
    // Vẫn 401 (không làm mới được phiên) → phiên hết hạn / bị thu hồi, báo cho AuthProvider đăng xuất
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
