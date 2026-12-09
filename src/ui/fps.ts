// ?fps=1: a small frame-rate readout for checking smoothness on a phone: frames in the last second, the median
// and 95th-percentile frame time over the last 5 s, and the render pixel ratio and canvas size. A frame's time
// is the gap between two animation frames, so a slow render shows up as a long gap. Nothing here runs unless
// the flag is set.
const WINDOW_MS = 5000;

export function fpsMeter(renderer: { getPixelRatio(): number; domElement: HTMLCanvasElement }) {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;z-index:20;top:calc(env(safe-area-inset-top) + 6px);left:50%;transform:translateX(-50%);'
    + 'padding:3px 7px;border-radius:5px;background:rgba(0,0,0,.5);color:#fff;font:10px/1.35 ui-monospace,Menlo,monospace;'
    + 'white-space:pre;pointer-events:none;font-variant-numeric:tabular-nums';
  document.body.append(el);
  const at: number[] = [], gap: number[] = [];
  let shown = 0;
  const tick = (t: number) => {
    if (at.length) gap.push(t - at[at.length - 1]);
    at.push(t);
    while (t - at[0] > WINDOW_MS) { at.shift(); gap.shift(); }
    if (t - shown > 500 && gap.length) {
      shown = t;
      const sorted = [...gap].sort((a, b) => a - b), q = (f: number) => sorted[Math.min(sorted.length - 1, Math.floor(f * sorted.length))];
      const lastSecond = at.filter((s) => t - s <= 1000).length - 1;
      const c = renderer.domElement;
      el.textContent = `${lastSecond} fps  med ${q(0.5).toFixed(1)}  p95 ${q(0.95).toFixed(1)} ms\n`
        + `ratio ${renderer.getPixelRatio().toFixed(2)}  ${c.width}×${c.height}`;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
