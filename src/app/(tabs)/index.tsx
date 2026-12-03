import { router } from 'expo-router';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { BurnCard } from '@/components/burn-card';
import { CalorieRing, MacroBar } from '@/components/charts';
import { CameraIcon, PlusIcon } from '@/components/icons';
import { MealRow } from '@/components/meal-row';
import { LimitsCard } from '@/components/limits-card';
import { VitalsCard } from '@/components/vitals-card';
import { WaterCard } from '@/components/water-card';
import { WorkoutCard } from '@/components/workout-card';
import { Screen } from '@/components/screen';
import { Button, Card, Row, T, Tap, kcal } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { EXCESS_THRESHOLD_KCAL } from '@/lib/exercise';
import { sumMacros } from '@/lib/nutrition-db';
import { dayKey, mealsOn, now, useStore } from '@/lib/store';
import { burnedOn } from '@/lib/workouts';

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function Today() {
  const c = useTheme();
  const { state } = useStore();
  const targets = state.targets!;
  const today = mealsOn(state.meals, now());
  const totals = sumMacros(today.map((m) => m.totals));
  // Workouts marked done today raise today's calorie budget.
  const burned = burnedOn(state.workouts, dayKey(now()));
  const budget = targets.kcal + burned;
  const date = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <Screen>
      <View style={{ gap: 2 }}>
        <T variant="caption" tone="secondary" style={{ textTransform: 'uppercase', letterSpacing: 0.8 }}>
          {date}
        </T>
        <T variant="title">
          {greeting()}
          {state.profile?.name ? `, ${state.profile.name}` : ''}
        </T>
      </View>

      <Animated.View entering={FadeInDown.duration(500)}>
        <Card style={{ alignItems: 'center', gap: Spacing.four, paddingVertical: Spacing.four }}>
          <CalorieRing eaten={totals.kcal} goal={budget} />
          <Row style={{ alignSelf: 'stretch', justifyContent: 'space-around' }}>
            <Stat label="Eaten" value={kcal(totals.kcal)} />
            <View style={{ width: 1, height: 28, backgroundColor: c.border }} />
            <Stat label="Burned" value={burned > 0 ? `+${kcal(burned)}` : '0'} />
            <View style={{ width: 1, height: 28, backgroundColor: c.border }} />
            <Stat label="Goal" value={kcal(targets.kcal)} />
          </Row>
          <Row gap={Spacing.three} style={{ alignSelf: 'stretch' }}>
            <MacroBar label="Protein" value={totals.protein} goal={targets.protein} color={c.protein} />
            <MacroBar label="Carbs" value={totals.carbs} goal={targets.carbs} color={c.carbs} />
          </Row>
          <Row gap={Spacing.three} style={{ alignSelf: 'stretch' }}>
            <MacroBar label="Fat" value={totals.fat} goal={targets.fat} color={c.fat} />
            <MacroBar label="Fibre" value={totals.fibre} goal={targets.fibre} color={c.fibre} />
          </Row>
        </Card>
      </Animated.View>

      {totals.kcal - budget >= EXCESS_THRESHOLD_KCAL && (
        <Animated.View entering={FadeInDown.delay(60).duration(450)}>
          <BurnCard eaten={totals.kcal} goal={budget} weightKg={state.profile?.weightKg ?? 65} />
        </Animated.View>
      )}

      <Animated.View entering={FadeInDown.delay(70).duration(450)}>
        <WorkoutCard />
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(75).duration(450)}>
        <VitalsCard />
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(80).duration(450)}>
        <WaterCard />
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(120).duration(450)}>
        <LimitsCard totals={totals} targets={targets} />
      </Animated.View>

      <Row style={{ justifyContent: 'space-between', marginTop: Spacing.two }}>
        <T variant="heading">Meals</T>
        <Tap onPress={() => router.push('/add-food')} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <PlusIcon color={c.accent} size={18} />
          <T variant="label" tone="accent">
            Add manually
          </T>
        </Tap>
      </Row>

      {today.length === 0 ? (
        <Animated.View entering={FadeInDown.delay(150).duration(450)}>
          <Card style={{ alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.five }}>
            <View
              style={{
                width: 64,
                height: 64,
                borderRadius: 32,
                backgroundColor: c.accentSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <CameraIcon color={c.accent} size={30} />
            </View>
            <T variant="heading">Nothing logged yet</T>
            <T tone="secondary" style={{ textAlign: 'center' }}>
              Snap your next meal and we&apos;ll do the counting.
            </T>
            <Button title="Scan a meal" onPress={() => router.push('/scan')} style={{ alignSelf: 'stretch' }} />
          </Card>
        </Animated.View>
      ) : (
        today.map((m, i) => (
          <Animated.View key={m.id} entering={FadeInDown.delay(100 + i * 70).duration(400)}>
            <MealRow meal={m} />
          </Animated.View>
        ))
      )}
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <T variant="number">{value}</T>
      <T variant="caption" tone="secondary">
        {label}
      </T>
    </View>
  );
}
