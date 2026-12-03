import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { CheckIcon, ChevronRight, ClockIcon, DumbbellIcon, FlameIcon } from '@/components/icons';
import { Screen } from '@/components/screen';
import { Button, Card, Row, T, Tap, kcal } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { dayKey, now, useStore } from '@/lib/store';
import {
  DAY_NAMES,
  DAY_SHORT,
  GOALS,
  LEVELS,
  PLACES,
  goalFromDiet,
  planLabel,
  sessionKcal,
  weekPlan,
  weekStart,
  weekdayIndex,
  type PlanGoal,
  type PlanLevel,
  type PlanPlace,
  type Session,
} from '@/lib/workouts';

export default function Workout() {
  const { state } = useStore();
  const [editing, setEditing] = useState(false);
  if (!state.workoutPlan || editing) return <PlanPicker onDone={() => setEditing(false)} canCancel={editing} />;
  return <PlanWeek onChange={() => setEditing(true)} />;
}

/** Pick goal, level and place. */
function PlanPicker({ onDone, canCancel }: { onDone: () => void; canCancel: boolean }) {
  const c = useTheme();
  const { state, dispatch } = useStore();
  const current = state.workoutPlan;
  const [goal, setGoal] = useState<PlanGoal>(current?.goal ?? goalFromDiet(state.profile?.goal));
  const [level, setLevel] = useState<PlanLevel>(current?.level ?? 'beginner');
  const [place, setPlace] = useState<PlanPlace>(current?.place ?? 'home');
  const week = weekPlan({ goal, level, place });
  const days = week.filter(Boolean) as Session[];
  const avgMin = Math.round(days.reduce((s, d) => s + d.minutes, 0) / Math.max(1, days.length) / 5) * 5;

  const start = () => {
    dispatch({ type: 'setWorkoutPlan', plan: { goal, level, place, startedAt: now() } });
    onDone();
  };

  return (
    <Screen>
      <View style={{ gap: 2 }}>
        <T variant="caption" tone="secondary" style={{ textTransform: 'uppercase', letterSpacing: 0.8 }}>
          Workout plan
        </T>
        <T variant="title">{canCancel ? 'Change your plan' : 'Train with a plan'}</T>
        <T tone="secondary">Three quick choices and you get a weekly schedule, with how to do every exercise.</T>
      </View>

      <Choice title="Your goal" options={GOALS} value={goal} onPick={setGoal} />
      <Choice title="Your level" options={LEVELS} value={level} onPick={setLevel} />
      <Choice title="Where you train" options={PLACES} value={place} onPick={setPlace} />

      <Card style={{ gap: Spacing.three, backgroundColor: c.text, borderColor: c.text }}>
        <T variant="label" style={{ color: c.background }}>
          {days.length} workouts a week, about {avgMin} min each
        </T>
        <Row gap={6} style={{ justifyContent: 'space-between' }}>
          {week.map((s, i) => (
            <View key={i} style={{ alignItems: 'center', gap: 6, flex: 1 }}>
              <View
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 15,
                  backgroundColor: s ? c.accent : 'transparent',
                  borderWidth: s ? 0 : 1,
                  borderColor: c.textTertiary,
                }}
              />
              <T variant="caption" style={{ color: c.textTertiary }}>
                {DAY_SHORT[i]}
              </T>
            </View>
          ))}
        </Row>
        <T variant="caption" style={{ color: c.textTertiary }}>
          {days.map((d) => d.title).filter((t, i, a) => a.indexOf(t) === i).join(' · ')}
        </T>
      </Card>

      <Button title={canCancel ? 'Save plan' : 'Start this plan'} onPress={start} />
      {canCancel && <Button title="Cancel" variant="ghost" onPress={onDone} />}
    </Screen>
  );
}

function Choice<K extends string>({
  title,
  options,
  value,
  onPick,
}: {
  title: string;
  options: { key: K; label: string; blurb: string }[];
  value: K;
  onPick: (k: K) => void;
}) {
  const c = useTheme();
  return (
    <View style={{ gap: Spacing.two }}>
      <T variant="label" tone="secondary">
        {title}
      </T>
      <View style={{ gap: 6 }}>
        {options.map((o) => {
          const on = o.key === value;
          return (
            <Tap
              key={o.key}
              onPress={() => onPick(o.key)}
              accessibilityLabel={o.label}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: Spacing.three,
                padding: Spacing.three,
                borderRadius: Radius.md,
                backgroundColor: c.card,
                borderWidth: on ? 2 : 1,
                borderColor: on ? c.accent : c.border,
              }}>
              <View style={{ flex: 1 }}>
                <T variant="label">{o.label}</T>
                <T variant="caption" tone="secondary">
                  {o.blurb}
                </T>
              </View>
              <View
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 12,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: on ? c.accent : 'transparent',
                  borderWidth: on ? 0 : 2,
                  borderColor: c.border,
                }}>
                {on && <CheckIcon color={c.onAccent} size={14} strokeWidth={3} />}
              </View>
            </Tap>
          );
        })}
      </View>
    </View>
  );
}

/** The week: today's workout up top, then every day. */
function PlanWeek({ onChange }: { onChange: () => void }) {
  const c = useTheme();
  const { state } = useStore();
  const plan = state.workoutPlan!;
  const weight = state.profile?.weightKg ?? 65;
  const week = weekPlan(plan);
  const t = now();
  const todayIdx = weekdayIndex(t);
  const monday = weekStart(t);
  const dayKeys = week.map((_, i) => {
    const d = new Date(monday);
    d.setDate(d.getDate() + i);
    return dayKey(d.getTime());
  });
  const logsByDay = (k: string) => state.workouts.filter((w) => w.day === k);
  const today = week[todayIdx];
  const todayLogs = logsByDay(dayKeys[todayIdx]);
  const weekLogs = state.workouts.filter((w) => dayKeys.includes(w.day));
  const planned = week.filter(Boolean).length;
  const doneDays = new Set(weekLogs.map((w) => w.day)).size;
  const weekKcal = weekLogs.reduce((s, w) => s + w.kcal, 0);
  // Next scheduled session after today, for rest days.
  const nextIdx = week.findIndex((s, i) => i > todayIdx && s);

  return (
    <Screen>
      <View style={{ gap: 2 }}>
        <T variant="caption" tone="secondary" style={{ textTransform: 'uppercase', letterSpacing: 0.8 }}>
          {planLabel(plan)}
        </T>
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="title">Workout</T>
          <Tap onPress={onChange} accessibilityLabel="Change plan" style={{ padding: 6 }}>
            <T variant="label" tone="accent">
              Change plan
            </T>
          </Tap>
        </Row>
      </View>

      <Animated.View entering={FadeInDown.duration(450)}>
        {today ? (
          <TodayHero session={today} weight={weight} doneKcal={todayLogs.reduce((s, w) => s + w.kcal, 0)} done={todayLogs.length > 0} />
        ) : (
          <Card style={{ gap: Spacing.two }}>
            <T variant="caption" tone="secondary" style={{ textTransform: 'uppercase', letterSpacing: 0.8 }}>
              Today
            </T>
            <T variant="heading">Rest day</T>
            <T tone="secondary">
              Muscles get stronger while you rest. A relaxed walk or a stretch is a nice extra.
              {nextIdx >= 0 ? ` Next up: ${week[nextIdx]!.title} on ${DAY_NAMES[nextIdx]}.` : ''}
            </T>
            {todayLogs.length > 0 ? (
              <Row gap={6}>
                <CheckIcon color={c.success} size={18} />
                <T variant="label" style={{ color: c.success }}>
                  Extra workout done · {kcal(todayLogs.reduce((s, w) => s + w.kcal, 0))} kcal
                </T>
              </Row>
            ) : (
              <Row gap={Spacing.two} style={{ marginTop: 4 }}>
                <Button
                  title="Stretch (20 min)"
                  variant="secondary"
                  style={{ flex: 1, height: 46 }}
                  onPress={() => router.push({ pathname: '/workout/[type]', params: { type: 'mobility' } })}
                />
              </Row>
            )}
          </Card>
        )}
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(60).duration(450)}>
        <Card style={{ gap: Spacing.three }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T variant="heading">This week</T>
            <T variant="caption" tone="secondary">
              {Math.min(doneDays, planned)} of {planned} done{weekKcal > 0 ? ` · ${kcal(weekKcal)} kcal` : ''}
            </T>
          </Row>
          <View style={{ height: 8, borderRadius: Radius.pill, backgroundColor: c.cardAlt, overflow: 'hidden' }}>
            <View
              style={{
                width: `${Math.min(1, doneDays / Math.max(1, planned)) * 100}%`,
                height: '100%',
                backgroundColor: c.success,
                borderRadius: Radius.pill,
              }}
            />
          </View>
          <View style={{ gap: 2 }}>
            {week.map((s, i) => {
              const done = logsByDay(dayKeys[i]).length > 0;
              const isToday = i === todayIdx;
              // Only call a day missed if the plan had already started.
              const past = i < todayIdx && dayKeys[i] >= dayKey(plan.startedAt);
              return (
                <Tap
                  key={i}
                  disabled={!s}
                  onPress={() => s && router.push({ pathname: '/workout/[type]', params: { type: s.type } })}
                  accessibilityLabel={`${DAY_NAMES[i]}: ${s ? s.title : 'Rest'}`}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: Spacing.three,
                    paddingVertical: 10,
                    paddingHorizontal: 10,
                    borderRadius: Radius.sm,
                    backgroundColor: isToday ? c.cardAlt : 'transparent',
                  }}>
                  <View
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 16,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: done ? c.success : isToday ? c.accent : 'transparent',
                      borderWidth: done || isToday ? 0 : 1,
                      borderColor: c.border,
                    }}>
                    {done ? (
                      <CheckIcon color="#fff" size={16} strokeWidth={3} />
                    ) : (
                      <T variant="label" style={{ color: isToday ? c.onAccent : c.textSecondary }}>
                        {DAY_SHORT[i]}
                      </T>
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <T variant="label" style={{ color: s ? c.text : c.textTertiary }}>
                      {s ? s.title : 'Rest'}
                    </T>
                    <T variant="caption" tone="tertiary">
                      {DAY_NAMES[i]}
                      {s ? ` · ${s.minutes} min` : ''}
                      {s && past && !done ? ' · missed' : ''}
                    </T>
                  </View>
                  {s && <ChevronRight color={c.textTertiary} size={18} />}
                </Tap>
              );
            })}
          </View>
        </Card>
      </Animated.View>

      <T variant="caption" tone="tertiary" style={{ textAlign: 'center', paddingHorizontal: Spacing.three }}>
        Missed a day? No problem, just do the next one. Stop if anything hurts, and check with a doctor first if you
        have a heart, joint or other health condition, or are pregnant.
      </T>
    </Screen>
  );
}

function TodayHero({ session, weight, done, doneKcal }: { session: Session; weight: number; done: boolean; doneKcal: number }) {
  const c = useTheme();
  const est = sessionKcal(session.met, session.minutes, weight);
  const open = () => router.push({ pathname: '/workout/[type]', params: { type: session.type } });
  return (
    <Card style={{ gap: Spacing.three }}>
      <Row gap={Spacing.three}>
        <View
          style={{
            width: 52,
            height: 52,
            borderRadius: 16,
            backgroundColor: done ? c.success : c.accentSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          {done ? <CheckIcon color="#fff" size={26} strokeWidth={3} /> : <DumbbellIcon color={c.accent} size={28} />}
        </View>
        <View style={{ flex: 1 }}>
          <T variant="caption" tone="secondary" style={{ textTransform: 'uppercase', letterSpacing: 0.8 }}>
            {done ? 'Done today' : "Today's workout"}
          </T>
          <T variant="heading">{session.title}</T>
          <T variant="caption" tone="secondary">
            {session.focus}
          </T>
        </View>
      </Row>
      <Row gap={Spacing.four}>
        <Row gap={6}>
          <ClockIcon color={c.textSecondary} size={18} />
          <T variant="label">{session.minutes} min</T>
        </Row>
        <Row gap={6}>
          <FlameIcon color={c.accent} size={18} />
          <T variant="label">{done ? `${kcal(doneKcal)} kcal burned` : `about ${kcal(est)} kcal`}</T>
        </Row>
        <T variant="caption" tone="secondary">
          {session.blocks.length} exercises
        </T>
      </Row>
      <Button title={done ? 'See workout' : 'Start workout'} variant={done ? 'secondary' : 'primary'} onPress={open} />
    </Card>
  );
}
