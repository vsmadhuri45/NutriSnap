import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Platform, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { CameraIcon, ImageIcon, SparkIcon } from '@/components/icons';
import { Screen } from '@/components/screen';
import { Button, Card, Row, T, Tap, haptic } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { AnalyzeError, analyzeMeal } from '@/lib/analyze';
import { webJpeg } from '@/lib/photo';
import { accessToken, backendEnabled, fetchAccount } from '@/lib/backend';
import { PRICE_PER_SCAN_INR, formatInr } from '@/lib/purchases';
import { scansAvailable, useStore } from '@/lib/store';

const TIPS = [
  'Shoot from about 45°, with the whole plate in frame',
  'Good light makes portions easier to judge',
  'Keep a spoon or your hand in shot for scale',
];

export default function Scan() {
  const c = useTheme();
  const { state, dispatch } = useStore();
  const [busy, setBusy] = useState<string | null>(null);
  // Last scan problem, shown on screen so a tester can screenshot it.
  const [problem, setProblem] = useState<string | null>(null);
  const available = scansAvailable(state);

  const ensureCanScan = () => {
    if (available > 0) return true;
    haptic('warning');
    router.push('/paywall');
    return false;
  };

  const pick = async (source: 'camera' | 'library') => {
    if (!ensureCanScan()) return;
    const opts: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      quality: 0.6,
      base64: true,
      allowsEditing: false,
    };
    let result: ImagePicker.ImagePickerResult;
    if (source === 'camera' && Platform.OS !== 'web') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Camera access needed', 'Allow camera access in Settings to scan meals.');
        return;
      }
      result = await ImagePicker.launchCameraAsync(opts);
    } else {
      result = await ImagePicker.launchImageLibraryAsync(opts);
    }
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    setBusy(asset.uri);
    setProblem(null);
    try {
      const web = await webJpeg(asset.uri);
      const analysis = await analyzeMeal({
        uri: asset.uri,
        base64: web?.base64 ?? asset.base64,
        mediaType: web?.mediaType ?? asset.mimeType ?? 'image/jpeg',
        accessToken: await accessToken(),
      });
      if (backendEnabled) {
        const account = await fetchAccount();
        if (account) dispatch({ type: 'setAccount', account });
      } else {
        dispatch({ type: 'consumeScan' });
      }
      dispatch({ type: 'setPending', pending: { analysis, imageUri: asset.uri } });
      haptic('success');
      router.push('/result');
    } catch (e) {
      haptic('warning');
      const code = e instanceof AnalyzeError ? e.code : 'network';
      setProblem(
        [
          `Scan failed: ${code}`,
          e instanceof AnalyzeError && e.status ? `HTTP ${e.status}` : null,
          e instanceof AnalyzeError && e.detail ? e.detail : null,
          !(e instanceof AnalyzeError) && e instanceof Error ? e.message : null,
          `Scans in app: ${available}`,
          new Date().toLocaleTimeString(),
        ]
          .filter(Boolean)
          .join(' · '),
      );
      if (code === 'no_scans_left' && available > 0) {
        // The app thinks there are scans but the server disagrees: usually the
        // account has no profile row yet (database setup not run).
        notify('Your account is not set up on the server', 'Run supabase/setup-all.sql in the Supabase SQL Editor, then try again. You were not charged.');
      } else if (code === 'no_scans_left') {
        router.push('/paywall');
      } else if (code === 'not_food') {
        notify("That doesn't look like food", 'Try a clear photo of your plate. You were not charged.');
      } else if (code === 'unauthorized') {
        notify('Please sign in again', 'Your session expired. Sign out and sign in again.');
      } else if (code === 'function_not_deployed' || code === 'no_backend') {
        notify('AI scanning is not set up yet', 'The analyze-meal function is not deployed. You were not charged.');
      } else if (code === 'model_error') {
        notify('The AI could not be reached', 'Check the Anthropic key in Supabase secrets, then try again. You were not charged.');
      } else {
        notify('Could not read that photo', `Check your connection and try again. You were not charged. (${code})`);
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={{ flex: 1 }}>
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="title">Scan a meal</T>
        <Tap
          onPress={() => router.push('/paywall')}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            backgroundColor: c.card,
            borderRadius: Radius.pill,
            paddingHorizontal: 12,
            height: 34,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: c.border,
          }}>
          <SparkIcon color={c.accent} size={14} />
          <T variant="label">{available} scans</T>
        </Tap>
      </Row>

      <Animated.View entering={FadeInDown.duration(500)}>
        <Tap onPress={() => pick('camera')} hapticKind="medium" accessibilityLabel="Take a photo of your meal">
          <View
            style={{
              aspectRatio: 0.9,
              borderRadius: Radius.xl,
              backgroundColor: '#15171B',
              overflow: 'hidden',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Viewfinder color={c.accent} />
            <View style={{ alignItems: 'center', gap: Spacing.three }}>
              <View
                style={{
                  width: 84,
                  height: 84,
                  borderRadius: 42,
                  borderWidth: 4,
                  borderColor: 'rgba(255,255,255,0.9)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <View
                  style={{
                    width: 66,
                    height: 66,
                    borderRadius: 33,
                    backgroundColor: c.accent,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <CameraIcon color="#fff" size={30} />
                </View>
              </View>
              <T variant="heading" style={{ color: '#fff' }}>
                Tap to take a photo
              </T>
              <T variant="caption" style={{ color: 'rgba(255,255,255,0.6)' }}>
                {state.freeScansLeft > 0
                  ? `${state.freeScansLeft} free ${state.freeScansLeft === 1 ? 'scan' : 'scans'} left`
                  : `${formatInr(PRICE_PER_SCAN_INR)} per scan`}
              </T>
            </View>
          </View>
        </Tap>
      </Animated.View>

      <Button
        title="Choose from gallery"
        variant="secondary"
        icon={<ImageIcon color={c.text} size={20} />}
        onPress={() => pick('library')}
      />

      {problem && (
        <Card style={{ borderColor: c.danger, gap: 4 }}>
          <T variant="label" style={{ color: c.danger }}>
            Something went wrong (you were not charged)
          </T>
          <T variant="caption" tone="secondary" selectable>
            {problem}
          </T>
        </Card>
      )}

      <T variant="caption" tone="tertiary" style={{ textAlign: 'center' }}>
        Build {(process.env.EXPO_PUBLIC_BUILD_SHA ?? 'local').slice(0, 7)}
      </T>

      <Card style={{ gap: Spacing.two + 4 }}>
        <T variant="label">For the most accurate count</T>
        {TIPS.map((t, i) => (
          <Row key={t} gap={Spacing.two + 4} style={{ alignItems: 'flex-start' }}>
            <View
              style={{
                width: 22,
                height: 22,
                borderRadius: 11,
                backgroundColor: c.accentSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <T variant="caption" tone="accent" style={{ fontWeight: '700' }}>
                {i + 1}
              </T>
            </View>
            <T variant="caption" tone="secondary" style={{ flex: 1, paddingTop: 2 }}>
              {t}
            </T>
          </Row>
        ))}
      </Card>
    </Screen>
    {busy && <Analyzing uri={busy} />}
    </View>
  );
}

function Viewfinder({ color }: { color: string }) {
  const corner = { position: 'absolute' as const, width: 36, height: 36, borderColor: color };
  const w = 4;
  return (
    <>
      <View style={[corner, { top: 22, left: 22, borderTopWidth: w, borderLeftWidth: w, borderTopLeftRadius: 14 }]} />
      <View style={[corner, { top: 22, right: 22, borderTopWidth: w, borderRightWidth: w, borderTopRightRadius: 14 }]} />
      <View style={[corner, { bottom: 22, left: 22, borderBottomWidth: w, borderLeftWidth: w, borderBottomLeftRadius: 14 }]} />
      <View style={[corner, { bottom: 22, right: 22, borderBottomWidth: w, borderRightWidth: w, borderBottomRightRadius: 14 }]} />
    </>
  );
}

const STAGES = ['Finding each food', 'Estimating portions', 'Matching nutrition data'];

function Analyzing({ uri }: { uri: string }) {
  const c = useTheme();
  const y = useSharedValue(0);
  const [stage, setStage] = useState(0);

  useEffect(() => {
    y.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.quad) }), -1, true);
    const t = setInterval(() => setStage((s) => Math.min(s + 1, STAGES.length - 1)), 650);
    return () => clearInterval(t);
  }, [y]);

  const line = useAnimatedStyle(() => ({ top: `${8 + y.value * 84}%` }));

  return (
    <Animated.View
      entering={FadeIn.duration(200)}
      style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(14,15,18,0.92)', zIndex: 10, alignItems: 'center', justifyContent: 'center', padding: Spacing.four }]}>
      <View style={{ width: '100%', maxWidth: 380, gap: Spacing.four, alignItems: 'center' }}>
        <View style={{ width: '100%', aspectRatio: 1, borderRadius: Radius.xl, overflow: 'hidden' }}>
          <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
          <Animated.View
            style={[
              { position: 'absolute', left: 0, right: 0, height: 3, backgroundColor: c.accent, shadowColor: c.accent, shadowOpacity: 0.9, shadowRadius: 12 },
              line,
            ]}
          />
        </View>
        <View style={{ alignItems: 'center', gap: 6 }}>
          <T variant="heading" style={{ color: '#fff' }}>
            {STAGES[stage]}…
          </T>
          <T variant="caption" style={{ color: 'rgba(255,255,255,0.7)' }}>
            This takes a few seconds
          </T>
        </View>
      </View>
    </Animated.View>
  );
}

/** Alert.alert does nothing in a browser, so use the browser's own alert there. */
function notify(title: string, message: string) {
  if (Platform.OS === 'web') window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}
