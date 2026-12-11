/**
 * Single source of truth for mutually-exclusive play modes. Every predicate and transition uses an exhaustive `switch`
 * so adding a mode forces every call site to handle it at compile time.
 */
export type BaseMode = 'explore' | 'driving' | 'guard';

export type PlayMode =
  | { kind: 'explore' }
  | { kind: 'driving' }
  | { kind: 'guard' }
  | { kind: 'showcase' }
  | { kind: 'life' }
  | { kind: 'screensaver' }
  | { kind: 'photo'; frozen: boolean; returnTo: BaseMode };

export type ModeAction =
  | { type: 'enterDriving' }
  | { type: 'exitDriving' }
  | { type: 'enterGuard' }
  | { type: 'exitGuard' }
  | { type: 'enterShowcase' }
  | { type: 'exitShowcase' }
  | { type: 'enterLife' }
  | { type: 'exitLife' }
  | { type: 'enterScreensaver' }
  | { type: 'exitScreensaver' }
  | { type: 'enterPhoto' }
  | { type: 'exitPhoto' }
  | { type: 'togglePhotoFreeze' }
  | { type: 'pause' };

function never(_x: never): never {
  throw new Error('Unhandled mode case');
}

export const EXPLORE_MODE: PlayMode = { kind: 'explore' };

/** Pure state transition: enforces mutual exclusion and restores the prior base mode after exiting photo mode. */
export function reduceMode(state: PlayMode, action: ModeAction): PlayMode {
  switch (action.type) {
    case 'enterDriving':
      return { kind: 'driving' };
    case 'exitDriving':
      return state.kind === 'driving' ? EXPLORE_MODE : state;
    case 'enterGuard':
      return { kind: 'guard' };
    case 'exitGuard':
      return state.kind === 'guard' ? EXPLORE_MODE : state;
    case 'enterShowcase':
      return { kind: 'showcase' };
    case 'exitShowcase':
      return state.kind === 'showcase' ? EXPLORE_MODE : state;
    case 'enterLife':
      return { kind: 'life' };
    case 'exitLife':
      return state.kind === 'life' ? EXPLORE_MODE : state;
    case 'enterScreensaver':
      return { kind: 'screensaver' };
    case 'exitScreensaver':
      return state.kind === 'screensaver' ? EXPLORE_MODE : state;
    case 'enterPhoto': {
      if (state.kind === 'photo') return state;
      const returnTo: BaseMode = state.kind === 'driving' || state.kind === 'guard' ? state.kind : 'explore';
      return { kind: 'photo', frozen: false, returnTo };
    }
    case 'exitPhoto':
      return state.kind === 'photo' ? { kind: state.returnTo } : state;
    case 'togglePhotoFreeze':
      return state.kind === 'photo' ? { ...state, frozen: !state.frozen } : state;
    case 'pause':
      return state.kind === 'photo' ? { kind: state.returnTo } : state;
    default:
      return never(action);
  }
}

export function isDriving(mode: PlayMode): boolean {
  switch (mode.kind) {
    case 'driving': return true;
    case 'photo': return mode.returnTo === 'driving';
    case 'explore':
    case 'guard':
    case 'showcase':
    case 'life':
    case 'screensaver':
      return false;
    default:
      return never(mode);
  }
}

export function isPhotoMode(mode: PlayMode): boolean {
  switch (mode.kind) {
    case 'photo': return true;
    case 'explore':
    case 'driving':
    case 'guard':
    case 'showcase':
    case 'life':
    case 'screensaver':
      return false;
    default:
      return never(mode);
  }
}

export function isPhotoFrozen(mode: PlayMode): boolean {
  switch (mode.kind) {
    case 'photo': return mode.frozen;
    case 'explore':
    case 'driving':
    case 'guard':
    case 'showcase':
    case 'life':
    case 'screensaver':
      return false;
    default:
      return never(mode);
  }
}

export function isPassiveCamera(mode: PlayMode): boolean {
  switch (mode.kind) {
    case 'showcase':
    case 'life':
    case 'screensaver':
      return true;
    case 'explore':
    case 'driving':
    case 'guard':
    case 'photo':
      return false;
    default:
      return never(mode);
  }
}

export function allowsWalkInteractions(mode: PlayMode): boolean {
  switch (mode.kind) {
    case 'explore':
    case 'guard':
      return true;
    case 'driving':
    case 'showcase':
    case 'life':
    case 'screensaver':
    case 'photo':
      return false;
    default:
      return never(mode);
  }
}

export function allowsAnnouncements(mode: PlayMode): boolean {
  switch (mode.kind) {
    case 'explore':
    case 'guard':
    case 'showcase':
    case 'life':
    case 'screensaver':
      return true;
    case 'driving':
    case 'photo':
      return false;
    default:
      return never(mode);
  }
}
