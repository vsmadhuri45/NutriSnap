/**
 * Starter nutrition table, values per 100 g (or 100 ml for drinks) as eaten.
 *
 * Figures are typical values drawn from IFCT 2017 (Indian Food Composition
 * Tables) and USDA FoodData Central. In production this table lives in the
 * database and is replaced by the full IFCT + USDA + Open Food Facts import;
 * the AI is only ever asked to pick a food id and estimate grams, never to
 * invent calorie numbers.
 */
export type Food = {
  id: string;
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  /** Dietary fibre, g per 100 g. */
  fibre: number;
  /** Typical single serving, in grams (or ml). */
  serving: number;
  servingLabel: string;
  unit?: 'g' | 'ml';
  /** Visible extra fat is common for this dish, so ask about oil/ghee. */
  askOil?: boolean;
};

const F = (
  id: string,
  name: string,
  kcal: number,
  protein: number,
  carbs: number,
  fat: number,
  fibre: number,
  serving: number,
  servingLabel: string,
  extra: Partial<Food> = {},
): Food => ({ id, name, kcal, protein, carbs, fat, fibre, serving, servingLabel, ...extra });

export const FOODS: Food[] = [
  // Indian staples
  F('rice_steamed', 'Steamed rice', 130, 2.7, 28, 0.3, 0.4, 150, '1 cup'),
  F('rice_jeera', 'Jeera rice', 160, 3, 28, 4, 0.6, 150, '1 cup', { askOil: true }),
  F('biryani_chicken', 'Chicken biryani', 190, 9, 24, 6.5, 1.0, 250, '1 plate', { askOil: true }),
  F('roti', 'Roti / chapati', 297, 9.8, 46, 7.5, 4.9, 40, '1 roti'),
  F('paratha_aloo', 'Aloo paratha', 260, 5.5, 36, 10.5, 3.5, 120, '1 paratha', { askOil: true }),
  F('dal_tadka', 'Dal tadka', 135, 7, 17, 4.5, 3.0, 180, '1 bowl', { askOil: true }),
  F('rajma', 'Rajma curry', 140, 6.5, 18, 5, 4.5, 180, '1 bowl', { askOil: true }),
  F('chole', 'Chole', 160, 7, 20, 6, 5.0, 180, '1 bowl', { askOil: true }),
  F('paneer_butter_masala', 'Paneer butter masala', 220, 8, 9, 17, 1.2, 180, '1 bowl'),
  F('palak_paneer', 'Palak paneer', 165, 8, 6, 12, 2.2, 180, '1 bowl'),
  F('chicken_curry', 'Chicken curry', 165, 14, 5, 10, 1.0, 200, '1 bowl', { askOil: true }),
  F('butter_chicken', 'Butter chicken', 210, 14, 7, 14, 0.8, 200, '1 bowl'),
  F('aloo_sabzi', 'Aloo sabzi', 120, 2, 16, 6, 2.0, 150, '1 bowl', { askOil: true }),
  F('mixed_veg', 'Mixed veg sabzi', 95, 2.5, 10, 5, 2.8, 150, '1 bowl', { askOil: true }),
  F('idli', 'Idli', 146, 4.5, 30, 0.6, 1.5, 40, '1 idli'),
  F('dosa_plain', 'Plain dosa', 168, 3.9, 29, 3.7, 1.0, 90, '1 dosa', { askOil: true }),
  F('dosa_masala', 'Masala dosa', 190, 4, 28, 7, 1.8, 180, '1 dosa', { askOil: true }),
  F('sambar', 'Sambar', 65, 3, 9, 2, 2.0, 150, '1 bowl'),
  F('coconut_chutney', 'Coconut chutney', 230, 3, 9, 21, 5.0, 30, '2 tbsp'),
  F('poha', 'Poha', 158, 3, 27, 4.5, 1.5, 180, '1 plate', { askOil: true }),
  F('upma', 'Upma', 150, 3.5, 22, 5.5, 1.5, 180, '1 plate', { askOil: true }),
  F('samosa', 'Samosa', 308, 5, 32, 18, 2.5, 70, '1 samosa'),
  F('curd', 'Curd / dahi', 61, 3.5, 4.7, 3.3, 0, 100, '1 small bowl'),
  F('salad_green', 'Green salad', 20, 1.5, 3.5, 0.2, 1.8, 80, '1 side'),
  F('gulab_jamun', 'Gulab jamun', 323, 4, 50, 12, 0.5, 50, '1 piece'),
  F('masala_chai', 'Masala chai (milk, sugar)', 50, 1.5, 7.5, 1.6, 0, 150, '1 cup', { unit: 'ml' }),

  // Global
  F('egg_boiled', 'Boiled egg', 155, 13, 1.1, 11, 0, 50, '1 egg'),
  F('omelette', 'Omelette', 154, 11, 0.6, 12, 0, 120, '2 eggs', { askOil: true }),
  F('chicken_grilled', 'Grilled chicken breast', 165, 31, 0, 3.6, 0, 150, '1 breast'),
  F('bread_white', 'White bread', 265, 9, 49, 3.2, 2.7, 30, '1 slice'),
  F('pasta_tomato', 'Pasta in tomato sauce', 130, 4.5, 22, 3, 1.8, 250, '1 plate'),
  F('pizza_cheese', 'Cheese pizza', 266, 11, 33, 10, 2.3, 107, '1 slice'),
  F('burger', 'Burger', 254, 13, 30, 9, 1.5, 200, '1 burger'),
  F('fries', 'French fries', 312, 3.4, 41, 15, 3.8, 117, '1 medium'),
  F('banana', 'Banana', 89, 1.1, 23, 0.3, 2.6, 118, '1 medium'),
  F('apple', 'Apple', 52, 0.3, 14, 0.2, 2.4, 180, '1 medium'),

  // Added fats (used by the "how much oil?" question)
  F('oil', 'Cooking oil', 884, 0, 0, 100, 0, 5, '1 tsp'),
  F('ghee', 'Ghee', 900, 0, 0, 100, 0, 5, '1 tsp'),
];

const byId = new Map(FOODS.map((f) => [f.id, f]));

export function getFood(id: string): Food | undefined {
  return byId.get(id);
}

export function searchFoods(query: string): Food[] {
  const q = query.trim().toLowerCase();
  if (!q) return FOODS.filter((f) => f.id !== 'oil' && f.id !== 'ghee');
  return FOODS.filter((f) => f.name.toLowerCase().includes(q) || f.id.includes(q));
}

export type Macros = { kcal: number; protein: number; carbs: number; fat: number; fibre: number };

export function macrosFor(food: Food, grams: number): Macros {
  const k = grams / 100;
  return {
    kcal: food.kcal * k,
    protein: food.protein * k,
    carbs: food.carbs * k,
    fat: food.fat * k,
    fibre: food.fibre * k,
  };
}

export function sumMacros(list: Macros[]): Macros {
  return list.reduce(
    (a, m) => ({
      kcal: a.kcal + m.kcal,
      protein: a.protein + m.protein,
      carbs: a.carbs + m.carbs,
      fat: a.fat + m.fat,
      // Meals saved before fibre was tracked have no fibre value.
      fibre: a.fibre + (m.fibre ?? 0),
    }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0, fibre: 0 },
  );
}
