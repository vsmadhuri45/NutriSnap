import { useCallback, useEffect, useState } from 'react';

import { backendEnabled } from '@/lib/backend';
import { bandsAvailable, fetchBandStatus, fetchVitals, type BandStatus, type Vitals } from '@/lib/bands';

type BandsData = { status: BandStatus[]; vitals: Vitals; at: number };

// Shared between Today and Devices so switching screens doesn't refetch.
let cache: BandsData | null = null;
const FRESH_MS = 5 * 60_000;

/** Connected bands and their latest vitals. */
export function useBands() {
  const [data, setData] = useState<BandsData | null>(cache);
  const [loading, setLoading] = useState(!cache);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!backendEnabled || !bandsAvailable) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const status = await fetchBandStatus();
      const vitals = status.some((s) => s.connected) ? await fetchVitals() : {};
      cache = { status, vitals, at: Date.now() };
      setData(cache);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Fetch after this render, not during it.
    if (!cache || Date.now() - cache.at > FRESH_MS) Promise.resolve().then(refresh);
  }, [refresh]);

  const whoop = data?.status.find((s) => s.id === 'whoop');
  return { data, whoop, loading, error, refresh };
}

/** Forget cached vitals (after connecting or disconnecting). */
export function clearBandsCache() {
  cache = null;
}
