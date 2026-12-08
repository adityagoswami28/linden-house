// The editorial layer: chapter cards that rise in word by word as the story reaches them, a room card while
// walking, and the opening title reveal. Every figure is read from the derived plan, never typed in.
// Motion is GSAP; it only touches DOM, never the camera (the camera is a pure function of scroll).
import gsap from 'gsap';
import type { Derived } from '../plan/derive';
import { pointInPolygon } from '../plan/geom';

const m2 = (a: number) => `${a.toFixed(a < 10 ? 2 : 1)} m²`;
const m = (v: number) => `${v.toFixed(2)} m`;

interface Chapter { at: number; out: number; num: string; title: string; body: string }

function chapters(d: Derived): Chapter[] {
  const net = d.rooms.reduce((s, r) => s + r.netArea, 0);
  const living = d.roomById.get('living')!, bed = d.roomById.get('master')!;
  const beds = d.rooms.filter((r) => /bed|master/.test(r.spec.id)).length;
  const windows = d.openings.filter((o) => o.spec.type === 'window').length;
  const doors = d.openings.filter((o) => o.spec.type === 'door').length;
  return [
    { at: 0.05, out: 0.235, num: '01', title: 'One plan file', body: `${d.walls.length} walls, ${doors} doors and ${windows} windows, drawn by the pen in the order an architect would ink them. ${m2(net)} inside.` },
    { at: 0.25, out: 0.445, num: '02', title: 'Standing up', body: `The walls rise to ${m(d.wallHeight)}. The plan is a section cut at ${m(d.cutHeight)}, so the cut faces stay black.` },
    { at: 0.455, out: 0.635, num: '03', title: 'Late afternoon', body: `Oak herringbone, limewashed plaster, terrazzo. The sun comes in low from the west, through the garden glazing.` },
    { at: 0.66, out: 0.8, num: '04', title: 'Arriving', body: `Up the garden path to the front door, at eye height: ${m(d.plan.meta.eyeHeight)}.` },
    { at: 0.84, out: 1.01, num: '05', title: 'Living, dining, kitchen', body: `${m2(living.netArea)} with glazing to the garden. ${beds} bedrooms and two bathrooms; the main bedroom is ${m2(bed.netArea)} with its own en-suite.` },
  ];
}

/** wrap each word in a mask so it can rise into view */
function splitWords(el: HTMLElement) {
  const words = (el.textContent ?? '').split(/\s+/).filter(Boolean);
  el.textContent = '';
  for (const w of words) {
    const mask = document.createElement('span'); mask.className = 'wm';
    const inner = document.createElement('span'); inner.className = 'wi'; inner.textContent = w;
    mask.append(inner);
    el.append(mask, ' ');
  }
  return el.querySelectorAll<HTMLElement>('.wi');
}

export function makeStory(d: Derived, opts: { reduced: boolean }) {
  const root = document.getElementById('chapters')!;
  const cards = chapters(d).map((c) => {
    const el = document.createElement('article');
    el.className = 'ch';
    el.innerHTML = `<p class="num"><span>${c.num}</span><i></i></p><h2></h2><p class="body"></p>`;
    el.querySelector('h2')!.textContent = c.title;
    el.querySelector('.body')!.textContent = c.body;
    root.append(el);
    const titleWords = splitWords(el.querySelector('h2')!);
    const bodyWords = splitWords(el.querySelector('.body')!);
    const tl = gsap.timeline({ paused: true, defaults: { ease: 'expo.out' } })
      .set(el, { autoAlpha: 1 })
      .fromTo(el.querySelector('.num i'), { scaleX: 0 }, { scaleX: 1, duration: 1.1, ease: 'expo.inOut' }, 0)
      .fromTo(el.querySelector('.num span'), { yPercent: 110 }, { yPercent: 0, duration: 0.9 }, 0.1)
      .fromTo(titleWords, { yPercent: 115, rotate: 4 }, { yPercent: 0, rotate: 0, duration: 1.2, stagger: 0.06 }, 0.15)
      .fromTo(bodyWords, { yPercent: 110, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 1.0, stagger: 0.012 }, 0.35);
    gsap.set(el, { autoAlpha: 0 });
    return { c, el, tl, on: false };
  });

  /** call every frame in scroll mode with story time s */
  function update(s: number, instant = false) {
    for (const k of cards) {
      const want = s >= k.c.at && s < k.c.out;
      if (want === k.on) continue;
      k.on = want;
      if (want) {
        k.tl.timeScale(1);
        if (instant || opts.reduced) k.tl.progress(1); else k.tl.restart();
      } else if (instant || opts.reduced) { k.tl.progress(0).pause(); gsap.set(k.el, { autoAlpha: 0 }); }
      else { k.tl.timeScale(2.4).reverse(); }
    }
  }
  function hideAll() { for (const k of cards) { k.on = false; k.tl.progress(0).pause(); gsap.set(k.el, { autoAlpha: 0 }); } }

  // ---- room card while walking
  const roomEl = document.getElementById('room')!;
  let current = '';
  let roomTl: gsap.core.Timeline | null = null;
  function walkAt(x: number, y: number) {
    const r = d.rooms.find((q) => pointInPolygon([x, y], q.net));
    const id = r?.spec.id ?? '';
    if (!r || id === current) return;
    current = id;
    const [cw, ch] = r.clear;
    roomEl.innerHTML = `<p class="k">Room</p><h3></h3><p class="f">${m2(r.netArea)}<span>·</span>${cw.toFixed(2)} × ${ch.toFixed(2)} m</p>`;
    roomEl.querySelector('h3')!.textContent = r.spec.name;
    const words = splitWords(roomEl.querySelector('h3')!);
    roomTl?.kill();
    roomTl = gsap.timeline({ defaults: { ease: 'expo.out' } })
      .set(roomEl, { autoAlpha: 1 })
      .fromTo(roomEl, { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: 0.9, ease: 'expo.inOut' })
      .fromTo(words, { yPercent: 110 }, { yPercent: 0, duration: 1, stagger: 0.05 }, 0.25)
      .fromTo(roomEl.querySelectorAll('.k, .f'), { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.8, stagger: 0.08 }, 0.35)
      .to(roomEl, { autoAlpha: 0, duration: 0.8, ease: 'power2.in' }, '+=3.2');
  }
  function leaveWalk() { current = ''; roomTl?.kill(); gsap.set(roomEl, { autoAlpha: 0 }); }

  // ---- the opening: loader out, title in
  function intro(instant: boolean) {
    const loader = document.getElementById('loader')!;
    const kicker = document.querySelector<HTMLElement>('#intro .kicker')!;
    const h1 = document.querySelector<HTMLElement>('#intro h1')!;
    const lede = document.querySelector<HTMLElement>('#intro .lede')!;
    if (instant || opts.reduced) { loader.classList.add('done'); return; }
    const words = splitWords(h1);
    gsap.timeline({ defaults: { ease: 'expo.out' } })
      .to('#loader .load-inner', { opacity: 0, y: -10, duration: 0.5, ease: 'power2.in' })
      .add(() => loader.classList.add('done'))
      .fromTo(kicker, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 1 }, '+=0.15')
      .fromTo(words, { yPercent: 115, rotate: 5 }, { yPercent: 0, rotate: 0, duration: 1.4, stagger: 0.08 }, '<0.1')
      .fromTo(lede, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 1.2 }, '<0.5')
      .fromTo('#hint', { opacity: 0 }, { opacity: 1, duration: 1 }, '<0.4');
  }

  return { update, hideAll, walkAt, leaveWalk, intro };
}
