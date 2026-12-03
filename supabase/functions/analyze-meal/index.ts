// Supabase Edge Function: analyze-meal
//
// POST { image: <base64 jpeg>, mediaType: "image/jpeg" }
// Authorization: Bearer <supabase user access token>
//
// 1. Verifies the user and checks they have a scan available.
// 2. Sends the photo to Claude with a strict JSON schema: the model may only
//    pick foods from our catalog and estimate grams with a low/high range.
//    It never invents calorie numbers; the app computes those from the
//    nutrition table.
// 3. Deducts one scan only after a successful analysis.
//
// Leftover check (free, no scan used):
// POST { mode: "leftover", leftoverImage: <base64 jpeg>, mediaType,
//        items: [{ index, foodId, label, grams }] }
// Returns { leftover: [{ index, leftGrams }], confidence }: how much of each
// logged food is still on the plate. The app works out what was eaten.
//
// Secrets: ANTHROPIC_API_KEY (Supabase dashboard > Edge Functions > Secrets, or
// `supabase secrets set`; never in the app).
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically.

import Anthropic from 'npm:@anthropic-ai/sdk@1.11.0';
import { betaZodOutputFormat } from 'npm:@anthropic-ai/sdk@1.11.0/helpers/beta/zod';
import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import { z } from 'npm:zod@4.6.7';

// Food catalog the model picks from. Kept in this file so the function is a
// single file that can be pasted into the Supabase dashboard editor.
// Must match the ids in src/lib/nutrition-db.ts.
const foods = [
  {"id": "rice_steamed", "name": "Steamed rice", "serving": 150, "servingLabel": "1 cup", "unit": "g"},
  {"id": "rice_jeera", "name": "Jeera rice", "serving": 150, "servingLabel": "1 cup", "unit": "g"},
  {"id": "biryani_chicken", "name": "Chicken biryani", "serving": 250, "servingLabel": "1 plate", "unit": "g"},
  {"id": "roti", "name": "Roti / chapati", "serving": 40, "servingLabel": "1 roti", "unit": "g"},
  {"id": "paratha_aloo", "name": "Aloo paratha", "serving": 120, "servingLabel": "1 paratha", "unit": "g"},
  {"id": "dal_tadka", "name": "Dal tadka", "serving": 180, "servingLabel": "1 bowl", "unit": "g"},
  {"id": "rajma", "name": "Rajma curry", "serving": 180, "servingLabel": "1 bowl", "unit": "g"},
  {"id": "chole", "name": "Chole", "serving": 180, "servingLabel": "1 bowl", "unit": "g"},
  {"id": "paneer_butter_masala", "name": "Paneer butter masala", "serving": 180, "servingLabel": "1 bowl", "unit": "g"},
  {"id": "palak_paneer", "name": "Palak paneer", "serving": 180, "servingLabel": "1 bowl", "unit": "g"},
  {"id": "chicken_curry", "name": "Chicken curry", "serving": 200, "servingLabel": "1 bowl", "unit": "g"},
  {"id": "butter_chicken", "name": "Butter chicken", "serving": 200, "servingLabel": "1 bowl", "unit": "g"},
  {"id": "aloo_sabzi", "name": "Aloo sabzi", "serving": 150, "servingLabel": "1 bowl", "unit": "g"},
  {"id": "mixed_veg", "name": "Mixed veg sabzi", "serving": 150, "servingLabel": "1 bowl", "unit": "g"},
  {"id": "idli", "name": "Idli", "serving": 40, "servingLabel": "1 idli", "unit": "g"},
  {"id": "dosa_plain", "name": "Plain dosa", "serving": 90, "servingLabel": "1 dosa", "unit": "g"},
  {"id": "dosa_masala", "name": "Masala dosa", "serving": 180, "servingLabel": "1 dosa", "unit": "g"},
  {"id": "sambar", "name": "Sambar", "serving": 150, "servingLabel": "1 bowl", "unit": "g"},
  {"id": "coconut_chutney", "name": "Coconut chutney", "serving": 30, "servingLabel": "2 tbsp", "unit": "g"},
  {"id": "poha", "name": "Poha", "serving": 180, "servingLabel": "1 plate", "unit": "g"},
  {"id": "upma", "name": "Upma", "serving": 180, "servingLabel": "1 plate", "unit": "g"},
  {"id": "samosa", "name": "Samosa", "serving": 70, "servingLabel": "1 samosa", "unit": "g"},
  {"id": "curd", "name": "Curd / dahi", "serving": 100, "servingLabel": "1 small bowl", "unit": "g"},
  {"id": "salad_green", "name": "Green salad", "serving": 80, "servingLabel": "1 side", "unit": "g"},
  {"id": "gulab_jamun", "name": "Gulab jamun", "serving": 50, "servingLabel": "1 piece", "unit": "g"},
  {"id": "masala_chai", "name": "Masala chai (milk, sugar)", "serving": 150, "servingLabel": "1 cup", "unit": "ml"},
  {"id": "egg_boiled", "name": "Boiled egg", "serving": 50, "servingLabel": "1 egg", "unit": "g"},
  {"id": "omelette", "name": "Omelette", "serving": 120, "servingLabel": "2 eggs", "unit": "g"},
  {"id": "chicken_grilled", "name": "Grilled chicken breast", "serving": 150, "servingLabel": "1 breast", "unit": "g"},
  {"id": "bread_white", "name": "White bread", "serving": 30, "servingLabel": "1 slice", "unit": "g"},
  {"id": "pasta_tomato", "name": "Pasta in tomato sauce", "serving": 250, "servingLabel": "1 plate", "unit": "g"},
  {"id": "pizza_cheese", "name": "Cheese pizza", "serving": 107, "servingLabel": "1 slice", "unit": "g"},
  {"id": "burger", "name": "Burger", "serving": 200, "servingLabel": "1 burger", "unit": "g"},
  {"id": "fries", "name": "French fries", "serving": 117, "servingLabel": "1 medium", "unit": "g"},
  {"id": "banana", "name": "Banana", "serving": 118, "servingLabel": "1 medium", "unit": "g"},
  {"id": "apple", "name": "Apple", "serving": 180, "servingLabel": "1 medium", "unit": "g"},
  {"id": "oil", "name": "Cooking oil", "serving": 5, "servingLabel": "1 tsp", "unit": "g"},
  {"id": "ghee", "name": "Ghee", "serving": 5, "servingLabel": "1 tsp", "unit": "g"}
];

const MODEL = 'claude-opus-5-5';

const Item = z.object({
  foodId: z.string().describe('id from the catalog'),
  label: z.string().describe('short display name, e.g. "Dal tadka"'),
  grams: z.number().describe('best estimate of the portion in grams (ml for drinks)'),
  gramsLow: z.number(),
  gramsHigh: z.number(),
  confidence: z.number().describe('0 to 1, how sure you are of both the food and the portion'),
  x: z.number().describe('horizontal centre of the item in the photo, 0 = left, 1 = right'),
  y: z.number().describe('vertical centre of the item in the photo, 0 = top, 1 = bottom'),
});

const Result = z.object({
  isFood: z.boolean().describe('false if the photo does not show food or drink'),
  title: z.string().describe('short meal name, e.g. "Dal, rice and roti"'),
  items: z.array(Item),
});

const catalog = (foods as { id: string; name: string; serving: number; servingLabel: string; unit: string }[])
  .map((f) => `${f.id}: ${f.name} (typical ${f.servingLabel} = ${f.serving} ${f.unit})`)
  .join('\n');
const foodIds = new Set((foods as { id: string }[]).map((f) => f.id));

const SYSTEM = `You estimate food portions from meal photos for a calorie tracking app. People use the numbers for health tracking, so be careful and honest about uncertainty.

For each distinct food or drink you can see:
- Choose the closest food id from the catalog below. Only use ids from the catalog. If nothing fits well, use the nearest one and lower the confidence.
- Estimate the edible portion in grams (ml for drinks). Use visual scale cues: plate diameter (a standard dinner plate is about 26 cm, a thali about 30 cm), bowl size, cutlery, hands, and how high food is piled.
- Give a realistic low and high range around your estimate. Make the range wider when food is piled, hidden, in an opaque bowl, or partly out of frame.
- Count separate pieces (each roti, idli, egg) and multiply the typical piece weight.
- Do not add cooking oil or ghee as a separate item; the app asks the user about it.

Catalog:
${catalog}`;

const anthropic = new Anthropic();

const Leftover = z.object({
  isPlate: z.boolean().describe('false if the photo does not show a plate, bowl, food or a table where a meal was eaten'),
  items: z.array(
    z.object({
      index: z.number().describe('index of the logged food, as given'),
      leftGrams: z.number().describe('grams (ml for drinks) of this food still left, 0 if none is visible'),
    }),
  ),
  confidence: z.number().describe('0 to 1, how sure you are overall'),
});

const LEFTOVER_SYSTEM = `You help a calorie tracking app subtract food that was not eaten. The user logged a meal earlier (the foods and served grams are listed in the message). This photo was taken after eating and shows what is left on the plate or in the bowls.

For every logged food, estimate how many grams (ml for drinks) are still left:
- 0 if none of it is visible, including an empty or scraped plate.
- Never more than the served grams.
- Use visual scale cues: plate diameter (a dinner plate is about 26 cm, a thali about 30 cm), bowl size, cutlery, hands.
- Count leftover pieces (half a roti is about 20 g, one idli about 40 g).
- Ignore inedible scraps such as bones, peels, chilli stalks and curry leaves.
People use this for health tracking, so be careful and honest about uncertainty.`;

type LeftoverItem = { index: number; foodId: string; label: string; grams: number };

async function leftoverCheck(body: { leftoverImage?: string; mediaType?: string; items?: LeftoverItem[] }) {
  const items = (body.items ?? []).filter((i) => Number.isInteger(i.index) && i.grams > 0).slice(0, 20);
  if (!body.leftoverImage) return json({ error: 'missing_image' }, 400);
  if (items.length === 0) return json({ error: 'missing_items' }, 400);
  const list = items.map((i) => `[${i.index}] ${String(i.label).slice(0, 60)} (${i.foodId}): ${Math.round(i.grams)} g served`).join('\n');
  let parsed: z.infer<typeof Leftover> | null = null;
  try {
    const response = await anthropic.beta.messages.parse({
      model: MODEL,
      max_tokens: 2000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium', format: betaZodOutputFormat(Leftover) },
      system: LEFTOVER_SYSTEM,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: { type: 'base64', media_type: (body.mediaType ?? 'image/jpeg') as 'image/jpeg', data: body.leftoverImage },
            },
            { type: 'text', text: `Logged meal:\n${list}\n\nHow much of each food is left in this photo?` },
          ],
        },
      ],
    });
    if (response.stop_reason === 'refusal') return json({ error: 'refused' }, 422);
    parsed = response.parsed_output;
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return json({ error: 'busy_try_again' }, 503);
    if (err instanceof Anthropic.APIError) return json({ error: 'model_error', status: err.status }, 502);
    throw err;
  }
  if (!parsed) return json({ error: 'unreadable' }, 502);
  if (!parsed.isPlate) return json({ error: 'not_food' }, 422);
  const served = new Map(items.map((i) => [i.index, i.grams]));
  const leftover = parsed.items
    .filter((l) => served.has(l.index))
    .map((l) => ({ index: l.index, leftGrams: Math.min(Math.max(l.leftGrams, 0), served.get(l.index)!) }));
  return json({ leftover, confidence: Math.min(Math.max(parsed.confidence, 0), 1) });
}

const VERSION = 'analyze-meal v5';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify({ ...body, version: VERSION }), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  // Who is calling? Read their profile as that user (same access the app has),
  // so database grants for the service role can't hide the row.
  const token = req.headers.get('Authorization')?.replace('Bearer ', '') ?? '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? req.headers.get('apikey') ?? '';
  const asUser = createClient(SUPABASE_URL, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  });
  const { data: auth } = await asUser.auth.getUser(token);
  const user = auth?.user;
  if (!user) return json({ error: 'unauthorized' }, 401);

  const body = (await req.json()) as {
    image?: string;
    mediaType?: string;
    mode?: string;
    leftoverImage?: string;
    items?: LeftoverItem[];
  };

  // Can they scan?
  const { data: profile, error: profileError } = await asUser
    .from('profiles')
    .select('free_scans_left, scan_credits, lifetime_unlocked')
    .eq('id', user.id)
    .maybeSingle();
  if (profileError) return json({ error: 'profile_read_failed', detail: profileError.message }, 500);
  if (!profile) return json({ error: 'no_profile', detail: `No profile row for ${user.id}` }, 402);

  // Leftover photos are part of a meal already paid for: no scan is used.
  if (body.mode === 'leftover') return leftoverCheck(body);

  const canScan = profile.free_scans_left > 0 || (profile.lifetime_unlocked && profile.scan_credits > 0);
  if (!canScan) return json({ error: 'no_scans_left' }, 402);

  const { image, mediaType } = body;
  if (!image) return json({ error: 'missing_image' }, 400);

  let parsed: z.infer<typeof Result> | null = null;
  try {
    const response = await anthropic.beta.messages.parse({
      model: MODEL,
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium', format: betaZodOutputFormat(Result) },
      system: SYSTEM,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: { type: 'base64', media_type: (mediaType ?? 'image/jpeg') as 'image/jpeg', data: image },
            },
            { type: 'text', text: 'Identify every food in this photo and estimate each portion.' },
          ],
        },
      ],
    });
    if (response.stop_reason === 'refusal') return json({ error: 'refused' }, 422);
    parsed = response.parsed_output;
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return json({ error: 'busy_try_again' }, 503);
    if (err instanceof Anthropic.APIError) return json({ error: 'model_error', status: err.status }, 502);
    throw err;
  }

  if (!parsed) return json({ error: 'unreadable' }, 502);
  if (!parsed.isFood) return json({ error: 'not_food' }, 422);

  const items = parsed.items
    .filter((i) => foodIds.has(i.foodId) && i.grams > 0)
    .map((i) => ({
      ...i,
      gramsLow: Math.min(i.gramsLow, i.grams),
      gramsHigh: Math.max(i.gramsHigh, i.grams),
      confidence: Math.min(Math.max(i.confidence, 0), 1),
    }));

  // Charge one scan only after a good result.
  const { error: chargeError } = await admin.rpc('consume_scan', { uid: user.id });
  if (chargeError) console.error('consume_scan failed', chargeError.message);

  return json({ title: parsed.title, items, ...(chargeError ? { warning: `charge_failed: ${chargeError.message}` } : {}) });
});
