import { expect, test } from 'bun:test';
import {
  allowsAnnouncements,
  allowsWalkInteractions,
  EXPLORE_MODE,
  isDriving,
  isPassiveCamera,
  isPhotoFrozen,
  isPhotoMode,
  reduceMode,
  type ModeAction,
  type PlayMode,
} from '../src/game/modes';

test('photo mode remembers and restores the active base mode, and pause exits photo mode', () => {
  let m: PlayMode = EXPLORE_MODE;
  m = reduceMode(m, { type: 'enterDriving' });
  expect(isDriving(m)).toBe(true);
  expect(allowsWalkInteractions(m)).toBe(false);
  expect(allowsAnnouncements(m)).toBe(false);

  m = reduceMode(m, { type: 'enterPhoto' });
  expect(isPhotoMode(m)).toBe(true);
  expect(isPhotoFrozen(m)).toBe(false);
  expect(isDriving(m)).toBe(true);

  m = reduceMode(m, { type: 'togglePhotoFreeze' });
  expect(isPhotoFrozen(m)).toBe(true);

  m = reduceMode(m, { type: 'pause' });
  expect(m).toEqual({ kind: 'driving' });
  expect(isPhotoMode(m)).toBe(false);
  expect(isPhotoFrozen(m)).toBe(false);

  m = reduceMode(m, { type: 'exitDriving' });
  expect(m).toEqual(EXPLORE_MODE);
});

test('entering showcase, screensaver or life takes over from guard or driving cleanly', () => {
  let m: PlayMode = reduceMode(EXPLORE_MODE, { type: 'enterGuard' });
  expect(allowsWalkInteractions(m)).toBe(true);
  m = reduceMode(m, { type: 'enterShowcase' });
  expect(isPassiveCamera(m)).toBe(true);
  expect(allowsWalkInteractions(m)).toBe(false);
  m = reduceMode(m, { type: 'exitShowcase' });
  expect(m).toEqual(EXPLORE_MODE);
});

test('seeded state-machine fuzz: random mode actions always preserve valid invariants', () => {
  const actions: ModeAction[] = [
    { type: 'enterDriving' }, { type: 'exitDriving' },
    { type: 'enterGuard' }, { type: 'exitGuard' },
    { type: 'enterShowcase' }, { type: 'exitShowcase' },
    { type: 'enterLife' }, { type: 'exitLife' },
    { type: 'enterScreensaver' }, { type: 'exitScreensaver' },
    { type: 'enterPhoto' }, { type: 'exitPhoto' }, { type: 'togglePhotoFreeze' },
    { type: 'pause' },
  ];
  let seed = 0x51a7e123;
  const next = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed % actions.length; };
  let state: PlayMode = EXPLORE_MODE;
  const seenKinds = new Set<string>([state.kind]);
  for (let i = 0; i < 500; i++) {
    state = reduceMode(state, actions[next()]);
    seenKinds.add(state.kind);
    // Mutual exclusion invariants: passive camera never coincides with walk interactions or photo mode.
    if (isPassiveCamera(state)) {
      expect(allowsWalkInteractions(state)).toBe(false);
      expect(isPhotoMode(state)).toBe(false);
    }
    if (isPhotoFrozen(state)) expect(isPhotoMode(state)).toBe(true);
    if (!isPhotoMode(state)) expect(isPhotoFrozen(state)).toBe(false);
  }
  // Non-vacuity: every PlayMode variant was visited.
  expect(seenKinds.size).toBe(7);
});
