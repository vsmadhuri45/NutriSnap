import { ANALYZE_URL, supabase } from '@/lib/supabase';
import { FOODS, getFood, macrosFor, sumMacros, type Macros } from '@/lib/nutrition-db';

/** One food the vision model found on the plate. */
export type DetectedItem = {
  foodId: string;
  label: string;
  grams: number;
  gramsLow: number;
  gramsHigh: number;
  /** 0..1 how sure the model is about identity + portion. */
  confidence: number;
  /** Rough centre of the item in the photo, 0..1, used to place the label. */
  x: number;
  y: number;
};

export type QuestionOption = { label: string; addFoodId?: string; addGrams?: number };

export type FollowUpQuestion = {
  id: string;
  prompt: string;
  options: QuestionOption[];
  /** Index of the option assumed until the user answers. */
  defaultIndex: number;
};

export type MealAnalysis = {
  title: string;
  items: DetectedItem[];
  questions: FollowUpQuestion[];
  /** true when no AI backend is configured and a sample result is shown. */
  demo: boolean;
};


/**
 * Send the photo to our backend (supabase/functions/analyze-meal), which calls
 * the vision model with a strict JSON schema and returns DetectedItem[].
 * Without a backend URL, return a clearly labelled demo result so the UI can
 * be tried end to end.
 */
export async function analyzeMeal(params: {
  base64?: string | null;
  mediaType?: string;
  uri: string;
  accessToken?: string;
}): Promise<MealAnalysis> {
  // Connected to Supabase: always use the real AI, and fail loudly rather
  // than quietly showing the demo result.
  if (supabase) {
    if (!ANALYZE_URL) throw new AnalyzeError('no_backend');
    if (!params.base64) throw new AnalyzeError('no_image');
  }
  if (ANALYZE_URL && params.base64) {
    const res = await fetch(ANALYZE_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(params.accessToken ? { Authorization: `Bearer ${params.accessToken}` } : {}),
      },
      body: JSON.stringify({ image: params.base64, mediaType: params.mediaType ?? 'image/jpeg' }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      let body: { error?: string; message?: string; msg?: string } = {};
      try {
        body = JSON.parse(text);
      } catch {}
      // 404 = the analyze-meal function isn't deployed yet.
      const code = body.error ?? (res.status === 404 ? 'function_not_deployed' : `http_${res.status}`);
      throw new AnalyzeError(code, res.status, (body.message ?? body.msg ?? text).slice(0, 200));
    }
    const data = (await res.json()) as Omit<MealAnalysis, 'questions' | 'demo'>;
    const items = data.items.filter((i) => getFood(i.foodId));
    return { title: data.title, items, questions: buildQuestions(items), demo: false };
  }
  await new Promise((r) => setTimeout(r, 1600));
  return demoResult(params.uri);
}

export class AnalyzeError extends Error {
  constructor(
    public code: string,
    public status?: number,
    public detail?: string,
  ) {
    super(code);
  }
}

/** Ask about added fat when any detected dish usually hides oil or ghee. */
export function buildQuestions(items: DetectedItem[]): FollowUpQuestion[] {
  const oily = items.filter((i) => getFood(i.foodId)?.askOil);
  if (oily.length === 0) return [];
  return [
    {
      id: 'oil',
      prompt: `How much oil or ghee went into the ${oily[0].label.toLowerCase()}${oily.length > 1 ? ' and the rest' : ''}?`,
      options: [
        { label: 'Barely any', addFoodId: 'oil', addGrams: 0 },
        { label: '1 tsp', addFoodId: 'oil', addGrams: 5 },
        { label: '1 tbsp', addFoodId: 'oil', addGrams: 14 },
        { label: 'Lots', addFoodId: 'ghee', addGrams: 28 },
      ],
      defaultIndex: 1,
    },
  ];
}

export type ItemNutrition = { item: DetectedItem; mid: Macros; low: number; high: number };

export function nutritionFor(item: DetectedItem): ItemNutrition {
  const food = getFood(item.foodId) ?? FOODS[0];
  const mid = macrosFor(food, item.grams);
  return {
    item,
    mid,
    low: macrosFor(food, item.gramsLow).kcal,
    high: macrosFor(food, item.gramsHigh).kcal,
  };
}

export function totalsFor(items: DetectedItem[], extras: { foodId: string; grams: number }[]) {
  const per = items.map(nutritionFor);
  const extraMacros = extras
    .map((e) => {
      const f = getFood(e.foodId);
      return f ? macrosFor(f, e.grams) : null;
    })
    .filter((m): m is Macros => m !== null);
  const mid = sumMacros([...per.map((p) => p.mid), ...extraMacros]);
  const extraKcal = extraMacros.reduce((a, m) => a + m.kcal, 0);
  return {
    per,
    mid,
    low: per.reduce((a, p) => a + p.low, 0) + extraKcal,
    high: per.reduce((a, p) => a + p.high, 0) + extraKcal,
  };
}

export function confidenceLevel(c: number): 'high' | 'medium' | 'low' {
  if (c >= 0.8) return 'high';
  if (c >= 0.6) return 'medium';
  return 'low';
}

/** Make an item from a food id, with a +/-15% portion range. */
export function itemFromFood(foodId: string, grams?: number): DetectedItem {
  const f = getFood(foodId) ?? FOODS[0];
  const g = grams ?? f.serving;
  return {
    foodId: f.id,
    label: f.name,
    grams: g,
    gramsLow: Math.round(g * 0.85),
    gramsHigh: Math.round(g * 1.15),
    confidence: 1,
    x: 0.5,
    y: 0.5,
  };
}

const D = (
  foodId: string,
  grams: number,
  spread: number,
  confidence: number,
  x: number,
  y: number,
): DetectedItem => ({
  foodId,
  label: getFood(foodId)!.name,
  grams,
  gramsLow: Math.round(grams * (1 - spread)),
  gramsHigh: Math.round(grams * (1 + spread)),
  confidence,
  x,
  y,
});

const DEMO_MEALS: Omit<MealAnalysis, 'questions' | 'demo'>[] = [
  {
    title: 'Dal, rice and roti',
    items: [
      D('rice_steamed', 160, 0.2, 0.86, 0.32, 0.42),
      D('dal_tadka', 170, 0.2, 0.78, 0.7, 0.32),
      D('roti', 80, 0.15, 0.9, 0.62, 0.72),
      D('salad_green', 60, 0.3, 0.7, 0.28, 0.76),
    ],
  },
  {
    title: 'Masala dosa with sambar',
    items: [
      D('dosa_masala', 190, 0.2, 0.84, 0.48, 0.45),
      D('sambar', 150, 0.25, 0.74, 0.78, 0.25),
      D('coconut_chutney', 35, 0.3, 0.66, 0.22, 0.24),
    ],
  },
  {
    title: 'Paneer butter masala thali',
    items: [
      D('paneer_butter_masala', 160, 0.2, 0.8, 0.68, 0.36),
      D('rice_jeera', 150, 0.2, 0.82, 0.3, 0.4),
      D('roti', 40, 0.15, 0.92, 0.55, 0.74),
      D('curd', 90, 0.25, 0.72, 0.24, 0.74),
    ],
  },
];

function demoResult(uri: string): MealAnalysis {
  let h = 0;
  for (let i = 0; i < uri.length; i++) h = (h * 31 + uri.charCodeAt(i)) >>> 0;
  const meal = DEMO_MEALS[h % DEMO_MEALS.length];
  return { ...meal, questions: buildQuestions(meal.items), demo: true };
}

/** Foods you can't see on a plate (they're cooked into the dishes). */
const HIDDEN = new Set(['oil', 'ghee']);

export type LeftoverEstimate = {
  /** Eaten share per logged item, 0..1, same order as the items sent. */
  eaten: number[];
  /** 0..1, how sure the model is overall. */
  confidence: number;
  demo: boolean;
};

/**
 * Photo of what's left on the plate -> how much of each logged food was
 * eaten. The model only says how many grams remain of each food; the app
 * works out the eaten share. Oil and ghee can't be seen, so they follow the
 * dishes they were cooked into. Leftover checks don't use a scan credit.
 */
export async function estimateLeftovers(params: {
  base64?: string | null;
  mediaType?: string;
  items: { foodId: string; label: string; grams: number }[];
  accessToken?: string;
}): Promise<LeftoverEstimate> {
  const visible = params.items.map((it, i) => ({ ...it, i })).filter((it) => !HIDDEN.has(it.foodId));
  let left: Record<number, number> = {};
  let confidence = 0.7;
  let demo = false;

  if (supabase) {
    if (!ANALYZE_URL) throw new AnalyzeError('no_backend');
    if (!params.base64) throw new AnalyzeError('no_image');
  }
  if (ANALYZE_URL && params.base64) {
    const res = await fetch(ANALYZE_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(params.accessToken ? { Authorization: `Bearer ${params.accessToken}` } : {}),
      },
      // A separate field name on purpose: an older analyze-meal function
      // answers "missing_image" instead of running (and charging) a full scan.
      body: JSON.stringify({
        mode: 'leftover',
        leftoverImage: params.base64,
        mediaType: params.mediaType ?? 'image/jpeg',
        items: visible.map((it) => ({ index: it.i, foodId: it.foodId, label: it.label, grams: Math.round(it.grams) })),
      }),
    });
    const text = await res.text().catch(() => '');
    let body: { error?: string; message?: string; version?: string; leftover?: { index: number; leftGrams: number }[]; confidence?: number } = {};
    try {
      body = JSON.parse(text);
    } catch {}
    if (!res.ok) {
      const code =
        body.error === 'missing_image'
          ? 'function_outdated'
          : (body.error ?? (res.status === 404 ? 'function_not_deployed' : `http_${res.status}`));
      throw new AnalyzeError(code, res.status, code === 'function_outdated' ? body.version : (body.message ?? text).slice(0, 200));
    }
    if (!Array.isArray(body.leftover)) throw new AnalyzeError('function_outdated', res.status, body.version);
    left = Object.fromEntries(body.leftover.map((l) => [l.index, Math.max(0, l.leftGrams)]));
    confidence = typeof body.confidence === 'number' ? body.confidence : 0.7;
  } else {
    // Demo: pretend a third of the first food and a little of the rest was left.
    await new Promise((r) => setTimeout(r, 1400));
    demo = true;
    visible.forEach((it, n) => (left[it.i] = it.grams * (n === 0 ? 0.35 : 0.1)));
  }

  const eaten = params.items.map((it, i) =>
    HIDDEN.has(it.foodId) ? 1 : it.grams > 0 ? Math.min(1, Math.max(0, 1 - (left[i] ?? 0) / it.grams)) : 1,
  );
  // Oil and ghee: eaten in the same share as the visible food (by calories).
  let served = 0;
  let ate = 0;
  params.items.forEach((it, i) => {
    if (HIDDEN.has(it.foodId)) return;
    const f = getFood(it.foodId);
    const kcal = f ? (f.kcal * it.grams) / 100 : it.grams;
    served += kcal;
    ate += kcal * eaten[i];
  });
  const share = served > 0 ? ate / served : 1;
  params.items.forEach((it, i) => {
    if (HIDDEN.has(it.foodId)) eaten[i] = share;
  });
  return { eaten, confidence, demo };
}
