import { useMemo } from 'react';
import { PanResponder, View } from 'react-native';
import { Icon, IconButton, ui } from './Wayfinder';

// A dedicated drag target never fights normal scrolling on the containing row.
// Arrow buttons provide the same action for keyboard and screen-reader users.
export function ReorderHandle({ label, up, down, move }: {
  label: string; up?: () => void; down?: () => void; move: (delta: number) => void;
}) {
  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_, { dy, dx }) => Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx),
    onPanResponderRelease: (_, { dy }) => {
      if (Math.abs(dy) >= 25) move((dy < 0 ? -1 : 1) * Math.max(1, Math.round(Math.abs(dy) / 64)));
    },
  }), [move]);
  return <View style={[ui.row, { gap: 0 }]}>
    <View {...responder.panHandlers} accessible accessibilityLabel={'Drag ' + label + ' to reorder'} style={{ width: 36, height: 48, justifyContent: 'center', alignItems: 'center' }}>
      <Icon name="swap_vert" size={20} />
    </View>
    {up && <IconButton plain name="arrow_upward" label={'Move ' + label + ' earlier'} onPress={up} />}
    {down && <IconButton plain name="arrow_downward" label={'Move ' + label + ' later'} onPress={down} />}
  </View>;
}
