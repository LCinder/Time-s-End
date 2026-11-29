"""Turn a recorded chase clip (tools/playtest/chase.cjs --record) into a vertical video for
TikTok / Reels / Shorts: 1080x1920, the game across the middle at full width over a blurred,
darkened blow-up of itself, the song from the very second the frames show (from timing.json),
a soft fade in and out, and no text unless --title is given (a PNG overlay at the top).

  python3 -I tools/clip/make_chase_clip.py <dir> out.mp4 [--title title.png] [--hook hook.png] [--tight] [--sfx]
    --hook: a line shown under the title for the first 2.5 s; --tight: the game bigger (its left 900 px
    blown up to the full width); --sfx: jumps, landings and hits, rebuilt from what Tick did in each frame
The sound follows the game frame by frame: where the game holds the song (the red signal, the
stopped clock) the clip is silent there too, never stretched. Needs ffmpeg and numpy."""
import json, os, subprocess, sys, tempfile
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def tone(SR, dur, f0, f1, vol, kind='sine'):
    t = np.arange(int(SR * dur)) / SR
    f = np.linspace(f0, f1, len(t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    w = np.sin(ph) if kind == 'sine' else np.sign(np.sin(ph)) * 0.6
    env = np.exp(-t / (dur * 0.35))
    return (w * env * vol).astype(np.float32)


def noise(SR, dur, vol, lp=0.15):
    n = np.random.default_rng(3).standard_normal(int(SR * dur)).astype(np.float32)
    out = np.zeros_like(n)
    a = 0.0
    for i in range(len(n)):  # a soft low-pass: a thump, not a hiss
        a += lp * (n[i] - a)
        out[i] = a
    t = np.arange(len(n)) / SR
    return out * np.exp(-t / (dur * 0.3)) * vol


def sfx_track(fr, fps, SR, length):
    """Jumps (a rising boing, and a chime when on the beat), landings (a thump) and hits (a crash)."""
    tr = np.zeros((length, 2), np.float32)
    jump = tone(SR, 0.16, 330, 760, 5500)
    def mix(a, b):
        n = max(len(a), len(b))
        return np.pad(a, (0, n - len(a))) + np.pad(b, (0, n - len(b)))
    chime = mix(tone(SR, 0.35, 1568, 1568, 3200), tone(SR, 0.35, 2093, 2093, 2200))
    land = noise(SR, 0.09, 26000, 0.08)
    hit = mix(noise(SR, 0.35, 30000, 0.35), tone(SR, 0.3, 160, 60, 9000, 'square'))
    def put(clip, k):
        a = int(k / fps * SR)
        b = min(length, a + len(clip))
        if a < length:
            tr[a:b, 0] += clip[: b - a]
            tr[a:b, 1] += clip[: b - a]
    for k in range(1, len(fr)):
        p, q = fr[k - 1], fr[k]
        if 'vy' not in q:
            continue
        if q['vy'] < -250 and (p['ground'] or p['vy'] > -50):
            put(jump, k)
            if abs(q['beat'] - round(q['beat'])) < 0.12:
                put(chime, k)
        if q['ground'] and not p['ground']:
            put(land, k)
        if q['hits'] > p['hits']:
            put(hit, k)
    return tr


def main():
    src, out = sys.argv[1], sys.argv[2]
    title = sys.argv[sys.argv.index('--title') + 1] if '--title' in sys.argv else None
    hook = sys.argv[sys.argv.index('--hook') + 1] if '--hook' in sys.argv else None
    tight = '--tight' in sys.argv
    with_sfx = '--sfx' in sys.argv
    T = json.load(open(os.path.join(src, 'timing.json')))
    fps = T['fps']
    fr = T['frames']
    n = len(fr)
    dur = n / fps
    s0 = fr[0]['songSec']
    s1 = fr[-1]['songSec'] + 1 / fps
    song = os.path.join(ROOT, T['song'])
    fade = 0.25
    # the song as samples, then each frame's slice of it, just as the game played it
    SR = 44100
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-ss', f'{max(0, s0 - 1):.3f}', '-t', f'{s1 - s0 + 3:.3f}', '-i', song,
                          '-f', 's16le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    pcm = np.frombuffer(raw, dtype=np.int16).reshape(-1, 2).astype(np.float32)
    base = max(0, s0 - 1)
    L = SR / fps
    out_pcm = np.zeros((int(round(n * L)) + 1, 2), np.float32)
    for k in range(n):
        p0 = fr[k]['songSec']
        p1 = fr[k + 1]['songSec'] if k + 1 < n else p0 + 1 / fps
        a0 = int(round(k * L))
        a1 = int(round((k + 1) * L))
        if (p1 - p0) * fps < 0.5:
            continue  # the game is holding the song here: silence
        idx = np.linspace((p0 - base) * SR, (p1 - base) * SR, a1 - a0, endpoint=False)
        idx = np.clip(idx, 0, len(pcm) - 2)
        i0 = idx.astype(int)
        f = (idx - i0)[:, None]
        out_pcm[a0:a1] = pcm[i0] * (1 - f) + pcm[i0 + 1] * f
    # soften every start and stop of the sound (no clicks at a hold)
    env = np.ones(len(out_pcm), np.float32)
    nz = np.abs(out_pcm).sum(axis=1) > 0
    edges = np.flatnonzero(np.diff(nz.astype(int)))
    ramp = int(SR * 0.02)
    for e in edges:
        lo, hi = max(0, e - ramp), min(len(env), e + ramp)
        env[lo:hi] = np.minimum(env[lo:hi], np.abs(np.arange(lo, hi) - e) / ramp)
    out_pcm *= env[:, None]
    if with_sfx:
        out_pcm += sfx_track(fr, fps, SR, len(out_pcm))
    wav = tempfile.NamedTemporaryFile(suffix='.raw', delete=False).name
    np.clip(out_pcm, -32768, 32767).astype(np.int16).tofile(wav)
    inputs = ['-framerate', str(fps), '-i', os.path.join(src, 'f%05d.jpg'), '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', wav]
    if title:
        inputs += ['-i', title]
    if hook:
        inputs += ['-i', hook]
    vf = (
        '[0:v]split=2[a][b];'
        '[a]scale=-2:1920,crop=1080:1920,gblur=sigma=28,eq=brightness=-0.04:contrast=0.85:saturation=0.6[bg];'
        # (the game a little bigger: its far left and right edges trimmed, where nothing happens)
        + ('[b]crop=900:720:0:0,scale=1080:-2[fg];' if tight else '[b]crop=1080:720:10:0[fg];') +
        '[bg][fg]overlay=0:(H-h)/2[v0]'
    )
    last = 'v0'
    k = 2
    if title:
        vf += f';[{k}:v]scale=700:-2[t];[{last}][t]overlay=(W-w)/2:170[v1]'
        last = 'v1'
        k += 1
    if hook:
        vf += f";[{k}:v]format=rgba,fade=t=out:st=2.3:d=0.4:alpha=1[hk];[{last}][hk]overlay=(W-w)/2:H-560:enable='lt(t,2.8)'[v2]"
        last = 'v2'
    vf += f';[{last}]fade=t=in:st=0:d={fade},fade=t=out:st={dur - fade:.3f}:d={fade}[v]'
    af = f'[1:a]atrim=0:{dur:.3f},afade=t=in:st=0:d={fade},afade=t=out:st={dur - fade:.3f}:d={fade}[au]'
    cmd = ['ffmpeg', '-loglevel', 'error', '-y', *inputs, '-filter_complex', vf + ';' + af, '-map', '[v]', '-map', '[au]',
           '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', str(fps),
           '-c:a', 'aac', '-b:a', '160k', '-t', f'{dur:.3f}', '-movflags', '+faststart', out]
    subprocess.run(cmd, check=True)
    os.unlink(wav)
    print(out, f'{dur:.1f}s')


if __name__ == '__main__':
    main()
