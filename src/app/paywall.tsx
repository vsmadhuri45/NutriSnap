import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';

import { CheckIcon, CloseIcon, SparkIcon } from '@/components/icons';
import { Screen } from '@/components/screen';
import { Button, Card, Row, T, Tap, haptic } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  CREDIT_PACKS,
  LIFETIME_PRICE_INR,
  PRICE_PER_SCAN_INR,
  buyCredits,
  buyLifetime,
  formatInr,
  paymentNote,
  restorePurchases,
  type CreditPack,
  type PurchaseResult,
} from '@/lib/purchases';
import { useStore } from '@/lib/store';

const PERKS = [
  'Pay once, keep the app forever. No subscription.',
  'Unlimited manual and barcode logging',
  'Full history, trends and goal tracking',
  `Photo scans at ${formatInr(PRICE_PER_SCAN_INR)} each, bought in packs`,
];

export default function Paywall() {
  const c = useTheme();
  const { state, dispatch } = useStore();
  const [busy, setBusy] = useState<string | null>(null);
  const [pack, setPack] = useState<CreditPack>(CREDIT_PACKS[1]);

  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  /** Apply a purchase result: server balance when connected, local in demo mode. */
  const finish = (r: PurchaseResult, demo: () => void, thanks: string) => {
    if (r.status === 'cancelled') return false;
    if (r.status === 'error') {
      haptic('warning');
      setMessage({ tone: 'error', text: r.message });
      return false;
    }
    if (r.account) dispatch({ type: 'setAccount', account: r.account });
    else demo();
    haptic('success');
    setMessage({ tone: 'success', text: thanks });
    return true;
  };

  const unlock = async () => {
    setBusy('lifetime');
    setMessage(null);
    const r = await buyLifetime();
    finish(r, () => dispatch({ type: 'unlock' }), 'Payment received. NutriSnap is unlocked for life. Thank you!');
    setBusy(null);
  };

  const buy = async () => {
    setBusy('credits');
    setMessage(null);
    const r = await buyCredits(pack);
    const ok = finish(
      r,
      () => dispatch({ type: 'addCredits', scans: pack.scans }),
      `Payment received. ${pack.scans} scans were added to your account.`,
    );
    setBusy(null);
    if (ok) setTimeout(() => router.back(), 1400);
  };

  const restore = async () => {
    setBusy('restore');
    setMessage(null);
    const r = await restorePurchases();
    if (r.account) dispatch({ type: 'setAccount', account: r.account });
    setMessage(
      r.lifetime
        ? { tone: 'success', text: 'Lifetime unlock restored.' }
        : { tone: 'error', text: 'No lifetime purchase found for this account.' },
    );
    setBusy(null);
  };

  const notice = message && (
    <T variant="caption" tone={message.tone === 'error' ? 'accent' : 'secondary'} style={{ textAlign: 'center' }}>
      {message.text}
    </T>
  );

  return (
    <Screen
      footer={
        !state.unlocked ? (
          <>
            <Button title={`Unlock for ${formatInr(LIFETIME_PRICE_INR)}`} onPress={unlock} loading={busy === 'lifetime'} />
            <View style={{ alignItems: 'center', gap: 6 }}>
              {notice}
              <T variant="caption" tone="tertiary" style={{ textAlign: 'center' }}>
                {paymentNote()}
              </T>
              <Tap onPress={restore}>
                <T variant="caption" tone="secondary" style={{ textDecorationLine: 'underline' }}>
                  {busy === 'restore' ? 'Restoring…' : 'Restore purchase'}
                </T>
              </Tap>
            </View>
          </>
        ) : (
          <>
            <Button
              title={`Buy ${pack.scans} scans for ${formatInr(pack.priceInr)}`}
              onPress={buy}
              loading={busy === 'credits'}
            />
            <View style={{ alignItems: 'center', gap: 6 }}>
              {notice}
              <T variant="caption" tone="tertiary" style={{ textAlign: 'center' }}>
                {paymentNote()}
              </T>
            </View>
          </>
        )
      }>
      <Row style={{ justifyContent: 'flex-end' }}>
        <Tap onPress={() => router.back()} accessibilityLabel="Close" style={{ padding: 6 }}>
          <CloseIcon color={c.textSecondary} />
        </Tap>
      </Row>

      {!state.unlocked ? (
        <>
          <Animated.View entering={ZoomIn.springify().damping(14)} style={{ alignSelf: 'center' }}>
            <LinearGradient
              colors={[c.accent, '#FF9A5A']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{ width: 88, height: 88, borderRadius: 28, alignItems: 'center', justifyContent: 'center' }}>
              <SparkIcon color="#fff" size={44} />
            </LinearGradient>
          </Animated.View>
          <View style={{ alignItems: 'center', gap: Spacing.two }}>
            <T variant="title" style={{ textAlign: 'center' }}>
              NutriSnap for life
            </T>
            <T tone="secondary" style={{ textAlign: 'center', maxWidth: 320 }}>
              {state.freeScansLeft > 0
                ? `You have ${state.freeScansLeft} free ${state.freeScansLeft === 1 ? 'scan' : 'scans'} left to try it out.`
                : "You've used your free scans. Unlock once to keep tracking."}
            </T>
          </View>
          <Card style={{ gap: Spacing.three }}>
            {PERKS.map((p, i) => (
              <Animated.View key={p} entering={FadeInDown.delay(150 + i * 90).duration(400)}>
                <Row gap={Spacing.two + 4} style={{ alignItems: 'flex-start' }}>
                  <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
                    <CheckIcon color={c.accent} size={13} strokeWidth={3} />
                  </View>
                  <T style={{ flex: 1 }}>{p}</T>
                </Row>
              </Animated.View>
            ))}
          </Card>
          <Card style={{ alignItems: 'center', gap: 4, borderColor: c.accent, borderWidth: 2 }}>
            <T variant="caption" tone="accent" style={{ fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 }}>
              Lifetime
            </T>
            <T variant="display">{formatInr(LIFETIME_PRICE_INR)}</T>
            <T variant="caption" tone="secondary">
              once, forever
            </T>
          </Card>
        </>
      ) : (
        <>
          <View style={{ gap: Spacing.two }}>
            <T variant="title">Scan credits</T>
            <T tone="secondary">
              You have {state.credits} {state.credits === 1 ? 'scan' : 'scans'}. Each photo scan costs {formatInr(PRICE_PER_SCAN_INR)}.
              Credits never expire and stay with your account.
            </T>
          </View>
          {CREDIT_PACKS.map((p, i) => {
            const selected = p.id === pack.id;
            return (
              <Animated.View key={p.id} entering={FadeInDown.delay(i * 80).duration(400)}>
                <Tap onPress={() => setPack(p)}>
                  <View
                    style={{
                      borderRadius: Radius.lg,
                      padding: Spacing.three + 4,
                      borderWidth: 2,
                      borderColor: selected ? c.accent : c.border,
                      backgroundColor: selected ? c.accentSoft : c.card,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: Spacing.three,
                    }}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Row gap={8}>
                        <T variant="heading">{p.scans} scans</T>
                        {p.badge && (
                          <View style={{ backgroundColor: c.accent, borderRadius: Radius.pill, paddingHorizontal: 8, paddingVertical: 2 }}>
                            <T variant="caption" tone="inverse" style={{ fontWeight: '700', fontSize: 11 }}>
                              {p.badge}
                            </T>
                          </View>
                        )}
                      </Row>
                      <T variant="caption" tone="secondary">
                        {formatInr(Math.round((p.priceInr / p.scans) * 10) / 10)} per scan
                      </T>
                    </View>
                    <T variant="number">{formatInr(p.priceInr)}</T>
                  </View>
                </Tap>
              </Animated.View>
            );
          })}
        </>
      )}
    </Screen>
  );
}
