import { useState } from 'react';
import { Image, View } from 'react-native';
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
export function Photo({ place, size = 88 }: { place: Stop; size?: number }) {
  const [failed, setFailed] = useState<string>();
  const uri = photoUrl(place.photoRef, 300);
  const source =
    place.source === 'guide' ? pictures[place.name] : uri && failed !== uri ? { uri } : null;
  const style = { width: size, height: size, borderRadius: 12, backgroundColor: c.sand };
  if (source) return <Image source={source} style={style} onError={() => setFailed(uri ?? '')} />;
  return (
    <View style={[style, { alignItems: 'center', justifyContent: 'center' }]}>
      <Icon
        name={
          place.category === 'Food'
            ? 'restaurant'
            : place.category === 'Nature'
              ? 'landscape'
              : place.category === 'Heritage'
                ? 'museum'
                : 'location_on'
        }
        color={c.accent}
        size={size * 0.4}
      />
    </View>
  );
}
