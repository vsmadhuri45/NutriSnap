import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CheckIcon, ChevronRight, CloseIcon, MinusIcon, PlusIcon } from '@/components/icons';
import { Button, Card, Row, T, Tap, haptic, kcal } from '@/components/ui';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { dayKey, now, useStore, uuid } from '@/lib/store';
import {
  COOL_DOWN_TEXT,
  WARM_UP_TEXT,
  buildSession,
  sessionKcal,
  type Block,
  type SessionType,
} from '@/lib/workouts';

const TYPES: SessionType[] = ['fullA', 'fullB', 'upper', 'lower', 'cardio', 'hiit', 'mobility'];

export default function WorkoutDetail() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { type } = useLocalSearchParams<{ type: string }>();
  const { state, dispatch } = useStore();
  const plan = state.workoutPlan ?? ({ goal: 'fit', level: 'beginner', place: 'home', startedAt: 0 } as const);
  const sessionType = TYPES.includes(type as SessionType) ? (type as SessionType) : 'fullA';
  const session = buildSession(sessionType, plan.level, plan.place);
  const weight = state.profile?.weightKg ?? 65;
  const [minutes, setMinutes] = useState(session.minutes);
  const est = sessionKcal(session.met, minutes, weight);
  const today = dayKey(now());
  const doneToday = state.workouts.find((w) => w.day === today && w.session === session.type);

  const markDone = () => {
    haptic('success');
    dispatch({
      type: 'logWorkout',
      log: { id: uuid(), day: today, session: session.type, title: session.title, minutes, kcal: est, createdAt: now() },
    });
  };

  const close = () => (router.canGoBack() ? router.back() : router.replace('/workout'));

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
              {session.focus}
            </T>
            <T variant="title" style={{ fontSize: 26 }}>
              {session.title}
            </T>
          </View>
          <Tap onPress={close} accessibilityLabel="Close" style={{ padding: 8 }}>
            <CloseIcon color={c.text} />
          </Tap>
        </Row>

        <ScrollView
          contentContainerStyle={{ padding: Spacing.three + 4, gap: Spacing.three, paddingBottom: Spacing.five }}
          showsVerticalScrollIndicator={false}>
          <Row gap={Spacing.two}>
            <Pill label={`${session.minutes} min`} />
            <Pill label={`about ${kcal(sessionKcal(session.met, session.minutes, weight))} kcal`} />
            {session.restSec > 0 && <Pill label={`${session.restSec} s rest`} />}
          </Row>

          <Card style={{ gap: 6, backgroundColor: c.cardAlt, borderColor: c.cardAlt }}>
            <T variant="label">How it works</T>
            <T variant="caption" tone="secondary">
              {session.format}
            </T>
            <T variant="caption" tone="secondary">
              {WARM_UP_TEXT}
            </T>
          </Card>

          {session.blocks.map((b, i) => (
            <MoveCard key={`${b.move}-${i}`} block={b} index={i + 1} />
          ))}

          <T variant="caption" tone="secondary">
            {COOL_DOWN_TEXT}
          </T>
          <T variant="caption" tone="tertiary">
            Stop if you feel pain, dizziness or chest tightness. Calories are estimates for your weight (
            {Math.round(weight)} kg), counting only what you burn above resting.
          </T>
        </ScrollView>

        <View
          style={{
            paddingHorizontal: Spacing.three + 4,
            paddingTop: Spacing.two,
            paddingBottom: insets.bottom + Spacing.three,
            gap: Spacing.two,
            borderTopWidth: 1,
            borderTopColor: c.border,
          }}>
          {doneToday ? (
            <>
              <Row gap={Spacing.two} style={{ justifyContent: 'center', paddingVertical: 6 }}>
                <CheckIcon color={c.success} size={20} strokeWidth={3} />
                <T variant="label" style={{ color: c.success }}>
                  Done today · {doneToday.minutes} min · {kcal(doneToday.kcal)} kcal added to today
                </T>
              </Row>
              <Button
                title="Undo"
                variant="ghost"
                style={{ height: 44 }}
                onPress={() => dispatch({ type: 'deleteWorkout', id: doneToday.id })}
              />
            </>
          ) : (
            <>
              <Row style={{ justifyContent: 'space-between' }}>
                <T variant="label" tone="secondary">
                  How long did you train?
                </T>
                <Row gap={Spacing.two}>
                  <Step label="5 minutes less" onPress={() => setMinutes((m) => Math.max(5, m - 5))}>
                    <MinusIcon color={c.text} size={18} />
                  </Step>
                  <T variant="label" style={{ width: 58, textAlign: 'center' }}>
                    {minutes} min
                  </T>
                  <Step label="5 minutes more" onPress={() => setMinutes((m) => Math.min(180, m + 5))}>
                    <PlusIcon color={c.text} size={18} />
                  </Step>
                </Row>
              </Row>
              <Button title={`Mark as done · ${kcal(est)} kcal`} onPress={markDone} />
            </>
          )}
        </View>
      </View>
    </View>
  );
}

function Pill({ label }: { label: string }) {
  const c = useTheme();
  return (
    <View style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: Radius.pill, backgroundColor: c.card, borderWidth: 1, borderColor: c.border }}>
      <T variant="caption">{label}</T>
    </View>
  );
}

function Step({ children, onPress, label }: { children: ReactNode; onPress: () => void; label: string }) {
  const c = useTheme();
  return (
    <Tap
      onPress={onPress}
      accessibilityLabel={label}
      style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: c.cardAlt, alignItems: 'center', justifyContent: 'center' }}>
      {children}
    </Tap>
  );
}

/** One exercise; tap to show how to do it. */
function MoveCard({ block, index }: { block: Block; index: number }) {
  const c = useTheme();
  const [open, setOpen] = useState(index === 1);
  return (
    <Card style={{ gap: Spacing.three }}>
      <Tap onPress={() => setOpen((o) => !o)} accessibilityLabel={`${block.name}, ${open ? 'hide' : 'show'} how to`}>
        <Row gap={Spacing.three}>
          <View
            style={{
              width: 32,
              height: 32,
              borderRadius: 16,
              backgroundColor: c.accentSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <T variant="label" tone="accent">
              {index}
            </T>
          </View>
          <View style={{ flex: 1 }}>
            <T variant="label">{block.name}</T>
            <T variant="caption" tone="secondary">
              {block.sets > 1 ? `${block.sets} sets × ${block.reps}` : block.reps}
            </T>
          </View>
          <View style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}>
            <ChevronRight color={c.textTertiary} size={18} />
          </View>
        </Row>
      </Tap>
      {open && (
        <View style={{ gap: 6, paddingLeft: 44 }}>
          {block.how.map((step, i) => (
            <Row key={i} gap={Spacing.two} style={{ alignItems: 'flex-start' }}>
              <T variant="caption" tone="tertiary" style={{ width: 14 }}>
                {i + 1}.
              </T>
              <T variant="caption" tone="secondary" style={{ flex: 1 }}>
                {step}
              </T>
            </Row>
          ))}
          {block.easier && (
            <View style={{ marginTop: 4, padding: Spacing.two + 2, borderRadius: Radius.sm, backgroundColor: c.cardAlt }}>
              <T variant="caption">
                <T variant="caption" style={{ fontWeight: '600' }}>
                  Easier:{' '}
                </T>
                {block.easier}
              </T>
            </View>
          )}
        </View>
      )}
    </Card>
  );
}
