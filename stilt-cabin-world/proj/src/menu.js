import { COVER } from './covers.js';

const PAGE = 9; // three by three to a window; places without a world stay empty

// The gallery of worlds: an ordinary flat page that scrolls when there are more than nine.
export function createMenu(el, worlds, pixel) {
  const cards = worlds.map((w) => {
    const a = document.createElement('a');
    a.className = 'card'; a.href = `#${w.id}`; a.dataset.id = w.id;
    a.style.setProperty('--tint', w.tint); a.classList.toggle('drawn', !!w.drawn);
    a.innerHTML = '<i></i><span></span>';
    a.querySelector('span').textContent = w.name;
    el.append(a);
    return a;
  });
  for (let i = (PAGE - (worlds.length % PAGE)) % PAGE; i > 0; i--) { const d = document.createElement('div'); d.className = 'card empty'; el.append(d); }

  // pictures are only ever enlarged by whole device pixels
  function fit() {
    if (!cards.length) return;
    const dpr = window.devicePixelRatio || 1, box = cards[0].querySelector('i'), room = ({ w, h }) => Math.floor(Math.min(box.clientWidth / w, box.clientHeight / h) * dpr), want = Math.round(pixel * dpr);
    const name = room(COVER.sizes.l) >= want || room(COVER.sizes.s) < 1 ? 'l' : 's', size = COVER.sizes[name], k = Math.max(1, Math.min(want, room(size))) / dpr;
    const fine = Math.min(box.clientWidth, box.clientHeight) * dpr > COVER.drawn.s.w ? 'l' : 's', side = Math.min(box.clientWidth, box.clientHeight);
    cards.forEach((a, i) => { const p = a.querySelector('i').style; if (worlds[i].drawn) { p.backgroundImage = `url("${import.meta.env.BASE_URL}covers/${worlds[i].id}-${fine}.webp")`; p.backgroundSize = `${side}px ${side}px`; return; } p.backgroundImage = `url("${import.meta.env.BASE_URL}covers/${worlds[i].id}-${name}.webp")`; p.backgroundSize = `${size.w * k}px ${size.h * k}px`; });
  }

  addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[e.key];
    if (el.hidden || !step) return;
    e.preventDefault();
    const i = cards.indexOf(document.activeElement);
    cards[i < 0 ? 0 : i + step]?.focus({ focusVisible: true });
  });
  addEventListener('resize', fit);
  fit();
  return {
    get open() { return !el.hidden; },
    show(from) { el.hidden = false; fit(); cards.find((a) => a.dataset.id === from)?.focus({ focusVisible: false }); },
    hide() { el.hidden = true; document.activeElement?.blur(); },
  };
}
