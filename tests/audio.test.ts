import { afterEach, expect, spyOn, test } from 'bun:test';
import { SIGNAL_SPEECH_GAP, WARNING_PAUSE } from '../src/game/announcements';
import { Audio, dopplerFactor, radialClosingSpeed, reverbWetFor, synthChime, synthDoorWarning } from '../src/game/audio';
import { activeVoices, claimVoice, MAX_VOICES } from '../src/game/sfx';
import { DOOR_SLIDE, DOOR_WARNING } from '../src/game/timetable';

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
const originalSpeech = Object.getOwnPropertyDescriptor(globalThis, 'speechSynthesis');
const originalUtterance = Object.getOwnPropertyDescriptor(globalThis, 'SpeechSynthesisUtterance');
const mocks: Array<{ mockRestore(): void }> = [];
afterEach(() => {
  for (const mock of mocks.splice(0)) mock.mockRestore();
  for (const [key, descriptor] of [['window', originalWindow], ['speechSynthesis', originalSpeech], ['SpeechSynthesisUtterance', originalUtterance]] as const) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else Reflect.deleteProperty(globalThis, key);
  }
});

const signalDuration = 0.8;

function fixture() {
  let queued: (() => void) | undefined;
  let queuedDelay = 0;
  let signals = 0;
  const signalBuffer = { duration: signalDuration };
  const utterances: SpeechSynthesisUtterance[] = [];
  let cancels = 0;
  const speech = { pending: false, cancel: () => { cancels++; }, speak: (u: SpeechSynthesisUtterance) => utterances.push(u) };
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { speechSynthesis: speech } });
  Object.defineProperty(globalThis, 'speechSynthesis', { configurable: true, value: speech });
  Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', { configurable: true, value: class { constructor(public text: string) {} } });
  mocks.push(spyOn(globalThis, 'setTimeout').mockImplementation(((callback: () => void, delay: number) => { queued = callback; queuedDelay = delay; return 1; }) as typeof setTimeout));
  mocks.push(spyOn(globalThis, 'clearTimeout').mockImplementation(() => { queued = undefined; }));
  const param = { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} };
  const node = () => ({ frequency: param, gain: param, connect() { return this; }, start() {}, stop() {}, disconnect() {} });
  let impacts = 0;
  const audio = new Audio();
  Object.assign(audio, { ctx: { currentTime: 0, createOscillator: node, createGain: node, createBufferSource: () => ({ ...node(), buffer: null, onended: undefined as (() => void) | undefined, start() { if (this.buffer === signalBuffer) signals++; else impacts++; }, stop() {} }), createBiquadFilter: node }, impactNoise: {}, signalBuffer, master: node(), voice: { lang: 'sv-SE' } });
  return { audio, utterances, get signals() { return signals; }, get queuedDelay() { return queuedDelay; }, get impacts() { return impacts; }, flush: () => queued?.(), get queued() { return queued; }, get cancels() { return cancels; } };
}

test('new announcements replace delayed speech and subtitles wait for voice start', () => {
  const f = fixture();
  let firstStarted = 0;
  let latestStarted = 0;
  let ended = 0;
  f.audio.announce('Old station', () => firstStarted++, () => ended++);
  const staleTimer = f.queued!;
  f.audio.announce('Current station', () => latestStarted++, () => ended++);
  staleTimer();
  expect(f.utterances).toHaveLength(0);
  expect(ended).toBe(1);
  expect(firstStarted + latestStarted).toBe(0);
  f.flush();
  expect(f.utterances.map((u) => u.text)).toEqual(['Current station']);
  expect(latestStarted).toBe(0);
  f.utterances[0].onstart?.call(f.utterances[0], {} as SpeechSynthesisEvent);
  expect(latestStarted).toBe(1);
  f.utterances[0].onend?.call(f.utterances[0], {} as SpeechSynthesisEvent);
  expect(ended).toBe(2);
});

test('mute and context cancellation stop speech even with no pending queue', () => {
  const f = fixture();
  let started = 0;
  let ended = 0;
  f.audio.announce('Station', () => started++, () => ended++);
  f.flush();
  f.audio.toggleMute();
  expect(f.cancels).toBe(2);
  expect(ended).toBe(1);
  f.utterances[0].onstart?.call(f.utterances[0], {} as SpeechSynthesisEvent);
  expect(started).toBe(0);
  f.audio.toggleMute();
  f.audio.announce('Next', () => started++, () => ended++);
  f.audio.cancelAnnouncement();
  f.flush();
  expect(f.utterances).toHaveLength(1);
  expect(ended).toBe(2);
});

test('the chime still plays without a Swedish voice, then subtitles appear', () => {
  const f = fixture();
  Object.assign(f.audio, { voice: null });
  let captions = 0;
  f.audio.announce('Nästa: T-Centralen.', () => captions++, () => {}, true);
  expect(captions).toBe(0);
  expect(f.signals).toBeGreaterThan(0);
  expect(f.queuedDelay).toBe((signalDuration + SIGNAL_SPEECH_GAP) * 1000);
  f.flush();
  expect(captions).toBe(1);
  expect(f.utterances).toHaveLength(0);
});

test('wheel joints follow distance and reset when switching trains without a burst', () => {
  const f = fixture();
  const sound = { trainId: 1, distance: 12, speed: 10, braking: 0, loudness: 1, aboard: true };
  f.audio.updateJourney(sound);
  expect(f.impacts).toBe(0);
  f.audio.updateJourney({ ...sound, distance: 13 });
  expect(f.impacts).toBe(2);
  f.audio.updateJourney({ ...sound, distance: 13 });
  expect(f.impacts).toBe(2);
  f.audio.updateJourney({ ...sound, trainId: 2, distance: 300 });
  expect(f.impacts).toBe(2);
  f.audio.toggleMute();
  f.audio.updateJourney({ ...sound, trainId: 2, distance: 313 });
  expect(f.impacts).toBe(2);
});

test('a stationary train never emits impact sounds, whether the listener is aboard or walking outside', () => {
  const f = fixture();
  for (let frame = 0; frame < 200; frame++) {
    f.audio.updateJourney({ trainId: null, distance: 0, speed: 0, braking: 0, loudness: 0, aboard: frame % 2 === 0 });
  }
  expect(f.impacts).toBe(0);
});

test('the chime respects mute', () => {
  const f = fixture();
  f.audio.toggleMute();
  let captions = 0;
  f.audio.announce('Nästa: T-Centralen.', () => captions++, () => {}, true);
  expect(f.signals).toBe(0);
  expect(f.queued).toBeUndefined();
  expect(captions).toBe(1);
});

test('arrival and transfer speech never play or wait for the chime', () => {
  const f = fixture();
  f.audio.announce('T-Centralen. Byte till röda och gröna linjen.', () => {}, () => {}, false);
  expect(f.signals).toBe(0);
  expect(f.queuedDelay).toBe(0);
  f.flush();
  expect(f.utterances.map((u) => u.text)).toEqual(['T-Centralen. Byte till röda och gröna linjen.']);
});

test('next-station speech appends the alighting warning after a pause', () => {
  const f = fixture();
  let warned = 0;
  let ended = 0;
  f.audio.announce('Nästa: Rådhuset.', () => {}, () => ended++, false, () => warned++);
  f.flush();
  expect(f.utterances).toHaveLength(1);
  f.utterances[0].onend?.call(f.utterances[0], {} as SpeechSynthesisEvent);
  expect(f.queuedDelay).toBe(WARNING_PAUSE * 1000);
  f.flush();
  expect(f.utterances).toHaveLength(2);
  f.utterances[1].onstart?.call(f.utterances[1], {} as SpeechSynthesisEvent);
  expect(warned).toBe(1);
  expect(ended).toBe(0);
  f.utterances[1].onend?.call(f.utterances[1], {} as SpeechSynthesisEvent);
  expect(ended).toBe(1);
});

test('pausing suspends ambient audio and cancels delayed announcements', () => {
  const f = fixture();
  let suspended = 0;
  f.audio.announce('Station', () => {}, () => {});
  const delayed = f.queued!;
  Object.assign(f.audio, { ctx: { suspend: async () => { suspended++; } } });
  f.audio.suspend();
  delayed();
  expect(suspended).toBe(1);
  expect(f.utterances).toHaveLength(0);
  expect(f.queued).toBeUndefined();
});

test('door buzz plays only across the short warning and closing movement', () => {
  const f = fixture();
  const starts: number[][] = [];
  const source = { buffer: null, connect() { return this; }, start(...args: number[]) { starts.push(args); }, disconnect() {}, onended: null };
  const gain = { gain: { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() { return this; }, disconnect() {} };
  Object.assign(f.audio, { doorBuffer: { duration: 6.077823 }, ctx: { currentTime: 10, createBufferSource: () => source, createGain: () => gain } });
  f.audio.chime(1);
  expect(starts).toEqual([[0, 0, 2.9]]);
});

test('the chime and the door warning are synthesized, audible and never clipping', () => {
  const ctx = {
    sampleRate: 48000,
    createBuffer: (_channels: number, length: number, sampleRate: number) => {
      const data = new Float32Array(length);
      return { length, sampleRate, duration: length / sampleRate, getChannelData: () => data };
    },
  } as unknown as BaseAudioContext;
  for (const [buffer, seconds, fades] of [[synthChime(ctx), 1.6, true], [synthDoorWarning(ctx), DOOR_WARNING + DOOR_SLIDE, false]] as const) {
    const data = buffer.getChannelData(0);
    expect(buffer.duration).toBeCloseTo(seconds, 2);
    const peak = data.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    expect(peak).toBeGreaterThan(0.1);
    expect(peak).toBeLessThanOrEqual(1);
    if (fades) expect(data.subarray(data.length - 4800).reduce((m, v) => Math.max(m, Math.abs(v)), 0)).toBeLessThan(peak);
  }
});

test('reverb zones give underground platforms cavern echo and keep open air and carriages dry', () => {
  const cavern = reverbWetFor('platform', 0, false);
  const hall = reverbWetFor('hall', 0, false);
  const openPlatform = reverbWetFor('platform', 1, false);
  const street = reverbWetFor('street', 1, false);
  const carriage = reverbWetFor('platform', 0, true);
  expect(cavern).toBeGreaterThan(hall);
  expect(hall).toBeGreaterThan(openPlatform);
  expect(openPlatform).toBeLessThanOrEqual(0.06);
  expect(street).toBeLessThanOrEqual(0.06);
  expect(carriage).toBeLessThanOrEqual(0.06);
  expect(reverbWetFor('platform', NaN, false)).toBeCloseTo(cavern, 6);
});

test('Doppler shifts pitch up when a train approaches, down when receding, and stays bounded', () => {
  const approaching = radialClosingSpeed(-40, 2, 22, 0, 0);
  const receding = radialClosingSpeed(40, 2, 22, 0, 0);
  expect(approaching).toBeGreaterThan(20);
  expect(receding).toBeLessThan(-20);
  expect(dopplerFactor(approaching)).toBeGreaterThan(1.05);
  expect(dopplerFactor(receding)).toBeLessThan(0.95);
  expect(dopplerFactor(0)).toBe(1);
  expect(dopplerFactor(NaN)).toBe(1);
  expect(dopplerFactor(500)).toBeLessThan(1.3);
  expect(dopplerFactor(-500)).toBeGreaterThan(0.8);
});

test('transient SFX voice limiter caps concurrent voices and releases cleanly without leaks', () => {
  const fakeCtx = {} as AudioContext;
  const releases: Array<() => void> = [];
  for (let i = 0; i < MAX_VOICES + 10; i++) {
    const release = claimVoice(fakeCtx);
    if (release) releases.push(release);
  }
  expect(releases).toHaveLength(MAX_VOICES);
  expect(activeVoices(fakeCtx)).toBe(MAX_VOICES);
  expect(claimVoice(fakeCtx)).toBeNull();
  releases[0]();
  releases[0]();
  expect(activeVoices(fakeCtx)).toBe(MAX_VOICES - 1);
  for (const r of releases) r();
  expect(activeVoices(fakeCtx)).toBe(0);
});
