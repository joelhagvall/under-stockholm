import { expect, test } from 'bun:test';
import { signName } from '../src/game/world/street';

test('a commuter station\'s name sign has no J before the name, a metro station\'s keeps its T', () => {
  expect(signName('J', 'Uppsala C')).toBe('Uppsala C');
  expect(signName('T', 'Kista')).toBe('T  Kista');
});
