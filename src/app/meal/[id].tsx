import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { CloseIcon } from '@/components/icons';
import { gramsShort } from '@/components/limits-card';
import { Screen } from '@/components/screen';
import { Button, Card, Row, T, Tap, kcal } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useStore } from '@/lib/store';

export default function MealDetail() {
  const c = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, dispatch } = useStore();
  const meal = state.meals.find((m) => m.id === id);

  if (!meal) {
    return (
      <Screen>
        <T>Meal not found.</T>
      </Screen>
    );
  }

  const del = () => {
    dispatch({ type: 'deleteMeal', id: meal.id });
    router.back();
  };

  return (
    <Screen footer={<Button title="Delete meal" variant="secondary" onPress={del} />}>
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
            {kcal(meal.totals.kcal)}
          </T>
          <T tone="secondary" style={{ marginBottom: 6 }}>
            kcal
          </T>
        </Row>
        <T variant="caption" tone="secondary">
          Range {kcal(meal.kcalLow)} to {kcal(meal.kcalHigh)} kcal · P {Math.round(meal.totals.protein)} g · C{' '}
          {Math.round(meal.totals.carbs)} g · F {Math.round(meal.totals.fat)} g · Fibre {Math.round(meal.totals.fibre ?? 0)} g
        </T>
        <T variant="caption" tone="secondary">
          Added sugar {gramsShort(meal.totals.sugar ?? 0)} · Salt {gramsShort(meal.totals.salt ?? 0)} · Oil and ghee{' '}
          {gramsShort(meal.totals.oil ?? 0)}
        </T>
      </Card>
      <Card padded={false}>
        {meal.items.map((it, i) => (
          <Row
            key={`${it.foodId}-${i}`}
            style={{
              justifyContent: 'space-between',
              paddingHorizontal: Spacing.three + 4,
              paddingVertical: 14,
              borderBottomWidth: i === meal.items.length - 1 ? 0 : 1,
              borderBottomColor: c.border,
            }}>
            <View style={{ flex: 1 }}>
              <T variant="label">{it.label}</T>
              <T variant="caption" tone="secondary">
                {Math.round(it.grams)} g
              </T>
            </View>
            <T variant="label">{kcal(it.macros.kcal)} kcal</T>
          </Row>
        ))}
      </Card>
    </Screen>
  );
}
