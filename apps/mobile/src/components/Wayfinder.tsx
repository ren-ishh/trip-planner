import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols';
import { useEffect, type ReactNode } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { glassSurface } from './GlassSurface';
import {
  colors as c,
  hairlineCard,
  radius,
  spacing,
  tabularNums,
  typography as t,
} from '@/theme/tokens';

const symbols = {
  luggage: 'suitcase',
  explore: 'safari',
  arrow_back: 'arrow.left',
  arrow_forward: 'arrow.right',
  add: 'plus',
  close: 'xmark',
  remove: 'minus',
  check: 'checkmark',
  download_done: 'checkmark.icloud',
  location_on: 'mappin',
  route: 'point.topleft.down.to.point.bottomright.curvepath',
  search: 'magnifyingglass',
  calendar_today: 'calendar',
  schedule: 'clock',
  star: 'star.fill',
  more_horiz: 'ellipsis',
  edit: 'pencil',
  delete: 'trash',
  chevron_right: 'chevron.right',
  chevron_left: 'chevron.left',
  expand_more: 'chevron.down',
  expand_less: 'chevron.up',
  directions_car: 'car',
  map: 'map',
  landscape: 'mountain.2',
  restaurant: 'fork.knife',
  museum: 'building.columns',
  wifi_off: 'wifi.slash',
  refresh: 'arrow.clockwise',
  tune: 'slider.horizontal.3',
  near_me: 'location',
  auto_awesome: 'sparkles',
  info: 'info.circle',
  swap_vert: 'arrow.up.arrow.down',
  arrow_upward: 'arrow.up',
  arrow_downward: 'arrow.down',
  groups: 'person.2',
  bookmark: 'bookmark',
  share: 'square.and.arrow.up',
} satisfies Partial<Record<AndroidSymbol, SFSymbol>>;
export type IconName = keyof typeof symbols;

export function Icon({
  name,
  size = 22,
  color = c.primary,
}: {
  name: IconName;
  size?: number;
  color?: string;
}) {
  return (
    <SymbolView
      name={{ ios: symbols[name], android: name, web: name }}
      size={size}
      tintColor={color}
      style={{ width: size, height: size }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}

export function Txt({ kind = 'bodyMd', style, ...rest }: TextProps & { kind?: keyof typeof t }) {
  return <Text {...rest} style={[t[kind], tabularNums, style]} />;
}
type TapProps = Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> };
export function Tap({ style, disabled, ...props }: TapProps) {
  return (
    <Pressable
      accessibilityRole="button"
      {...props}
      disabled={disabled}
      style={({ pressed }) => [
        styles.tap,
        style,
        (pressed || disabled) && { opacity: disabled ? 0.45 : 0.65 },
      ]}
    />
  );
}
export function IconButton({
  name,
  label,
  plain,
  ...props
}: TapProps & { name: IconName; label: string; plain?: boolean }) {
  return (
    <Tap
      {...props}
      accessibilityLabel={label}
      style={[styles.icon, !plain && styles.circle, props.style]}
    >
      <Icon name={name} />
    </Tap>
  );
}
export function Field(props: TextInputProps) {
  return (
    <TextInput
      underlineColorAndroid="transparent"
      placeholderTextColor={c.onSurfaceMuted}
      selectionColor={c.accent}
      {...props}
      style={[t.bodyLg, tabularNums, styles.field, props.style]}
    />
  );
}
export function StatusPill({
  label,
  tone = 'sage',
}: {
  label: string;
  tone?: 'sage' | 'stone' | 'amber';
}) {
  const [backgroundColor, color] =
    tone === 'sage'
      ? [c.successTint, c.success]
      : tone === 'stone'
        ? [c.draftTint, c.onDraftTint]
        : [c.alertTint, c.accentText];
  return (
    <View style={[styles.pill, { backgroundColor }]}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Txt kind="labelSm" style={{ color }}>
        {label}
      </Txt>
    </View>
  );
}
export function Chip({ active, label, ...props }: TapProps & { active?: boolean; label: string }) {
  return (
    <Tap {...props} accessibilityState={{ selected: active }} style={[styles.chipHit, props.style]}>
      <View style={[styles.chip, active && styles.active]}>
        <Txt kind="labelMd" style={active && { color: c.onPrimary }}>
          {label}
        </Txt>
      </View>
    </Tap>
  );
}
export function EmptyState({
  icon,
  title,
  detail,
  children,
}: {
  icon: IconName;
  title: string;
  detail: string;
  children?: ReactNode;
}) {
  return (
    <View style={styles.empty}>
      <Icon name={icon} size={32} color={c.accent} />
      <Txt kind="headlineMd" style={styles.center}>
        {title}
      </Txt>
      <Txt kind="bodyMd" style={[ui.muted, styles.center]}>
        {detail}
      </Txt>
      {children}
    </View>
  );
}
export function Sheet({
  title,
  close,
  children,
  fullHeight = false,
  footer,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  fullHeight?: boolean;
  footer?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [close]);
  return (
    <KeyboardAvoidingView
      accessibilityViewIsModal
      style={styles.modal}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Pressable accessibilityLabel="Dismiss" style={StyleSheet.absoluteFill} onPress={close} />
      <View style={[styles.sheet, { paddingBottom: Math.max(20, insets.bottom + 8) },
        fullHeight && Platform.OS === 'web' && { height: '100%', maxHeight: '100%', borderRadius: 0 }]}>
        <View style={ui.between}>
          <Txt kind="headlineMd" style={ui.flex}>
            {title}
          </Txt>
          <IconButton plain name="close" label="Close" onPress={close} />
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" style={{ flexShrink: 1, minHeight: 0, ...(footer && fullHeight && Platform.OS === 'web' ? { flex: 1 } : {}) }} contentContainerStyle={styles.sheetBody}>
          {children}
        </ScrollView>
        {footer && <View style={[ui.line, { flexShrink: 0, paddingTop: 12, gap: 8 }]}>{footer}</View>}
      </View>
    </KeyboardAvoidingView>
  );
}
export function Loading() {
  return (
    <View accessibilityLabel="Opening trips" style={[ui.page, ui.content, { paddingTop: 70 }]}>
      {[36, 240, 80].map((height, index) => (
        <View
          key={height}
          style={{
            height,
            width: index ? '100%' : '52%',
            borderRadius: radius.lg,
            backgroundColor: c.stoneTrack,
          }}
        />
      ))}
    </View>
  );
}
export const ui = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.canvas },
  content: {
    padding: spacing.pageMargin,
    gap: spacing.lg,
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
  },
  flex: { flex: 1, minWidth: 0 },
  card: { ...hairlineCard, overflow: 'hidden' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  muted: { color: c.onSurfaceMuted },
  sage: { color: c.success },
  accent: { color: c.accentText },
  line: { borderTopColor: c.borderSubtle, borderTopWidth: 1 },
  bar: {
    paddingTop: 12,
    paddingBottom: 12,
    paddingHorizontal: 20,
    ...glassSurface,
    borderTopWidth: 1,
    borderColor: c.borderSubtle,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 6 },
});
const styles = StyleSheet.create({
  tap: { minHeight: 48, minWidth: 48, justifyContent: 'center' },
  icon: { width: 48, alignItems: 'center', borderRadius: radius.full },
  circle: { backgroundColor: c.surface, borderColor: c.borderSubtle, borderWidth: 1 },
  field: {
    minHeight: 52,
    paddingHorizontal: 14,
    paddingVertical: 12,
    ...hairlineCard,
    borderRadius: radius.md,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radius.full,
  },
  dot: { height: 6, width: 6, borderRadius: 3 },
  chipHit: { alignItems: 'center' },
  chip: { ...hairlineCard, backgroundColor: c.surfaceTranslucent, borderRadius: radius.full, paddingHorizontal: 15, paddingVertical: 9 },
  active: { backgroundColor: c.primary, borderColor: c.primary },
  empty: { paddingVertical: 32, paddingHorizontal: 14, alignItems: 'center', gap: 10 },
  center: { textAlign: 'center' },
  modal: {
    ...StyleSheet.absoluteFill,
    zIndex: 5,
    justifyContent: 'flex-end',
    backgroundColor: c.scrim,
  },
  sheet: {
    backgroundColor: c.canvas,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 12,
    paddingHorizontal: 20,
    maxHeight: '91%',
    width: '100%',
    alignSelf: 'center',
    maxWidth: 680,
  },
  sheetBody: { gap: 12, paddingVertical: 8 },
});
