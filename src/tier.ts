// Two quality tiers (LIVE-VIDEO-PLAN.md has the measurements).
// - Live, the default: what a visitor opens. Every texture at half width and height (at most 1024 px) and web
//   quality (X.live.jpg, made by the build: scripts/textures.ts), the visible sky from the 2k lighting file instead
//   of a 4k one, a 2048² sun shadow map (its filter radius halved, so shadow edges blur as far on the ground as
//   before) and the pixel ratio capped at 1.5. About a fifth of the download and a
//   quarter of the texture memory; softer close up.
// - Video, ?videoMode=1: for recording clips (scripts/capture.ts, scripts/render-fallback.ts). Exactly the build
//   before the tiers: full-size textures (half size on a phone), the 4k skies, a 4096² shadow map, pixel ratio
//   capped at 1.75 (1.5 on small screens).
const params = typeof location === 'undefined' ? new URLSearchParams() : new URLSearchParams(location.search);
export const videoMode = params.get('videoMode') === '1';

export const TIER = videoMode
  ? { textures: 'full', sky4k: true, shadowMap: 4096, shadowRadius: 2.5, pixelRatio: (small: boolean) => (small ? 1.5 : 1.75) }
  : { textures: 'live', sky4k: false, shadowMap: 2048, shadowRadius: 1.25, pixelRatio: (_small: boolean) => 1.5 };
