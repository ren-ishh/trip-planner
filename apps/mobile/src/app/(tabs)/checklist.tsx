import { useState, useCallback, useEffect } from 'react';
import { Alert, FlatList, Platform, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { useTripStore } from '@/store/tripStore';
import { getMeta, setMeta } from '@/storage/sqlite';
import { Icon, Tap, Txt, ui } from '@/components/Wayfinder';
import { colors as c, radius, tabularNums, hairlineCard } from '@/theme/tokens';

type ChecklistItem = { id: string; text: string; done: boolean };

const META_PREFIX = 'checklist/';

export default function Checklist() {
  const { plans } = useTripStore();
  const trip = plans[0];
  const [items, setItems] = useState<ChecklistItem[]>([]);
  const [draft, setDraft] = useState('');

  const metaKey = trip ? META_PREFIX + trip.trip.id : '';

  useEffect(() => {
    if (!metaKey) return;
    (async () => {
      const raw = await getMeta(metaKey).catch(() => null);
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) setItems(parsed);
        } catch {
          // ignore corrupt cache
        }
      }
    })();
  }, [metaKey]);

  const saveItems = useCallback(async (next: ChecklistItem[]) => {
    setItems(next);
    if (!metaKey) return;
    await setMeta(metaKey, JSON.stringify(next)).catch(() => {
      // storage write failure is non-fatal; list stays in memory
    });
  }, [metaKey]);

  const addItem = async () => {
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
            placeholder="Add a packing or pre-trip item…"
            placeholderTextColor={c.onSurfaceMuted}
            selectionColor={c.accent}
            returnKeyType="done"
            onSubmitEditing={addItem}
            style={[styles.field, { flex: 1 }]}
          />
          <Tap
            onPress={addItem}
            accessibilityLabel="Add item"
            disabled={!draft.trim()}
            style={[styles.addButton, !draft.trim() && { opacity: 0.5 }]}
          >
            <Icon name="add" size={20} color={c.accentText} />
          </Tap>
        </View>

        {items.length === 0 ? (
          <View style={styles.empty}>
            <Icon name="check" size={32} color={c.onSurfaceMuted} />
            <Txt kind="bodyMd" style={{ color: c.onSurfaceMuted, marginTop: 8, textAlign: 'center' }}>
              No items yet. Add your first packing or pre-trip item above.
            </Txt>
          </View>
        ) : (
          <FlatList
            data={items}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <Tap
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
                    if (e.preventDefault) e.preventDefault();
                    void deleteItem(item.id);
                  }}
                  accessibilityLabel={'Remove ' + item.text}
                  style={styles.removeTap}
                >
                  <Icon name="delete" color={c.accentText} size={18} />
                </Tap>
              </Tap>
            )}
            contentContainerStyle={{ paddingBottom: 20 }}
          />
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
