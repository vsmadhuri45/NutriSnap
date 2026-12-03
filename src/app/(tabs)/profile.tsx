import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, View } from 'react-native';

import { ChevronRight, SparkIcon } from '@/components/icons';
import { Screen } from '@/components/screen';
import { Card, Row, T, Tap, kcal, litres } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { backendEnabled, deleteAccount } from '@/lib/backend';
import { setupProblem } from '@/lib/supabase';
import { restorePurchases } from '@/lib/purchases';
import { useStore } from '@/lib/store';

export default function Profile() {
  const c = useTheme();
  const { state, dispatch } = useStore();
  const [restoring, setRestoring] = useState(false);
  const t = state.targets!;
  const p = state.profile!;

  const confirm = (title: string, msg: string, okLabel: string, onOk: () => void) => {
    if (Platform.OS === 'web') {
      if (window.confirm(`${title}\n\n${msg}`)) onOk();
      return;
    }
    Alert.alert(title, msg, [
      { text: 'Cancel', style: 'cancel' },
      { text: okLabel, style: 'destructive', onPress: onOk },
    ]);
  };

  const removeAccount = async () => {
    const r = await deleteAccount();
    if (r !== true) {
      if (Platform.OS === 'web') window.alert(`Could not delete account: ${r.error}`);
      else Alert.alert('Could not delete account', r.error);
      return;
    }
    dispatch({ type: 'reset' });
    router.replace('/onboarding');
  };

  const restore = async () => {
    setRestoring(true);
    const r = await restorePurchases();
    setRestoring(false);
    if (r.account) dispatch({ type: 'setAccount', account: r.account });
    else if (r.lifetime) dispatch({ type: 'unlock' });
    const msg = r.lifetime ? 'Lifetime unlock restored.' : 'No lifetime purchase found for this account.';
    if (Platform.OS === 'web') window.alert(msg);
    else Alert.alert('Purchases', msg);
  };

  return (
    <Screen>
      <T variant="title">You</T>

      <Card style={{ gap: 4 }}>
        <T variant="heading">{p.name || 'Your account'}</T>
        <T variant="caption" tone="secondary">
          {state.user?.provider === 'email'
            ? `Signed in as ${state.user.email ?? 'email'}`
            : `Signed in with ${state.user?.provider === 'apple' ? 'Apple' : 'Google'}`}
        </T>
      </Card>

      <Tap onPress={() => router.push('/paywall')}>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three, backgroundColor: c.text, borderColor: c.text }}>
          <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
            <SparkIcon color="#fff" size={22} />
          </View>
          <View style={{ flex: 1 }}>
            <T variant="label" style={{ color: c.background }}>
              {state.unlocked ? 'Lifetime unlocked' : 'Unlock NutriSnap for life'}
            </T>
            <T variant="caption" style={{ color: c.textTertiary }}>
              {state.unlocked ? `${state.credits} scan credits` : `${state.freeScansLeft} free scans left`}
            </T>
          </View>
          <ChevronRight color={c.background} />
        </Card>
      </Tap>

      <T variant="heading" style={{ marginTop: Spacing.two }}>
        Daily targets
      </T>
      <Card padded={false}>
        <Item label="Calories" value={`${kcal(t.kcal)} kcal`} />
        <Item label="Protein" value={`${t.protein} g`} />
        <Item label="Carbs" value={`${t.carbs} g`} />
        <Item label="Fat" value={`${t.fat} g`} />
        <Item label="Fibre" value={`${t.fibre} g`} />
        <Item label="Water" value={litres(t.waterMl)} last />
      </Card>

      <T variant="heading" style={{ marginTop: Spacing.two }}>
        Daily limits
      </T>
      <Card padded={false}>
        <Item label="Added sugar, at most" value={`${t.sugarMax} g`} />
        <Item label="Salt, at most" value={`${t.saltMax} g`} />
        <Item label="Oil and ghee, at most" value={`${t.oilMax} g`} last />
      </Card>
      <T variant="caption" tone="tertiary">
        Based on WHO and ICMR-NIN guidelines. Ask your doctor if you have high blood pressure, diabetes or heart disease, as your limits may be lower.
      </T>
      <Tap onPress={() => router.push('/onboarding')}>
        <T variant="label" tone="accent">
          Update goal or body details
        </T>
      </Tap>

      <T variant="heading" style={{ marginTop: Spacing.two }}>
        Account
      </T>
      <Card padded={false}>
        <Item label={restoring ? 'Restoring…' : 'Restore purchases'} onPress={restore} />
        <Item label="Fitness bands" onPress={() => router.push('/devices')} />
        <Item label="Privacy policy" onPress={() => {}} />
        <Item
          label="Sign out"
          onPress={() =>
            confirm('Sign out?', 'Your meals stay saved in your account.', 'Sign out', () => {
              dispatch({ type: 'reset' });
              router.replace('/onboarding');
            })
          }
        />
        <Item
          label="Delete account and data"
          danger
          last
          onPress={() =>
            confirm('Delete account?', 'This permanently removes your meals and account.', 'Delete', removeAccount)
          }
        />
      </Card>

      <T variant="caption" tone="tertiary" style={{ marginTop: Spacing.two }}>
        Calorie values are estimates for general wellness tracking and are not medical advice. NutriSnap v0.3.{' '}{backendEnabled ? 'Connected to Supabase.' : `Demo mode: not connected. ${setupProblem()}`}
      </T>
    </Screen>
  );
}

function Item({
  label,
  value,
  onPress,
  last,
  danger,
}: {
  label: string;
  value?: string;
  onPress?: () => void;
  last?: boolean;
  danger?: boolean;
}) {
  const c = useTheme();
  const body = (
    <Row
      style={{
        justifyContent: 'space-between',
        paddingHorizontal: Spacing.three + 4,
        height: 54,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: c.border,
      }}>
      <T style={{ color: danger ? c.danger : c.text }}>{label}</T>
      {value ? (
        <T tone="secondary">{value}</T>
      ) : onPress ? (
        <ChevronRight color={c.textTertiary} />
      ) : null}
    </Row>
  );
  return onPress ? <Tap onPress={onPress}>{body}</Tap> : body;
}
