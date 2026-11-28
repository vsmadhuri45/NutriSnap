/**
 * Everything that talks to Supabase. Each function is a no-op (or returns
 * null) in demo mode, so screens can call them unconditionally.
 */
import type { Profile } from '@/lib/goals';
import { computeTargets } from '@/lib/goals';
import type { Meal } from '@/lib/store';
import { supabase } from '@/lib/supabase';

export const backendEnabled = supabase !== null;

export type Account = {
  userId: string;
  lifetimeUnlocked: boolean;
  scanCredits: number;
  freeScansLeft: number;
};

/**
 * Sign the user in. Until the Apple and Google providers are configured in
 * Supabase, this uses an anonymous account, which Supabase can later link to
 * the Apple or Google identity without losing data.
 *
 * Production: expo-apple-authentication / Google Sign-In give an ID token,
 * then supabase.auth.signInWithIdToken({ provider, token }).
 */
export async function signIn(): Promise<{ userId: string } | { error: string } | null> {
  if (!supabase) return null;
  const { data: existing } = await supabase.auth.getSession();
  if (existing.session) return { userId: existing.session.user.id };
  const { data, error } = await supabase.auth.signInAnonymously();
  if (error || !data.user) return { error: error?.message ?? 'Sign-in failed' };
  return { userId: data.user.id };
}

export async function accessToken(): Promise<string | undefined> {
  if (!supabase) return undefined;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token;
}

/** Read purchase and credit state from the server (the source of truth). */
export async function fetchAccount(): Promise<Account | null> {
  if (!supabase) return null;
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('lifetime_unlocked, scan_credits, free_scans_left')
    .eq('id', auth.user.id)
    .single();
  if (error || !data) return null;
  return {
    userId: auth.user.id,
    lifetimeUnlocked: data.lifetime_unlocked,
    scanCredits: data.scan_credits,
    freeScansLeft: data.free_scans_left,
  };
}

export async function saveProfile(p: Profile) {
  if (!supabase) return;
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return;
  await supabase
    .from('profiles')
    .update({
      name: p.name,
      sex: p.sex,
      age: p.age,
      height_cm: p.heightCm,
      weight_kg: p.weightKg,
      activity: p.activity,
      goal: p.goal,
      target_kcal: computeTargets(p).kcal,
    })
    .eq('id', auth.user.id);
}

export async function saveMeal(m: Meal) {
  if (!supabase) return;
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return;
  await supabase.from('meals').insert({
    user_id: auth.user.id,
    eaten_at: new Date(m.createdAt).toISOString(),
    title: m.title,
    kcal: m.totals.kcal,
    kcal_low: m.kcalLow,
    kcal_high: m.kcalHigh,
    protein: m.totals.protein,
    carbs: m.totals.carbs,
    fat: m.totals.fat,
    items: m.items,
  });
}

export async function signOut() {
  if (!supabase) return;
  await supabase.auth.signOut();
}
