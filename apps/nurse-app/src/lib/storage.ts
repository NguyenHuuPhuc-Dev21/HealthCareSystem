import EncryptedStorage from 'react-native-encrypted-storage';
import { PLATFORM_POLICY_VERSION, type SessionData } from '@healthcare-system/shared';

const ACCESS_TOKEN_KEY = 'carenest_access_token';
const REFRESH_TOKEN_KEY = 'carenest_refresh_token';
const SESSION_KEY = 'carenest_nurse_session';
const POLICY_ACCEPTANCE_KEY = 'carenest_nurse_policy_pending';

export async function saveAccessToken(token: string | null): Promise<void> {
  try {
    if (token) {
      await EncryptedStorage.setItem(ACCESS_TOKEN_KEY, token);
    } else {
      await EncryptedStorage.removeItem(ACCESS_TOKEN_KEY);
    }
  } catch {
    // Fallback gracefully in Jest / non-native test environments
  }
}

export async function loadAccessToken(): Promise<string | null> {
  try {
    return await EncryptedStorage.getItem(ACCESS_TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function saveRefreshToken(token: string | null): Promise<void> {
  try {
    if (token) {
      await EncryptedStorage.setItem(REFRESH_TOKEN_KEY, token);
    } else {
      await EncryptedStorage.removeItem(REFRESH_TOKEN_KEY);
    }
  } catch {
    // Fallback gracefully in Jest / non-native test environments
  }
}

export async function loadRefreshToken(): Promise<string | null> {
  try {
    return await EncryptedStorage.getItem(REFRESH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function saveSession(session: SessionData | null): Promise<void> {
  try {
    if (!session) {
      await EncryptedStorage.removeItem(SESSION_KEY);
      await EncryptedStorage.removeItem(ACCESS_TOKEN_KEY);
      await EncryptedStorage.removeItem(REFRESH_TOKEN_KEY);
      return;
    }
    await EncryptedStorage.setItem(SESSION_KEY, JSON.stringify(session));
    await EncryptedStorage.setItem(ACCESS_TOKEN_KEY, session.token);
    if (session.refreshToken) {
      await EncryptedStorage.setItem(REFRESH_TOKEN_KEY, session.refreshToken);
    }
  } catch {
    // Ignore when native encrypted storage is unavailable in unit tests
  }
}

export async function loadSession(): Promise<SessionData | null> {
  try {
    const raw = await EncryptedStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as SessionData) : null;
  } catch {
    return null;
  }
}

export async function loadPolicyAcceptance(
  version: string = PLATFORM_POLICY_VERSION
): Promise<boolean> {
  try {
    const raw = await EncryptedStorage.getItem(POLICY_ACCEPTANCE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { version?: string; acceptedAt?: string };
    return parsed?.version === version && Boolean(parsed?.acceptedAt);
  } catch {
    return false;
  }
}

export async function savePolicyAcceptance(
  version: string = PLATFORM_POLICY_VERSION
): Promise<void> {
  try {
    await EncryptedStorage.setItem(
      POLICY_ACCEPTANCE_KEY,
      JSON.stringify({ version, acceptedAt: new Date().toISOString() })
    );
  } catch {
    // Ignore when native encrypted storage is unavailable in unit tests
  }
}



const LARGE_FONT_KEY = 'carenest_nurse_large_font';

export async function loadLargeFontPreference(): Promise<boolean> {
  try {
    const raw = await EncryptedStorage.getItem(LARGE_FONT_KEY);
    return raw === 'true';
  } catch {
    return false;
  }
}

export async function saveLargeFontPreference(enabled: boolean): Promise<void> {
  try {
    await EncryptedStorage.setItem(LARGE_FONT_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}
