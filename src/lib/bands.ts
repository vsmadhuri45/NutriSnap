/**
 * Fitness band sync. The "bands" edge function holds the band sign-in tokens
 * and fetches vitals; the app only ever sees the summary numbers.
 *
 * WHOOP works from the website and the phone app (web sign-in).
 * Apple Watch (Apple Health) and Android phones (Health Connect) can only be
 * read by the installed phone app, so they come with the mobile build.
 * Fitbit and Pixel Watch moved to Google's new Health API in November 2026
 * and are next.
 */
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { accessToken } from '@/lib/backend';
import { BANDS_URL } from '@/lib/supabase';

export type BandId = 'whoop';

export type BandStatus = { id: BandId; ready: boolean; connected: boolean; connectedAt: string | null };

export type WhoopVitals = {
  recovery: {
    at: string;
    score: number | null;
    restingHr: number | null;
    hrv: number | null;
    spo2: number | null;
    skinTempC: number | null;
  } | null;
  day: {
    start: string;
    ongoing: boolean;
    strain: number | null;
    kcal: number | null;
    avgHr: number | null;
    maxHr: number | null;
  } | null;
  sleep: { end: string; hours: number | null; performance: number | null; respiratoryRate: number | null } | null;
  fetchedAt: string;
};

export type Vitals = { whoop?: WhoopVitals | { error: string } };

export const bandsAvailable = Boolean(BANDS_URL);

/** Plain-English messages for errors the function can return. */
const MESSAGES: Record<string, string> = {
  setup_sql_missing: 'Band sync is not set up yet (the setup-bands SQL has not been run).',
  whoop_secrets_missing: 'WHOOP is not set up yet (its keys are missing in Supabase).',
  unauthorized: 'Please sign in again, then retry.',
  bad_return_url: 'This site address is not allowed to connect bands.',
  reconnect: 'WHOOP access has expired. Tap Disconnect, then Connect again.',
  whoop_unavailable: 'WHOOP did not answer. Try again in a minute.',
  access_denied: 'You chose not to allow access in WHOOP.',
  cancelled: 'Connecting was cancelled.',
  expired: 'That took too long. Tap Connect again.',
};

export const bandMessage = (code: string) => MESSAGES[code] ?? `Something went wrong (${code}).`;

async function call<T>(body: Record<string, unknown>): Promise<T> {
  if (!BANDS_URL) throw new Error('Band sync needs the app to be connected to Supabase.');
  const token = await accessToken();
  if (!token) throw new Error(MESSAGES.unauthorized);
  let res: Response;
  try {
    res = await fetch(BANDS_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Band sync is not set up yet (the "bands" function is not deployed).');
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (res.status === 404) throw new Error('Band sync is not set up yet (the "bands" function is not deployed).');
  if (!res.ok) throw new Error(bandMessage(String(data.error ?? `HTTP ${res.status}`)));
  return data as T;
}

export async function fetchBandStatus(): Promise<BandStatus[]> {
  const r = await call<{ providers: BandStatus[] }>({ action: 'status' });
  return r.providers ?? [];
}

export async function fetchVitals(): Promise<Vitals> {
  return call<Vitals>({ action: 'vitals' });
}

export async function disconnectBand(id: BandId) {
  await call({ action: 'disconnect', provider: id });
}

/** Where the band's sign-in sends people back to: the Devices screen. */
function returnUrl() {
  if (Platform.OS === 'web') return `${window.location.origin}/devices`;
  return Linking.createURL('devices');
}

/**
 * Start connecting a band. Web: the page goes to the band's sign-in and comes
 * back to /devices?connected=whoop, so this returns 'redirecting'.
 * Phone: opens an in-app browser and returns the result here.
 */
export async function connectBand(id: BandId): Promise<'redirecting' | 'connected' | { error: string }> {
  const back = returnUrl();
  const { url } = await call<{ url: string }>({ action: 'start', provider: id, returnTo: back });
  if (Platform.OS === 'web') {
    window.location.assign(url);
    return 'redirecting';
  }
  const res = await WebBrowser.openAuthSessionAsync(url, back);
  if (res.type !== 'success') return { error: bandMessage('cancelled') };
  const q = new URL(res.url).searchParams;
  if (q.get('connected')) return 'connected';
  return { error: bandMessage(q.get('band_error') ?? 'cancelled') };
}

/** Recovery zone colours, the way WHOOP shows them. */
export function recoveryZone(score: number): 'green' | 'yellow' | 'red' {
  if (score >= 67) return 'green';
  if (score >= 34) return 'yellow';
  return 'red';
}

/** "1 h 5 min ago" style label for when the data was measured. */
export function ago(iso: string) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}
