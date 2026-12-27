import { Image } from 'expo-image';
import { colors } from '@/theme/tokens';
type Props = {
  uri: string;
  label: string;
  width: number | '100%';
  height: number;
  fit: 'cover' | 'contain';
  onLoad?: () => void;
  onError?: () => void;
};
export function CorsPhoto({ uri, label, width, height, fit, onLoad, onError }: Props) {
  return (
    <Image
      source={uri}
      cachePolicy="none"
      contentFit={fit}
      accessible
      accessibilityLabel={label}
      style={{ width, height, borderRadius: 8, backgroundColor: colors.sand }}
      onLoad={onLoad}
      onError={onError}
    />
  );
}
