"""The lighthouse song cut into the pieces the climb plays (public/data/lighthouse-song.json).
  python3 -I tower_plan.py words.json beats.json out.json
words.json: tools/duel-song/words.py (faster-whisper); beats.json: {"beats": [seconds...]} from a
librosa beat track (one entry per dotted-quarter beat of the 6/8).

Each climb verse: from the beat at its first word to the beat at the next verse's first word (its
own instrumental gap included), its length in beats, and the time of every word of OUR lyrics
(src/scenes/towerSong.ts: the transcription's words are matched to them in order, so the events
fire on the right words even where whisper misheard one). The break that loops is the last 8 beats
of the verse in the instrumental file. Then the storm interlude, the top, the lamp room and the
outro, as spans of the song file."""
import json, sys, re

# first word of each part in the song (seconds, from the transcription) — Keep the Light On, Old Girl
VERSE_STARTS = [41.24, 62.40, 74.26, 96.24, 106.21, 118.27, 146.95, 157.01, 169.15, 179.75, 193.05]
STORM, TOP, OUTRO, INTRO, INTRO_END = 135.29, 206.77, 318.95, 8.96, 25.4
LINES = [
    ['Keep the light on, old girl, keep the light on,', 'Fifty winters burning, and the one I love is gone.'],
    ['Every step a year, lad, every stair a day,', 'The paint is cracked and peeling since she sailed away.'],
    ['Hear the tide, lad, the tide is coming in,', 'Stand and wait like I did and the sea will drag you in.'],
    ['The old boards fold beneath you, one by one they fall,', 'Like the years I let go by me, I never stopped them at all.'],
    ["The lamps went out long ago, it's dark upon the stair,", "Only ^thunder shows the way... and no one's waiting there."],
    ['She called from the gangway, "Come aboard, my dear."', 'And I said "Tomorrow"... and I\'m still standing here.'],
    ['Climb the wall, lad, out into the gale,', 'Cling on to her stones, lad, the rain will turn you pale.'],
    ['The wind comes ^howling, it wants to throw you down,', 'Brace against the cold, lad, or the sea will see you drown.'],
    ['A sail out on the water... my heart stops every time,', "It's not her, it's a ghost ship, and it's ^firing up the line."],
    ['The gulls are ^crying for me, they cry the whole night through,', 'Every year another flock... and every year less of you.'],
    ['Something waits beneath us, two eyes below the foam,', 'The tide is ^rising, rising... and this tower is my tomb.'],
]


def main():
    W = [w for s in json.load(open(sys.argv[1])) for w in s['words'] if 'BOOOM' not in w['w']]
    B = json.load(open(sys.argv[2]))['beats']
    out_path = sys.argv[3]

    def beat_at(t):  # index of the beat closest to t (a little early is better than late)
        return min(range(len(B)), key=lambda i: abs(B[i] - (t - 0.06)))

    def tbeat(i):
        return B[i]

    verses = []
    for v, start in enumerate(VERSE_STARTS):
        nxt = VERSE_STARTS[v + 1] if v + 1 < len(VERSE_STARTS) else TOP
        if v == 5:
            nxt = STORM
        s = beat_at(start)
        e = beat_at(nxt)
        n = e - s  # (exactly as in the song, so back-to-back pieces stay on the beat)
        t0, t1 = tbeat(s), tbeat(e)
        spb = (t1 - t0) / n
        # our words, timed from the transcription's words in this span (matched in order)
        mine = [w for line in LINES[v] for w in line.split()]
        heard = [w for w in W if t0 - 0.3 <= w['s'] < t1 - 0.05]
        words = []
        for k, w in enumerate(mine):
            if heard:
                j = min(len(heard) - 1, round(k * (len(heard) - 1) / max(1, len(mine) - 1))) if len(heard) != len(mine) else k
                ts = heard[j]['s']
            else:
                ts = t0 + k * (t1 - t0) / len(mine)
            words.append([round((ts - t0) / spb, 3), w])
        line2 = len(LINES[v][0].split())
        verses.append({'at': round(t0, 4), 'dur': round(t1 - t0, 4), 'beats': n, 'line2': line2, 'words': words,
                       'loopAt': round(tbeat(e - 8), 4), 'loopDur': round(t1 - tbeat(e - 8), 4)})
        print(f'verse {v}: {t0:7.2f}-{t1:7.2f}  {n} beats  {60 / spb:.2f} bpm  heard {len(heard)} words, ours {len(mine)}')
    s = beat_at(STORM)
    e = beat_at(VERSE_STARTS[6])
    n = e - s
    storm = {'at': round(tbeat(s), 4), 'dur': round(tbeat(s + n) - tbeat(s), 4), 'beats': n, 'booms': [0, 2]}
    s = beat_at(TOP)
    top = {'at': round(tbeat(s), 4)}
    o = beat_at(OUTRO)
    dome = {'at': round(tbeat(s), 4), 'dur': round(tbeat(o) - tbeat(s), 4), 'beats': o - s}
    # the intro: only his spoken lines ("Evening, old girl... She never comes."), cut on a bar so that
    # the first verse comes in on its beat right after (the long instrumental before it is skipped)
    s0 = beat_at(INTRO)
    v0 = beat_at(VERSE_STARTS[0])
    e0 = beat_at(INTRO_END)
    if (v0 - e0) % 2:
        e0 += 1
    # (the speaking starts before the band's first beat: count whole beats back from the cut, so
    # the end stays on the beat and "Evening" is not clipped)
    spb0 = verses[0]['dur'] / verses[0]['beats']
    nb = -(-(tbeat(e0) - (INTRO - 0.15)) // spb0)
    intro = {'at': round(tbeat(e0) - nb * spb0, 4), 'dur': round(nb * spb0, 4), 'beats': int(nb)}
    outro = {'at': round(tbeat(o), 4)}
    bpm = 60 / (sum(v['dur'] for v in verses) / sum(v['beats'] for v in verses))
    json.dump({'file': 'audio/lighthouse/song.mp3', 'loopFile': 'audio/lighthouse/inst.mp3', 'bpm': round(bpm, 3),
               'intro': intro, 'verses': verses, 'storm': storm, 'top': top, 'dome': dome, 'outro': outro},
              open(out_path, 'w'), indent=1)
    print('bpm', round(bpm, 2), 'intro', intro, 'storm', storm, 'dome', dome)


if __name__ == '__main__':
    main()
