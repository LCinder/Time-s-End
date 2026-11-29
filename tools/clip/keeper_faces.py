"""The lighthouse keeper's before/after for TikTok: his first sketch on paper, then his painted faces
flicking by on the beat (three a beat, each with a little pop and a music-box note), then the
keeper alive in the game (a vertical clip from vertical.py). About 9.6 s.

  python3 -I tools/clip/keeper_faces.py game_vertical.mp4 out.mp4
Needs ffmpeg, numpy and Pillow."""
import os, subprocess, sys, tempfile
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
W, H, FPS, SR = 1080, 1920, 30, 44100
BPM = 100
FACES = ['hCalm', 'hSide', 'hTalk', 'hSingA', 'hSingO', 'hSigh', 'hHope', 'hSurprise', 'hScared', 'hShout', 'hGrit',
         'hDetermined', 'hSob', 'hDizzy', 'hLaugh', 'hBlink', 'hHum', 'hSingE']
MELODY = [62, 65, 69, 74, 72, 69, 65, 64, 62, 65, 69, 72, 74, 77, 76, 74, 72, 69]


def card(img, scale=1.0, bg=(22, 17, 12)):
    c = Image.new('RGB', (W, H), bg)
    # fit (and enlarge) into the card
    k = min(980 * scale / img.width, 1300 * scale / img.height)
    im = img.resize((int(img.width * k), int(img.height * k)), Image.LANCZOS)
    c.paste(im, ((W - im.width) // 2, (H - im.height) // 2), im if im.mode == 'RGBA' else None)
    return c


def label(c, path):
    if path and os.path.exists(path):
        t = Image.open(path).convert('RGBA')
        t.thumbnail((900, 330))
        c.paste(t, ((W - t.width) // 2, 110), t)
    return c


def main():
    game, out = sys.argv[1], sys.argv[2]
    tmp = tempfile.mkdtemp()
    frames = []
    sketch = Image.open(os.path.join(ROOT, 'art/lighthouse/sketches/01-keeper-c.jpg')).convert('RGB')
    lbl_s = os.path.join(ROOT, 'art/clips/tiktok/txt/lbl-sketch.png')
    # part 1: the sketch, pushed in slowly
    n1 = int(2.6 * FPS)
    for k in range(n1):
        z = 1 + 0.12 * k / n1
        im = sketch.resize((int(sketch.width * z), int(sketch.height * z)))
        frames.append(label(card(im), lbl_s))
    # part 2: his painted faces on the beat (three a beat), each pops in
    per = 60 / BPM / 3
    n2 = int(len(FACES[:15]) * per * FPS)
    heads = [Image.open(os.path.join(ROOT, f'public/art/lighthouse/{f}.png')).convert('RGBA') for f in FACES]
    for k in range(n2):
        tsec = k / FPS
        i = min(len(heads) - 1, int(tsec / per))
        into = (tsec - i * per) / per
        pop = 1.12 - 0.12 * min(1, into * 3)
        frames.append(card(heads[i], 0.92 * pop, (30, 23, 16)))
    for j, fr in enumerate(frames):
        fr.save(os.path.join(tmp, f'f{j:05d}.png'))
    intro_len = len(frames) / FPS
    # music-box notes: none over the sketch (a soft hiss), one a face
    pcm = np.zeros(int(intro_len * SR) + SR, np.float32)
    rng = np.random.default_rng(1)
    pcm[: int(2.6 * SR)] += rng.standard_normal(int(2.6 * SR)).astype(np.float32) * 300
    for i in range(15):
        t0 = int((2.6 + i * per) * SR)
        f = 440 * 2 ** ((MELODY[i] - 69) / 12)
        t = np.arange(int(0.5 * SR)) / SR
        note = (np.sin(2 * np.pi * f * t) + 0.4 * np.sin(4 * np.pi * f * t)) * np.exp(-t * 7) * 9000
        pcm[t0:t0 + len(note)] += note[: max(0, len(pcm) - t0)]
    raw = os.path.join(tmp, 'a.raw')
    np.clip(pcm[: int(intro_len * SR)], -32768, 32767).astype(np.int16).tofile(raw)
    intro = os.path.join(tmp, 'intro.mp4')
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-framerate', str(FPS), '-i', os.path.join(tmp, 'f%05d.png'),
                    '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', raw, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-r', str(FPS),
                    '-c:a', 'aac', '-ac', '2', '-ar', str(SR), '-shortest', intro], check=True)
    # then the game, an iris opening onto it
    xf = 0.4
    f = (f'[0:v]settb=AVTB,fps={FPS},format=yuv420p,setsar=1[a];[1:v]settb=AVTB,fps={FPS},scale={W}:{H},format=yuv420p,setsar=1[b];'
         f'[a][b]xfade=transition=circleopen:duration={xf}:offset={intro_len - xf:.2f}[v];'
         f'[0:a][1:a]acrossfade=d={xf}[au]')
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', intro, '-i', game, '-filter_complex', f, '-map', '[v]', '-map', '[au]',
                    '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k',
                    '-movflags', '+faststart', out], check=True)
    print(out)


if __name__ == '__main__':
    main()
