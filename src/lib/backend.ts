/**
 * Everything that talks to Supabase. Each function is a no-op (or returns
 * null) in demo mode, so screens can call them unconditionally.
 */
import type { Profile } from '@/lib/goals';
import { computeTargets } from '@/lib/goals';
import type { Meal } from '@/lib/store';
import { supabase } from '@/lib/supabase';
import type { WorkoutLog, WorkoutPlan } from '@/lib/workouts';
import type { User } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

WebBrowser.maybeCompleteAuthSession();

export const backendEnabled = supabase !== null;

export type Account = {
  userId: string;
  lifetimeUnlocked: boolean;
  scanCredits: number;
  freeScansLeft: number;
};

export type Provider = 'google' | 'email' | 'apple' | 'demo';

export type SessionUser = { userId: string; email?: string; provider: Provider; name?: string };

type Result<T> = T | { error: string };

function toSessionUser(u: User): SessionUser {
  const p = u.app_metadata?.provider;
  const provider: Provider = p === 'google' ? 'google' : p === 'apple' ? 'apple' : p === 'email' ? 'email' : 'demo';
  const name = (u.user_metadata?.full_name ?? u.user_metadata?.name) as string | undefined;
  return { userId: u.id, email: u.email ?? undefined, provider, name };
}

/** The signed-in user, if there is a session. */
export async function currentUser(): Promise<SessionUser | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session ? toSessionUser(data.session.user) : null;
}

/** Where Google sends the browser back to after sign-in. */
function redirectUrl() {
  if (Platform.OS === 'web') return `${window.location.origin}/auth-callback`;
  return Linking.createURL('auth-callback');
}

/**
 * Google sign-in through Supabase.
 * Web: the page goes to Google and comes back to /auth-callback, so this
 * returns 'redirecting' and the callback screen finishes the job.
 * Native: opens an in-app browser and finishes here.
 */
export async function signInWithGoogle(): Promise<Result<SessionUser | 'redirecting'>> {
  if (!supabase) return { error: 'Sign-in is not set up yet.' };
  const redirectTo = redirectUrl();
  if (Platform.OS === 'web') {
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
    return error ? { error: error.message } : 'redirecting';
  }
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error || !data.url) return { error: error?.message ?? 'Could not start Google sign-in.' };
  const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (res.type !== 'success') return { error: 'Sign-in was cancelled.' };
  const code = new URL(res.url).searchParams.get('code');
  if (!code) return { error: 'Google did not return a sign-in code.' };
  const ex = await supabase.auth.exchangeCodeForSession(code);
  if (ex.error || !ex.data.user) return { error: ex.error?.message ?? 'Sign-in failed.' };
  return toSessionUser(ex.data.user);
}

/**
 * Email sign-in, step 1: email the user a sign-in link (Supabase's default
 * email). The link opens /auth-callback, which finishes sign-in. If the email
 * template is later changed to include {{ .Token }} (needs custom SMTP), the
 * same email also carries a code that verifyEmailCode accepts.
 */
export async function sendEmailCode(email: string): Promise<Result<true>> {
  if (!supabase) return { error: 'Sign-in is not set up yet.' };
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true, emailRedirectTo: redirectUrl() },
  });
  return error ? { error: error.message } : true;
}

/** Native: finish sign-in from the ?code= in a link that opened the app. */
export async function exchangeCode(code: string): Promise<Result<SessionUser>> {
  if (!supabase) return { error: 'Sign-in is not set up yet.' };
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return { error: error?.message ?? 'Sign-in failed.' };
  return toSessionUser(data.user);
}

/** Email sign-in, optional step 2: check a code the user typed. */
export async function verifyEmailCode(email: string, token: string): Promise<Result<SessionUser>> {
  if (!supabase) return { error: 'Sign-in is not set up yet.' };
  const { data, error } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
  if (error || !data.user) return { error: error?.message ?? 'That code did not work.' };
  return toSessionUser(data.user);
}

/**
 * Placeholder for Sign in with Apple (iOS, phase 6): an anonymous account,
 * which Supabase can later link to the Apple identity without losing data.
 */
export async function signInAnonymously(): Promise<Result<SessionUser>> {
  if (!supabase) return { error: 'Sign-in is not set up yet.' };
  const { data, error } = await supabase.auth.signInAnonymously();
  if (error || !data.user) return { error: error?.message ?? 'Sign-in failed' };
  return { ...toSessionUser(data.user), provider: 'apple' };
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
    id: m.id,
    user_id: auth.user.id,
    eaten_at: new Date(m.createdAt).toISOString(),
    title: m.title,
    kcal: m.totals.kcal,
    kcal_low: m.kcalLow,
    kcal_high: m.kcalHigh,
    protein: m.totals.protein,
    carbs: m.totals.carbs,
    fat: m.totals.fat,
    // Fibre, sugar, salt and oil live in each item's macros (items is JSON),
    // so no new columns.
    items: m.items,
  });
}

/** Save changes to a logged meal, such as how much of it was eaten. */
export async function updateMeal(m: Meal) {
  if (!supabase) return;
  await supabase
    .from('meals')
    .update({
      // kcal and macros are what was eaten; each item keeps its served
      // grams and macros plus an "eaten" share (items is JSON), so no new
      // columns are needed.
      kcal: m.totals.kcal,
      kcal_low: m.kcalLow,
      kcal_high: m.kcalHigh,
      protein: m.totals.protein,
      carbs: m.totals.carbs,
      fat: m.totals.fat,
      items: m.items,
    })
    .eq('id', m.id);
}

/** The saved profile, or null if the user never finished onboarding. */
export async function fetchProfile(): Promise<Profile | null> {
  if (!supabase) return null;
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data } = await supabase
    .from('profiles')
    .select('name, sex, age, height_cm, weight_kg, activity, goal')
    .eq('id', auth.user.id)
    .single();
  if (!data || data.age == null || data.height_cm == null || data.weight_kg == null || !data.goal) return null;
  return {
    name: data.name ?? '',
    sex: data.sex,
    age: data.age,
    heightCm: Number(data.height_cm),
    weightKg: Number(data.weight_kg),
    activity: data.activity,
    goal: data.goal,
  };
}

/** The user's meals, newest first (last 365 days). */
export async function fetchMeals(): Promise<Meal[]> {
  if (!supabase) return [];
  const since = new Date(Date.now() - 365 * 86400_000).toISOString();
  const { data } = await supabase
    .from('meals')
    .select('id, eaten_at, title, kcal, kcal_low, kcal_high, protein, carbs, fat, items')
    .gte('eaten_at', since)
    .order('eaten_at', { ascending: false });
  return (data ?? []).map((r) => ({
    id: r.id,
    createdAt: new Date(r.eaten_at).getTime(),
    title: r.title,
    items: r.items ?? [],
    // fibre, sugar, salt and oil are filled in from the items by
    // withNutrients() in the store.
    totals: {
      kcal: Number(r.kcal),
      protein: Number(r.protein ?? 0),
      carbs: Number(r.carbs ?? 0),
      fat: Number(r.fat ?? 0),
    } as Meal['totals'],
    kcalLow: Number(r.kcal_low ?? r.kcal),
    kcalHigh: Number(r.kcal_high ?? r.kcal),
  }));
}

/**
 * Water per day for the last 60 days, keyed YYYY-MM-DD. Returns {} if the
 * water_intake table has not been created yet (the app then keeps water on
 * this device only).
 */
export async function fetchWater(): Promise<Record<string, number>> {
  if (!supabase) return {};
  const since = new Date(Date.now() - 60 * 86400_000).toISOString().slice(0, 10);
  const { data, error } = await supabase.from('water_intake').select('day, ml').gte('day', since);
  if (error || !data) return {};
  return Object.fromEntries(data.map((r) => [r.day as string, Number(r.ml)]));
}

/** Save one day's water total (ml). Silently does nothing if the table is missing. */
export async function saveWater(day: string, ml: number) {
  if (!supabase) return;
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return;
  await supabase
    .from('water_intake')
    .upsert({ user_id: auth.user.id, day, ml, updated_at: new Date().toISOString() }, { onConflict: 'user_id,day' });
}

/**
 * The workout plan and the last 120 days of workouts. Returns null if the
 * workout tables have not been created yet (the app then keeps them on this
 * device only).
 */
export async function fetchWorkouts(): Promise<{ plan: WorkoutPlan | null; logs: WorkoutLog[] } | null> {
  if (!supabase) return null;
  const since = new Date(Date.now() - 120 * 86400_000).toISOString().slice(0, 10);
  const [plan, logs] = await Promise.all([
    supabase.from('workout_plans').select('goal, level, place, started_at').maybeSingle(),
    supabase
      .from('workout_logs')
      .select('id, day, session, title, minutes, kcal, created_at')
      .gte('day', since)
      .order('created_at', { ascending: false }),
  ]);
  if (plan.error || logs.error) return null;
  return {
    plan: plan.data
      ? {
          goal: plan.data.goal,
          level: plan.data.level,
          place: plan.data.place,
          startedAt: new Date(plan.data.started_at).getTime(),
        }
      : null,
    logs: (logs.data ?? []).map((r) => ({
      id: r.id,
      day: r.day,
      session: r.session,
      title: r.title,
      minutes: Number(r.minutes),
      kcal: Number(r.kcal),
      createdAt: new Date(r.created_at).getTime(),
    })),
  };
}

/** Save (or clear) the chosen plan. Does nothing if the table is missing. */
export async function saveWorkoutPlan(p: WorkoutPlan | null) {
  if (!supabase) return;
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return;
  if (!p) {
    await supabase.from('workout_plans').delete().eq('user_id', auth.user.id);
    return;
  }
  await supabase.from('workout_plans').upsert(
    {
      user_id: auth.user.id,
      goal: p.goal,
      level: p.level,
      place: p.place,
      started_at: new Date(p.startedAt).toISOString(),
    },
    { onConflict: 'user_id' },
  );
}

export async function saveWorkout(w: WorkoutLog) {
  if (!supabase) return;
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return;
  await supabase.from('workout_logs').upsert({
    id: w.id,
    user_id: auth.user.id,
    day: w.day,
    session: w.session,
    title: w.title,
    minutes: w.minutes,
    kcal: w.kcal,
    created_at: new Date(w.createdAt).toISOString(),
  });
}

export async function deleteWorkout(id: string) {
  if (!supabase) return;
  await supabase.from('workout_logs').delete().eq('id', id);
}

export async function deleteMeal(id: string) {
  if (!supabase) return;
  await supabase.from('meals').delete().eq('id', id);
}

/** Permanently delete the account and all its data, then sign out. */
export async function deleteAccount(): Promise<Result<true>> {
  if (!supabase) return true;
  const { error } = await supabase.rpc('delete_my_account');
  if (error) return { error: error.message };
  await supabase.auth.signOut();
  return true;
}

export async function signOut() {
  if (!supabase) return;
  await supabase.auth.signOut();
}
