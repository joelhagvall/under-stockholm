import { expect, test } from 'bun:test';
import { cleanNote, composeNote, GAP, PHRASES, STATIONS, THINGS, wordsFor } from '../src/game/notePhrases';
import { SharedNotes } from '../src/game/notes';

test('notes are put together from the parts and go up as they are', () => {
  expect(cleanNote('Hej alla!')).toBe('Hej alla!');
  expect(cleanNote('Hälsningar från Kista')).toBe('Hälsningar från Kista');
  expect(cleanNote('Leta efter skyddsrummet')).toBe('Leta efter skyddsrummet');
  // A gap that opens the note is capitalised.
  expect(composeNote({ text: `${GAP} var här`, gap: 'thing' }, 'duvorna')).toBe('Duvorna var här');
  expect(cleanNote('Duvorna var här')).toBe('Duvorna var här');
});

test('every note the parts can make is one the relay takes, and fits on a paper', () => {
  for (const phrase of PHRASES) {
    expect(phrase.text.includes(GAP)).toBe(Boolean(phrase.gap));
    for (const word of phrase.gap ? wordsFor(phrase) : ['']) {
      const note = composeNote(phrase, word);
      expect(cleanNote(note)).toBe(note);
      expect(note.length).toBeLessThanOrEqual(48);
    }
  }
  // The metro's 100, commuter trains' 54 and Tvärbanan's 28 stops (174 unique station names).
  expect(STATIONS.length).toBe(174);
  expect(new Set(THINGS).size).toBe(THINGS.length);
});

test('a station never goes where it could be warned against', () => {
  expect(cleanNote('Akta dig för T-Centralen')).toBeNull();
  expect(cleanNote('Akta dig för kontrollanterna')).not.toBeNull();
});

test('anything typed is refused, however it is spelled', () => {
  for (const typed of ['Hej från mig', 'Tack till föraren', 'hej alla!', 'Hej alla! ', 'Hälsningar från Narnia', 'kolla www.example.se', '<script>', '', 42, null]) {
    expect(cleanNote(typed)).toBeNull();
  }
});

test('SharedNotes.post shows the note optimistically, uses the POST reply without a follow-up GET, and rolls back on failure', async () => {
  const realFetch = globalThis.fetch;
  try {
    // 1. Optimistic display while in flight + single POST round trip (no redundant GET).
    const calls: Array<{ url: string; method: string }> = [];
    let release!: (res: Response) => void;
    globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), method: init?.method ?? 'GET' });
      return new Promise<Response>((r) => { release = r; });
    }) as typeof fetch;

    const board = new SharedNotes('https://example.test/notes');
    const pending = board.post('Hej alla!');
    expect(board.current().map((n) => n.text)).toEqual(['Hej alla!']);

    release(Response.json({ note: { id: 77, text: 'Hej alla!', at: 1_700_000_000_000 } }));
    await pending;
    expect(calls).toEqual([{ url: 'https://example.test/notes', method: 'POST' }]);
    expect(board.current()).toEqual([{ id: 77, text: 'Hej alla!', at: 1_700_000_000_000 }]);

    // 2. Rollback on 429 rate limit.
    globalThis.fetch = (async () => new Response('slow', { status: 429 })) as typeof fetch;
    await board.post('Hälsningar från Kista');
    expect(board.current()).toEqual([{ id: 77, text: 'Hej alla!', at: 1_700_000_000_000 }]);

    // 3. Rollback on network failure.
    globalThis.fetch = (async () => { throw new Error('offline'); }) as typeof fetch;
    await board.post('Hälsningar från Kista');
    expect(board.current()).toEqual([{ id: 77, text: 'Hej alla!', at: 1_700_000_000_000 }]);
  } finally {
    globalThis.fetch = realFetch;
  }
});
