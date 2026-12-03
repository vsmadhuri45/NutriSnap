import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/**
 * Supabase client, or null when .env isn't filled in (the app then runs in
 * demo mode with everything stored on the device).
 */
export const supabase: SupabaseClient | null =
  url && key && !url.includes('YOUR-PROJECT')
    ? createClient(url, key, {
        auth: {
          storage: AsyncStorage,
          autoRefreshToken: true,
          persistSession: true,
          // PKCE: Google sign-in comes back with ?code=..., which the client
          // exchanges itself. On the web it reads the code from the page URL.
          flowType: 'pkce',
          detectSessionInUrl: Platform.OS === 'web',
        },
      })
    : null;

/** Backend function URL: explicit override, else derived from the project URL. */
export const ANALYZE_URL =
  process.env.EXPO_PUBLIC_ANALYZE_URL && !process.env.EXPO_PUBLIC_ANALYZE_URL.includes('YOUR-PROJECT')
    ? process.env.EXPO_PUBLIC_ANALYZE_URL
    : supabase && url
      ? `${url.replace(/\/$/, '')}/functions/v1/analyze-meal`
      : undefined;

/** Payments function (Razorpay orders and verification), derived from the project URL. */
export const PAYMENTS_URL = supabase && url ? `${url.replace(/\/$/, '')}/functions/v1/payments` : undefined;

/** Fitness band sync function (WHOOP sign-in and vitals), derived from the project URL. */
export const BANDS_URL = supabase && url ? `${url.replace(/\/$/, '')}/functions/v1/bands` : undefined;

// Keep the session fresh only while the app is open (Supabase's recommended setup for React Native).
if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (s) => {
    if (s === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/** Why the app is in demo mode, for the profile screen (no secret values shown). */
export function setupProblem() {
  const missing = [];
  if (!url || url.includes('YOUR-PROJECT')) missing.push('EXPO_PUBLIC_SUPABASE_URL');
  if (!key) missing.push('EXPO_PUBLIC_SUPABASE_ANON_KEY');
  return missing.length ? `Missing when this site was built: ${missing.join(', ')}.` : '';
}
