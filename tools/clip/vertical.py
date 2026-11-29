"""Any wide game clip (1280x720 mp4 with its sound) as a TikTok vertical: 1080x1920, the game big in
the middle (a centred crop blown up) over a blurred blow-up of itself, the title on top and an
optional hook line for the first 2.5 s, fades in and out.

  python3 -I tools/clip/vertical.py wide.mp4 out.mp4 [--title title.png] [--hook hook.png]
      [--crop 900] [--x 190] [--from 0] [--len 9.4]
Needs ffmpeg."""
import subprocess, sys


def arg(k, d=None):
    return sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d


def main():
    src, out = sys.argv[1], sys.argv[2]
    title, hook = arg('--title'), arg('--hook')
    cw = int(arg('--crop', 900))
    cx = arg('--x', str((1280 - cw) // 2))
    t0 = float(arg('--from', 0))
    dur = float(arg('--len', 9.4))
    inputs = ['-ss', f'{t0}', '-t', f'{dur}', '-i', src]
    if title:
        inputs += ['-i', title]
    if hook:
        inputs += ['-i', hook]
    f = ('[0:v]split=2[a][b];'
         '[a]scale=-2:1920,crop=1080:1920,gblur=sigma=28,eq=brightness=-0.04:contrast=0.85:saturation=0.6[bg];'
         f'[b]crop={cw}:720:{cx}:0,scale=1080:-2[fg];[bg][fg]overlay=0:(H-h)/2[v0]')
    last, k = 'v0', 1
    if title:
        f += f';[{k}:v]scale=700:-2[t];[{last}][t]overlay=(W-w)/2:170[v1]'
        last, k = 'v1', k + 1
    if hook:
        f += f";[{k}:v]format=rgba,fade=t=out:st=2.3:d=0.4:alpha=1[hk];[{last}][hk]overlay=(W-w)/2:H-560:enable='lt(t,2.8)'[v2]"
        last = 'v2'
    f += f';[{last}]fade=t=in:st=0:d=0.25,fade=t=out:st={dur - 0.25:.2f}:d=0.25[v]'
    f += f';[0:a]afade=t=in:st=0:d=0.25,afade=t=out:st={dur - 0.25:.2f}:d=0.25[au]'
    cmd = ['ffmpeg', '-loglevel', 'error', '-y', *inputs, '-filter_complex', f, '-map', '[v]', '-map', '[au]',
           '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', '30',
           '-c:a', 'aac', '-b:a', '160k', '-t', f'{dur}', '-movflags', '+faststart', out]
    subprocess.run(cmd, check=True)
    print(out, f'{dur}s')


if __name__ == '__main__':
    main()
