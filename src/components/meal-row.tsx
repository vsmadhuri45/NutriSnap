import { Image } from 'expo-image';
import { router } from 'expo-router';
import { View } from 'react-native';

import { ChevronRight, PlusIcon } from '@/components/icons';
import { Card, T, Tap, kcal } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { mealEatenShare, shareLabel, type Meal } from '@/lib/store';

export function MealRow({ meal }: { meal: Meal }) {
  const c = useTheme();
  const ate = mealEatenShare(meal);
  const time = new Date(meal.createdAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  return (
    <Tap onPress={() => router.push({ pathname: '/meal/[id]', params: { id: meal.id } })}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: 12 }}>
        {meal.imageUri ? (
          <Image source={{ uri: meal.imageUri }} style={{ width: 64, height: 64, borderRadius: Radius.md }} contentFit="cover" />
        ) : (
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: Radius.md,
              backgroundColor: c.cardAlt,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <PlusIcon color={c.textTertiary} />
          </View>
        )}
        <View style={{ flex: 1, gap: 2 }}>
          <T variant="label" numberOfLines={1}>
            {meal.title}
          </T>
          <T variant="caption" tone="secondary">
            {time} · P {Math.round(meal.totals.protein)} · C {Math.round(meal.totals.carbs)} · F {Math.round(meal.totals.fat)}
          </T>
          {ate < 0.995 && (
            <T variant="caption" tone="accent" style={{ fontWeight: '600' }}>
              {eatenCaption(ate)}
            </T>
          )}
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <T variant="number" style={{ fontSize: 18 }}>
            {kcal(meal.totals.kcal)}
          </T>
          <T variant="caption" tone="tertiary">
            kcal
          </T>
        </View>
        <ChevronRight color={c.textTertiary} />
      </Card>
    </Tap>
  );
}

function eatenCaption(ate: number) {
  if (ate < 0.005) return 'Not eaten · all left over';
  const r = Math.round(ate * 20) / 20;
  const label = r >= 1 || r <= 0 ? `${Math.round(ate * 100)}%` : shareLabel(r);
  return `Ate ${label === 'Half' ? 'half' : label} · rest left over`;
}
