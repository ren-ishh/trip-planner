import { expect, test } from 'vitest';
import { matchGooglePhoto } from '../src/services/placePhotoMatch';

const make = (name, address, photo = { ref: 'places/a/photos/b' }) => ({ name, address, photo });

test('Google photo is never chosen by name alone or ambiguous matches', () => {
  const correct = make('Christ Church', 'The Ridge, Shimla, Himachal Pradesh');
  const wrong = make('Christ Church', 'Kasauli, Himachal Pradesh');
  expect(matchGooglePhoto([wrong, correct], 'Christ Church', 'Shimla')).toBe(correct);
  expect(matchGooglePhoto([wrong], 'Christ Church', 'Shimla')).toBeUndefined();
  expect(matchGooglePhoto([correct, {...correct}], 'Christ Church', 'Shimla')).toBeUndefined();
  expect(matchGooglePhoto([make('Christ Church', 'Shimla', null)], 'Christ Church', 'Shimla')).toBeUndefined();
});
