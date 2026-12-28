import {createClient} from '@supabase/supabase-js';
import {
  applyStrictCorsAndMethod,
  enforceRateLimit,
  getHeaderValue,
  parseValidatedJsonBody,
  type VercelRequestLike,
  type VercelResponseLike,
} from '../_security.ts';

interface VerifyAdminResult {
  status: number;
  body: {
    authorized: boolean;
    code?: string;
    profile_id?: string;
    username?: string;
    error?: string;
  };
}

interface AdminProfileRow {
  id: string;
  username: string | null;
  is_admin: boolean | null;
}

function getServerSupabaseAdmin() {
  const supabaseUrl = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');
  const serviceKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    ''
  ).trim();

  if (!supabaseUrl || !serviceKey) return null;
  return createClient(supabaseUrl, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

async function verifyFirebaseIdToken(
  token: string,
): Promise<{uid: string; email: string | null} | null> {
  const apiKey = (
    process.env.FIREBASE_WEB_API_KEY ||
    process.env.VITE_FIREBASE_API_KEY ||
    ''
  ).trim();
  if (!apiKey || !token) return null;

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({idToken: token}),
      },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      users?: Array<{localId?: string; email?: string}>;
    };
    const user = json.users?.[0];
    if (!user?.localId) return null;
    return {uid: user.localId, email: user.email ?? null};
  } catch {
    return null;
  }
}

export async function processAdminVerify(
  authorizationHeader: string | undefined,
): Promise<VerifyAdminResult> {
  const bearer = authorizationHeader?.startsWith('Bearer ')
    ? authorizationHeader.slice(7).trim()
    : '';

  if (!bearer || bearer.length > 8192) {
    return {
      status: 401,
      body: {
        authorized: false,
        code: 'unauthorized',
        error: 'Missing or invalid Bearer token.',
      },
    };
  }

  const supabaseAdmin = getServerSupabaseAdmin();
  if (!supabaseAdmin) {
    return {
      status: 500,
      body: {
        authorized: false,
        code: 'server_error',
        error: 'Server authentication service is unavailable.',
      },
    };
  }

  // 1. Primary: Verify JWT via Supabase Auth Admin client
  let matchedRow: AdminProfileRow | null = null;
  let identityVerified = false;

  try {
    const {data: userData, error: userError} =
      await supabaseAdmin.auth.getUser(bearer);
    const supaUser = userData?.user;
    if (!userError && supaUser) {
      identityVerified = true;

      // Lookup profile linked to Supabase Auth user ID or verified email
      const byIdRes = await supabaseAdmin
        .from('profiles')
        .select('id, username, is_admin')
        .eq('id', supaUser.id)
        .maybeSingle();

      if (!byIdRes.error && byIdRes.data) {
        matchedRow = byIdRes.data as AdminProfileRow;
      } else if (supaUser.email) {
        const byEmailRes = await supabaseAdmin
          .from('profiles')
          .select('id, username, is_admin')
          .eq('email', supaUser.email)
          .maybeSingle();
        if (!byEmailRes.error && byEmailRes.data) {
          matchedRow = byEmailRes.data as AdminProfileRow;
        }
      }
    }
  } catch {
    // Fall through to Firebase JWT check if Supabase getUser throws
  }

  // 2. Fallback: Verify Firebase Auth ID token for Clouskee PP Firebase accounts
  if (!identityVerified) {
    const firebaseIdentity = await verifyFirebaseIdToken(bearer);
    if (firebaseIdentity) {
      identityVerified = true;
      const byUidRes = await supabaseAdmin
        .from('profiles')
        .select('id, username, is_admin')
        .eq('firebase_uid', firebaseIdentity.uid)
        .maybeSingle();

      if (!byUidRes.error && byUidRes.data) {
        matchedRow = byUidRes.data as AdminProfileRow;
      }
    }
  }

  if (!identityVerified) {
    return {
      status: 401,
      body: {
        authorized: false,
        code: 'unauthorized',
        error: 'Session token could not be verified.',
      },
    };
  }

  if (!matchedRow || matchedRow.is_admin !== true) {
    return {
      status: 403,
      body: {
        authorized: false,
        code: 'forbidden',
        error: 'Administrator privileges required.',
      },
    };
  }

  return {
    status: 200,
    body: {
      authorized: true,
      profile_id: matchedRow.id,
      username: matchedRow.username ?? undefined,
    },
  };
}

export default async function handler(
  req: VercelRequestLike,
  res: VercelResponseLike,
) {
  if (!applyStrictCorsAndMethod(req, res, ['POST'])) {
    return;
  }

  const allowedRate = await enforceRateLimit(req, res, {
    endpointKey: 'admin-verify',
    maxRequests: 5,
    windowMs: 60_000,
  });
  if (!allowedRate) {
    return;
  }

  const validatedBody = parseValidatedJsonBody(req, res);
  if (!validatedBody) {
    return;
  }

  const authHeader = getHeaderValue(req.headers, 'authorization');

  try {
    const result = await processAdminVerify(authHeader);
    res.status(result.status).json(result.body);
  } catch {
    res.status(500).json({
      authorized: false,
      code: 'server_error',
      error: 'Unable to verify administrator session.',
    });
  }
}
