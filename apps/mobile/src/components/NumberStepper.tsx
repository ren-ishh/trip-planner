import { View } from 'react-native';
import { colors as c } from '@/theme/tokens';
import { Tap, Icon, Txt, ui } from './Wayfinder';

type Props = {
  label: string;
  value: number;
  min?: number;
  max?: number;
  change: (n: number) => void;
};
export function NumberStepper({ label, value, change, min = 0, max = 99 }: Props) {
  return (
    <View style={ui.between}>
      <Txt style={ui.flex} kind="bodyLg">
        {label}
      </Txt>
      {([-1, 1] as const).map((delta) => (
        <View key={delta} style={ui.row}>
          {delta === 1 && (
            <Txt kind="labelLg" style={{ minWidth: 24, textAlign: 'center' }}>
              {value}
            </Txt>
          )}
          <Tap
            accessibilityLabel={(delta > 0 ? 'Increase ' : 'Decrease ') + label}
            disabled={delta > 0 ? value >= max : value <= min}
            style={{ width: 48, alignItems: 'center' }}
            onPress={() => change(value + delta)}
          >
            <View
              style={{ borderRadius: 20, borderColor: c.timelineLine, borderWidth: 1, padding: 7 }}
            >
              <Icon name={delta > 0 ? 'add' : 'remove'} size={18} />
            </View>
          </Tap>
        </View>
      ))}
    </View>
  );
}
