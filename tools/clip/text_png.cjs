// A line of text as a transparent PNG in the game's 1930s lettering (for clip overlays).
//   node tools/clip/text_png.cjs "THE TRAIN SINGS" out.png [size=86] [font=Rye]
const { chromium } = require('playwright');
(async () => {
  const [text, out, size = '86', font = 'Rye'] = process.argv.slice(2);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 400 } });
  await p.setContent(`<html><head><link href="https://fonts.googleapis.com/css2?family=Limelight&family=Rye&display=swap" rel="stylesheet"></head>
  <body style="margin:0;background:transparent"><div style="width:1080px;text-align:center;padding:30px 0;font-family:${font};font-size:${size}px;line-height:1.1;color:#f4efe4;-webkit-text-stroke:${Math.round(size / 16)}px #141414;paint-order:stroke fill;text-shadow:0 ${Math.round(size / 14)}px 0 #141414">${text}</div></body></html>`);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(600);
  await p.screenshot({ path: out, omitBackground: true, clip: { x: 0, y: 0, width: 1080, height: 400 } });
  await b.close();
})();
