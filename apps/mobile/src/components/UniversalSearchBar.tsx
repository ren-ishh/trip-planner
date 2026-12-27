import { useState } from 'react';
import { Platform, TextInput, View } from 'react-native';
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
  const [focused, setFocused] = useState(false);
  return (
    <View style={[ui.card, ui.row, { paddingLeft: 15, paddingRight: 12, paddingVertical: 0, minHeight: 52, borderRadius: 28, overflow: 'visible' }, focused && { borderColor: c.outline }]}>
      <Icon name="search" color={c.onSurfaceMuted} />
      <TextInput
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        value={value}
        onChangeText={onChangeText}
        autoFocus={autoFocus}
        maxLength={maxLength}
        autoCorrect={false}
        returnKeyType="search"
        testID="wayfinder-search-input"
        underlineColorAndroid="transparent"
        accessibilityLabel={placeholder}
        placeholder={placeholder}
        placeholderTextColor={c.onSurfaceMuted}
        selectionColor={c.accent}
        style={[typography.bodyLg, ui.flex, { minHeight: 48, paddingVertical: 8, paddingHorizontal: 0 },
          Platform.OS === 'web' && { outlineWidth: 0 }]}
      />
      {!!value && (
        <IconButton plain label="Clear search" name="close" onPress={() => onChangeText('')} />
      )}
    </View>
  );
}
