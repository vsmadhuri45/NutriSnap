import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, Platform, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BarcodeIcon, CloseIcon, PlusIcon } from '@/components/icons';
import { Card, Row, T, Tap, haptic, kcal } from '@/components/ui';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { itemFromFood } from '@/lib/analyze';
import { macrosFor, searchFoods, type Food } from '@/lib/nutrition-db';
import { newMeal, useStore } from '@/lib/store';

export default function AddFood() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { target } = useLocalSearchParams<{ target?: string }>();
  const { state, dispatch } = useStore();
  const [q, setQ] = useState('');
  const results = searchFoods(q);

  const add = (f: Food) => {
    haptic('success');
    if (target === 'result' && state.pending) {
      const { analysis, imageUri } = state.pending;
      dispatch({
        type: 'setPending',
        pending: { imageUri, analysis: { ...analysis, items: [...analysis.items, itemFromFood(f.id)] } },
      });
    } else {
      const m = macrosFor(f, f.serving);
      dispatch({
        type: 'addMeal',
        meal: newMeal({
          title: f.name,
          items: [{ foodId: f.id, label: f.name, grams: f.serving, macros: m }],
          totals: m,
          kcalLow: m.kcal * 0.9,
          kcalHigh: m.kcal * 1.1,
        }),
      });
    }
    router.back();
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <View style={{ width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', flex: 1, paddingTop: Platform.OS === 'ios' ? 16 : insets.top + 12 }}>
        <Row style={{ justifyContent: 'space-between', paddingHorizontal: Spacing.three + 4 }}>
          <T variant="title" style={{ fontSize: 26 }}>
            {target === 'result' ? 'Add to plate' : 'Add food'}
          </T>
          <Tap onPress={() => router.back()} accessibilityLabel="Close" style={{ padding: 8 }}>
            <CloseIcon color={c.text} />
          </Tap>
        </Row>
        <View style={{ paddingHorizontal: Spacing.three + 4, paddingVertical: Spacing.three, gap: Spacing.two + 4 }}>
          <TextInput
            value={q}
            onChangeText={setQ}
            autoFocus
            placeholder="Search foods, e.g. dal, roti, banana"
            placeholderTextColor={c.textTertiary}
            style={[
              {
                height: 50,
                borderRadius: Radius.md,
                backgroundColor: c.card,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: c.border,
                paddingHorizontal: 16,
                fontSize: 16,
                color: c.text,
              },
              Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
            ]}
          />
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, opacity: 0.7 }}>
            <BarcodeIcon color={c.text} />
            <View style={{ flex: 1 }}>
              <T variant="label">Scan a barcode</T>
              <T variant="caption" tone="secondary">
                Exact numbers for packaged food. Coming in the next build.
              </T>
            </View>
          </Card>
        </View>
        <FlatList
          data={results}
          keyExtractor={(f) => f.id}
          contentContainerStyle={{ paddingHorizontal: Spacing.three + 4, paddingBottom: insets.bottom + 24, gap: 8 }}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item: f }) => (
            <Tap onPress={() => add(f)}>
              <Card style={{ flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <T variant="label">{f.name}</T>
                  <T variant="caption" tone="secondary">
                    {f.servingLabel} · {f.serving} {f.unit ?? 'g'} · {kcal(macrosFor(f, f.serving).kcal)} kcal
                  </T>
                </View>
                <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                  <PlusIcon color={c.accent} size={18} />
                </View>
              </Card>
            </Tap>
          )}
          ListEmptyComponent={
            <T tone="secondary" style={{ textAlign: 'center', marginTop: 24 }}>
              No match yet. The full food database arrives with the backend.
            </T>
          }
        />
      </View>
    </View>
  );
}
