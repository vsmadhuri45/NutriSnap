import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Alert, Platform, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';

import { CameraIcon, CloseIcon, MinusIcon, PlusIcon } from '@/components/icons';
import { gramsShort } from '@/components/limits-card';
import { Screen } from '@/components/screen';
import { Button, Card, Chip, Row, T, Tap, haptic, kcal } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { AnalyzeError, estimateLeftovers } from '@/lib/analyze';
import { accessToken } from '@/lib/backend';
import { webJpeg } from '@/lib/photo';
import { EATEN_PRESETS as PRESETS, eatenShare, servedTotals, shareLabel, useStore, withEaten, type Meal } from '@/lib/store';


export default function MealDetail() {
  const c = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, dispatch } = useStore();
  const meal = state.meals.find((m) => m.id === id);
  // Unsaved eaten share per item; null = nothing changed yet.
  const [draft, setDraft] = useState<number[] | null>(null);
  const [custom, setCustom] = useState(false);
  const [perItem, setPerItem] = useState(false);
  const [checking, setChecking] = useState(false);
  const [aiNote, setAiNote] = useState<string | null>(null);

  if (!meal) {
    return (
      <Screen>
        <T>Meal not found.</T>
      </Screen>
    );
  }

  const saved = meal.items.map(eatenShare);
  const shares = draft ?? saved;
  const view: Meal = draft ? withEaten(meal, draft) : meal;
  const served = servedTotals(meal);
  const servedKcal = served.kcal;
  const eatenKcal = view.totals.kcal;
  const overall = servedKcal > 0 ? eatenKcal / servedKcal : 1;
  const uniform = shares.every((s) => Math.abs(s - shares[0]) < 0.005);
  const dirty = draft !== null && draft.some((s, i) => Math.abs(s - saved[i]) >= 0.005);

  const setAll = (v: number) => {
    haptic('light');
    setAiNote(null);
    setDraft(meal.items.map(() => Math.min(1, Math.max(0, Math.round(v * 100) / 100))));
  };

  const step = (dir: 1 | -1) => setAll(Math.round((overall + dir * 0.05) * 20) / 20);

  const stepItem = (i: number, dir: 1 | -1) => {
    haptic('light');
    setDraft(shares.map((s, j) => (j === i ? Math.min(1, Math.max(0, Math.round((s + dir * 0.1) * 10) / 10)) : s)));
  };

  const save = () => {
    if (!draft) return;
    dispatch({ type: 'updateMeal', meal: withEaten(meal, draft) });
    haptic('success');
    setDraft(null);
    setAiNote(null);
  };

  const del = () => {
    dispatch({ type: 'deleteMeal', id: meal.id });
    router.back();
  };

  const snapLeftovers = async () => {
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6, base64: true, allowsEditing: false };
    let result: ImagePicker.ImagePickerResult;
    if (Platform.OS !== 'web') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        notify('Camera access needed', 'Allow camera access in Settings to photograph your leftovers.');
        return;
      }
      result = await ImagePicker.launchCameraAsync(opts);
    } else {
      // On phones the browser offers the camera here too.
      result = await ImagePicker.launchImageLibraryAsync(opts);
    }
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    setChecking(true);
    try {
      const web = await webJpeg(asset.uri);
      const est = await estimateLeftovers({
        base64: web?.base64 ?? asset.base64,
        mediaType: web?.mediaType ?? asset.mimeType ?? 'image/jpeg',
        items: meal.items.map((it) => ({ foodId: it.foodId, label: it.label, grams: it.grams })),
        accessToken: await accessToken(),
      });
      haptic('success');
      setDraft(est.eaten);
      setCustom(false);
      setPerItem(!est.eaten.every((s) => Math.abs(s - est.eaten[0]) < 0.005));
      setAiNote(
        `${est.demo ? 'Sample estimate (AI not connected). ' : ''}Estimated from your leftover photo${
          est.confidence < 0.6 ? ', with low certainty' : ''
        }. Check each food, then save.`,
      );
    } catch (e) {
      haptic('warning');
      const code = e instanceof AnalyzeError ? e.code : 'network';
      if (code === 'not_food') notify("Couldn't see a plate", 'Take the photo from above, with the plate or bowl in frame.');
      else if (code === 'function_outdated')
        notify(
          'Leftover photos are not switched on yet',
          `The analyze-meal function in Supabase needs updating to v5 (it says: ${
            (e instanceof AnalyzeError && e.detail) || 'unknown version'
          }). Use the buttons above for now.`,
        );
      else if (code === 'unauthorized') notify('Please sign in again', 'Your session expired. Sign out and sign in again.');
      else notify('Could not read that photo', `Check your connection and try again. (${code})`);
    } finally {
      setChecking(false);
    }
  };

  const selected = custom || !uniform ? null : PRESETS.find((p) => Math.abs(p.value - shares[0]) < 0.005)?.value ?? null;

  return (
    <Screen
      footer={
        dirty ? (
          <Row gap={Spacing.two + 4}>
            <View style={{ flex: 1 }}>
              <Button
                title="Cancel"
                variant="secondary"
                onPress={() => {
                  setDraft(null);
                  setAiNote(null);
                }}
              />
            </View>
            <View style={{ flex: 2 }}>
              <Button title={`Save · ${kcal(eatenKcal)} kcal`} onPress={save} />
            </View>
          </Row>
        ) : (
          <Button title="Delete meal" variant="secondary" onPress={del} />
        )
      }>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="title" style={{ fontSize: 26, flex: 1 }} numberOfLines={2}>
          {meal.title}
        </T>
        <Tap onPress={() => router.back()} accessibilityLabel="Close" style={{ padding: 6 }}>
          <CloseIcon color={c.text} />
        </Tap>
      </Row>
      <T variant="caption" tone="secondary">
        {new Date(meal.createdAt).toLocaleString('en-IN', { weekday: 'long', hour: 'numeric', minute: '2-digit' })}
      </T>
      {meal.imageUri && (
        <View style={{ aspectRatio: 1.3, borderRadius: Radius.lg, overflow: 'hidden' }}>
          <Image source={{ uri: meal.imageUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
        </View>
      )}
      <Card style={{ gap: 4 }}>
        <Row gap={6} style={{ alignItems: 'flex-end' }}>
          <T variant="display" style={{ fontSize: 40 }}>
            {kcal(eatenKcal)}
          </T>
          <T tone="secondary" style={{ marginBottom: 6 }}>
            kcal {overall < 0.995 ? 'eaten' : ''}
          </T>
        </Row>
        {overall < 0.995 && (
          <Animated.View entering={FadeIn.duration(250)}>
            <T variant="caption" tone="accent" style={{ fontWeight: '600' }}>
              {Math.round(overall * 100)}% of {kcal(servedKcal)} kcal served · {kcal(servedKcal - eatenKcal)} kcal left over
            </T>
          </Animated.View>
        )}
        <T variant="caption" tone="secondary">
          Range {kcal(view.kcalLow)} to {kcal(view.kcalHigh)} kcal · P {Math.round(view.totals.protein)} g · C{' '}
          {Math.round(view.totals.carbs)} g · F {Math.round(view.totals.fat)} g · Fibre {Math.round(view.totals.fibre ?? 0)} g
        </T>
        <T variant="caption" tone="secondary">
          Added sugar {gramsShort(view.totals.sugar ?? 0)} · Salt {gramsShort(view.totals.salt ?? 0)} · Oil and ghee{' '}
          {gramsShort(view.totals.oil ?? 0)}
        </T>
      </Card>

      <Card style={{ gap: Spacing.three }}>
        <View style={{ gap: 2 }}>
          <T variant="label">How much did you eat?</T>
          <T variant="caption" tone="secondary">
            Food you left won’t count toward today.
          </T>
        </View>
        <Row gap={Spacing.two} style={{ flexWrap: 'wrap' }}>
          {PRESETS.map((p) => (
            <Chip
              key={p.label}
              label={p.label}
              selected={selected === p.value}
              onPress={() => {
                setCustom(false);
                setPerItem(false);
                setAll(p.value);
              }}
            />
          ))}
          <Chip
            label={uniform && selected === null && !custom ? `${Math.round(shares[0] * 100)}%` : 'Custom'}
            selected={custom || (uniform && selected === null)}
            onPress={() => {
              haptic('light');
              setCustom(true);
              setPerItem(false);
              if (!uniform) setAll(overall);
            }}
          />
        </Row>
        {(custom || (uniform && selected === null)) && (
          <Animated.View entering={FadeIn.duration(200)} layout={LinearTransition}>
            <Row style={{ justifyContent: 'center', gap: Spacing.four }}>
              <RoundStep onPress={() => step(-1)} label="Less" icon={<MinusIcon color={c.text} size={20} />} />
              <T variant="number" style={{ fontSize: 28, minWidth: 90, textAlign: 'center' }}>
                {Math.round(overall * 100)}%
              </T>
              <RoundStep onPress={() => step(1)} label="More" icon={<PlusIcon color={c.text} size={20} />} />
            </Row>
          </Animated.View>
        )}
        <Button
          title={checking ? 'Checking your plate…' : 'Snap the leftovers'}
          variant="secondary"
          loading={checking}
          icon={<CameraIcon color={c.text} size={20} />}
          onPress={snapLeftovers}
        />
        {aiNote ? (
          <T variant="caption" tone="accent">
            {aiNote}
          </T>
        ) : (
          <T variant="caption" tone="tertiary">
            The AI compares the photo with what you logged. Free, no scan used.
          </T>
        )}
      </Card>

      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="label">On the plate</T>
        {meal.items.length > 1 && (
          <Tap onPress={() => {
              haptic('light');
              setPerItem((v) => !v);
            }} style={{ padding: 4 }}>
            <T variant="caption" tone="accent" style={{ fontWeight: '600' }}>
              {perItem ? 'Done' : 'Adjust each food'}
            </T>
          </Tap>
        )}
      </Row>
      <Card padded={false}>
        {view.items.map((it, i) => {
          const share = shares[i] ?? 1;
          const showStep = perItem || meal.items.length === 1;
          return (
            <Animated.View
              key={`${it.foodId}-${i}`}
              layout={LinearTransition}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: Spacing.two,
                paddingHorizontal: Spacing.three + 4,
                paddingVertical: 14,
                borderBottomWidth: i === meal.items.length - 1 ? 0 : 1,
                borderBottomColor: c.border,
              }}>
              <View style={{ flex: 1 }}>
                <T variant="label">{it.label}</T>
                <T variant="caption" tone="secondary">
                  {share < 0.995
                    ? `Ate ${Math.round(it.grams * share)} of ${Math.round(it.grams)} g · ${shareLabel(share)}`
                    : `${Math.round(it.grams)} g`}
                </T>
              </View>
              {showStep ? (
                <Row gap={6}>
                  <SmallStep onPress={() => stepItem(i, -1)} icon={<MinusIcon color={c.text} size={16} />} label={`Less ${it.label}`} />
                  <T variant="label" style={{ minWidth: 44, textAlign: 'center' }}>
                    {Math.round(share * 100)}%
                  </T>
                  <SmallStep onPress={() => stepItem(i, 1)} icon={<PlusIcon color={c.text} size={16} />} label={`More ${it.label}`} />
                </Row>
              ) : (
                <View style={{ alignItems: 'flex-end' }}>
                  <T variant="label">{kcal(it.macros.kcal * share)} kcal</T>
                  {share < 0.995 && (
                    <T variant="caption" tone="tertiary" style={{ textDecorationLine: 'line-through' }}>
                      {kcal(it.macros.kcal)}
                    </T>
                  )}
                </View>
              )}
            </Animated.View>
          );
        })}
      </Card>
    </Screen>
  );
}

function RoundStep({ onPress, icon, label }: { onPress: () => void; icon: ReactNode; label: string }) {
  const c = useTheme();
  return (
    <Tap
      onPress={onPress}
      accessibilityLabel={label}
      style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: c.cardAlt, alignItems: 'center', justifyContent: 'center' }}>
      {icon}
    </Tap>
  );
}

function SmallStep({ onPress, icon, label }: { onPress: () => void; icon: ReactNode; label: string }) {
  const c = useTheme();
  return (
    <Tap
      onPress={onPress}
      accessibilityLabel={label}
      style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c.cardAlt, alignItems: 'center', justifyContent: 'center' }}>
      {icon}
    </Tap>
  );
}

/** Alert.alert does nothing in a browser, so use the browser's own alert there. */
function notify(title: string, message: string) {
  if (Platform.OS === 'web') window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}
