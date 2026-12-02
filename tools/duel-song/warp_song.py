"""Straighten a song onto one exact tempo, so the game plays it at its own speed (rate 1) and
every beat of it falls on the game's grid: no piece is ever sped up or slowed down in the game.
  python3 -I warp_song.py beats.json bpm in.wav out.wav [in2.wav out2.wav ...]
beats.json: {"beats": [seconds...]} (a beat track of the song, one entry per beat). Every 8 beats
are stretched (ffmpeg atempo: the pitch does not change) to exactly 8 beats at `bpm`, joined with
short crossfades; before the first beat and after the last the audio is left as it is. Several
files (the song and its instrumental) get exactly the same warp. Prints the map from the old
times to the new ones (warp_map.json next to the first output) for re-timing the song's plan."""
import json, subprocess, sys

D = 0.02  # crossfade at each join (s)


def chunks(B, spb):
    out = []
    i = 0
    while i < len(B) - 1:
        j = min(i + 8, len(B) - 1)
        out.append((B[i], B[j], (B[j] - B[i]) / ((j - i) * spb), j - i))  # (src from, src to, atempo factor, beats)
        i = j
    return out


def warp(src, dst, B, spb, dur):
    C = chunks(B, spb)
    parts = [(0.0, B[0], 1.0)] + [(a, b, f) for a, b, f, _ in C] + [(B[-1], dur, 1.0)]
    f = []
    for k, (a, b, fac) in enumerate(parts):
        ov = D * fac if k < len(parts) - 1 else 0
        end = min(dur, b + ov)
        # (atempo's length wanders a little with the sound: every piece is cut or padded to its
        # exact length, so the song and its instrumental come out identical in time)
        want = (end - a) / fac
        f.append(f'[0:a]atrim=start={a:.6f}:end={end:.6f},asetpts=PTS-STARTPTS,atempo={fac:.6f},apad=whole_dur={want:.6f},atrim=duration={want:.6f}[p{k}]')
    last = 'p0'
    for k in range(1, len(parts)):
        f.append(f'[{last}][p{k}]acrossfade=d={D}:c1=tri:c2=tri[x{k}]')
        last = f'x{k}'
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', src, '-filter_complex', ';'.join(f), '-map', f'[{last}]', '-ar', '44100', dst], check=True)


def main():
    B = json.load(open(sys.argv[1]))['beats']
    spb = 60 / float(sys.argv[2])
    files = sys.argv[3:]
    for src, dst in zip(files[::2], files[1::2]):
        dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', src], capture_output=True, text=True).stdout)
        warp(src, dst, B, spb, dur)
        print(dst)
    # old beat k at B[k] → new time B[0] + k*spb (before the first beat: unchanged; after the last: shifted)
    json.dump({'old': B, 'new': [B[0] + k * spb for k in range(len(B))]}, open(files[1].rsplit('/', 1)[0] + '/warp_map.json', 'w'))


if __name__ == '__main__':
    main()
