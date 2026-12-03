import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react';

import type { MealAnalysis } from '@/lib/analyze';
import { deleteMeal, fetchAccount, fetchWater, saveMeal, saveProfile, saveWater, signOut, type Account, type Provider } from '@/lib/backend';
import { computeTargets, type Profile, type Targets } from '@/lib/goals';
import { getFood, type Macros } from '@/lib/nutrition-db';
import { FREE_TRIAL_SCANS } from '@/lib/purchases';

export type LoggedItem = { foodId: string; label: string; grams: number; macros: Macros };

export type Meal = {
  id: string;
  createdAt: number;
  title: string;
  imageUri?: string;
  items: LoggedItem[];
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
  | { type: 'deleteMeal'; id: string }
  | { type: 'setWater'; day: string; ml: number }
  | { type: 'loadWater'; water: Record<string, number> }
  | { type: 'reset' };

function reducer(s: State, a: Action): State {
  switch (a.type) {
    case 'hydrate': {
      const next = { ...s, ...a.state, hydrated: true };
      // Older saves lack newer fields (fibre, sugar/salt/oil, limits): rebuild them.
      return {
        ...next,
        water: next.water ?? {},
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
    case 'deleteMeal':
      return { ...s, meals: s.meals.filter((m) => m.id !== a.id) };
    case 'setWater':
      return { ...s, water: { ...s.water, [a.day]: Math.max(0, a.ml) } };
    case 'loadWater':
      // The server wins for any day it has; days only on this device stay.
      return { ...s, water: { ...s.water, ...a.water } };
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
    if (a.type === 'deleteMeal') deleteMeal(a.id).catch(() => {});
    if (a.type === 'setWater') saveWater(a.day, Math.max(0, a.ml)).catch(() => {});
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
function uuid() {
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
  for (const k of missing) totals[k] = items.reduce((sum, it) => sum + it.macros[k], 0);
  return { ...m, items, totals };
}
