import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import { colors as c } from '@/theme/tokens';

// Keep a near-opaque light surface for browsers without backdrop-filter, and
// native platforms without Liquid Glass. Never make labels depend on a blur.
export const glassSurface: ViewStyle = {
  backgroundColor: c.surfaceTranslucent,
  ...(Platform.OS === 'web'
    ? ({ backdropFilter: 'blur(14px) saturate(1.08)' } as ViewStyle)
    : {}),
};

// The glass layer is decorative: it cannot capture pointer or touch events.
export function GlassBackground({ rounded = false }: { rounded?: boolean }) {
  const style = [
    StyleSheet.absoluteFill,
    rounded && { borderRadius: 28 },
  ];
  if (Platform.OS === 'ios' && isLiquidGlassAvailable()) {
    return (
      <GlassView
        pointerEvents="none"
        style={style}
        glassEffectStyle="regular"
        colorScheme="light"
        isInteractive={false}
      />
    );
  }
  return <View pointerEvents="none" style={[style, glassSurface]} />;
}
