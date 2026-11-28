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
// Secrets: ANTHROPIC_API_KEY (set with `supabase secrets set`, never in the app).
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically.

import Anthropic from 'npm:@anthropic-ai/sdk@1.11.0';
import { betaZodOutputFormat } from 'npm:@anthropic-ai/sdk@1.11.0/helpers/beta/zod';
import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import { z } from 'npm:zod@4.6.7';

import foods from '../_shared/foods.json' with { type: 'json' };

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
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  // Who is calling?
  const token = req.headers.get('Authorization')?.replace('Bearer ', '');
  const { data: auth } = await admin.auth.getUser(token ?? '');
  const user = auth?.user;
  if (!user) return json({ error: 'unauthorized' }, 401);

  // Can they scan?
  const { data: profile } = await admin
    .from('profiles')
    .select('free_scans_left, scan_credits, lifetime_unlocked')
    .eq('id', user.id)
    .single();
  const canScan = profile && (profile.free_scans_left > 0 || (profile.lifetime_unlocked && profile.scan_credits > 0));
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
  await admin.rpc('consume_scan', { uid: user.id });

  return json({ title: parsed.title, items });
});
