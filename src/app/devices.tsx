import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Alert, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CheckIcon, CloseIcon, WatchIcon } from '@/components/icons';
import { Button, Card, Row, T, Tap, haptic } from '@/components/ui';
import { WhoopTiles } from '@/components/vitals-card';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { clearBandsCache, useBands } from '@/hooks/use-bands';
import { useTheme } from '@/hooks/use-theme';
import { backendEnabled } from '@/lib/backend';
import { ago, bandMessage, connectBand, disconnectBand, type WhoopVitals } from '@/lib/bands';

/** Connect fitness bands and see everything they send. */
export default function Devices() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ connected?: string; band_error?: string }>();
  const { whoop, data, loading, error, refresh } = useBands();
  const [busy, setBusy] = useState(false);
  // Coming back from WHOOP's sign-in page.
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(() =>
    params.connected === 'whoop'
      ? { ok: true, text: 'WHOOP connected. Your vitals now show on Today.' }
      : params.band_error
        ? { ok: false, text: bandMessage(params.band_error) }
        : null,
  );

  useEffect(() => {
    if (params.connected === 'whoop') {
      haptic('success');
      clearBandsCache();
      Promise.resolve().then(refresh);
    }
    if ((params.connected || params.band_error) && Platform.OS === 'web') {
      window.history.replaceState(null, '', '/devices');
    }
    // Only when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const connect = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const r = await connectBand('whoop');
      if (r === 'redirecting') return;
      if (r === 'connected') {
        setNotice({ ok: true, text: 'WHOOP connected. Your vitals now show on Today.' });
        clearBandsCache();
        await refresh();
      } else setNotice({ ok: false, text: r.error });
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : String(e) });
    }
    setBusy(false);
  };

  const disconnect = () => {
    const go = async () => {
      setBusy(true);
      try {
        await disconnectBand('whoop');
        clearBandsCache();
        await refresh();
        setNotice({ ok: true, text: 'WHOOP disconnected.' });
      } catch (e) {
        setNotice({ ok: false, text: e instanceof Error ? e.message : String(e) });
      }
      setBusy(false);
    };
    const msg = 'NutriSnap will stop reading your WHOOP data.';
    if (Platform.OS === 'web') {
      if (window.confirm(`Disconnect WHOOP?\n\n${msg}`)) go();
      return;
    }
    Alert.alert('Disconnect WHOOP?', msg, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Disconnect', style: 'destructive', onPress: go },
    ]);
  };

  const v = data?.vitals.whoop;
  const vitals = v && !('error' in v) ? v : null;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <View
        style={{
          width: '100%',
          maxWidth: MaxContentWidth,
          alignSelf: 'center',
          flex: 1,
          paddingTop: Platform.OS === 'ios' ? 16 : insets.top + 12,
        }}>
        <Row style={{ justifyContent: 'space-between', paddingHorizontal: Spacing.three + 4 }}>
          <View style={{ flex: 1 }}>
            <T variant="caption" tone="secondary" style={{ textTransform: 'uppercase', letterSpacing: 0.8 }}>
              Devices
            </T>
            <T variant="title" style={{ fontSize: 26 }}>
              Fitness bands
            </T>
          </View>
          <Tap onPress={close} accessibilityLabel="Close" style={{ padding: 8 }}>
            <CloseIcon color={c.text} />
          </Tap>
        </Row>

        <ScrollView
          contentContainerStyle={{ padding: Spacing.three + 4, gap: Spacing.three, paddingBottom: Spacing.five }}
          showsVerticalScrollIndicator={false}>
          {notice && (
            <Card
              style={{
                backgroundColor: notice.ok ? c.success : c.accentSoft,
                borderColor: notice.ok ? c.success : c.accentSoft,
                flexDirection: 'row',
                alignItems: 'center',
                gap: Spacing.two,
              }}>
              {notice.ok && <CheckIcon color="#fff" size={18} strokeWidth={3} />}
              <T variant="label" style={{ flex: 1, color: notice.ok ? '#fff' : c.text }}>
                {notice.text}
              </T>
            </Card>
          )}

          {/* WHOOP */}
          <Card style={{ gap: Spacing.three }}>
            <Row gap={Spacing.three}>
              <BrandBadge letter="W" bg="#000000" />
              <View style={{ flex: 1 }}>
                <T variant="heading">WHOOP</T>
                <T variant="caption" tone="secondary">
                  {whoop?.connected && whoop.connectedAt
                    ? `Connected ${ago(whoop.connectedAt)}`
                    : 'Heart rate, HRV, recovery, sleep and strain'}
                </T>
              </View>
            </Row>

            {!backendEnabled ? (
              <T variant="caption" tone="secondary">
                Sign in to connect a band.
              </T>
            ) : whoop?.connected ? (
              <>
                {vitals ? <WhoopTiles v={vitals} /> : v && 'error' in v ? <T tone="secondary">{bandMessage(v.error)}</T> : null}
                {vitals && <WhoopMore v={vitals} />}
                <Row gap={Spacing.two}>
                  <View style={{ flex: 1 }}>
                    <Button title="Refresh" variant="secondary" onPress={refresh} loading={loading} style={{ height: 48 }} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button title="Disconnect" variant="ghost" onPress={disconnect} disabled={busy} style={{ height: 48 }} />
                  </View>
                </Row>
              </>
            ) : (
              <>
                {error ? (
                  <T variant="caption" tone="secondary">
                    {error}
                  </T>
                ) : whoop && !whoop.ready ? (
                  <T variant="caption" tone="secondary">
                    {bandMessage('whoop_secrets_missing')}
                  </T>
                ) : null}
                <Button
                  title="Connect WHOOP"
                  onPress={connect}
                  loading={busy || (loading && !data)}
                  disabled={Boolean(error) || (whoop ? !whoop.ready : true)}
                />
                <T variant="caption" tone="tertiary">
                  You sign in on WHOOP&apos;s own page and choose what to share. NutriSnap only reads your data and you can disconnect any time.
                </T>
              </>
            )}
          </Card>

          <T variant="heading" style={{ marginTop: Spacing.two }}>
            Other bands
          </T>
          <Card padded={false}>
            <Other name="Apple Watch" sub="Through Apple Health, in the iPhone app" tag="With the app" />
            <Other name="Fitbit and Pixel Watch" sub="Through Google's Health API" tag="Coming next" />
            <Other
              name="Samsung, Garmin, OnePlus and others"
              sub="Through Health Connect, in the Android app"
              tag="With the app"
              last
            />
          </Card>
          <T variant="caption" tone="tertiary">
            Apple Watch and Android phone health data can only be read by an app installed on the phone, not by a
            website. They will work as soon as NutriSnap is in the App Store and Play Store.
          </T>
          <T variant="caption" tone="tertiary">
            &quot;Burned today&quot; from a band includes the energy your body uses at rest, so it is shown for information and
            not added to your calorie budget. Workouts you mark done still add to the budget.
          </T>
        </ScrollView>
      </View>
    </View>
  );
}

function WhoopMore({ v }: { v: WhoopVitals }) {
  const rows: [string, string][] = [];
  if (v.recovery?.spo2 != null) rows.push(['Blood oxygen (SpO₂)', `${v.recovery.spo2}%`]);
  if (v.recovery?.skinTempC != null) rows.push(['Skin temperature', `${v.recovery.skinTempC} °C`]);
  if (v.day?.maxHr != null) rows.push(['Max heart rate today', `${v.day.maxHr} bpm`]);
  if (v.sleep?.performance != null) rows.push(['Sleep performance', `${v.sleep.performance}%`]);
  if (v.sleep?.respiratoryRate != null) rows.push(['Breathing rate in sleep', `${v.sleep.respiratoryRate} /min`]);
  if (!rows.length) return null;
  return (
    <View style={{ gap: 6 }}>
      {rows.map(([k, val]) => (
        <Row key={k} style={{ justifyContent: 'space-between' }}>
          <T variant="caption" tone="secondary">
            {k}
          </T>
          <T variant="label">{val}</T>
        </Row>
      ))}
    </View>
  );
}

function BrandBadge({ letter, bg }: { letter: string; bg: string }) {
  return (
    <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <T variant="heading" style={{ color: '#fff', fontWeight: '800' }}>
        {letter}
      </T>
    </View>
  );
}

function Other({ name, sub, tag, last }: { name: string; sub: string; tag: string; last?: boolean }): ReactNode {
  const c = useTheme();
  return (
    <Row
      gap={Spacing.three}
      style={{
        paddingHorizontal: Spacing.three + 4,
        paddingVertical: 14,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: c.border,
      }}>
      <WatchIcon color={c.textSecondary} size={22} />
      <View style={{ flex: 1 }}>
        <T variant="label">{name}</T>
        <T variant="caption" tone="secondary">
          {sub}
        </T>
      </View>
      <View style={{ backgroundColor: c.cardAlt, borderRadius: Radius.pill, paddingHorizontal: 10, paddingVertical: 4 }}>
        <T variant="caption" tone="secondary" style={{ fontWeight: '600' }}>
          {tag}
        </T>
      </View>
    </Row>
  );
}
