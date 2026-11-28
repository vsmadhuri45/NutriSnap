/**
 * Purchase layer. The prototype simulates the store so the whole flow can be
 * tried. To go live, swap the bodies for RevenueCat (react-native-purchases):
 *
 *   Purchases.configure({ apiKey, appUserID: supabaseUserId })
 *   lifetime  -> non-consumable product "nutrisnap_lifetime" (INR 2000),
 *                RevenueCat entitlement "lifetime"
 *   credits   -> consumable products "nutrisnap_scans_10", "nutrisnap_scans_50", ...
 *                RevenueCat webhook -> Supabase adds credits to the user's row
 *
 * Credits must live on the server (Supabase `profiles.scan_credits`) and be
 * decremented by the analyze-meal function, never by the app, so they can't
 * be tampered with and they follow the user to a new phone.
 */
export const LIFETIME_PRICE_INR = 2000;
export const PRICE_PER_SCAN_INR = 10;
export const FREE_TRIAL_SCANS = 2;

export type CreditPack = { id: string; scans: number; priceInr: number; badge?: string };

export const CREDIT_PACKS: CreditPack[] = [
  { id: 'nutrisnap_scans_10', scans: 10, priceInr: 99 },
  { id: 'nutrisnap_scans_30', scans: 30, priceInr: 299, badge: 'Popular' },
  { id: 'nutrisnap_scans_100', scans: 100, priceInr: 999, badge: 'Best for daily use' },
];

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function buyLifetime(): Promise<{ ok: true }> {
  await wait(900);
  return { ok: true };
}

export async function buyCredits(pack: CreditPack): Promise<{ ok: true; scans: number }> {
  await wait(900);
  return { ok: true, scans: pack.scans };
}

/** Restores the lifetime unlock; consumable credits are restored from the server. */
export async function restorePurchases(): Promise<{ lifetime: boolean }> {
  await wait(700);
  return { lifetime: false };
}

export function formatInr(n: number) {
  return `₹${n.toLocaleString('en-IN')}`;
}
