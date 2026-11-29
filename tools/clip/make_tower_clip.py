"""Make a gameplay video of the lighthouse from a recording of tools/playtest/tower.cjs --record:
the frames, and the placeholder shanty the game plays (rebuilt here note for note on the same beat)
until the real song comes.  python3 -I tools/clip/make_tower_clip.py <dir> out.mp4"""
import json, os, subprocess, sys, tempfile
import numpy as np

SR = 44100


def midi(m):
    return 440 * 2 ** ((m - 69) / 12)


def tone(f, dur, kind, vel):
    n = int(dur * SR)
    t = np.arange(n) / SR
    if kind == 'tuba':
        w = np.sign(np.sin(2 * np.pi * f * t)) * 0.3 + np.sin(2 * np.pi * f * t) * 0.7
        env = np.minimum(1, t / 0.02) * np.exp(-t * 4)
    elif kind == 'organ':
        w = sum(np.sin(2 * np.pi * f * h * t) / h for h in (1, 2, 3)) * 0.6
        env = np.minimum(1, t / 0.01) * np.minimum(1, (dur - t) / 0.03)
    else:  # ding
        w = np.sin(2 * np.pi * f * t) + 0.3 * np.sin(2 * np.pi * f * 2.7 * t)
        env = np.exp(-t * 6)
    return (w * env * vel).astype(np.float32)


def shanty(start_beat, seconds, bpm):
    spb = 60 / bpm
    out = np.zeros(int(seconds * SR) + SR, np.float32)
    prog = [50, 50, 57, 57, 50, 50, 55, 57]
    b0 = int(np.floor(start_beat))
    for b in range(b0, int(start_beat + seconds / spb) + 2):
        t = (b - start_beat) * spb
        root = prog[(b // 2) % len(prog)]
        third = 3 if root in (50, 55) else 4
        notes = [(t, midi(root - 12), spb * 0.45, 'tuba', 0.5 if b % 2 else 0.65)]
        for k, v in ((1, 0.09), (2, 0.07)):
            for iv in (0, third, 7):
                notes.append((t + k * spb / 3, midi(root + 12 + iv), spb * 0.25, 'organ', v))
        if b % 8 == 0:
            notes.append((t, midi(86), 0.8, 'ding', 0.25))
        for at, f, dur, kind, vel in notes:
            i = int(at * SR)
            if i < 0:
                continue
            s = tone(f, dur, kind, vel)
            out[i:i + len(s)] += s[: max(0, len(out) - i)]
    return out[: int(seconds * SR)]


def main():
    d, mp4 = sys.argv[1], sys.argv[2]
    T = json.load(open(os.path.join(d, 'timing.json')))
    seconds = T['frames'] / T['fps']
    a = shanty(T['startBeat'], seconds, T['bpm'])
    a = a / max(1e-6, np.abs(a).max()) * 0.8
    tmp = tempfile.mkdtemp()
    wav = os.path.join(tmp, 'a.f32')
    np.stack([a, a], axis=1).astype(np.float32).tofile(wav)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', str(T['fps']), '-i', os.path.join(d, 'f%05d.jpg'),
                    '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', wav,
                    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '23', '-preset', 'medium', '-r', '30',
                    '-c:a', 'aac', '-b:a', '160k', '-shortest', mp4], check=True)
    print(f'{mp4}: {seconds:.0f} s')


if __name__ == '__main__':
    main()
