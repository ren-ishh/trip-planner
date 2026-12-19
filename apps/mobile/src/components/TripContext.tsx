import { createContext, useContext } from 'react';
import type { Plan } from '@/store/plan';
import { Tap, Txt, ui } from './Wayfinder';
import { View } from 'react-native';
import { colors as c } from '@/theme/tokens';

export const TripContext = createContext<Plan | null>(null);
export function usePlan() {
  const plan = useContext(TripContext);
  if (!plan) throw new Error('Missing trip context');
  return plan;
}

export function SegmentedTabs({
  active,
  select,
}: {
  active: number;
  select: (index: number) => void;
}) {
  return (
    <View
      style={[
        ui.row,
        {
          marginHorizontal: 20,
          marginBottom: 10,
          paddingHorizontal: 4,
          gap: 2,
          backgroundColor: c.stoneTrack,
          borderRadius: 28,
        },
      ]}
    >
      {['Places', 'Timeline', 'Map', 'Travel'].map((label, i) => (
        <Tap
          key={label}
          accessibilityRole="tab"
          accessibilityState={{ selected: i === active }}
          style={ui.flex}
          onPress={() => select(i)}
        >
          <View
            style={{
              backgroundColor: i === active ? c.surface : c.stoneTrack,
              minHeight: 40,
              borderRadius: 22,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Txt kind="labelMd" style={i !== active && ui.muted}>
              {label}
            </Txt>
          </View>
        </Tap>
      ))}
    </View>
  );
}
