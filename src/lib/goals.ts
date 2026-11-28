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

export type Targets = { kcal: number; protein: number; carbs: number; fat: number };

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
  return { kcal, protein, carbs, fat };
}
