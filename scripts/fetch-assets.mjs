// Downloads the CC0 Poly Haven assets this site uses into public/assets/ph/ and the sky HDRIs into assets-src/hdri/
// (all committed to the repo, so the site never depends on Poly Haven at run time). Re-running skips files that
// already exist.
// Licence: every Poly Haven asset is CC0 (https://polyhaven.com/license). See ASSETS.md for the list.
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const UA = { 'User-Agent': 'floorplan-walkthrough-asset-fetch' };
const OUT = 'public/assets/ph';

/** id -> resolution; maps are diffuse, OpenGL normal and packed AO/rough/metal */
export const TEXTURES = {
  herringbone_parquet: '2k',
  painted_plaster_wall: '2k',
  long_white_tiles: '2k',
  terrazzo_tiles: '2k',
  marble_01: '2k',
  velour_velvet: '1k',
  rough_linen: '2k',
  waffle_pique_cotton: '1k',
  knitted_fleece: '1k',
  poly_wool_herringbone: '2k',
  oak_veneer_01: '2k',
  walnut_veneer: '1k',
  leafy_grass: '2k',
  patio_tiles: '2k',
  bark_willow: '1k',
};
/** sky HDRIs: a 2k file for lighting and a 4k file for the visible sky. Saved outside public/ as sources for
 * scripts/encode-skies.ts, which writes the lossless WebP pairs the site loads. */
export const HDRIS = {
  table_mountain_2_puresky: ['2k', '4k'],
  kloofendal_48d_partly_cloudy_puresky: ['2k', '4k'],
  qwantani_night_puresky: ['2k'],
};
/** glTF models: furniture fitted to plan.json sizes, and accessories */
export const MODELS = {
  modern_arm_chair_01: '2k',
  dining_chair_02: '2k',
  modern_coffee_table_01: '2k',
  potted_plant_01: '2k',
  side_table_01: '2k',
  throw_pillows_01: '2k',
  modern_ceiling_lamp_01: '1k',
  hanging_picture_frame_02: '1k',
  standing_picture_frame_01: '1k',
  ceramic_vase_01: '1k',
  ceramic_vase_03: '1k',
  potted_plant_04: '1k',
};

const MAPS = { Diffuse: 'diff', nor_gl: 'nor_gl', arm: 'arm' };

async function json(url) {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
}
async function save(url, path) {
  if (existsSync(path)) return 'cached';
  mkdirSync(dirname(path), { recursive: true });
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  writeFileSync(path, Buffer.from(await r.arrayBuffer()));
  return 'saved';
}

const done = [];
for (const [id, res] of Object.entries(TEXTURES)) {
  const files = await json(`https://api.polyhaven.com/files/${id}`);
  for (const [key, short] of Object.entries(MAPS)) {
    const f = files[key]?.[res]?.jpg;
    if (!f) throw new Error(`${id}: no ${key} ${res} jpg`);
    done.push([await save(f.url, `${OUT}/tex/${id}/${id}_${short}_${res}.jpg`), id, short]);
  }
}
for (const [id, list] of Object.entries(HDRIS)) {
  const files = await json(`https://api.polyhaven.com/files/${id}`);
  for (const res of list) {
    const f = files.hdri[res].hdr;
    done.push([await save(f.url, `assets-src/hdri/${id}_${res}.hdr`), id, res]);
  }
}
for (const [id, res] of Object.entries(MODELS)) {
  const files = await json(`https://api.polyhaven.com/files/${id}`);
  const g = files.gltf[res].gltf;
  const base = `${OUT}/models/${id}`;
  done.push([await save(g.url, `${base}/${id}_${res}.gltf`), id, 'gltf']);
  for (const [rel, inc] of Object.entries(g.include ?? {})) done.push([await save(inc.url, `${base}/${rel}`), id, rel]);
}
const saved = done.filter((d) => d[0] === 'saved').length;
console.log(`${done.length} files (${saved} downloaded, ${done.length - saved} already present)`);
