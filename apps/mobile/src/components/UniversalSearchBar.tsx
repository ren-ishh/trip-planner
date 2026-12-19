import { TextInput, View } from 'react-native';
import { colors as c, typography } from '@/theme/tokens';
import { IconButton, Icon, ui } from './Wayfinder';

export function UniversalSearchBar({
  value,
  onChangeText,
  placeholder = 'Search forts, cafés, lakes…',
  autoFocus,
  maxLength = 100,
}: {
  value: string;
  onChangeText: (q: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  maxLength?: number;
}) {
  return (
    <View style={[ui.card, ui.row, { paddingLeft: 15, minHeight: 52, borderRadius: 28 }]}>
      <Icon name="search" color={c.onSurfaceMuted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        autoFocus={autoFocus}
        maxLength={maxLength}
        autoCorrect={false}
        returnKeyType="search"
        accessibilityLabel={placeholder}
        placeholder={placeholder}
        placeholderTextColor={c.onSurfaceMuted}
        selectionColor={c.accent}
        style={[typography.bodyLg, ui.flex, { minHeight: 48 }]}
      />
      {!!value && (
        <IconButton plain label="Clear search" name="close" onPress={() => onChangeText('')} />
      )}
    </View>
  );
}
