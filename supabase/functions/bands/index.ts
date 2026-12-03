// Supabase Edge Function: bands (fitness band sync: WHOOP for now)
//
// One file so it can be pasted into the Supabase dashboard editor.
// Turn OFF "Enforce JWT verification" for this function: WHOOP sends the
// browser back to it after the user allows access, without a Supabase token.
// Every call from the app is still checked here.
//
// The app calls (Authorization: Bearer <supabase user access token>):
//   POST { action: "status" }
//     -> { providers: [{ id: "whoop", ready: true, connected: true, connectedAt }] }
//   POST { action: "start", provider: "whoop", returnTo: "https://.../devices" }
//     -> { url }  (open it; the band's sign-in page comes back to this function)
//   POST { action: "vitals" }
//     -> { whoop?: Vitals }   (latest recovery, today's strain, last night's sleep)
//   POST { action: "disconnect", provider: "whoop" } -> { ok: true }
//
// WHOOP sends the browser here (GET ?code=&state=) after the user allows
// access. This function swaps the code for tokens, saves them, and sends the
// browser back to the app's Devices screen.
//
// Secrets (Supabase dashboard > Edge Functions > Secrets):
//   WHOOP_CLIENT_ID, WHOOP_CLIENT_SECRET
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically.
// In the WHOOP developer dashboard, the app's Redirect URL must be this
// function's URL exactly: https://<project>.supabase.co/functions/v1/bands

import { createClient } from 'npm:@supabase/supabase-js@2.119.2';

const VERSION = 'bands v1';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});
const CALLBACK_URL = `${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/bands`;

const WHOOP_ID = (Deno.env.get('WHOOP_CLIENT_ID') ?? '').trim();
const WHOOP_SECRET = (Deno.env.get('WHOOP_CLIENT_SECRET') ?? '').trim();
const WHOOP_AUTH = 'https://api.prod.whoop.com/oauth/oauth2/auth';
const WHOOP_TOKEN = 'https://api.prod.whoop.com/oauth/oauth2/token';
const WHOOP_API = 'https://api.prod.whoop.com/developer';
const WHOOP_SCOPES = 'offline read:recovery read:cycles read:sleep read:workout';

const STATE_TTL_MS = 15 * 60_000;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify({ ...body, version: VERSION }), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });

const redirect = (to: string) => new Response(null, { status: 302, headers: { Location: to } });

async function signedInUser(req: Request) {
  const token = req.headers.get('Authorization')?.replace('Bearer ', '') ?? '';
  if (!token) return null;
  const { data } = await admin.auth.getUser(token);
  return data?.user ?? null;
}

/**
 * Where the browser may be sent back to: the website (any Vercel preview or
 * production URL), a local dev server, or the phone app's own link scheme.
 * Anything else is refused so this can't be used to bounce people elsewhere.
 */
function safeReturnTo(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 500) return null;
  try {
    const u = new URL(raw);
    if (u.protocol === 'https:' && u.hostname.endsWith('.vercel.app')) return u.toString();
    if (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1')) return u.toString();
    if (u.protocol === 'nutrisnap:' || u.protocol === 'exp:') return u.toString();
    const extra = (Deno.env.get('APP_ORIGINS') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    if (extra.includes(u.origin)) return u.toString();
  } catch {
    // not a URL
  }
  return null;
}

function withParams(url: string, params: Record<string, string>) {
  const u = new URL(url);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  return u.toString();
}

/** WHOOP wants a state of exactly eight characters. */
function newState() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

type TokenResponse = { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; error?: string; error_description?: string };

async function whoopToken(params: Record<string, string>): Promise<TokenResponse & { status: number }> {
  const res = await fetch(WHOOP_TOKEN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: WHOOP_ID, client_secret: WHOOP_SECRET, ...params }),
  });
  const body = (await res.json().catch(() => ({}))) as TokenResponse;
  return { ...body, status: res.status };
}

async function saveTokens(userId: string, t: TokenResponse) {
  return admin.from('band_connections').upsert(
    {
      user_id: userId,
      provider: 'whoop',
      access_token: t.access_token,
      refresh_token: t.refresh_token ?? null,
      expires_at: new Date(Date.now() + (t.expires_in ?? 3600) * 1000).toISOString(),
      scope: t.scope ?? null,
      connected_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,provider' },
  );
}

type Conn = { access_token: string; refresh_token: string | null; expires_at: string };

/**
 * A working WHOOP access token for this user, refreshing it when it is about
 * to expire. WHOOP replaces the refresh token on every refresh, so the update
 * only goes through if nobody else refreshed first; if someone did, their
 * new token is used instead.
 */
async function whoopAccess(userId: string): Promise<string | null> {
  const { data } = await admin
    .from('band_connections')
    .select('access_token, refresh_token, expires_at')
    .eq('user_id', userId)
    .eq('provider', 'whoop')
    .maybeSingle();
  const conn = data as Conn | null;
  if (!conn) return null;
  if (new Date(conn.expires_at).getTime() - Date.now() > 60_000) return conn.access_token;
  if (!conn.refresh_token) return null;

  const t = await whoopToken({ grant_type: 'refresh_token', refresh_token: conn.refresh_token, scope: 'offline' });
  if (!t.access_token) {
    // Another request may have refreshed at the same moment.
    const { data: again } = await admin
      .from('band_connections')
      .select('access_token, expires_at')
      .eq('user_id', userId)
      .eq('provider', 'whoop')
      .maybeSingle();
    if (again && new Date(again.expires_at).getTime() > Date.now()) return again.access_token;
    return null;
  }
  await admin
    .from('band_connections')
    .update({
      access_token: t.access_token,
      refresh_token: t.refresh_token ?? conn.refresh_token,
      expires_at: new Date(Date.now() + (t.expires_in ?? 3600) * 1000).toISOString(),
    })
    .eq('user_id', userId)
    .eq('provider', 'whoop')
    .eq('refresh_token', conn.refresh_token);
  return t.access_token;
}

async function whoopGet<T>(token: string, path: string): Promise<T | null> {
  const res = await fetch(`${WHOOP_API}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) return null;
  return (await res.json()) as T;
}

type Page<T> = { records?: T[] };
type Recovery = {
  created_at: string;
  score_state: string;
  score?: {
    recovery_score?: number;
    resting_heart_rate?: number;
    hrv_rmssd_milli?: number;
    spo2_percentage?: number;
    skin_temp_celsius?: number;
  };
};
type Cycle = {
  start: string;
  end?: string | null;
  score_state: string;
  score?: { strain?: number; kilojoule?: number; average_heart_rate?: number; max_heart_rate?: number };
};
type Sleep = {
  start: string;
  end: string;
  nap: boolean;
  score_state: string;
  score?: {
    stage_summary?: {
      total_light_sleep_time_milli?: number;
      total_slow_wave_sleep_time_milli?: number;
      total_rem_sleep_time_milli?: number;
    };
    sleep_performance_percentage?: number;
    respiratory_rate?: number;
  };
};

const round = (n: number | undefined, d = 0) => (n == null ? null : Math.round(n * 10 ** d) / 10 ** d);

async function whoopVitals(userId: string) {
  const token = await whoopAccess(userId);
  if (!token) return { error: 'reconnect' };
  const [rec, cyc, slp] = await Promise.all([
    whoopGet<Page<Recovery>>(token, '/v2/recovery?limit=1'),
    whoopGet<Page<Cycle>>(token, '/v2/cycle?limit=1'),
    whoopGet<Page<Sleep>>(token, '/v2/activity/sleep?limit=5'),
  ]);
  if (!rec && !cyc && !slp) return { error: 'whoop_unavailable' };

  const r = rec?.records?.find((x) => x.score_state === 'SCORED');
  const c = cyc?.records?.[0];
  const s = slp?.records?.find((x) => !x.nap && x.score_state === 'SCORED');
  const stages = s?.score?.stage_summary;
  const sleepMs = stages
    ? (stages.total_light_sleep_time_milli ?? 0) +
      (stages.total_slow_wave_sleep_time_milli ?? 0) +
      (stages.total_rem_sleep_time_milli ?? 0)
    : null;

  return {
    recovery: r
      ? {
          at: r.created_at,
          score: round(r.score?.recovery_score),
          restingHr: round(r.score?.resting_heart_rate),
          hrv: round(r.score?.hrv_rmssd_milli),
          spo2: round(r.score?.spo2_percentage, 1),
          skinTempC: round(r.score?.skin_temp_celsius, 1),
        }
      : null,
    day: c
      ? {
          start: c.start,
          ongoing: !c.end,
          strain: round(c.score?.strain, 1),
          // WHOOP counts all energy used today, resting included.
          kcal: c.score?.kilojoule != null ? Math.round(c.score.kilojoule / 4.184) : null,
          avgHr: round(c.score?.average_heart_rate),
          maxHr: round(c.score?.max_heart_rate),
        }
      : null,
    sleep: s
      ? {
          end: s.end,
          hours: sleepMs != null ? round(sleepMs / 3_600_000, 1) : null,
          performance: round(s.score?.sleep_performance_percentage),
          respiratoryRate: round(s.score?.respiratory_rate, 1),
        }
      : null,
    fetchedAt: new Date().toISOString(),
  };
}

/** WHOOP sends the browser here after the user allows (or refuses) access. */
async function handleCallback(url: URL) {
  const state = url.searchParams.get('state') ?? '';
  const code = url.searchParams.get('code');
  const { data: row } = await admin.from('band_oauth_states').select('*').eq('state', state).maybeSingle();
  if (!row) return json({ error: 'This link has expired. Go back to NutriSnap and tap Connect again.' }, 400);
  await admin.from('band_oauth_states').delete().eq('state', state);
  // Clean up any old unused codes too.
  await admin.from('band_oauth_states').delete().lt('created_at', new Date(Date.now() - STATE_TTL_MS).toISOString());

  const back = (params: Record<string, string>) => redirect(withParams(row.return_to, params));
  if (Date.now() - new Date(row.created_at).getTime() > STATE_TTL_MS) return back({ band_error: 'expired' });
  if (!code) return back({ band_error: url.searchParams.get('error') ?? 'cancelled' });

  const t = await whoopToken({ grant_type: 'authorization_code', code, redirect_uri: CALLBACK_URL });
  if (!t.access_token) return back({ band_error: t.error_description ?? t.error ?? `token_${t.status}` });
  const { error } = await saveTokens(row.user_id, t);
  if (error) return back({ band_error: 'save_failed' });
  return back({ connected: row.provider });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const url = new URL(req.url);

  if (req.method === 'GET') {
    if (url.searchParams.has('state')) return handleCallback(url);
    // Opening the function URL in a browser shows the version and setup state.
    return json({ ok: true, whoop: WHOOP_ID && WHOOP_SECRET ? 'ready' : 'secrets missing', redirectUrl: CALLBACK_URL });
  }
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const user = await signedInUser(req);
  if (!user) return json({ error: 'unauthorized' }, 401);
  const body = (await req.json().catch(() => ({}))) as { action?: string; provider?: string; returnTo?: string };

  if (body.action === 'status') {
    const { data, error } = await admin
      .from('band_connections')
      .select('provider, connected_at')
      .eq('user_id', user.id);
    if (error) return json({ error: 'setup_sql_missing', detail: error.message }, 503);
    const whoop = data?.find((d) => d.provider === 'whoop');
    return json({
      providers: [{ id: 'whoop', ready: Boolean(WHOOP_ID && WHOOP_SECRET), connected: Boolean(whoop), connectedAt: whoop?.connected_at ?? null }],
    });
  }

  if (body.action === 'start') {
    if (body.provider !== 'whoop') return json({ error: 'unknown_provider' }, 400);
    if (!WHOOP_ID || !WHOOP_SECRET) return json({ error: 'whoop_secrets_missing' }, 503);
    const returnTo = safeReturnTo(body.returnTo);
    if (!returnTo) return json({ error: 'bad_return_url' }, 400);
    const state = newState();
    const { error } = await admin
      .from('band_oauth_states')
      .insert({ state, user_id: user.id, provider: 'whoop', return_to: returnTo });
    if (error) return json({ error: 'setup_sql_missing', detail: error.message }, 503);
    const auth = new URL(WHOOP_AUTH);
    auth.search = new URLSearchParams({
      response_type: 'code',
      client_id: WHOOP_ID,
      redirect_uri: CALLBACK_URL,
      scope: WHOOP_SCOPES,
      state,
    }).toString();
    return json({ url: auth.toString() });
  }

  if (body.action === 'vitals') {
    const { data } = await admin.from('band_connections').select('provider').eq('user_id', user.id);
    if (!data?.some((d) => d.provider === 'whoop')) return json({});
    return json({ whoop: await whoopVitals(user.id) });
  }

  if (body.action === 'disconnect') {
    if (body.provider !== 'whoop') return json({ error: 'unknown_provider' }, 400);
    const token = await whoopAccess(user.id).catch(() => null);
    // Also tell WHOOP to forget the access (best effort).
    if (token) await fetch(`${WHOOP_API}/v2/user/access`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }).catch(() => null);
    await admin.from('band_connections').delete().eq('user_id', user.id).eq('provider', 'whoop');
    return json({ ok: true });
  }

  return json({ error: 'unknown_action' }, 400);
});
