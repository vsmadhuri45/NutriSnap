import { View } from 'react-native';

import { Card, Row, T } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Targets } from '@/lib/goals';
import type { Macros } from '@/lib/nutrition-db';

export type LimitKey = 'sugar' | 'salt' | 'oil';

export const LIMITS: { key: LimitKey; max: 'sugarMax' | 'saltMax' | 'oilMax'; label: string; tip: string }[] = [
  { key: 'sugar', max: 'sugarMax', label: 'Added sugar', tip: 'Skip sweets and sugary chai for the rest of the day.' },
  { key: 'salt', max: 'saltMax', label: 'Salt', tip: 'Go easy on pickles, papad, namkeen and extra salt.' },
  { key: 'oil', max: 'oilMax', label: 'Oil & ghee', tip: 'Pick steamed, grilled or dry dishes over fried ones.' },
];

export type LimitStatus = 'ok' | 'near' | 'over';

/** Under 80% is fine, 80 to 100% is close, above the limit is over. */
export function limitStatus(value: number, max: number): LimitStatus {
  if (value > max) return 'over';
  if (value >= max * 0.8) return 'near';
  return 'ok';
}

/** One decimal for small numbers (salt), whole grams otherwise. */
export function gramsShort(n: number) {
  return n < 10 ? `${(Math.round(n * 10) / 10).toString()} g` : `${Math.round(n)} g`;
}

/** Limits the day's food has gone over, worst first. */
export function overLimits(totals: Macros, targets: Targets) {
  return LIMITS.map((l) => ({ ...l, value: totals[l.key] ?? 0, limit: targets[l.max] }))
    .filter((l) => l.value > l.limit)
    .sort((a, b) => b.value / b.limit - a.value / a.limit);
}

/** Today's added sugar, salt and oil against the daily upper limits. */
export function LimitsCard({ totals, targets }: { totals: Macros; targets: Targets }) {
  const c = useTheme();
  const over = overLimits(totals, targets);
  const near = LIMITS.filter((l) => limitStatus(totals[l.key] ?? 0, targets[l.max]) === 'near');

  return (
    <Card style={{ gap: Spacing.three }}>
      <View style={{ gap: 2 }}>
        <T variant="label">Sugar, salt and oil</T>
        <T variant="caption" tone="secondary">
          {over.length > 0
            ? 'Over a daily limit today'
            : near.length > 0
              ? `Close to your ${near.map((l) => l.label.toLowerCase()).join(' and ')} limit`
              : 'Daily upper limits. Staying under is the goal.'}
        </T>
      </View>

      {over.length > 0 && (
        <View
          accessibilityRole="alert"
          style={{ backgroundColor: `${c.danger}1A`, borderRadius: Radius.sm, padding: 12, gap: 6 }}>
          {over.map((l) => (
            <View key={l.key} style={{ gap: 2 }}>
              <T variant="label" style={{ color: c.danger }}>
                {l.label} is over by {gramsShort(l.value - l.limit)}
              </T>
              <T variant="caption" tone="secondary">
                {l.tip}
              </T>
            </View>
          ))}
        </View>
      )}

      {LIMITS.map((l) => (
        <LimitBar key={l.key} label={l.label} value={totals[l.key] ?? 0} max={targets[l.max]} />
      ))}
    </Card>
  );
}

function LimitBar({ label, value, max }: { label: string; value: number; max: number }) {
  const c = useTheme();
  const status = limitStatus(value, max);
  const color = status === 'over' ? c.danger : status === 'near' ? c.warning : c.success;
  const pct = max > 0 ? Math.min(value / max, 1) : 0;
  return (
    <View style={{ gap: 6 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="caption" tone="secondary">
          {label}
        </T>
        <Row gap={2} style={{ alignItems: 'flex-end' }}>
          <T variant="label" style={status === 'over' ? { color: c.danger } : undefined}>
            {gramsShort(value)}
          </T>
          <T variant="caption" tone="tertiary">
            / {max} g
          </T>
        </Row>
      </Row>
      <View style={{ height: 8, borderRadius: Radius.pill, backgroundColor: c.cardAlt, overflow: 'hidden' }}>
        <View style={{ width: `${pct * 100}%`, height: '100%', backgroundColor: color, borderRadius: Radius.pill }} />
      </View>
    </View>
  );
}
