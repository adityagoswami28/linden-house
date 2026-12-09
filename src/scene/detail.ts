// How much of each image the story needs, and when. data/detail.json (written by scripts/mip-audit.ts) lists,
// per image file, steps [story time, log2(needed resolution / screen size)]: from that story time on, the
// finest mip level the GPU samples from the image, on any pixel of any audited screen, is that fine. The
// resolution is the image's longer side at that level; the screen size is the drawing buffer's longer side,
// so the need scales with the actual screen. An image listed with no steps is never seen in the story.
import table from '../../data/detail.json';
import { COLOUR_FROM } from '../rig';
import type { Stream } from './assets';

const files = (table as unknown as { files: Record<string, [number, number][]> }).files;
/** a preview must offer twice what the audit measured: one mip level of margin */
const MARGIN = 1;
/** the story time the scroll stops at while no image is in: just before the drawing turns to colour */
export const PLAN_END = COLOUR_FROM - 0.004;

/** story time from which an image, holding one `size` px on its longer side, is no longer detailed enough on
 * a screen whose drawing buffer is `screen` px on its longer side (Infinity: never, within the story) */
export function enoughUntil(s: Stream, screen: number, size = s.size): number {
  if (s.final) return Infinity;
  const steps = files[s.key];
  if (!steps) return PLAN_END; // not in the audit: assume the first colour frame needs it in full
  const have = size ? Math.log2(size / screen) - MARGIN : -Infinity;
  return steps.find(([, need]) => need > have)?.[0] ?? Infinity;
}
