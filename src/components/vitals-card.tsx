import { router } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { ChevronRight, HeartIcon, WatchIcon } from '@/components/icons';
import { Card, Row, T, Tap, kcal } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useBands } from '@/hooks/use-bands';
import { useTheme } from '@/hooks/use-theme';
import { ago, recoveryZone, type WhoopVitals } from '@/lib/bands';

/**
 * Heart rate and other vitals from a connected band, on the Today tab.
 * Without a band it is a small "connect" row that opens Devices.
 */
export function VitalsCard() {
  const c = useTheme();
  const { whoop, data, loading } = useBands();
  const v = data?.vitals.whoop;

  if (!whoop?.connected) {
    // Hide the prompt until a band can actually be connected (keys set up).
    if (!whoop?.ready) return null;
    return (
      <Tap onPress={() => router.push('/devices')} accessibilityLabel="Connect a fitness band">
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              backgroundColor: c.cardAlt,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <WatchIcon color={c.textSecondary} size={20} />
          </View>
          <View style={{ flex: 1 }}>
            <T variant="label">Connect your fitness band</T>
            <T variant="caption" tone="secondary">
              Heart rate, sleep and recovery
            </T>
          </View>
          <ChevronRight color={c.textTertiary} size={18} />
        </Card>
      </Tap>
    );
  }

  return (
    <Tap onPress={() => router.push('/devices')} accessibilityLabel="Vitals from WHOOP" hapticKind={null}>
      <Card style={{ gap: Spacing.three }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Row gap={Spacing.two}>
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: c.accentSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <HeartIcon color={c.accent} size={20} filled />
            </View>
            <View>
              <T variant="label">Vitals</T>
              <T variant="caption" tone="secondary">
                {v && !('error' in v) && v.recovery ? `WHOOP · ${ago(v.recovery.at)}` : 'WHOOP'}
              </T>
            </View>
          </Row>
          {loading ? <ActivityIndicator color={c.textTertiary} /> : <ChevronRight color={c.textTertiary} size={18} />}
        </Row>

        {!v ? null : 'error' in v ? (
          <T variant="caption" tone="secondary">
            Could not load your WHOOP data. Open Devices to retry.
          </T>
        ) : (
          <WhoopTiles v={v} />
        )}
      </Card>
    </Tap>
  );
}

export function WhoopTiles({ v }: { v: WhoopVitals }) {
  const c = useTheme();
  const zone = v.recovery?.score != null ? recoveryZone(v.recovery.score) : null;
  const zoneColor = zone === 'green' ? c.success : zone === 'yellow' ? c.warning : zone === 'red' ? c.danger : c.textTertiary;
  const dash = (n: number | null | undefined, unit = '') => (n == null ? '–' : `${n}${unit}`);

  if (!v.recovery && !v.day && !v.sleep) {
    return (
      <T variant="caption" tone="secondary">
        No data from WHOOP yet. Wear your band tonight and your first recovery shows up in the morning.
      </T>
    );
  }

  return (
    <View style={{ gap: Spacing.two }}>
      <Row gap={Spacing.two}>
        <Tile
          label="Recovery"
          value={dash(v.recovery?.score, '%')}
          accent={zoneColor}
          wide
        />
        <Tile label="Resting HR" value={dash(v.recovery?.restingHr)} unit="bpm" />
      </Row>
      <Row gap={Spacing.two}>
        <Tile label="HRV" value={dash(v.recovery?.hrv)} unit="ms" />
        <Tile label="Sleep" value={dash(v.sleep?.hours)} unit="h" />
        <Tile label="Strain" value={dash(v.day?.strain)} />
      </Row>
      <Row gap={Spacing.two}>
        <Tile label="Avg HR today" value={dash(v.day?.avgHr)} unit="bpm" />
        <Tile label="Burned today" value={v.day?.kcal != null ? kcal(v.day.kcal) : '–'} unit="kcal" />
      </Row>
    </View>
  );
}

function Tile({ label, value, unit, accent, wide }: { label: string; value: string; unit?: string; accent?: string; wide?: boolean }) {
  const c = useTheme();
  return (
    <View
      style={{
        flex: wide ? 1.3 : 1,
        backgroundColor: c.cardAlt,
        borderRadius: Radius.md,
        paddingVertical: 10,
        paddingHorizontal: 12,
        gap: 2,
      }}>
      <T variant="caption" tone="secondary" numberOfLines={1}>
        {label}
      </T>
      <Row gap={4} style={{ alignItems: 'flex-end' }}>
        <T variant="number" style={{ fontSize: 20, color: accent ?? c.text }}>
          {value}
        </T>
        {unit && value !== '–' ? (
          <T variant="caption" tone="tertiary" style={{ marginBottom: 2 }}>
            {unit}
          </T>
        ) : null}
      </Row>
    </View>
  );
}
