// For a device that cannot draw the house (no WebGL2, or the GPU context lost again after the one reload in
// main.ts): a still of the colour story and a short film of the scroll, instead of a dead screen. Both exist
// only in this view, and the film loads only when played (preload="none"). The media is in public/fallback/,
// rendered from the site itself by scripts/render-fallback.ts.
let shown = false;
export const fallbackShown = () => shown;

/** `retry`, when given, is offered as a button (a lost GPU context may come back once memory is freed) */
export function showFallback(retry?: () => void) {
  if (shown) return;
  shown = true;
  if (document.pointerLockElement) document.exitPointerLock();
  const wide = innerWidth > innerHeight;
  const media = `${import.meta.env.BASE_URL}fallback/story-${wide ? 'wide' : 'tall'}`;
  const el = document.createElement('section');
  el.id = 'fallback';
  el.dataset.lenisPrevent = ''; // the page's smooth scroll must not swallow this view's own scrolling
  el.innerHTML = `
    <header>
      <p class="kicker">Drawing A-101</p>
      <h1>Linden House</h1>
      <p class="lede">This device can’t draw the 3D model, so here is the walk-through as a short film.</p>
    </header>
    <video src="${media}.mp4" poster="${media}.jpg" preload="none" controls playsinline muted loop></video>
    ${retry ? '<button type="button">Try the live model again</button>' : ''}`;
  if (retry) el.querySelector('button')!.addEventListener('click', retry);
  document.body.append(el);
  document.body.classList.add('fallback');
}
