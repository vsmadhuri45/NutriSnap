import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';

import { CameraIcon, CheckIcon, FlameIcon, SparkIcon } from '@/components/icons';
import { Screen } from '@/components/screen';
import { Button, Card, Chip, Row, T, Tap, haptic, kcal } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { signIn as backendSignIn } from '@/lib/backend';
import { computeTargets, type Activity, type GoalType, type Profile, type Sex } from '@/lib/goals';
import { useStore } from '@/lib/store';

type Step = 'welcome' | 'goal' | 'body' | 'plan' | 'signin';

export default function Onboarding() {
  const { state, dispatch } = useStore();
  const [step, setStep] = useState<Step>(state.profile ? 'signin' : 'welcome');
  const [p, setP] = useState<Profile>(
    state.profile ?? {
      name: '',
      sex: 'female',
      age: 30,
      heightCm: 165,
      weightKg: 68,
      activity: 'light',
      goal: 'lose',
    },
  );

  const finishProfile = () => {
    dispatch({ type: 'setProfile', profile: p });
    setStep('signin');
  };

  const signIn = async (provider: 'apple' | 'google') => {
    // Supabase session (anonymous until Apple/Google providers are set up);
    // it refreshes silently, so the user signs in once.
    const res = await backendSignIn();
    if (res && 'error' in res) {
      Alert.alert('Could not sign in', res.error);
      return;
    }
    haptic('success');
    dispatch({ type: 'signIn', user: { id: res?.userId ?? `local-${Date.now()}`, name: p.name || 'You', provider } });
    // Save the profile now that there is an account to save it to.
    dispatch({ type: 'setProfile', profile: p });
    router.replace('/');
  };

  return (
    <Animated.View key={step} entering={FadeIn.duration(250)} exiting={FadeOut.duration(150)} style={{ flex: 1 }}>
      {step === 'welcome' && <Welcome onNext={() => setStep('goal')} />}
      {step === 'goal' && <GoalStep p={p} setP={setP} onNext={() => setStep('body')} />}
      {step === 'body' && <BodyStep p={p} setP={setP} onNext={() => setStep('plan')} />}
      {step === 'plan' && <PlanStep p={p} onNext={finishProfile} onBack={() => setStep('body')} />}
      {step === 'signin' && <SignIn onSignIn={signIn} />}
    </Animated.View>
  );
}

function Welcome({ onNext }: { onNext: () => void }) {
  const c = useTheme();
  const features = [
    { icon: <CameraIcon color={c.accent} />, title: 'Snap your plate', body: 'Every food on it, recognised in seconds.' },
    { icon: <FlameIcon color={c.accent} />, title: 'Honest numbers', body: 'Calories with a range, never fake precision.' },
    { icon: <CheckIcon color={c.accent} />, title: 'Fix anything in a tap', body: 'Adjust portions or answer one quick question.' },
  ];
  return (
    <Screen scroll={false} footer={<Button title="Get started" onPress={onNext} />}>
      <View style={{ flex: 1, justifyContent: 'center', gap: Spacing.five }}>
        <Animated.View entering={FadeInDown.duration(500)} style={{ gap: Spacing.three }}>
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: 20,
              backgroundColor: c.accent,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <SparkIcon color={c.onAccent} size={34} />
          </View>
          <T variant="display" style={{ fontSize: 48, lineHeight: 52 }}>
            Know what{'\n'}you eat.
          </T>
          <T variant="body" tone="secondary" style={{ fontSize: 18, lineHeight: 26 }}>
            Point your camera at any meal. Morsel works out the calories and macros for you.
          </T>
        </Animated.View>
        <View style={{ gap: Spacing.three }}>
          {features.map((f, i) => (
            <Animated.View key={f.title} entering={FadeInDown.delay(200 + i * 120).duration(450)}>
              <Row gap={Spacing.three}>
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 14,
                    backgroundColor: c.accentSoft,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  {f.icon}
                </View>
                <View style={{ flex: 1 }}>
                  <T variant="label">{f.title}</T>
                  <T variant="caption" tone="secondary">
                    {f.body}
                  </T>
                </View>
              </Row>
            </Animated.View>
          ))}
        </View>
      </View>
    </Screen>
  );
}

function StepHeader({ n, title, sub }: { n: number; title: string; sub: string }) {
  const c = useTheme();
  return (
    <View style={{ gap: Spacing.two, marginBottom: Spacing.two }}>
      <Row gap={6}>
        {[1, 2, 3].map((i) => (
          <View
            key={i}
            style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= n ? c.accent : c.cardAlt }}
          />
        ))}
      </Row>
      <T variant="title" style={{ marginTop: Spacing.three }}>
        {title}
      </T>
      <T tone="secondary">{sub}</T>
    </View>
  );
}

function Option({ title, body, selected, onPress }: { title: string; body: string; selected: boolean; onPress: () => void }) {
  const c = useTheme();
  return (
    <Tap
      onPress={onPress}
      style={{
        borderRadius: Radius.md,
        padding: Spacing.three,
        borderWidth: 2,
        borderColor: selected ? c.accent : c.border,
        backgroundColor: selected ? c.accentSoft : c.card,
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.three,
      }}>
      <View style={{ flex: 1 }}>
        <T variant="label">{title}</T>
        <T variant="caption" tone="secondary">
          {body}
        </T>
      </View>
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: 12,
          borderWidth: 2,
          borderColor: selected ? c.accent : c.border,
          backgroundColor: selected ? c.accent : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        {selected && <CheckIcon color={c.onAccent} size={14} strokeWidth={3} />}
      </View>
    </Tap>
  );
}

function GoalStep({ p, setP, onNext }: { p: Profile; setP: (p: Profile) => void; onNext: () => void }) {
  const goals: { id: GoalType; title: string; body: string }[] = [
    { id: 'lose', title: 'Lose weight', body: 'A gentle daily deficit, about 0.4 kg a week' },
    { id: 'maintain', title: 'Stay where I am', body: 'Eat at maintenance and track balance' },
    { id: 'gain', title: 'Build muscle', body: 'A small surplus with high protein' },
  ];
  const acts: { id: Activity; title: string; body: string }[] = [
    { id: 'low', title: 'Mostly sitting', body: 'Desk job, little exercise' },
    { id: 'light', title: 'Lightly active', body: 'Walks, exercise 1 to 3 days a week' },
    { id: 'moderate', title: 'Active', body: 'Exercise 3 to 5 days a week' },
    { id: 'high', title: 'Very active', body: 'Hard training or a physical job' },
  ];
  return (
    <Screen footer={<Button title="Continue" onPress={onNext} />}>
      <StepHeader n={1} title="What's your goal?" sub="We'll set your daily calories around it." />
      {goals.map((g) => (
        <Option key={g.id} title={g.title} body={g.body} selected={p.goal === g.id} onPress={() => setP({ ...p, goal: g.id })} />
      ))}
      <T variant="heading" style={{ marginTop: Spacing.three }}>
        How active are you?
      </T>
      {acts.map((a) => (
        <Option key={a.id} title={a.title} body={a.body} selected={p.activity === a.id} onPress={() => setP({ ...p, activity: a.id })} />
      ))}
    </Screen>
  );
}

function NumberField({
  label,
  value,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  unit: string;
  onChange: (n: number) => void;
}) {
  const c = useTheme();
  const [text, setText] = useState(String(value));
  return (
    <Card style={{ flex: 1, gap: 4 }}>
      <T variant="caption" tone="secondary">
        {label}
      </T>
      <Row gap={4} style={{ alignItems: 'flex-end' }}>
        <TextInput
          value={text}
          onChangeText={(t) => {
            setText(t);
            const n = parseFloat(t);
            if (!Number.isNaN(n)) onChange(n);
          }}
          keyboardType="numeric"
          style={[
            { fontSize: 28, fontWeight: '700', color: c.text, minWidth: 40, padding: 0 },
            Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
          ]}
        />
        <T tone="tertiary" style={{ marginBottom: 4 }}>
          {unit}
        </T>
      </Row>
    </Card>
  );
}

function BodyStep({ p, setP, onNext }: { p: Profile; setP: (p: Profile) => void; onNext: () => void }) {
  const c = useTheme();
  const sexes: { id: Sex; label: string }[] = [
    { id: 'female', label: 'Female' },
    { id: 'male', label: 'Male' },
  ];
  return (
    <Screen footer={<Button title="See my plan" onPress={onNext} />}>
      <StepHeader n={2} title="A bit about you" sub="Used only to calculate your energy needs." />
      <Card style={{ gap: 4 }}>
        <T variant="caption" tone="secondary">
          First name
        </T>
        <TextInput
          value={p.name}
          placeholder="Your name"
          placeholderTextColor={c.textTertiary}
          onChangeText={(name) => setP({ ...p, name })}
          style={[
            { fontSize: 20, fontWeight: '600', color: c.text, padding: 0 },
            Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
          ]}
        />
      </Card>
      <Row>
        {sexes.map((s) => (
          <Chip key={s.id} label={s.label} selected={p.sex === s.id} onPress={() => setP({ ...p, sex: s.id })} />
        ))}
      </Row>
      <Row gap={Spacing.two + 4}>
        <NumberField label="Age" value={p.age} unit="yrs" onChange={(age) => setP({ ...p, age })} />
        <NumberField label="Height" value={p.heightCm} unit="cm" onChange={(heightCm) => setP({ ...p, heightCm })} />
      </Row>
      <Row gap={Spacing.two + 4}>
        <NumberField label="Weight" value={p.weightKg} unit="kg" onChange={(weightKg) => setP({ ...p, weightKg })} />
        <View style={{ flex: 1 }} />
      </Row>
    </Screen>
  );
}

function PlanStep({ p, onNext, onBack }: { p: Profile; onNext: () => void; onBack: () => void }) {
  const c = useTheme();
  const t = computeTargets(p);
  const macros = [
    { label: 'Protein', g: t.protein, color: c.protein },
    { label: 'Carbs', g: t.carbs, color: c.carbs },
    { label: 'Fat', g: t.fat, color: c.fat },
  ];
  return (
    <Screen
      footer={
        <>
          <Button title="Looks good" onPress={onNext} />
          <Button title="Change details" variant="ghost" onPress={onBack} />
        </>
      }>
      <StepHeader n={3} title="Your daily plan" sub="You can change this any time in settings." />
      <Animated.View entering={FadeInDown.duration(500)}>
        <Card style={{ alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.five }}>
          <T variant="caption" tone="secondary">
            Daily calories
          </T>
          <T variant="display" style={{ fontSize: 56 }}>
            {kcal(t.kcal)}
          </T>
          <T variant="caption" tone="tertiary">
            kcal per day
          </T>
        </Card>
      </Animated.View>
      <Row gap={Spacing.two + 4}>
        {macros.map((m, i) => (
          <Animated.View key={m.label} entering={FadeInDown.delay(150 + i * 100).duration(450)} style={{ flex: 1 }}>
            <Card style={{ gap: 6 }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: m.color }} />
              <T variant="number">{m.g} g</T>
              <T variant="caption" tone="secondary">
                {m.label}
              </T>
            </Card>
          </Animated.View>
        ))}
      </Row>
      <T variant="caption" tone="tertiary">
        Estimated with the Mifflin-St Jeor formula. Morsel is not medical advice; check with a doctor or dietitian for
        medical conditions, pregnancy or eating disorders.
      </T>
    </Screen>
  );
}

function SignIn({ onSignIn }: { onSignIn: (p: 'apple' | 'google') => void }) {
  const c = useTheme();
  return (
    <Screen
      scroll={false}
      footer={
        <>
          <Button title="Continue with Apple" variant="dark" onPress={() => onSignIn('apple')} />
          <Button title="Continue with Google" variant="secondary" onPress={() => onSignIn('google')} />
          <T variant="caption" tone="tertiary" style={{ textAlign: 'center', marginTop: Spacing.two }}>
            Sign in once. Your meals and purchases stay with your account on any phone.
          </T>
        </>
      }>
      <View style={{ flex: 1, justifyContent: 'center', gap: Spacing.three }}>
        <View
          style={{
            width: 64,
            height: 64,
            borderRadius: 20,
            backgroundColor: c.accent,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <SparkIcon color={c.onAccent} size={34} />
        </View>
        <T variant="title" style={{ fontSize: 36, lineHeight: 40 }}>
          Save your plan
        </T>
        <T tone="secondary" style={{ fontSize: 17, lineHeight: 24 }}>
          Create your account to keep your goals, meal history and scan credits safe.
        </T>
      </View>
    </Screen>
  );
}
