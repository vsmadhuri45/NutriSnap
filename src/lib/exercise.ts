/**
 * Exercise to burn off calories eaten above the daily target.
 *
 * MET values (metabolic equivalents) are from the Compendium of Physical
 * Activities (Ainsworth et al., 2011; Adult Compendium update 2024).
 * One MET is the energy used sitting still, about 3.5 ml O2 per kg per min,
 * and 1 litre of oxygen is about 5 kcal, so:
 *
 *   kcal per minute = MET x 3.5 x weight(kg) / 200
 *
 * The daily target already counts the energy the body uses at rest, so we
 * subtract that resting 1 MET and use only the EXTRA burn: (MET - 1). That
 * keeps the suggestion honest instead of quietly counting calories you would
 * have burned anyway sitting on the sofa.
 */

export type ExerciseKey = 'walk' | 'jog' | 'cycle' | 'swim' | 'badminton' | 'football' | 'cricket';

export type Exercise = {
  key: ExerciseKey;
  /** Name in a list: "Brisk walk". */
  label: string;
  /** Name in a sentence: "25 min brisk walk". */
  name: string;
  /** What pace or effort the MET value assumes. */
  pace: string;
  met: number;
};

export const EXERCISES: Exercise[] = [
  { key: 'walk', label: 'Brisk walk', name: 'brisk walk', pace: 'About 5.5 km/h, easy to talk', met: 4.3 },
  { key: 'jog', label: 'Jogging', name: 'jogging', pace: 'Steady, about 8 km/h', met: 7.0 },
  { key: 'cycle', label: 'Cycling', name: 'cycling', pace: 'Easy pace, 16 to 19 km/h', met: 6.8 },
  { key: 'swim', label: 'Swimming', name: 'swimming', pace: 'Freestyle laps, moderate', met: 5.8 },
  { key: 'badminton', label: 'Badminton', name: 'badminton', pace: 'Friendly game, singles or doubles', met: 5.5 },
  { key: 'football', label: 'Football', name: 'football', pace: 'Casual game', met: 7.0 },
  { key: 'cricket', label: 'Cricket', name: 'cricket', pace: 'Batting and bowling', met: 4.8 },
];

/** Under this many extra kcal we stay quiet: it's within the margin of any estimate. */
export const EXCESS_THRESHOLD_KCAL = 50;

/** Extra kcal burned per minute above resting, for this body weight. */
export function netKcalPerMin(met: number, weightKg: number): number {
  return ((met - 1) * 3.5 * weightKg) / 200;
}

/** Minutes needed to burn `excessKcal`, rounded up to the next 5 minutes. */
export function minutesToBurn(excessKcal: number, met: number, weightKg: number): number {
  const perMin = netKcalPerMin(met, weightKg);
  if (excessKcal <= 0 || perMin <= 0) return 0;
  return Math.max(5, Math.ceil(excessKcal / perMin / 5) * 5);
}

/** "25 min", "1 h", "1 h 15 min". */
export function formatMinutes(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export type BurnOption = Exercise & { minutes: number };

/** Every activity with the minutes it takes, quickest first. */
export function burnOptions(excessKcal: number, weightKg: number): BurnOption[] {
  const kg = weightKg > 0 ? weightKg : 65;
  return EXERCISES.map((e) => ({ ...e, minutes: minutesToBurn(excessKcal, e.met, kg) })).sort(
    (a, b) => a.minutes - b.minutes,
  );
}

/** Above this, one session is a lot; suggest spreading it out instead. */
export const LONG_SESSION_MIN = 90;
