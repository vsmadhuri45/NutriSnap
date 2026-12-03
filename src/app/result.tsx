import { Image } from 'expo-image';
import { Redirect, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp, LinearTransition, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CountUp } from '@/components/charts';
import { LIMITS, gramsShort, limitStatus, overLimits } from '@/components/limits-card';
import { CloseIcon, MinusIcon, PlusIcon, TrashIcon } from '@/components/icons';
import { Screen } from '@/components/screen';
import { Button, Card, Chip, ConfidenceDot, Row, T, Tap, haptic, kcal } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { confidenceLevel, nutritionFor, totalsFor, type DetectedItem } from '@/lib/analyze';
import { getFood, macrosFor, sumMacros } from '@/lib/nutrition-db';
import { mealsOn, newMeal, now, useStore, type LoggedItem } from '@/lib/store';

export default function Result() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { state, dispatch } = useStore();
  const pending = state.pending;
  const [items, setItems] = useState<DetectedItem[]>(pending?.analysis.items ?? []);
  const [answers, setAnswers] = useState<Record<string, number>>(
    Object.fromEntries((pending?.analysis.questions ?? []).map((q) => [q.id, q.defaultIndex])),
  );

  // Items added from the food search come back through `pending`.
  useFocusEffect(
    useCallback(() => {
      if (pending && pending.analysis.items.length > items.length) setItems(pending.analysis.items);
    }, [pending, items.length]),
  );

  if (!pending) return <Redirect href="/" />;
  const { analysis, imageUri } = pending;

  const extras = analysis.questions.flatMap((q) => {
    const o = q.options[answers[q.id] ?? q.defaultIndex];
    return o?.addFoodId && o.addGrams ? [{ foodId: o.addFoodId, grams: o.addGrams }] : [];
  });
  const totals = totalsFor(items, extras);
  // What today would look like with this meal logged.
  const targets = state.targets;
  const dayAfter = sumMacros([...mealsOn(state.meals, now()).map((m) => m.totals), totals.mid]);
  const wouldBeOver = targets ? overLimits(dayAfter, targets) : [];

  const sync = (next: DetectedItem[]) => {
    setItems(next);
    dispatch({ type: 'setPending', pending: { imageUri, analysis: { ...analysis, items: next } } });
  };

  const scale = (i: number, dir: 1 | -1) => {
    const it = items[i];
    const food = getFood(it.foodId);
    const step = Math.max(5, Math.round(((food?.serving ?? 100) * 0.25) / 5) * 5);
    const g = Math.max(step, it.grams + dir * step);
    const k = g / it.grams;
    haptic('light');
    sync(items.map((x, j) => (j === i ? { ...x, grams: g, gramsLow: Math.round(x.gramsLow * k), gramsHigh: Math.round(x.gramsHigh * k), confidence: Math.max(x.confidence, 0.9) } : x)));
  };

  const remove = (i: number) => {
    haptic('medium');
    sync(items.filter((_, j) => j !== i));
  };

  const save = () => {
    const logged: LoggedItem[] = totals.per.map((p) => ({
      foodId: p.item.foodId,
      label: p.item.label,
      grams: p.item.grams,
      macros: p.mid,
    }));
    extras.forEach((e) => {
      const f = getFood(e.foodId);
      if (f) {
        logged.push({ foodId: f.id, label: f.name, grams: e.grams, macros: macrosFor(f, e.grams) });
      }
    });
    dispatch({
      type: 'addMeal',
      meal: newMeal({
        title: analysis.title,
        imageUri,
        items: logged,
        totals: totals.mid,
        kcalLow: totals.low,
        kcalHigh: totals.high,
      }),
    });
    dispatch({ type: 'setPending', pending: null });
    haptic('success');
    router.dismissAll();
    router.replace('/');
  };

  const close = () => {
    dispatch({ type: 'setPending', pending: null });
    router.back();
  };

  return (
    <Screen
      style={{ paddingTop: 0, paddingHorizontal: 0 }}
      footer={<Button title={`Log ${kcal(totals.mid.kcal)} kcal`} onPress={save} disabled={items.length === 0} />}>
      <View style={{ aspectRatio: 1, width: '100%', backgroundColor: '#111' }}>
        <Image source={{ uri: imageUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.12)' }]} />
        {items.map((it, i) => (
          <Animated.View
            key={`${it.foodId}-${i}`}
            entering={ZoomIn.delay(250 + i * 140).springify().damping(14)}
            style={{
              position: 'absolute',
              left: `${Math.min(Math.max(it.x, 0.12), 0.88) * 100}%`,
              top: `${Math.min(Math.max(it.y, 0.12), 0.9) * 100}%`,
              transform: [{ translateX: -80 }, { translateY: -18 }],
              width: 160,
              alignItems: 'center',
            }}>
            <View
              style={{
                backgroundColor: 'rgba(255,255,255,0.94)',
                borderRadius: Radius.pill,
                paddingHorizontal: 10,
                paddingVertical: 5,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                shadowColor: '#000',
                shadowOpacity: 0.18,
                shadowRadius: 8,
                shadowOffset: { width: 0, height: 3 },
              }}>
              <ConfidenceDot level={confidenceLevel(it.confidence)} />
              <T variant="caption" style={{ color: '#16181D', fontWeight: '700' }} numberOfLines={1}>
                {kcal(nutritionFor(it).mid.kcal)}
              </T>
              <T variant="caption" style={{ color: '#6B6F78', maxWidth: 96 }} numberOfLines={1}>
                {it.label.split(' / ')[0]}
              </T>
            </View>
            <View style={{ width: 2, height: 10, backgroundColor: 'rgba(255,255,255,0.9)' }} />
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#fff' }} />
          </Animated.View>
        ))}
        <Tap
          onPress={close}
          accessibilityLabel="Close"
          style={{
            position: 'absolute',
            top: insets.top + 12,
            left: 16,
            width: 40,
            height: 40,
            borderRadius: 20,
            backgroundColor: 'rgba(0,0,0,0.45)',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <CloseIcon color="#fff" size={20} />
        </Tap>
      </View>

      <View style={{ paddingHorizontal: Spacing.three + 4, gap: Spacing.three, marginTop: -Spacing.five }}>
        <Animated.View entering={FadeInUp.duration(450)}>
          <Card style={{ gap: Spacing.three }}>
            {analysis.demo && (
              <View style={{ backgroundColor: c.accentSoft, borderRadius: Radius.sm, padding: 10 }}>
                <T variant="caption" tone="accent" style={{ fontWeight: '600' }}>
                  Demo result. Connect the AI backend to analyse your real photo.
                </T>
              </View>
            )}
            <T variant="label" tone="secondary">
              {analysis.title}
            </T>
            <Row style={{ alignItems: 'flex-end' }} gap={6}>
              <CountUp value={totals.mid.kcal} variant="display" duration={900} />
              <T tone="secondary" style={{ marginBottom: 8 }}>
                kcal
              </T>
            </Row>
            <T variant="caption" tone="secondary">
              Likely between {kcal(totals.low)} and {kcal(totals.high)} kcal
            </T>
            <Row gap={6}>
              <MacroPill label="Protein" g={totals.mid.protein} color={c.protein} />
              <MacroPill label="Carbs" g={totals.mid.carbs} color={c.carbs} />
              <MacroPill label="Fat" g={totals.mid.fat} color={c.fat} />
              <MacroPill label="Fibre" g={totals.mid.fibre} color={c.fibre} />
            </Row>
          </Card>
        </Animated.View>

        {analysis.questions.map((q) => (
          <Animated.View key={q.id} entering={FadeInDown.delay(300).duration(400)}>
            <Card style={{ gap: Spacing.two + 4, borderColor: c.accent, borderWidth: 1.5 }}>
              <T variant="caption" tone="accent" style={{ fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 }}>
                Quick question
              </T>
              <T variant="label">{q.prompt}</T>
              <Row style={{ flexWrap: 'wrap' }}>
                {q.options.map((o, oi) => (
                  <Chip
                    key={o.label}
                    label={o.label}
                    selected={(answers[q.id] ?? q.defaultIndex) === oi}
                    onPress={() => setAnswers({ ...answers, [q.id]: oi })}
                  />
                ))}
              </Row>
              <T variant="caption" tone="tertiary">
                Hidden oil is the biggest reason photo estimates miss. Your answer is added to the total.
              </T>
            </Card>
          </Animated.View>
        ))}

        {targets && (
          <Animated.View entering={FadeInDown.delay(340).duration(400)}>
            <Card style={{ gap: Spacing.two + 4 }}>
              <T variant="label">Sugar, salt and oil in this meal</T>
              <Row gap={6}>
                {LIMITS.map((l) => {
                  const status = limitStatus(dayAfter[l.key], targets[l.max]);
                  return (
                    <View
                      key={l.key}
                      style={{ flex: 1, backgroundColor: c.cardAlt, borderRadius: Radius.md, paddingVertical: 10, paddingHorizontal: 8, gap: 2 }}>
                      <T variant="caption" tone="secondary" numberOfLines={1}>
                        {l.label}
                      </T>
                      <T variant="label" style={status === 'over' ? { color: c.danger } : status === 'near' ? { color: c.warning } : undefined}>
                        {gramsShort(totals.mid[l.key])}
                      </T>
                    </View>
                  );
                })}
              </Row>
              {wouldBeOver.length > 0 ? (
                <View accessibilityRole="alert" style={{ backgroundColor: `${c.danger}1A`, borderRadius: Radius.sm, padding: 10, gap: 2 }}>
                  {wouldBeOver.map((l) => (
                    <T key={l.key} variant="caption" style={{ color: c.danger, fontWeight: '600' }}>
                      This takes you over today&apos;s {l.label.toLowerCase()} limit: {gramsShort(l.value)} of {l.limit} g
                    </T>
                  ))}
                </View>
              ) : (
                <T variant="caption" tone="tertiary">
                  Today with this meal: sugar {gramsShort(dayAfter.sugar)} of {targets.sugarMax} g, salt {gramsShort(dayAfter.salt)} of{' '}
                  {targets.saltMax} g, oil {gramsShort(dayAfter.oil)} of {targets.oilMax} g.
                </T>
              )}
            </Card>
          </Animated.View>
        )}

        <Row style={{ justifyContent: 'space-between', marginTop: Spacing.two }}>
          <T variant="heading">On your plate</T>
          <Tap
            onPress={() => router.push({ pathname: '/add-food', params: { target: 'result' } })}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <PlusIcon color={c.accent} size={18} />
            <T variant="label" tone="accent">
              Add item
            </T>
          </Tap>
        </Row>

        {totals.per.map((p, i) => {
          const level = confidenceLevel(p.item.confidence);
          return (
            <Animated.View key={`${p.item.foodId}-${i}`} entering={FadeInDown.delay(380 + i * 80).duration(400)} layout={LinearTransition}>
              <Card style={{ gap: Spacing.two + 4 }}>
                <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T variant="label">{p.item.label}</T>
                    <Row gap={6}>
                      <ConfidenceDot level={level} />
                      <T variant="caption" tone="secondary">
                        {level === 'high' ? 'Confident' : level === 'medium' ? 'Fairly sure' : 'Please check'} · {kcal(p.low)} to{' '}
                        {kcal(p.high)} kcal
                      </T>
                    </Row>
                  </View>
                  <T variant="number" style={{ fontSize: 20 }}>
                    {kcal(p.mid.kcal)}
                  </T>
                </Row>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Row gap={Spacing.two}>
                    <StepBtn onPress={() => scale(i, -1)} label="Less">
                      <MinusIcon color={c.text} size={18} />
                    </StepBtn>
                    <View style={{ minWidth: 70, alignItems: 'center' }}>
                      <T variant="label">
                        {Math.round(p.item.grams)} {getFood(p.item.foodId)?.unit ?? 'g'}
                      </T>
                    </View>
                    <StepBtn onPress={() => scale(i, 1)} label="More">
                      <PlusIcon color={c.text} size={18} />
                    </StepBtn>
                  </Row>
                  <Tap onPress={() => remove(i)} accessibilityLabel={`Remove ${p.item.label}`} style={{ padding: 8 }}>
                    <TrashIcon color={c.textTertiary} />
                  </Tap>
                </Row>
              </Card>
            </Animated.View>
          );
        })}
        <T variant="caption" tone="tertiary" style={{ textAlign: 'center', marginTop: Spacing.two }}>
          Photo estimates are approximate. Adjust portions for the best accuracy.
        </T>
      </View>
    </Screen>
  );
}

function MacroPill({ label, g, color }: { label: string; g: number; color: string }) {
  const c = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.cardAlt, borderRadius: Radius.md, paddingVertical: 10, paddingHorizontal: 8, gap: 2 }}>
      <Row gap={5}>
        <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color }} />
        <T variant="caption" tone="secondary">
          {label}
        </T>
      </Row>
      <T variant="label">{Math.round(g)} g</T>
    </View>
  );
}

function StepBtn({ children, onPress, label }: { children: React.ReactNode; onPress: () => void; label: string }) {
  const c = useTheme();
  return (
    <Tap
      onPress={onPress}
      hapticKind={null}
      accessibilityLabel={label}
      style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.cardAlt, alignItems: 'center', justifyContent: 'center' }}>
      {children}
    </Tap>
  );
}
