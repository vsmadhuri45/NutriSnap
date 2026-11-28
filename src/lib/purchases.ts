/**
 * Purchase layer. Screens call buyLifetime / buyCredits / restorePurchases and
 * never care which payment system runs underneath:
 *
 *   web + Supabase   -> Razorpay Checkout (src/lib/razorpay-web.ts). The
 *                       "payments" Edge Function creates the order and grants
 *                       credits only after verifying Razorpay's signature.
 *   iOS / Android    -> App Store / Google Play in-app purchases (phase 6,
 *                       e.g. RevenueCat with the same product ids, whose
 *                       webhook calls the same complete_payment in Supabase).
 *   demo (no backend)-> simulated, device only.
 *
 * The app never adds credits itself when a backend is connected: after a
 * purchase it re-reads the balance from the server (profiles table).
 */
import { Platform } from 'react-native';

import { backendEnabled, fetchAccount, type Account } from '@/lib/backend';
import { razorpayCheckout } from '@/lib/razorpay-web';

export const LIFETIME_PRICE_INR = 2000;
export const PRICE_PER_SCAN_INR = 10;
export const FREE_TRIAL_SCANS = 2;
export const LIFETIME_PRODUCT = 'nutrisnap_lifetime';

export type CreditPack = { id: string; scans: number; priceInr: number; badge?: string };

// Prices are also set on the server (supabase/functions/payments); the server's wins.
export const CREDIT_PACKS: CreditPack[] = [
  { id: 'nutrisnap_scans_10', scans: 10, priceInr: 99 },
  { id: 'nutrisnap_scans_30', scans: 30, priceInr: 299, badge: 'Popular' },
  { id: 'nutrisnap_scans_100', scans: 100, priceInr: 999, badge: 'Best for daily use' },
];

export type PurchaseResult =
  /** Paid. `account` is the fresh balance from the server (null in demo mode). */
  | { status: 'paid'; account: Account | null }
  | { status: 'cancelled' }
  | { status: 'error'; message: string };

export type PaymentMode = 'razorpay' | 'store' | 'demo';

export const paymentMode: PaymentMode = !backendEnabled ? 'demo' : Platform.OS === 'web' ? 'razorpay' : 'store';

/** One line for the paywall saying how payment works here. */
export function paymentNote() {
  if (paymentMode === 'razorpay') return 'Secure payment by Razorpay: UPI, cards, netbanking and wallets';
  if (paymentMode === 'store') return 'In-app purchases come with the App Store and Google Play release';
  return 'Demo mode: purchases are simulated on this device';
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function buy(product: string): Promise<PurchaseResult> {
  if (paymentMode === 'demo') {
    await wait(900);
    return { status: 'paid', account: null };
  }
  if (paymentMode === 'store') {
    return { status: 'error', message: 'Purchases in the phone app are coming soon. For now, buy on the NutriSnap website with the same account.' };
  }
  const r = await razorpayCheckout(product);
  if (r.status !== 'paid') return r;
  // Credits were added by the server; read the new balance.
  const account = await fetchAccount().catch(() => null);
  return { status: 'paid', account };
}

export function buyLifetime() {
  return buy(LIFETIME_PRODUCT);
}

export function buyCredits(pack: CreditPack) {
  return buy(pack.id);
}

/** Everything bought lives on the server, so restoring means re-reading it. */
export async function restorePurchases(): Promise<{ lifetime: boolean; account: Account | null }> {
  if (paymentMode === 'demo') {
    await wait(700);
    return { lifetime: false, account: null };
  }
  const account = await fetchAccount().catch(() => null);
  return { lifetime: !!account?.lifetimeUnlocked, account };
}

export function formatInr(n: number) {
  return `₹${n.toLocaleString('en-IN')}`;
}
