import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react';

import type { MealAnalysis } from '@/lib/analyze';
import {
  deleteMeal,
  deleteWorkout,
  fetchAccount,
  fetchWater,
  fetchWorkouts,
  saveMeal,
  saveProfile,
  saveWater,
  saveWorkout,
  saveWorkoutPlan,
  signOut,
  updateMeal,
  type Account,
  type Provider,
} from '@/lib/backend';
import { computeTargets, type Profile, type Targets } from '@/lib/goals';
import { getFood, sumMacros, type Macros } from '@/lib/nutrition-db';
import { FREE_TRIAL_SCANS } from '@/lib/purchases';
import type { WorkoutLog, WorkoutPlan } from '@/lib/workouts';

export type LoggedItem = {
  foodId: string;
  label: string;
  /** Grams served (what the scan or the user logged). */
  grams: number;
  /** Nutrition of the full served portion. */
  macros: Macros;
  /** Share of the served portion actually eaten, 0..1. Missing means all of it. */
  eaten?: number;
};

export type Meal = {
  id: string;
  createdAt: number;
  title: string;
  imageUri?: string;
  items: LoggedItem[];
  /** What was eaten: each item's macros times its eaten share. */
  totals: Macros;
  kcalLow: number;
  kcalHigh: number;
};

export type User = { id: string; name: string; provider: Provider; email?: string };

type State = {
  hydrated: boolean;
  user: User | null;
  profile: Profile | null;
  targets: Targets | null;
  unlocked: boolean;
  credits: number;
  freeScansLeft: number;
  meals: Meal[];
  /** Water drunk per day, in ml, keyed by local date (YYYY-MM-DD). */
  water: Record<string, number>;
  /** The workout plan the user picked, if any. */
  workoutPlan: WorkoutPlan | null;
  /** Workouts marked done, newest first. */
  workouts: WorkoutLog[];
  /** Result waiting on the results screen (not persisted). */
  pending: { analysis: MealAnalysis; imageUri: string } | null;
};

const initial: State = {
  hydrated: false,
  user: null,
  profile: null,
  targets: null,
  unlocked: false,
  credits: 0,
  freeScansLeft: FREE_TRIAL_SCANS,
  meals: [],
  water: {},
  workoutPlan: null,
  workouts: [],
  pending: null,
};

type Action =
  | { type: 'hydrate'; state: Partial<State> }
  | { type: 'signIn'; user: User }
  | { type: 'loadRemote'; profile: Profile | null; meals: Meal[] }
  | { type: 'setProfile'; profile: Profile }
  | { type: 'unlock' }
  | { type: 'addCredits'; scans: number }
  | { type: 'consumeScan' }
  | { type: 'setAccount'; account: Account }
  | { type: 'setPending'; pending: State['pending'] }
  | { type: 'addMeal'; meal: Meal }
  | { type: 'updateMeal'; meal: Meal }
  | { type: 'deleteMeal'; id: string }
  | { type: 'setWater'; day: string; ml: number }
  | { type: 'loadWater'; water: Record<string, number> }
  | { type: 'setWorkoutPlan'; plan: WorkoutPlan | null }
  | { type: 'logWorkout'; log: WorkoutLog }
  | { type: 'deleteWorkout'; id: string }
  | { type: 'loadWorkouts'; plan: WorkoutPlan | null; logs: WorkoutLog[] }
  | { type: 'reset' };

function reducer(s: State, a: Action): State {
  switch (a.type) {
    case 'hydrate': {
      const next = { ...s, ...a.state, hydrated: true };
      // Older saves lack newer fields (fibre, sugar/salt/oil, limits): rebuild them.
      return {
        ...next,
        water: next.water ?? {},
        workoutPlan: next.workoutPlan ?? null,
        workouts: next.workouts ?? [],
        targets: next.profile ? computeTargets(next.profile) : next.targets,
        meals: (next.meals ?? []).map(withNutrients),
      };
    }
    case 'signIn':
      return { ...s, user: a.user };
    case 'loadRemote':
      // The server is the source of truth once signed in: its profile wins,
      // and its meal list replaces whatever this device had.
      return {
        ...s,
        profile: a.profile ?? s.profile,
        targets: a.profile ? computeTargets(a.profile) : s.targets,
        meals: a.meals.map(withNutrients),
      };
    case 'setProfile':
      return { ...s, profile: a.profile, targets: computeTargets(a.profile) };
    case 'unlock':
      return { ...s, unlocked: true };
    case 'addCredits':
      return { ...s, credits: s.credits + a.scans };
    case 'consumeScan':
      if (s.freeScansLeft > 0) return { ...s, freeScansLeft: s.freeScansLeft - 1 };
      return { ...s, credits: Math.max(0, s.credits - 1) };
    case 'setAccount':
      return {
        ...s,
        unlocked: a.account.lifetimeUnlocked,
        credits: a.account.scanCredits,
        freeScansLeft: a.account.freeScansLeft,
      };
    case 'setPending':
      return { ...s, pending: a.pending };
    case 'addMeal':
      return { ...s, meals: [a.meal, ...s.meals] };
    case 'updateMeal':
      return { ...s, meals: s.meals.map((m) => (m.id === a.meal.id ? a.meal : m)) };
    case 'deleteMeal':
      return { ...s, meals: s.meals.filter((m) => m.id !== a.id) };
    case 'setWater':
      return { ...s, water: { ...s.water, [a.day]: Math.max(0, a.ml) } };
    case 'loadWater':
      // The server wins for any day it has; days only on this device stay.
      return { ...s, water: { ...s.water, ...a.water } };
    case 'setWorkoutPlan':
      return { ...s, workoutPlan: a.plan };
    case 'logWorkout':
      return { ...s, workouts: [a.log, ...s.workouts.filter((w) => w.id !== a.log.id)] };
    case 'deleteWorkout':
      return { ...s, workouts: s.workouts.filter((w) => w.id !== a.id) };
    case 'loadWorkouts': {
      // Server entries win; ones only on this device (saved before the
      // table existed, or offline) stay.
      const ids = new Set(a.logs.map((l) => l.id));
      const merged = [...a.logs, ...s.workouts.filter((w) => !ids.has(w.id))].sort((x, y) => y.createdAt - x.createdAt);
      return { ...s, workoutPlan: a.plan ?? s.workoutPlan, workouts: merged };
    }
    case 'reset':
      return { ...initial, hydrated: true };
  }
}

const KEY = 'morsel.state.v1';

type Ctx = { state: State; dispatch: (a: Action) => void };
const StoreContext = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, rawDispatch] = useReducer(reducer, initial);

  // Mirror changes to Supabase (no-ops in demo mode).
  const dispatch = useCallback((a: Action) => {
    rawDispatch(a);
    if (a.type === 'addMeal') saveMeal(a.meal).catch(() => {});
    if (a.type === 'updateMeal') updateMeal(a.meal).catch(() => {});
    if (a.type === 'deleteMeal') deleteMeal(a.id).catch(() => {});
    if (a.type === 'setWater') saveWater(a.day, Math.max(0, a.ml)).catch(() => {});
    if (a.type === 'setWorkoutPlan') saveWorkoutPlan(a.plan).catch(() => {});
    if (a.type === 'logWorkout') saveWorkout(a.log).catch(() => {});
    if (a.type === 'deleteWorkout') deleteWorkout(a.id).catch(() => {});
    if (a.type === 'setProfile') saveProfile(a.profile).catch(() => {});
    if (a.type === 'reset') signOut().catch(() => {});
  }, []);

  // Credits and purchases come from the server once signed in.
  useEffect(() => {
    if (!state.hydrated || !state.user) return;
    fetchAccount()
      .then((account) => account && rawDispatch({ type: 'setAccount', account }))
      .catch(() => {});
    // Water logged on another device shows up here too.
    fetchWater()
      .then((water) => rawDispatch({ type: 'loadWater', water }))
      .catch(() => {});
    // So do the workout plan and workouts marked done.
    fetchWorkouts()
      .then((r) => r && rawDispatch({ type: 'loadWorkouts', plan: r.plan, logs: r.logs }))
      .catch(() => {});
  }, [state.hydrated, state.user]);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => rawDispatch({ type: 'hydrate', state: raw ? JSON.parse(raw) : {} }))
      .catch(() => rawDispatch({ type: 'hydrate', state: {} }));
  }, []);

  useEffect(() => {
    if (!state.hydrated) return;
    const { hydrated: _h, pending: _p, ...persist } = state;
    AsyncStorage.setItem(KEY, JSON.stringify(persist)).catch(() => {});
  }, [state]);

  const value = useMemo(() => ({ state, dispatch }), [state, dispatch]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}

/** Scans the user can run right now (free trial first, then paid credits). */
export function scansAvailable(s: State) {
  return s.freeScansLeft + (s.unlocked ? s.credits : 0);
}

/** Current time; kept out of components so render stays pure. */
export function now() {
  return Date.now();
}

/** Build a meal with a fresh id and timestamp. */
export function newMeal(m: Omit<Meal, 'id' | 'createdAt'>): Meal {
  const t = Date.now();
  return { ...m, id: uuid(), createdAt: t };
}

/** Random v4 UUID, so a meal keeps the same id on the device and the server. */
export function uuid() {
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export function isSameDay(a: number, b: number) {
  const x = new Date(a);
  const y = new Date(b);
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
}

export function mealsOn(meals: Meal[], day: number) {
  return meals.filter((m) => isSameDay(m.createdAt, day));
}

/** Local calendar day as YYYY-MM-DD (the key for water logs). */
export function dayKey(t: number) {
  const d = new Date(t);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

const FILLED = ['fibre', 'sugar', 'salt', 'oil'] as const;

/**
 * Meals saved before fibre, sugar, salt and oil were tracked have no number
 * for them. Work it out from the saved foods and grams, so old days show
 * them too.
 */
export function withNutrients(m: Meal): Meal {
  const missing = FILLED.filter((k) => typeof m.totals?.[k] !== 'number');
  if (missing.length === 0) return m;
  const items = (m.items ?? []).map((it) => {
    const f = getFood(it.foodId);
    const macros = { ...it.macros };
    for (const k of FILLED) {
      if (typeof macros[k] !== 'number') macros[k] = f ? (f[k] * it.grams) / 100 : 0;
    }
    return { ...it, macros };
  });
  const totals = { ...m.totals };
  for (const k of missing) totals[k] = items.reduce((sum, it) => sum + it.macros[k] * eatenShare(it), 0);
  return { ...m, items, totals };
}

export const EATEN_PRESETS = [
  { label: 'All', value: 1 },
  { label: '¾', value: 0.75 },
  { label: 'Half', value: 0.5 },
  { label: '¼', value: 0.25 },
];

/** "All", "¾", "Half", "¼" or "60%". */
export function shareLabel(v: number) {
  return EATEN_PRESETS.find((x) => Math.abs(x.value - v) < 0.005)?.label ?? `${Math.round(v * 100)}%`;
}

/** Share of an item that was eaten, 0..1 (1 when never marked). */
export function eatenShare(it: LoggedItem) {
  return typeof it.eaten === 'number' ? Math.min(1, Math.max(0, it.eaten)) : 1;
}

/** Nutrition of everything on the plate, before any leftovers. */
export function servedTotals(m: Meal): Macros {
  return sumMacros(m.items.map((it) => it.macros));
}

/** Share of the whole meal eaten, by calories (1 = all of it). */
export function mealEatenShare(m: Meal) {
  const served = servedTotals(m).kcal;
  return served > 0 ? Math.min(1, m.totals.kcal / served) : 1;
}

function scaleMacros(x: Macros, k: number): Macros {
  return {
    kcal: x.kcal * k,
    protein: x.protein * k,
    carbs: x.carbs * k,
    fat: x.fat * k,
    fibre: (x.fibre ?? 0) * k,
    sugar: (x.sugar ?? 0) * k,
    salt: (x.salt ?? 0) * k,
    oil: (x.oil ?? 0) * k,
  };
}

/**
 * The meal with a new eaten share per item (same order as meal.items).
 * Totals, and the likely calorie range, shrink to what was actually eaten.
 */
export function withEaten(m: Meal, shares: number[]): Meal {
  const items = m.items.map((it, i) => {
    const e = Math.round(Math.min(1, Math.max(0, shares[i] ?? 1)) * 100) / 100;
    const { eaten: _old, ...rest } = it;
    return e >= 1 ? rest : { ...rest, eaten: e };
  });
  const totals = sumMacros(items.map((it) => scaleMacros(it.macros, eatenShare(it))));
  // Keep the range as wide, relative to the estimate, as it was when logged.
  const old = m.totals.kcal;
  const lowR = old > 0 ? m.kcalLow / old : 0.9;
  const highR = old > 0 ? m.kcalHigh / old : 1.1;
  return { ...m, items, totals, kcalLow: totals.kcal * lowR, kcalHigh: totals.kcal * highR };
}
