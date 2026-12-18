import { ActivityIndicator } from 'react-native';
import { colors as c, radius, touchTarget } from '@/theme/tokens';
import { Icon, Tap, Txt, type IconName } from './Wayfinder';

type Props = {
  label: string;
  onPress: () => void;
  secondary?: boolean;
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName;
  end?: IconName;
};
export function ActionButton({ label, onPress, secondary, loading, disabled, icon, end }: Props) {
  const color = secondary ? c.primary : c.onPrimary;
  return (
    <Tap
      accessibilityLabel={label}
      disabled={disabled || loading}
      onPress={onPress}
      style={{
        borderRadius: radius.full,
        backgroundColor: secondary ? c.surface : c.primary,
        borderWidth: 1,
        borderColor: secondary ? c.borderSubtle : c.primary,
        alignItems: 'center',
        flexDirection: 'row',
        minHeight: touchTarget.primaryButtonHeight,
        gap: 8,
        paddingHorizontal: 18,
        paddingVertical: 10,
      }}
    >
      {loading ? (
        <ActivityIndicator color={color} />
      ) : (
        icon && <Icon name={icon} color={color} size={20} />
      )}
      <Txt kind="labelLg" style={{ color, textAlign: 'center', flexShrink: 1 }}>
        {label}
      </Txt>
      {end && <Icon name={end} color={color} size={19} />}
    </Tap>
  );
}
