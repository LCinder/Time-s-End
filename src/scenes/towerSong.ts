// The lighthouse song as the map of the climb: one verse per section of the tower (art/lighthouse/
// SUNO.md). A verse is sung while Tick climbs its section; the instrumental break after it loops
// while he is still below the rest landing at the top of that section (the next verse starts on the
// next bar once he is up). The big moments are anchored to words of the lyrics, as in the train:
// the gulls dive on "gulls", the cannon fires on "firing", the boards fold on "fold" and "fall".
//
// Placeholder timing (until the real song): a verse is 8 bars of 6/8 (16 beats); line one is sung
// over beats 0-6, line two over 8-14; the break after it is 4 bars (8 beats) and loops.
// With the real song, tools/duel-song/sync_song.py gives each word its real beat.

export type SongEvent = 'surge' | 'fold' | 'thunder' | 'boom' | 'gust' | 'fire' | 'gulls' | 'rise' | 'kraken' | 'bell'
  // out on the lamp gallery (the fight): his stamp, his run round the back of the lamp, the ghost
  // ship's cannon, a sea over the rail, his tears off the roof
  | 'stomp' | 'sneak' | 'cannon' | 'wave' | 'tears';

export interface Verse {
  /** The two sung lines (a word with ^ is shouted). */
  lines: [string, string];
  /** Words (lower case, no punctuation) that fire an event when they are sung. */
  on: Record<string, SongEvent>;
  /** What happens on the instrumental break while it loops (beat of the 8-beat break → event). */
  breakOn?: Record<number, SongEvent>;
}

export const VERSE_BEATS = 16;
export const BREAK_BEATS = 8;
export const LINE_BEATS = 6;

/** The climb: Part One inside the tower (6 verses), Part Two out on the facade in the storm (5). */
export const CLIMB: Verse[] = [
  // Part One — lonely haunted lament: inside, young floors at the bottom, old at the top
  { lines: ['Keep the light on, old girl, keep the light on,', 'Fifty winters burning, and the one I love is gone.'], on: {} },
  { lines: ['Every step a year, lad, every stair a day,', 'The paint is cracked and peeling since she sailed away.'], on: { step: 'bell', stair: 'bell' } },
  { lines: ['Hear the tide, lad, the tide is coming in,', 'Stand and wait like I did and the sea will drag you in.'], on: { tide: 'surge', drag: 'surge' }, breakOn: { 4: 'kraken' } },
  { lines: ['The old boards fold beneath you, one by one they fall,', 'Like the years I let go by me, I never stopped them at all.'], on: { fold: 'fold', fall: 'fold', stopped: 'fold' }, breakOn: { 4: 'fold' } },
  { lines: ['The lamps went out long ago, it\'s dark upon the stair,', 'Only ^thunder shows the way... and no one\'s waiting there.'], on: { out: 'thunder', dark: 'thunder', thunder: 'thunder', way: 'thunder', there: 'thunder' }, breakOn: { 0: 'thunder', 4: 'thunder' } },
  { lines: ['She called from the gangway, "Come aboard, my dear."', 'And I said "Tomorrow"... and I\'m still standing here.'], on: { aboard: 'boom', tomorrow: 'boom', here: 'boom' }, breakOn: { 4: 'boom' } },
  // Part Two — menacing storm shanty: out on the facade
  { lines: ['Climb the wall, lad, out into the gale,', 'Cling on to her stones, lad, the rain will turn you pale.'], on: { gale: 'gust' } },
  { lines: ['The wind comes ^howling, it wants to throw you down,', 'Brace against the cold, lad, or the sea will see you drown.'], on: { howling: 'gust', down: 'gust', drown: 'gust' }, breakOn: { 2: 'gust' } },
  { lines: ['A sail out on the water... my heart stops every time,', 'It\'s not her, it\'s a ghost ship, and it\'s ^firing up the line.'], on: { stops: 'fire', ship: 'fire', firing: 'fire' }, breakOn: { 4: 'fire' } },
  { lines: ['The gulls are ^crying for me, they cry the whole night through,', 'Every year another flock... and every year less of you.'], on: { gulls: 'gulls', crying: 'gulls', cry: 'gulls', flock: 'gulls', you: 'gulls' }, breakOn: { 2: 'gulls', 6: 'gulls' } },
  { lines: ['Something waits beneath us, two eyes below the foam,', 'The tide is ^rising, rising... and this tower is my tomb.'], on: { beneath: 'kraken', foam: 'kraken', rising: 'rise', tomb: 'surge' }, breakOn: { 0: 'gust', 4: 'fire' } },
];

/** Part Three — the lamp-room dirge, out on the gallery round the lamp: the fight. One verse per
 *  stage: he boarded the lamp up, and each verse two of its twelve storm shutters have to be
 *  cranked open (the break loops until they are); the last verse is his surrender. */
export const GALLERY: Verse[] = [
  { lines: ['Round and round the cold lens turns,', 'Every night I light it, and every night it burns.'], on: { round: 'sneak', burns: 'stomp' }, breakOn: { 4: 'sneak' } },
  { lines: ['Ships go by in silence, ships that never stay,', 'I light the way for all of them, and all of them sail away.'], on: { ships: 'cannon', stay: 'cannon', way: 'sneak', away: 'cannon' }, breakOn: { 2: 'cannon', 6: 'cannon' } },
  { lines: ['^Stamp upon the boards, lad, I\'ll shake you from my door,', 'Leave me with my waiting, I don\'t want the light no more.'], on: { stamp: 'stomp', shake: 'gust', door: 'sneak', more: 'stomp' }, breakOn: { 2: 'stomp', 6: 'sneak' } },
  { lines: ['I should have gone aboard, lad, I should have crossed the sea,', 'I kept the light for her... but who kept it for me?'], on: { aboard: 'wave', sea: 'wave', kept: 'tears', me: 'tears' }, breakOn: { 2: 'wave', 6: 'tears' } },
  { lines: ['No, not the light... not after all these years,', 'My hands are cold, my heart is slow, my eyes are full of tears.'], on: { light: 'stomp', years: 'wave', cold: 'gust', slow: 'cannon', tears: 'tears' }, breakOn: { 1: 'cannon', 4: 'stomp', 6: 'wave' } },
  { lines: ['Then light it, lad... light it up for me,', 'One last time, old girl, shine across the sea.'], on: {} },
];

/** The two interludes: the storm coming (between the parts) and the top (before the lamp room). */
export const INTERLUDE_STORM = { line: 'BOOOM... BOOOM... the storm is here.', booms: [2, 4] };
export const INTERLUDE_TOP = { line: 'Up here... the top. Don\'t touch the glass.' };

/** A melody for the placeholder voice (D minor, one note per sung word, cycling). */
export const MELODY = [62, 65, 64, 62, 60, 62, 57, 58, 60, 62, 65, 67, 65, 64, 62, 62];
