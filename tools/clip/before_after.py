"""A before/after clip for TikTok: the drawing first (a sketch or a parts sheet, a slow push-in on
paper), then an iris opens onto the same character alive in the game (a vertical clip made by
make_chase_clip.py or make_clip.py), the music landing on the reveal.

  python3 -I tools/clip/before_after.py --still art/smokestack/parts.jpg --clip game.mp4 out.mp4
      [--mid sheet2.jpg] [--label-before before.png] [--label-after after.png] [--still-secs 3]
  --mid: a second drawing between the two (e.g. the expression sheet), --label-*: small PNG labels
  (tools/clip/text_png.cjs). The whole clip stays under 10 s. Needs ffmpeg."""
import os, subprocess, sys

W, H, FPS = 1080, 1920, 30


def arg(k, d=None):
    return sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d


def main():
    still, clip, out = arg('--still'), arg('--clip'), sys.argv[-1]
    mid = arg('--mid')
    lb, la = arg('--label-before'), arg('--label-after')
    ss = float(arg('--still-secs', 3))
    ms = 1.6 if mid else 0
    total = 9.6
    xf = 0.45
    game_len = total - ss - ms + xf * (2 if mid else 1)
    inputs = ['-loop', '1', '-t', f'{ss + xf}', '-i', still]
    if mid:
        inputs += ['-loop', '1', '-t', f'{ms + xf}', '-i', mid]
    inputs += ['-t', f'{game_len:.2f}', '-i', clip]
    gi = 2 if mid else 1
    k = gi + 1
    if lb:
        inputs += ['-i', lb]
        lbi = k
        k += 1
    if la:
        inputs += ['-i', la]
        lai = k
        k += 1

    def paper(i, secs, tag):
        # the drawing on a dark card, pushed in slowly (Ken Burns), with a little film flicker
        n = int((secs + xf) * FPS)
        return (f'[{i}:v]scale=1000:-2,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=0x16110c,'
                f"zoompan=z='1+0.12*on/{n}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={n}:s=1080x1920:fps={FPS},"
                f"eq=brightness='0.02*sin(t*40)',format=yuv420p,setsar=1[{tag}]")

    f = [paper(0, ss, 'p0')]
    if mid:
        f.append(paper(1, ms, 'p1'))
    f.append(f'[{gi}:v]fps={FPS},scale=1080:1920,format=yuv420p,setsar=1[g]')
    if lb:
        f.append(f'[p0][{lbi}:v]overlay=(W-w)/2:120[p0l]')
        p0 = 'p0l'
    else:
        p0 = 'p0'
    if mid:
        f.append(f'[{p0}][p1]xfade=transition=fadewhite:duration={xf}:offset={ss - xf / 2:.2f}[s1]')
        first, off = 's1', ss + ms - xf
    else:
        first, off = p0, ss - xf / 2
    f.append(f'[{first}][g]xfade=transition=circleopen:duration={xf}:offset={off:.2f}[v0]')
    last = 'v0'
    if la:
        f.append(f"[{last}][{lai}:v]overlay=(W-w)/2:H-560:enable='gte(t,{off + xf:.2f})'[v1]")
        last = 'v1'
    f.append(f'[{last}]fade=t=out:st={total - 0.3:.2f}:d=0.3[v]')
    # sound: a soft projector hiss over the drawing, then the game's own sound from the reveal
    f.append(f"anoisesrc=d={off + xf:.2f}:c=pink:a=0.025,lowpass=f=3000[hiss]")
    f.append(f'[{gi}:a]adelay={int((off + xf * 0.3) * 1000)}|{int((off + xf * 0.3) * 1000)}[ga]')
    f.append(f'[hiss][ga]amix=inputs=2:duration=longest:normalize=0,afade=t=out:st={total - 0.3:.2f}:d=0.3,atrim=0:{total}[a]')
    cmd = ['ffmpeg', '-loglevel', 'error', '-y', *inputs, '-filter_complex', ';'.join(f), '-map', '[v]', '-map', '[a]',
           '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', str(FPS),
           '-c:a', 'aac', '-b:a', '160k', '-t', f'{total}', '-movflags', '+faststart', out]
    subprocess.run(cmd, check=True)
    print(out, f'{total}s')


if __name__ == '__main__':
    main()
