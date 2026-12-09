// npx tsx scripts/encode-skies.ts: re-packs the sky HDRIs (assets-src/hdri/*.hdr, from fetch-assets.mjs) into
// lossless WebP for the site, a third of the gzipped .hdr. Each RGBE texel splits into two images, the RGB
// mantissas and the shared exponent as grey; the site rebuilds three's HDRLoader output from them bit for bit
// on the GPU (mood.ts). 2k files are for lighting and keep the whole sphere; 4k files are only ever the
// visible sky, whose shader samples just the upper hemisphere, so they keep the top half. Needs cwebp
// (libwebp, e.g. `brew install webp`); the outputs are committed, so the site build does not.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PNG } from 'pngjs';

const SRC = 'assets-src/hdri', OUT = 'public/assets/ph/hdri';

/** a Radiance .hdr (new-style run-length scanlines, which every Poly Haven file uses) as RGBE bytes */
function readHDR(buf: Buffer) {
  let p = 0, w = 0, h = 0;
  for (;;) {
    const end = buf.indexOf(10, p), line = buf.toString('latin1', p, end);
    p = end + 1;
    const m = line.match(/^-Y (\d+) \+X (\d+)$/);
    if (m) { h = Number(m[1]); w = Number(m[2]); break; }
  }
  const rgbe = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    if (buf[p] !== 2 || buf[p + 1] !== 2 || ((buf[p + 2] << 8) | buf[p + 3]) !== w) throw new Error(`row ${y}: not run-length encoded`);
    p += 4;
    for (let c = 0; c < 4; c++) for (let x = 0; x < w;) {
      let n = buf[p++];
      const run = n > 128;
      if (run) n -= 128;
      for (let i = 0; i < n; i++, x++) rgbe[(y * w + x) * 4 + c] = run ? buf[p] : buf[p++];
      if (run) p++;
    }
  }
  return { w, h, rgbe };
}

const tmp = mkdtempSync(join(tmpdir(), 'skies-'));
for (const file of readdirSync(SRC).filter((f) => f.endsWith('.hdr'))) {
  const { w, h: fullH, rgbe } = readHDR(readFileSync(join(SRC, file)));
  const h = file.endsWith('_4k.hdr') ? fullH / 2 : fullH;
  const planes = { rgb: new PNG({ width: w, height: h }), e: new PNG({ width: w, height: h }) };
  for (let i = 0; i < w * h; i++) {
    const s = i * 4;
    planes.rgb.data.set([rgbe[s], rgbe[s + 1], rgbe[s + 2], 255], s);
    planes.e.data.set([rgbe[s + 3], rgbe[s + 3], rgbe[s + 3], 255], s);
  }
  for (const [kind, png] of Object.entries(planes)) {
    const name = `${file.replace(/\.hdr$/, '')}.${kind}`;
    writeFileSync(join(tmp, `${name}.png`), PNG.sync.write(png, { colorType: kind === 'e' ? 0 : 2 }));
    execFileSync('cwebp', ['-quiet', '-lossless', '-z', '9', join(tmp, `${name}.png`), '-o', join(OUT, `${name}.webp`)]);
    console.log(`${OUT}/${name}.webp`);
  }
}
rmSync(tmp, { recursive: true });
