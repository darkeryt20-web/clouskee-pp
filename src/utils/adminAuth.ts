import {auth} from '../lib/firebase';
import {supabase} from '../lib/supabase';

export const ADMIN_REDIRECT_NOTICE_KEY = 'clouskee_admin_redirect_notice';

export interface AdminVerifyResponse {
  authorized: boolean;
  code?: string;
  profile_id?: string;
  username?: string;
  error?: string;
}

/**
 * Retrieves an active cryptographic Bearer token (Supabase Auth session JWT
 * or Firebase Auth ID token) and verifies administrator privileges strictly
 * server-side via `POST /api/admin/verify`.
 */
export async function verifyAdminSessionWithServer(): Promise<AdminVerifyResponse> {
  try {
    let bearerToken = '';

    if (supabase) {
      try {
        const {data} = await supabase.auth.getSession();
        if (data.session?.access_token) {
          bearerToken = data.session.access_token;
        }
      } catch {
        // Fall back to Firebase token lookup
      }
    }

    if (!bearerToken && auth?.currentUser) {
      try {
        bearerToken = await auth.currentUser.getIdToken(false);
      } catch {
        bearerToken = '';
      }
    }

    if (!bearerToken) {
      return {
        authorized: false,
        code: 'unauthorized',
        error: 'Your session expired. Please sign in again.',
      };
    }

    const response = await fetch('/api/admin/verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bearerToken}`,
      },
      body: JSON.stringify({}),
    });

    const data = (await response
      .json()
      .catch(() => null)) as AdminVerifyResponse | null;

    if (!response.ok || !data || data.authorized !== true) {
      return {
        authorized: false,
        code: data?.code || `http_${response.status}`,
        error:
          data?.error ||
          'Administrator verification failed. Session has been locked.',
      };
    }

    return {
      authorized: true,
      profile_id: data.profile_id,
      username: data.username,
    };
  } catch {
    return {
      authorized: false,
      code: 'network_error',
      error: 'Unable to verify administrator session due to a network error.',
    };
  }
}

export function setAdminRedirectNotice(message: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(ADMIN_REDIRECT_NOTICE_KEY, message);
  } catch {
    // Ignore storage restrictions
  }
}

export function consumeAdminRedirectNotice(): string {
  if (typeof window === 'undefined') return '';
  try {
    const val = window.sessionStorage.getItem(ADMIN_REDIRECT_NOTICE_KEY) || '';
    if (val) {
      window.sessionStorage.removeItem(ADMIN_REDIRECT_NOTICE_KEY);
    }
    return val;
  } catch {
    return '';
  }
}
