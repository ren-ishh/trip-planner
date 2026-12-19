import { expect, test } from 'vitest';
import { mapsPin } from '../src/services/mapsLink';

test('reads explicit coordinates from Google Maps without using the camera centre', () => {
  expect(
    mapsPin('https://www.google.com/maps/place/Hawa+Mahal/@20,72,15z/data=!3d26.92!4d75.82'),
  ).toEqual({ name: 'Hawa Mahal', lat: 26.92, lng: 75.82 });
  expect(mapsPin('https://maps.google.co.in/?q=-1.5%2C0')).toEqual({ name: '', lat: -1.5, lng: 0 });
});

test.each([
  'https://www.google.com/maps/place/Hawa+Mahal/@20,72,15z',
  'https://google.com.example.org/maps?q=1,2',
  'https://www.google.com/maps?q=91,0',
  'https://maps.app.goo.gl/example',
  'https://google.com/maps/place/%zz',
])('does not infer a point for %s', (link) => expect(mapsPin(link)).toBeNull());
