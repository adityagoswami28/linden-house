// npx tsx scripts/render-fallback.ts: renders the media for the no-WebGL fallback (src/ui/fallback.ts) from the
// built site: for a tall (phone) and a wide screen, a film of the scroll story and a poster still, written to
// public/fallback/. Frames are drawn at 1.75x and scaled down, on a clock the script steps (the living layer
// moves at real speed), with the HUD off. Needs ffmpeg on the PATH. `--encode` re-encodes the kept frames.
import { execSync, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { frames, launch, serve } from './lib';

const FPS = 30, HOLD_START = 1, MOVE = 21, HOLD_END = 2; // seconds
const SHAPES = [
  // poster: where each shape's story shows the house cut open, fully in colour
  { name: 'tall', width: 720, height: 1560, poster: 0.38 },
  { name: 'wide', width: 1280, height: 720, poster: 0.46 },
];
const TMP = 'artifacts/tmp/fallback-frames', OUT = 'public/fallback';
const encodeOnly = process.argv.includes('--encode');

/** scroll position at film time t: a still start, an eased move through the whole story, a still end */
const progressAt = (t: number) => { const u = Math.min(1, Math.max(0, (t - HOLD_START) / MOVE)); return 0.5 - 0.5 * Math.cos(Math.PI * u); };
const count = Math.round((HOLD_START + MOVE + HOLD_END) * FPS);
// the page's clock, held still between frames and stepped by the script
const CLOCK = `(() => { const real = performance.now.bind(performance); let held = null; performance.now = () => held ?? real(); window.__hold = (ms) => { held = ms; }; })()`;

mkdirSync(OUT, { recursive: true });
if (!encodeOnly) {
  execSync('npx vite build --logLevel warn', { stdio: 'inherit' });
  const server = await serve();
  const browser = await launch();
  for (const s of SHAPES) {
    rmSync(`${TMP}/${s.name}`, { recursive: true, force: true });
    mkdirSync(`${TMP}/${s.name}`, { recursive: true });
    const ctx = await browser.newContext({ viewport: { width: s.width, height: s.height }, deviceScaleFactor: 1.75 });
    await ctx.addInitScript(CLOCK);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.error(s.name, String(e)));
    await page.goto(`${server.url}?hud=0&videoMode=1`, { waitUntil: 'load' });
    await page.waitForFunction(() => (window as any).__app?.ready, null, { timeout: 180000 });
    await page.evaluate(() => (window as any).__app.ready);
    const pose = async (ms: number, p: number) => {
      await page.evaluate(([ms, p]) => { (window as any).__hold(ms); (window as any).__app.setProgress(p); }, [ms, p]);
      await frames(page, 2);
    };
    await pose(12000, s.poster);
    writeFileSync(`${TMP}/${s.name}/poster.png`, await page.screenshot());
    for (let i = 0; i < count; i++) {
      await pose(12000 + (1000 * i) / FPS, progressAt(i / FPS));
      writeFileSync(`${TMP}/${s.name}/${String(i).padStart(4, '0')}.jpg`, await page.screenshot({ type: 'jpeg', quality: 95 }));
      if (i % 100 === 0) console.log(`${s.name}: frame ${i} / ${count}`);
    }
    await ctx.close();
  }
  await browser.close();
  await server.close();
}
const ff = (args: string[]) => { const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' }); if (r.status !== 0) throw new Error('ffmpeg failed'); };
for (const s of SHAPES) {
  const scale = `scale=${s.width}:${s.height}:flags=lanczos`;
  ff(['-i', `${TMP}/${s.name}/poster.png`, '-vf', scale, '-q:v', '3', `${OUT}/story-${s.name}.jpg`]);
  // H.264 High, 8-bit 4:2:0, BT.709 limited range (what every phone plays); film tuning keeps grass and tile detail
  ff(['-framerate', String(FPS), '-i', `${TMP}/${s.name}/%04d.jpg`, '-vf', `${scale}:out_color_matrix=bt709:out_range=tv,format=yuv420p`,
    '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '28', '-tune', 'film', '-x264-params', 'aq-mode=3', '-profile:v', 'high', '-level', '4.1',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', '-an', `${OUT}/story-${s.name}.mp4`]);
  console.log(`${OUT}/story-${s.name}.mp4 and .jpg written`);
}
