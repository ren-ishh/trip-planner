import { expect, test, vi } from 'vitest';
import { mapsPin } from '../src/services/mapsLink';

test('reads explicit coordinates from Google Maps without using the camera centre', () => {
  expect(
    mapsPin('https://www.google.com/maps/place/Hawa+Mahal/@20,72,15z/data=!3d26.92!4d75.82'),
  ).toEqual({ name: 'Hawa Mahal', lat: 26.92, lng: 75.82 });
  expect(mapsPin('https://maps.google.co.in/?q=-1.5%2C0')).toEqual({ name: '', lat: -1.5, lng: 0 });
});

test('decodes spaces in a place name and preserves negative pin coordinates', () => {
  expect(
    mapsPin('https://www.google.com/maps/place/La%20Moneda%20Palace/@1,2,15z/data=!3d-33.4429!4d-70.6539'),
  ).toEqual({ name: 'La Moneda Palace', lat: -33.4429, lng: -70.6539 });
  expect(mapsPin('https://www.google.com/maps?query=%20-33.4429%20%2C%20-70.6539%20')).toEqual({
    name: '',
    lat: -33.4429,
    lng: -70.6539,
  });
});

test.each([
  ['query', 'https://www.google.com/maps?q=-33.4429%2C'],
  ['explicit pin with a camera centre', 'https://www.google.com/maps/place/La%20Moneda/@1,2,15z/data=!3d-33.4429'],
])('rejects missing longitude in %s', (_, link) => {
  expect(mapsPin(link)).toBeNull();
});

test.each([
  'https://google.com.example.org/maps?q=1,2',
  'https://notgoogle.com/maps?q=1,2',
  'https://maps.google.co.in.example.org/maps?q=1,2',
  'https://www.google.com@example.org/maps?q=1,2',
])('rejects a lookalike Google Maps hostname: %s', (link) => {
  expect(mapsPin(link)).toBeNull();
});

test('does not fetch or resolve a short Maps link', () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  try {
    expect(mapsPin('https://maps.app.goo.gl/example')).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

test.each([
  'https://www.google.com/maps/place/Hawa+Mahal/@20,72,15z',
  'https://www.google.com/maps?q=91,0',
  'https://google.com/maps/place/%zz',
])('does not infer a point for %s', (link) => expect(mapsPin(link)).toBeNull());
