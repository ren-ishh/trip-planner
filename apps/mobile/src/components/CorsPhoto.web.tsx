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
// CORS-mode images work with COEP require-corp on Safari and Chromium;
// no cookies, no persistent app-side photo cache, and no new provider.
export function CorsPhoto({ uri, label, width, height, fit, onLoad, onError }: Props) {
  return <img crossOrigin="anonymous" src={uri} alt={label} loading="lazy"
    onLoad={onLoad} onError={onError}
    style={{ width, height, borderRadius: 8, backgroundColor: colors.sand, objectFit: fit }} />;
}
