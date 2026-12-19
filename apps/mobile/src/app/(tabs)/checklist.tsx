import { useState, useCallback, useEffect } from 'react';
import { Alert, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { useTripStore } from '@/store/tripStore';
import type { Plan } from '@/store/plan';
import { getMeta, setMeta } from '@/storage/sqlite';
import { Icon, Tap, Txt, ui } from '@/components/Wayfinder';
import { colors as c, radius, hairlineCard } from '@/theme/tokens';

type ChecklistItem = { id: string; text: string; done: boolean };

const META_PREFIX = 'checklist/';

export default function Checklist() {
  const trip = useTripStore((state) => state.plans[0]);
  return <TripChecklist key={trip?.trip.id ?? 'no-trip'} trip={trip} />;
}

function TripChecklist({ trip }: { trip?: Plan }) {
  const [items, setItems] = useState<ChecklistItem[]>([]);
  const [draft, setDraft] = useState('');
  const metaKey = trip ? META_PREFIX + trip.trip.id : '';
  const [loading, setLoading] = useState(Boolean(metaKey));

  useEffect(() => {
    if (!metaKey) return;
    let canceled = false;
    void (async () => {
      try {
        const raw = await getMeta(metaKey);
        const parsed = raw ? JSON.parse(raw) : [];
        if (!canceled && Array.isArray(parsed)) {
          setItems(parsed.filter((item) =>
            item && typeof item.id === 'string' &&
            typeof item.text === 'string' && typeof item.done === 'boolean'
          ));
        }
      } catch {
        // Invalid or inaccessible local data shouldn't block the screen.
      } finally {
        if (!canceled) setLoading(false);
      }
    })();
    return () => { canceled = true; };
  }, [metaKey]);

  const saveItems = useCallback(async (next: ChecklistItem[]) => {
    setItems(next);
    if (!metaKey) return;
    await setMeta(metaKey, JSON.stringify(next)).catch(() => {
      // storage write failure is non-fatal; list stays in memory
    });
  }, [metaKey]);

  const canAdd = Boolean(trip) && !loading;
  const addItem = async () => {
    if (!canAdd) return;
    const text = draft.trim();
    if (!text) return;
    const next = [...items, { id: Date.now().toString(), text, done: false }];
    await saveItems(next);
    setDraft('');
  };

  const toggleItem = async (id: string) => {
    await saveItems(
      items.map((i) => (i.id === id ? { ...i, done: !i.done } : i))
    );
  };

  const deleteItem = async (id: string) => {
    await Alert.alert(
      'Remove item?',
      'This removes the checklist item.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            await saveItems(items.filter((i) => i.id !== id));
          },
        },
      ]
    );
  };

  const doneCount = items.filter((i) => i.done).length;

  return (
    <SafeAreaView style={ui.page} edges={['top']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={ui.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={ui.between}>
          <Txt kind="headlineLgMobile" style={{ color: c.onCanvas }}>
            {trip ? trip.trip.title + ' Checklist' : 'Checklist'}
          </Txt>
          {!trip && (
            <Tap
              onPress={() => router.push('/trip/new')}
              accessibilityLabel="Plan a trip"
            >
              <Txt kind="labelMd" style={ui.accent}>
                Plan a trip
              </Txt>
            </Tap>
          )}
        </View>

        <View style={styles.progressWrap}>
          <View style={ui.between}>
            <Txt kind="labelMd" style={{ color: c.onSurface }}>
              {doneCount} of {items.length} done
            </Txt>
            <Txt kind="labelSm" style={{ color: c.onSurfaceMuted }}>
              {items.length ? Math.round((doneCount / items.length) * 100) + '%' : '0%'}
            </Txt>
          </View>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: items.length ? (doneCount / items.length) * 100 : 0 },
              ]}
            />
          </View>
        </View>

        <View style={ui.row}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            editable={canAdd}
            placeholder={trip ? "Add a packing or pre-trip item…" : "Plan a trip to add items"}
            placeholderTextColor={c.onSurfaceMuted}
            selectionColor={c.accent}
            returnKeyType="done"
            onSubmitEditing={addItem}
            style={[styles.field, { flex: 1 }]}
          />
          <Tap
            onPress={addItem}
            accessibilityLabel="Add item"
            disabled={!canAdd || !draft.trim()}
            style={[styles.addButton, (!canAdd || !draft.trim()) && { opacity: 0.5 }]}
          >
            <Icon name="add" size={20} color={c.accentText} />
          </Tap>
        </View>

        {items.length === 0 ? (
          <View style={styles.empty}>
            <Icon name="check" size={32} color={c.onSurfaceMuted} />
            <Txt kind="bodyMd" style={{ color: c.onSurfaceMuted, marginTop: 8, textAlign: 'center' }}>
              {loading ? 'Loading your checklist…' : trip
                ? 'No items yet. Add your first packing or pre-trip item above.'
                : 'Your packing checklist is saved separately for each trip.'}
            </Txt>
          </View>
        ) : (
          <View style={{ paddingBottom: 20 }}>
            {items.map((item) => (
              <Tap
                key={item.id}
                onPress={() => toggleItem(item.id)}
                accessibilityLabel={item.text + (item.done ? ', done' : ', not done')}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: item.done }}
                style={styles.itemRow}
              >
                <View
                  style={[
                    styles.checkWrap,
                    item.done && { borderColor: c.success, backgroundColor: c.success },
                  ]}
                >
                  {item.done && <Icon name="check" size={18} color={c.onPrimary} />}
                </View>
                <Txt
                  kind="bodyMd"
                  style={[
                    { flex: 1, minWidth: 0, color: c.onSurface },
                    item.done && { color: c.onSurfaceMuted, textDecorationLine: 'line-through' },
                  ]}
                >
                  {item.text}
                </Txt>
                <Tap
                  onPress={(e) => {
                    e.stopPropagation();
                    void deleteItem(item.id);
                  }}
                  accessibilityLabel={'Remove ' + item.text}
                  style={styles.removeTap}
                >
                  <Icon name="delete" color={c.accentText} size={18} />
                </Tap>
              </Tap>
            ))}
          </View>
        )}

        {!trip && (
          <View style={styles.emptyCard}>
            <Txt kind="bodySm" style={{ color: c.onSurfaceMuted, textAlign: 'center' }}>
              Create a trip to link a checklist to it. Checklists persist on this device and work
              offline.
            </Txt>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = {
  progressWrap: {
    marginTop: 12,
    marginBottom: 16,
  },
  progressTrack: {
    height: 6,
    backgroundColor: c.stoneTrack,
    borderRadius: 3,
    overflow: 'hidden',
    marginTop: 6,
  },
  progressFill: {
    height: 6,
    backgroundColor: c.success,
    borderRadius: 3,
  },
  field: {
    ...hairlineCard,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 52,
    color: c.onSurface,
  },
  addButton: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: c.surface,
    borderColor: c.borderSubtle,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 32,
    gap: 8,
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: 24,
    gap: 8,
    borderTopWidth: 1,
    borderColor: c.borderSubtle,
    marginTop: 16,
  },
  itemRow: {
    ...hairlineCard,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    marginBottom: 8,
    backgroundColor: c.surface,
  },
  checkWrap: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: c.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  removeTap: {
    padding: 8,
    opacity: 0.6,
  },
} as const;
