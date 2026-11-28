import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';

import { Screen } from '@/components/screen';
import { Button, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { finishSignIn } from '@/lib/auth';
import { currentUser, exchangeCode } from '@/lib/backend';
import { useStore } from '@/lib/store';
import { supabase } from '@/lib/supabase';

/**
 * Google sign-in and email sign-in links come back here. The Supabase client swaps the
 * ?code= in the URL for a session on its own; this screen waits for that,
 * loads the account, and moves on.
 */
export default function AuthCallback() {
  const c = useTheme();
  const { state, dispatch } = useStore();
  // An error Google or Supabase put in the URL (for example, the user cancelled).
  const [error, setError] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const q = new URLSearchParams(window.location.search);
    const h = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    return q.get('error_description') ?? h.get('error_description') ?? q.get('error') ?? null;
  });
  const done = useRef(false);
  const { code } = useLocalSearchParams<{ code?: string }>();

  useEffect(() => {
    if (!supabase) {
      router.replace('/onboarding');
      return;
    }
    if (error) return;

    const finish = async () => {
      if (done.current) return;
      // Phones: a sign-in link opened the app with ?code=; swap it here.
      // (On the web the Supabase client does this itself.)
      if (Platform.OS !== 'web' && code && !(await currentUser())) {
        const r = await exchangeCode(code);
        if ('error' in r) {
          done.current = true;
          setError(r.error);
          return;
        }
      }
      const user = await currentUser();
      if (!user) return;
      done.current = true;
      const hasProfile = await finishSignIn(dispatch, user, state.profile);
      router.replace(hasProfile ? '/' : '/onboarding');
    };

    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') finish().catch((e) => setError(String(e)));
    });
    finish().catch((e) => setError(String(e)));
    const t = setTimeout(() => {
      if (!done.current) setError('Sign-in took too long. Please try again.');
    }, 15000);
    return () => {
      sub.subscription.unsubscribe();
      clearTimeout(t);
    };
    // Runs once when the page loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Screen scroll={false}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.three }}>
        {error ? (
          <>
            <T variant="heading">Could not sign in</T>
            <T tone="secondary" style={{ textAlign: 'center' }}>
              {error}
            </T>
            <Button title="Try again" onPress={() => router.replace('/onboarding')} style={{ alignSelf: 'stretch' }} />
          </>
        ) : (
          <>
            <ActivityIndicator color={c.accent} />
            <T tone="secondary">Signing you in…</T>
          </>
        )}
      </View>
    </Screen>
  );
}
