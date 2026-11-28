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
const VERSION = 'analyze-meal v4';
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

  // Can they scan?
  const { data: profile, error: profileError } = await asUser
    .from('profiles')
    .select('free_scans_left, scan_credits, lifetime_unlocked')
    .eq('id', user.id)
    .maybeSingle();
  if (profileError) return json({ error: 'profile_read_failed', detail: profileError.message }, 500);
  if (!profile) return json({ error: 'no_profile', detail: `No profile row for ${user.id}` }, 402);
  const canScan = profile.free_scans_left > 0 || (profile.lifetime_unlocked && profile.scan_credits > 0);
  if (!canScan) return json({ error: 'no_scans_left' }, 402);

  const { image, mediaType } = (await req.json()) as { image?: string; mediaType?: string };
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
