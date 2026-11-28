// Supabase Edge Function: payments (Razorpay, website)
//
// One file so it can be pasted into the Supabase dashboard editor.
// Turn OFF "Enforce JWT verification" for this function: Razorpay's webhook
// calls it without a Supabase token. Signed-in calls are still checked here.
//
// The app calls (Authorization: Bearer <supabase user access token>):
//   POST { action: "create_order", product: "nutrisnap_scans_30" }
//     -> { orderId, amount, currency, keyId, product }
//   POST { action: "verify", orderId, paymentId, signature }
//     -> { ok: true, result: "granted" | "already_granted" }
//
// Razorpay calls (header X-Razorpay-Signature): the "payment.captured" /
// "order.paid" webhook, as a backup in case the browser closed after paying.
//
// Credits are granted ONLY here, after the signature from Razorpay checks out,
// by the database function complete_payment (once per order).
//
// Secrets (Supabase dashboard > Edge Functions > Secrets):
//   RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and optionally RAZORPAY_WEBHOOK_SECRET.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically.

import { createClient } from 'npm:@supabase/supabase-js@2.119.2';

const VERSION = 'payments v1';

// Prices live on the server so the app can't change them. Amounts in paise.
// Keep in sync with CREDIT_PACKS / LIFETIME_PRICE_INR in src/lib/purchases.ts.
const PRODUCTS: Record<string, { amountPaise: number; label: string }> = {
  nutrisnap_lifetime: { amountPaise: 2000_00, label: 'NutriSnap lifetime unlock' },
  nutrisnap_scans_10: { amountPaise: 99_00, label: '10 photo scans' },
  nutrisnap_scans_30: { amountPaise: 299_00, label: '30 photo scans' },
  nutrisnap_scans_100: { amountPaise: 999_00, label: '100 photo scans' },
};

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});
const KEY_ID = (Deno.env.get('RAZORPAY_KEY_ID') ?? '').trim();
const KEY_SECRET = (Deno.env.get('RAZORPAY_KEY_SECRET') ?? '').trim();
const WEBHOOK_SECRET = (Deno.env.get('RAZORPAY_WEBHOOK_SECRET') ?? '').trim();

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify({ ...body, version: VERSION }), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });

async function hmacHex(secret: string, message: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Constant-time comparison of two hex strings. */
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function razorpay(path: string, init: RequestInit = {}) {
  return fetch(`https://api.razorpay.com/v1${path}`, {
    ...init,
    headers: {
      Authorization: `Basic ${btoa(`${KEY_ID}:${KEY_SECRET}`)}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
}

async function signedInUser(req: Request) {
  const token = req.headers.get('Authorization')?.replace('Bearer ', '') ?? '';
  if (!token) return null;
  const { data } = await admin.auth.getUser(token);
  return data?.user ?? null;
}

async function complete(orderId: string, paymentId: string, uid?: string) {
  const { data, error } = await admin.rpc('complete_payment', {
    p_order_id: orderId,
    p_payment_id: paymentId,
    ...(uid ? { p_uid: uid } : {}),
  });
  if (error) return { error: error.message };
  return { result: data as string };
}

async function handleWebhook(req: Request, signature: string) {
  if (!WEBHOOK_SECRET) return json({ error: 'webhook_not_configured' }, 503);
  const raw = await req.text();
  const expected = await hmacHex(WEBHOOK_SECRET, raw);
  if (!safeEqual(expected, signature)) return json({ error: 'bad_signature' }, 400);

  const event = JSON.parse(raw) as {
    event: string;
    payload?: { payment?: { entity?: { id: string; order_id: string; status: string } } };
  };
  const payment = event.payload?.payment?.entity;
  if ((event.event === 'payment.captured' || event.event === 'order.paid') && payment?.order_id) {
    const r = await complete(payment.order_id, payment.id);
    if ('error' in r) return json({ error: 'grant_failed', detail: r.error }, 500);
    return json({ ok: true, result: r.result });
  }
  return json({ ok: true, ignored: event.event });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  // Opening the function URL in a browser shows the version and setup state.
  if (req.method === 'GET') {
    return json({
      ok: true,
      keys: KEY_ID && KEY_SECRET ? (KEY_ID.startsWith('rzp_test_') ? 'test' : 'live') : 'missing',
      webhook: WEBHOOK_SECRET ? 'set' : 'not set',
    });
  }
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const webhookSignature = req.headers.get('X-Razorpay-Signature');
  if (webhookSignature) return handleWebhook(req, webhookSignature);

  if (!KEY_ID || !KEY_SECRET) return json({ error: 'razorpay_keys_missing' }, 503);

  const user = await signedInUser(req);
  if (!user) return json({ error: 'unauthorized' }, 401);

  const body = (await req.json().catch(() => ({}))) as {
    action?: string;
    product?: string;
    orderId?: string;
    paymentId?: string;
    signature?: string;
  };

  if (body.action === 'create_order') {
    const product = PRODUCTS[body.product ?? ''];
    if (!product) return json({ error: 'unknown_product' }, 400);
    const res = await razorpay('/orders', {
      method: 'POST',
      body: JSON.stringify({
        amount: product.amountPaise,
        currency: 'INR',
        receipt: `ns_${crypto.randomUUID().slice(0, 30)}`,
        notes: { user_id: user.id, product: body.product },
      }),
    });
    const order = (await res.json()) as { id?: string; error?: { description?: string } };
    if (!res.ok || !order.id) {
      return json({ error: 'razorpay_order_failed', detail: order.error?.description ?? `HTTP ${res.status}` }, 502);
    }
    const { error } = await admin.rpc('record_payment_order', {
      uid: user.id,
      product: body.product,
      amount_paise: product.amountPaise,
      order_id: order.id,
      provider: 'razorpay',
    });
    if (error) return json({ error: 'record_failed', detail: error.message }, 500);
    return json({
      orderId: order.id,
      amount: product.amountPaise,
      currency: 'INR',
      keyId: KEY_ID,
      product: body.product,
      label: product.label,
    });
  }

  if (body.action === 'verify') {
    const { orderId, paymentId, signature } = body;
    if (!orderId || !paymentId || !signature) return json({ error: 'missing_fields' }, 400);
    const expected = await hmacHex(KEY_SECRET, `${orderId}|${paymentId}`);
    if (!safeEqual(expected, signature)) return json({ error: 'bad_signature' }, 400);

    // complete_payment also checks the order belongs to this user.
    const r = await complete(orderId, paymentId, user.id);
    if ('error' in r) return json({ error: 'grant_failed', detail: r.error }, 500);
    if (r.result === 'unknown_order') return json({ error: 'unknown_order' }, 404);
    if (r.result === 'not_your_order') return json({ error: 'not_your_order' }, 403);
    return json({ ok: true, result: r.result });
  }

  return json({ error: 'unknown_action' }, 400);
});
