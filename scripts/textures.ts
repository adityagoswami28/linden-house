// Texture images for the build. The originals in public/assets/ph are Poly Haven's JPEGs, saved at quality ~100
// (every quantisation step 1), and stay the source. dist gets, for each image X.jpg the site uses as a texture:
//   X.jpg       re-encoded at full size, at settings that render the same (PROGRESS.md has the measurements)
//   X.half.jpg  half as wide and high: what phones load (assets.ts). Filtered exactly as the GPU builds mip level 1,
//               so a phone shows what it showed when it halved the full image itself
//   X.min.jpg   longest side 256 px, for an early preview
//   X.live.jpg  the half-size image at web quality: what the live tier loads on every device (src/tier.ts)
// Outputs are cached by content and settings in node_modules/.cache, so a rebuild only encodes what changed.
// The dev server makes the .half, .min and .live files on request and serves the originals as X.jpg.
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { join, relative, resolve } from 'node:path';
import sharp, { type Sharp } from 'sharp';
import type { Logger, Plugin } from 'vite';

/** the folders under public/ whose JPEGs are all textures (surface sets and the models' maps) */
const DIRS = ['assets/ph/tex', 'assets/ph/models'];
const CACHE = 'node_modules/.cache/textures';

// Baseline (not progressive) JPEG: 5 % larger, but Chrome decodes it in half the time. Trellis quantisation and
// mozjpeg's table 3 give the most quality per byte. No chroma subsampling: the data maps' three channels are
// independent values, and colour maps were already the closest to the limit below.
const BASE = { trellisQuantisation: true, overshootDeringing: true, optimiseCoding: true, quantisationTable: 3, chromaSubsampling: '4:4:4' };
// Quality per map kind: about the lowest that keeps every desktop capture at 45 dB PSNR or more against the
// originals. Close-up colour maps (plaster) and normal maps (they steer reflections on the glossy parquet) set
// the limit; packed AO/roughness/metal maps change the picture least.
const QUALITY = { colour: 95, normal: 95, data: 92 };
// Phones show the half file as their top level, close up, where the full file's noise would mostly be averaged
// away into smaller mip levels; at the full file's settings one phone view fell to 44 dB.
const HALF_QUALITY: typeof QUALITY = { colour: 97, normal: 97, data: 95 };
// The live tier's copies: Meng To's web budget (1024² maps at JPEG q80-84). At equal quality these mozjpeg 4:4:4
// files came out no larger than WebP for these maps (lossy WebP is always 4:2:0, which mixes a packed map's
// independent channels), so they stay JPEG and use the same loaders.
const LIVE_QUALITY: typeof QUALITY = { colour: 82, normal: 82, data: 82 };
type Kind = keyof typeof QUALITY;
const kindOf = (file: string): Kind => /_diff_/.test(file) ? 'colour' : /_nor_gl_/.test(file) ? 'normal' : 'data';
/** colour maps are sampled as sRGB, so the GPU (and the half file) filters them in linear light */
const isColour = (file: string) => kindOf(file) === 'colour';
/** a re-encode that saves less than this keeps the original bytes */
const WORTH = 0.9;
const VERSION = `1 ${sharp.versions.sharp} ${JSON.stringify([BASE, QUALITY, HALF_QUALITY, LIVE_QUALITY, WORTH])}`;

const toLinear = Float64Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const toSrgb = (l: number) => Math.round(255 * Math.min(1, Math.max(0, l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055)));

/** half width and height (rounded down, as mip level 1), each texel a bilinear sample at its centre: a 2×2 box for
 * even sizes. Matches Chrome's generated mip level 1 within 1 level per channel, sRGB maps in linear light. */
function halve(src: Buffer, w: number, h: number, c: number, linear: boolean): Buffer {
  const w2 = Math.max(1, w >> 1), h2 = Math.max(1, h >> 1), out = Buffer.alloc(w2 * h2 * c);
  const taps = (n: number, m: number) => Array.from({ length: m }, (_, i) => {
    const x = Math.max(0, (i + 0.5) * n / m - 0.5), x0 = Math.floor(x);
    return [x0, Math.min(n - 1, x0 + 1), x - x0] as const;
  });
  const tx = taps(w, w2), ty = taps(h, h2);
  const at = linear ? (i: number) => toLinear[src[i]] : (i: number) => src[i];
  for (let y = 0; y < h2; y++) {
    const [y0, y1, fy] = ty[y];
    for (let x = 0; x < w2; x++) {
      const [x0, x1, fx] = tx[x];
      for (let k = 0; k < c; k++) {
        const v = (at((y0 * w + x0) * c + k) * (1 - fx) + at((y0 * w + x1) * c + k) * fx) * (1 - fy)
          + (at((y1 * w + x0) * c + k) * (1 - fx) + at((y1 * w + x1) * c + k) * fx) * fy;
        out[(y * w2 + x) * c + k] = linear ? toSrgb(v) : Math.round(v);
      }
    }
  }
  return out;
}

type Variants = { src: number; full: Buffer; half: Buffer; min: Buffer; live: Buffer };

async function encode(file: string, src: Buffer): Promise<Variants> {
  // one-channel originals (some roughness maps) stay one channel (sharp would decode them to three)
  const gray = (await sharp(src).metadata()).channels === 1;
  const { data, info } = await (gray ? sharp(src).toColourspace('b-w') : sharp(src)).raw().toBuffer({ resolveWithObject: true });
  const jpeg = (img: Sharp, quality = QUALITY) => (info.channels === 1 ? img.toColourspace('b-w') : img).jpeg({ ...BASE, quality: quality[kindOf(file)] }).toBuffer();
  const raw = (buf: Buffer, width: number, height: number) => sharp(buf, { raw: { width, height, channels: info.channels } });
  const reencoded = await jpeg(raw(data, info.width, info.height));
  const halved = () => raw(halve(data, info.width, info.height, info.channels, isColour(file)), Math.max(1, info.width >> 1), Math.max(1, info.height >> 1));
  return {
    src: src.length,
    full: reencoded.length < WORTH * src.length ? reencoded : src,
    half: await jpeg(halved(), HALF_QUALITY),
    min: await jpeg(raw(data, info.width, info.height).resize(256, 256, { fit: 'inside', withoutEnlargement: true })),
    live: await jpeg(halved(), LIVE_QUALITY),
  };
}

/** the four variants of one public file, from the cache or freshly encoded */
async function variants(root: string, file: string): Promise<Variants> {
  const src = await readFile(file);
  const dir = join(root, CACHE, createHash('sha1').update(VERSION).update(src).digest('hex'));
  const names = ['full', 'half', 'min', 'live'] as const;
  const cached = await Promise.all(names.map((n) => readFile(join(dir, `${n}.jpg`)).catch(() => null)));
  if (cached.every(Boolean)) return { src: src.length, full: cached[0]!, half: cached[1]!, min: cached[2]!, live: cached[3]! };
  const v = await encode(file, src);
  await mkdir(dir, { recursive: true });
  await Promise.all(names.map((n) => writeFile(join(dir, `${n}.jpg`), v[n])));
  return v;
}

async function jpegsUnder(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true, recursive: true }).catch(() => []);
  return entries.filter((e) => e.isFile() && e.name.endsWith('.jpg')).map((e) => join(e.parentPath, e.name)).sort();
}

export function textures(): Plugin {
  let root = '', publicDir = '', outDir = '', logger: Logger;
  return {
    name: 'textures',
    configResolved(c) { root = c.root; publicDir = c.publicDir; outDir = resolve(c.root, c.build.outDir); logger = c.logger; },
    // after Vite has copied public/ into outDir: replace each texture there and add its smaller copies
    writeBundle: {
      sequential: true, order: 'post',
      async handler() {
        const files = (await Promise.all(DIRS.map((d) => jpegsUnder(join(publicDir, d))))).flat();
        const sum = { src: 0, full: 0, half: 0, min: 0, live: 0 };
        const work = files.slice();
        await Promise.all(Array.from({ length: Math.max(1, availableParallelism() >> 1) }, async () => {
          for (let f; (f = work.shift());) {
            const v = await variants(root, f), out = join(outDir, relative(publicDir, f));
            await writeFile(out, v.full);
            await writeFile(out.replace(/\.jpg$/, '.half.jpg'), v.half);
            await writeFile(out.replace(/\.jpg$/, '.min.jpg'), v.min);
            await writeFile(out.replace(/\.jpg$/, '.live.jpg'), v.live);
            sum.src += v.src; sum.full += v.full.length; sum.half += v.half.length; sum.min += v.min.length; sum.live += v.live.length;
          }
        }));
        const mb = (n: number) => `${(n / 1e6).toFixed(1)} MB`;
        logger.info(`${files.length} textures: ${mb(sum.src)} → ${mb(sum.full)} full, ${mb(sum.half)} half, ${mb(sum.min)} min, ${mb(sum.live)} live`);
      },
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const m = /^(.*)\.(half|min|live)\.jpg$/.exec(decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname));
        const file = m && join(publicDir, `${m[1]}.jpg`);
        if (!m || !file || !DIRS.some((d) => file.startsWith(join(publicDir, d) + '/'))) return next();
        try {
          const v = await variants(root, file);
          res.setHeader('content-type', 'image/jpeg');
          res.end(v[m[2] as 'half' | 'min' | 'live']);
        } catch { next(); }
      });
    },
  };
}
