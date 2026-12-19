import { router } from 'expo-router';
import { View } from 'react-native';
import type { Plan } from '@/store/plan';
import { colors } from '@/theme/tokens';
import { Icon, Tap, Txt, ui } from './Wayfinder';

const shortcuts = [
  ['Bookings', 'route'],
  ['Checklist', 'check'],
  ['Vault', 'bookmark'],
  ['Group', 'groups'],
] as const;

export function TripShortcuts({ plan }: { plan: Plan }) {
  const tasks = plan.kit?.tasks ?? [];
  const visits = plan.items.filter((i) => i.visited).length;
  const completed = tasks.filter((t) => t.done).length;
  return (
    <View style={[ui.line, { paddingHorizontal: 10, paddingVertical: 12, gap: 8 }]}>
      <View style={ui.row}>
        {shortcuts.map(([section, icon]) => (
          <Tap
            key={section}
            accessibilityLabel={section + ' for ' + plan.trip.title}
            style={[ui.flex, { alignItems: 'center', gap: 6 }]}
            onPress={() =>
              router.push({ pathname: '/trip/[id]/travel', params: { id: plan.trip.id, section } })
            }
          >
            <View style={{ backgroundColor: colors.sand, borderRadius: 22, padding: 10 }}>
              <Icon name={icon} color={colors.accentText} size={20} />
            </View>
            <Txt kind="labelSm">{section}</Txt>
          </Tap>
        ))}
      </View>
      {(visits > 0 || tasks.length > 0) && (
        <View style={{ paddingHorizontal: 10, gap: 6 }}>
          <View style={ui.between}>
            <Txt kind="labelSm">
              {visits}/{plan.items.length} visited
            </Txt>
            {!!tasks.length && (
              <Txt kind="labelSm">
                {completed}/{tasks.length} tasks done
              </Txt>
            )}
          </View>
          <View style={{ height: 5, borderRadius: 5, backgroundColor: colors.stoneTrack }}>
            <View
              style={{
                height: 5,
                borderRadius: 5,
                backgroundColor: colors.success,
                width: (100 * (visits + completed)) / (tasks.length + plan.items.length) + '%',
              }}
            />
          </View>
        </View>
      )}
    </View>
  );
}
