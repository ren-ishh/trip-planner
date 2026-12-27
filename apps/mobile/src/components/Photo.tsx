import { haversineKm } from '@trip/optimizer';
import { localGuide } from '@/services/guide';
import { useState } from 'react';
import { Image, Platform, View } from 'react-native';
import { CorsPhoto } from './CorsPhoto';
import { photoUrl } from '@/services/api';
import type { Stop } from '@/store/plan';
import { colors as c } from '@/theme/tokens';
import { Icon } from './Wayfinder';

const pictures: Record<string, number> = {
  'Hawa Mahal': require('@/assets/routes/jaipur.jpg'),
  'Amber Fort': require('@/assets/routes/amber.jpg'),
  'City Palace': require('@/assets/routes/pink.jpg'),
  'Jal Mahal viewpoint': require('@/assets/routes/jal.jpg'),
  'City Palace Museum': require('@/assets/routes/udaipur.jpg'),
  'Lake Pichola': require('@/assets/routes/pichola.jpg'),
  'Mysuru Palace': require('@/assets/routes/mysuru.jpg'),
  'Abbey Falls': require('@/assets/routes/abbey.jpg'),
  'Chinese Fishing Nets': require('@/assets/routes/kochi.jpg'),
  'Masala Chowk': require('@/assets/routes/food.jpg'),
};
export function cover(city: string) {
  if (/jaipur|rajasthan/i.test(city)) return pictures['Hawa Mahal'];
  if (/udaipur/i.test(city)) return pictures['City Palace Museum'];
  if (/kochi|alleppey|alappuzha|kerala/i.test(city)) return require('@/assets/routes/kerala.jpg');
  if (/mysuru|coorg|munnar|wayanad|ooty/i.test(city)) return require('@/assets/routes/coorg.jpg');
  return require('@/assets/routes/mountains.jpg');
}
export function Photo({ place, city, size = 88 }: { place: Stop; city?: string; size?: number }) {
  const [failed, setFailed] = useState<string>();
  const uri = photoUrl(place.photoRef, 300);
  const landmark = place.source === 'guide' ? place : city && place.source === 'osm'
    ? localGuide(city).find((p) => p.name.toLowerCase() === place.name.toLowerCase() &&
        haversineKm(p.location, place.location) < 1)
    : undefined;
  const source = uri && failed !== uri ? { uri } :
    landmark && Object.hasOwn(pictures, landmark.name) ? pictures[landmark.name] : undefined;
  const style = { width: size, height: size, borderRadius: 12, backgroundColor: c.sand };
  if (uri && failed !== uri && Platform.OS === 'web') return (
    <CorsPhoto uri={uri} label={place.name} width={size} height={size} fit="cover" onError={() => setFailed(uri)} />
  );
  if (source) return <Image source={source} style={style} onError={() => setFailed(uri ?? '')} />;
  return (
    <View style={[style, { alignItems: 'center', justifyContent: 'center' }]}>
      <Icon
        name={
          /food|catering|restaurant|cafe/i.test(place.category ?? '')
            ? 'restaurant'
            : /nature|park|garden/i.test(place.category ?? '')
              ? 'landscape'
              : /heritage|tourism|museum/i.test(place.category ?? '')
                ? 'museum'
                : 'location_on'
        }
        color={c.accent}
        size={size * 0.4}
      />
    </View>
  );
}
