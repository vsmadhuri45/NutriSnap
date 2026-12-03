export type Sex = 'female' | 'male';
export type Activity = 'low' | 'light' | 'moderate' | 'high';
export type GoalType = 'lose' | 'maintain' | 'gain';

export type Profile = {
  name: string;
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
  activity: Activity;
  goal: GoalType;
};

export type Targets = {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  /** Dietary fibre, grams per day. */
  fibre: number;
  /** Water to drink, ml per day. */
  waterMl: number;
  /** Upper limits per day, grams: added sugar, salt, cooking oil. */
  sugarMax: number;
  saltMax: number;
  oilMax: number;
};

const ACTIVITY_FACTOR: Record<Activity, number> = {
  low: 1.2,
  light: 1.375,
  moderate: 1.55,
  high: 1.725,
};

/** Mifflin-St Jeor BMR x activity, then a moderate deficit or surplus. */
export function computeTargets(p: Profile): Targets {
  const bmr = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'male' ? 5 : -161);
  const tdee = bmr * ACTIVITY_FACTOR[p.activity];
  const adjust = p.goal === 'lose' ? -450 : p.goal === 'gain' ? 300 : 0;
  const kcal = Math.max(1200, Math.round((tdee + adjust) / 10) * 10);
  const protein = Math.round(p.weightKg * (p.goal === 'maintain' ? 1.4 : 1.8));
  const fat = Math.round((kcal * 0.28) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  // ICMR-NIN: about 15 g of fibre for every 1000 kcal eaten.
  const fibre = Math.max(25, Math.round((kcal / 1000) * 15));
  return { kcal, protein, carbs, fat, fibre, waterMl: waterGoalMl(p), ...dailyLimits(kcal) };
}

/**
 * Daily upper limits, from WHO and ICMR-NIN Dietary Guidelines for Indians
 * (2024): added sugar under 5% of calories (about 25 g on 2000 kcal), salt
 * under 5 g, and about 25 g (5 tsp) of cooking oil or ghee on 2000 kcal.
 */
export function dailyLimits(kcal: number) {
  return {
    sugarMax: Math.min(30, Math.max(20, Math.round((kcal * 0.05) / 4))),
    saltMax: 5,
    oilMax: Math.min(30, Math.max(20, Math.round(kcal / 80))),
  };
}

/** About 35 ml per kg of body weight, rounded to a 250 ml glass. */
export function waterGoalMl(p: Pick<Profile, 'weightKg' | 'activity'>): number {
  const base = p.weightKg * 35 + (p.activity === 'high' ? 500 : p.activity === 'moderate' ? 250 : 0);
  return Math.min(4000, Math.max(1500, Math.round(base / 250) * 250));
}
