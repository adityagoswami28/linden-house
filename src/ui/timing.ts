// ?timing=1: a small load-time readout for timing a visit by hand on a phone. Seconds from the tap on the link
// (the navigation's start) until the plan is on screen, until the scroll can first go into colour, and until every
// image is in (the whole story and walking), with the megabytes downloaded so far. The same milestones as
// scripts/load-time.ts. A third line splits the wait for the plan: the page itself in, the last byte of the models'
// geometry in (the network), their geometry parsed, and every shader compiled with the first frame drawn. Use a private tab for a cold visit. Nothing here
// runs unless the flag is set.
type State = { gate: number; loaded: boolean };

export function timingReadout(state: () => State) {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;z-index:20;bottom:calc(env(safe-area-inset-bottom) + 6px);left:50%;transform:translateX(-50%);'
    + 'padding:3px 7px;border-radius:5px;background:rgba(0,0,0,.6);color:#fff;font:11px/1.35 ui-monospace,Menlo,monospace;'
    + 'white-space:pre;pointer-events:none;font-variant-numeric:tabular-nums';
  document.body.append(el);
  const at: { plan?: number; colour?: number; all?: number } = {};
  let gate0 = -1;
  const s = (ms?: number) => (ms === undefined ? '  …  ' : `${(ms / 1000).toFixed(1)} s`);
  const tick = () => {
    const now = performance.now(), st = state();
    if (at.plan === undefined && document.querySelector('#loader.done')) { at.plan = now; gate0 = st.gate; }
    if (at.plan !== undefined && at.colour === undefined && st.gate > gate0 + 1e-6) at.colour = now;
    if (st.loaded && st.gate >= 1) { at.all ??= now; at.colour ??= now; }
    // bytes of every response body so far, as sent (gzipped where the server gzips). transferSize would be the
    // wire size, but Chrome reports 0 for it on the streamed image fetches; on a cold visit the two agree.
    const res = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    const bytes = res.reduce((a, r) => a + r.encodedBodySize, 0);
    const tier = new URLSearchParams(location.search).get('videoMode') === '1' ? 'video' : 'live';
    const mark = (name: string) => performance.getEntriesByName(name)[0]?.startTime;
    const page = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.responseEnd;
    const models = res.filter((r) => /\/models\/.*\.(gltf|bin)$/.test(r.name)), modelsIn = models.length ? Math.max(...models.map((r) => r.responseEnd)) : undefined;
    el.textContent = `${tier} tier  ${(bytes / 1e6).toFixed(1)} MB  ${s(at.all ?? now)}\nplan ${s(at.plan)}  colour ${s(at.colour)}  all ${s(at.all)}`
      + `\npage ${s(page)}  models ${s(modelsIn)}  parsed ${s(mark('geometry'))}  compiled ${s(mark('compiled'))}`;
    (window as unknown as { __timing: object }).__timing = { ...at, page, modelsIn, geometry: mark('geometry'), compiled: mark('compiled'), bytes };
    if (at.all === undefined) setTimeout(tick, 100);
  };
  performance.setResourceTimingBufferSize(1000);
  tick();
}
