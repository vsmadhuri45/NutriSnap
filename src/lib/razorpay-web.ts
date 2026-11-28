/**
 * Razorpay Checkout on the website.
 *
 * 1. Ask our "payments" Edge Function to create an order (it sets the price).
 * 2. Open Razorpay's checkout popup for that order.
 * 3. Send Razorpay's signed reply back to the function, which verifies the
 *    signature with the secret key and only then adds the purchase.
 *
 * Nothing here can add credits: the server does it after step 3 (or from
 * Razorpay's webhook if the browser closes first).
 */
import { accessToken } from '@/lib/backend';
import { PAYMENTS_URL } from '@/lib/supabase';

type CheckoutResult = { status: 'paid' } | { status: 'cancelled' } | { status: 'error'; message: string };

type RazorpayReply = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };

type RazorpayInstance = { open: () => void; on: (event: string, cb: (r: { error?: { description?: string } }) => void) => void };

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

const SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js';
let scriptLoad: Promise<void> | null = null;

function loadScript() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Payments only work in a browser.'));
  if (window.Razorpay) return Promise.resolve();
  scriptLoad ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      scriptLoad = null;
      reject(new Error('Could not load Razorpay. Check your internet connection and try again.'));
    };
    document.head.appendChild(s);
  });
  return scriptLoad;
}

async function callServer(body: Record<string, unknown>) {
  if (!PAYMENTS_URL) throw new Error('Payments are not set up on this site.');
  const token = await accessToken();
  if (!token) throw new Error('Please sign in again, then retry.');
  const res = await fetch(PAYMENTS_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const detail = [data.error, data.detail].filter(Boolean).join(': ') || `HTTP ${res.status}`;
    throw new Error(`${detail} (${String(data.version ?? 'payments ?')})`);
  }
  return data;
}

export async function razorpayCheckout(product: string): Promise<CheckoutResult> {
  try {
    const [order] = await Promise.all([callServer({ action: 'create_order', product }), loadScript()]);
    const Razorpay = window.Razorpay;
    if (!Razorpay) throw new Error('Razorpay did not load.');

    const reply = await new Promise<RazorpayReply | null>((resolve) => {
      const rzp = new Razorpay({
        key: order.keyId,
        order_id: order.orderId,
        amount: order.amount,
        currency: order.currency,
        name: 'NutriSnap',
        description: order.label,
        theme: { color: '#FF5A36' },
        handler: (r: RazorpayReply) => resolve(r),
        modal: { ondismiss: () => resolve(null), confirm_close: true },
      });
      // A failed attempt keeps the popup open so the person can retry
      // with another method; closing it then counts as cancelled.
      rzp.on('payment.failed', () => {});
      rzp.open();
    });
    if (!reply) return { status: 'cancelled' };

    await callServer({
      action: 'verify',
      orderId: reply.razorpay_order_id,
      paymentId: reply.razorpay_payment_id,
      signature: reply.razorpay_signature,
    });
    return { status: 'paid' };
  } catch (e) {
    return { status: 'error', message: e instanceof Error ? e.message : String(e) };
  }
}
