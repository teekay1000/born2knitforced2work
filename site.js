// Everything the page does.

// Keep --header-h equal to the fixed header's height, so sections clear it.
const header = document.getElementById('site-header');
if (header) {
  const setH = () => document.documentElement.style.setProperty('--header-h', header.offsetHeight + 'px');
  setH(); new ResizeObserver(setH).observe(header);
}

// Fade things up as they scroll into view. Items in a [data-stagger] grid follow each other along the row.
{
  for (const group of document.querySelectorAll('[data-stagger]')) {
    [...group.children].forEach((el, i) => el.style.setProperty('--d', (i % Number(group.dataset.stagger)) * 70 + 'ms'));
  }
  const items = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const seen = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    items.forEach((el) => seen.observe(el));
  } else items.forEach((el) => el.classList.add('in'));
}

// Design controls (a Leva panel for the background colour): on this computer, or anywhere with ?controls in the address.
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) || new URLSearchParams(location.search).has('controls')) {
  import('/controls.js').catch((err) => console.error('Controls failed to load', err));
}

// Patch forms: send to Formspark without leaving the page, then leave only a thank-you on the patch.
for (const form of document.querySelectorAll('form.patch')) {
  const button = form.querySelector('button');
  const thanks = form.querySelector('.patch-thanks');
  const message = form.parentElement.querySelector('.patch-message');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    button.disabled = true;
    message.textContent = '';
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
      });
      if (!response.ok) throw new Error('Formspark returned ' + response.status);
      form.reset();
      for (const el of form.children) el.hidden = el !== thanks;
      thanks.focus();
    } catch (err) {
      console.error(err);
      message.textContent = 'Something went wrong. Please try again.';
    } finally {
      button.disabled = false;
    }
  });
}

// The top of the vine border. The vine runs in from each corner and stops at a flower wherever it meets the
// logo or a nav link, so each of them sits in its own gap. Only whole half-waves (flower to flower) are drawn,
// stretched slightly to fit, so the vine is never cut mid-leaf. On narrow screens there is no room for the
// nav links up there, and they stay in the header below.
if (document.documentElement.classList.contains('framed')) (() => {
  const root = document.documentElement;
  const top = document.createElement('div');
  top.className = 'frame-top';
  top.setAttribute('aria-hidden', 'true');
  top.innerHTML = '<span class="frame-arm"></span><span class="frame-arm frame-arm-r"></span>' +
    '<span class="frame-mid"></span><span class="frame-mid frame-mid-r"></span>';
  document.body.append(top);
  const logo = document.querySelector('.logo');
  const links = [...document.querySelectorAll('.site-header .nav-link')];
  const lay = () => {
    const frame = parseFloat(getComputedStyle(document.body).paddingTop) || 0;
    const width = root.clientWidth;
    const half = frame * 368 / 356;                       // one half-wave is 368/356 of the band's height
    const room = frame * 0.95;                            // space a gap needs beyond its contents, for the end flowers
    const side = Math.max(0, (width - 2 * frame - (logo ? logo.getBoundingClientRect().width : 0) - room) / 2);
    const navGap = Math.max(0, ...links.map((l) => l.getBoundingClientRect().width)) + room;
    const halves = Math.round((side - navGap) / half);    // half-waves that fit beside a nav link
    const inBorder = links.length === 2 && halves >= 2;
    root.classList.toggle('nav-in-border', inBorder);
    const set = (name, value) => top.style.setProperty(name, value + 'px');
    if (inBorder) {
      const inner = Math.floor(halves / 2), outer = halves - inner, each = (side - navGap) / halves;
      set('--arm', outer * each); set('--wave', 2 * each);
      set('--mid', inner * each); set('--mid-x', outer * each + navGap);
      top.dataset.end = outer % 2 ? 'in' : 'out';
      top.dataset.mid = inner % 2 ? 'in' : 'out';
      const x = frame + outer * each + navGap / 2;
      links[0].style.setProperty('--x', x + 'px');
      links[1].style.setProperty('--x', width - x + 'px');
    } else {
      const n = Math.round(side / half);
      set('--arm', n ? side : 0); set('--wave', n ? (2 * side) / n : 1); set('--mid', 0);
      top.dataset.end = n % 2 ? 'in' : 'out';
    }
  };
  lay();
  addEventListener('resize', lay);
  addEventListener('load', lay);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(lay);
})();

// Quilt glyphs. Each little motif in the text sits at its own slight angle, as if placed by hand.
for (const g of document.querySelectorAll('.g')) g.style.setProperty('--r', (Math.random() * 28 - 14).toFixed(1) + 'deg');

// With a mouse: a motif is stamped where you click, and small leaves and rosettes trail behind the pointer.
if (matchMedia('(pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const BIG = ['rose-wheel', 'three-tulips', 'leaf-wreath', 'tulip-sunburst', 'holly-rosette', 'buds-around-a-rose', 'cupped-rose-and-tulip', 'compass-rose-blossom', 'scalloped-star-medallion', 'clover-and-holly'];
  const SMALL = ['single-applique-leaf', 'border-rosette', 'single-applique-leaf'];
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const drop = (x, y, name, size, time, fall) => {
    const el = document.createElement('i');
    el.className = 'stamp'; el.setAttribute('aria-hidden', 'true');
    el.style.cssText = `left:${x}px;top:${y}px;--s:${size}px;--t:${time}s;--fall:${fall}px;--a:${Math.random() * 120 - 60}deg;--b:${Math.random() * 80 - 40}deg;background-image:url(/assets/glyphs/${name}.webp)`;
    document.body.append(el);
    el.addEventListener('animationend', () => el.remove());
  };
  addEventListener('pointerdown', (e) => { if (!e.target.closest('input, textarea, #leva__root')) drop(e.clientX, e.clientY, pick(BIG), 44 + Math.random() * 22, 1.2, 0); });
  let last = null;
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (!last) { last = [e.clientX, e.clientY]; return; }
    if (Math.hypot(e.clientX - last[0], e.clientY - last[1]) < 110) return;
    last = [e.clientX, e.clientY];
    drop(e.clientX + 14, e.clientY + 16, pick(SMALL), 11 + Math.random() * 7, 0.95, 18);
  }, { passive: true });
}

// ---- Oval pictures: a stage shows one at a time; the next one wipes in over it ----
const makeStage = (stage) => {
  let current = stage.querySelector('.oval');
  return (item, fx = 'wipe', dir = 1) => {
    const img = new Image(item.w, item.h);
    img.className = 'oval'; img.alt = item.alt; img.dataset.fx = fx; img.src = item.src;
    img.style.setProperty('--dir', dir > 0 ? '105deg' : '255deg');
    const ready = img.decode ? img.decode().catch(() => {}) : Promise.resolve();
    return ready.then(() => {
      const old = current; current = img;
      stage.append(img);
      void img.offsetWidth;                                   // settle its starting state first, so the fade never skips its start
      img.classList.add('on', 'enter');
      if (old) { old.classList.remove('enter'); old.classList.add('leave'); }   // the old one fades out over the same time
      // Each picture is tidied up only when its own animation has really finished (never on a timer, which could cut a late-starting fade short).
      const after = (el, name, done) => {
        const end = (e) => { if (e && (e.target !== el || e.animationName !== name)) return; el.removeEventListener('animationend', end); clearTimeout(spare); done(); };
        const spare = setTimeout(end, 8000);                 // only if the browser never reports the end
        el.addEventListener('animationend', end);
      };
      if (old) after(old, 'fade-out', () => old.remove());
      after(img, fx === 'fade' ? 'plain-fade' : 'reveal', () => { if (current === img) img.classList.remove('enter'); });
    });
  };
};

// Home: the picture changes by itself every few seconds, cross-fading from one to the next.
for (const stage of document.querySelectorAll('.stage[data-slides]')) {
  const slides = JSON.parse(stage.dataset.slides), show = makeStage(stage);
  let i = 0;
  new Image().src = slides[1].src;
  setInterval(() => {
    if (document.hidden) return;
    i = (i + 1) % slides.length;
    show(slides[i], 'fade');
    new Image().src = slides[(i + 1) % slides.length].src;      // have the next one ready
  }, Number(stage.dataset.autoplay) || 4800);
}

// Commissions: each framed photo drifts a little against the scroll (its own speed and direction), for a touch of depth.
{
  const cards = [...document.querySelectorAll('.card[data-speed]')];
  if (cards.length && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    let queued = false;
    const place = () => {
      queued = false;
      const mid = innerHeight / 2;
      for (const card of cards) {
        const r = card.getBoundingClientRect();
        if (r.bottom < -200 || r.top > innerHeight + 200) continue;          // only the ones near the screen
        const off = r.top + r.height / 2 - mid;                               // how far its middle is from the screen's middle
        card.style.setProperty('--drift', `${(off * Number(card.dataset.speed)).toFixed(1)}px`);
      }
    };
    const ask = () => { if (!queued) { queued = true; requestAnimationFrame(place); } };
    addEventListener('scroll', ask, { passive: true });
    addEventListener('resize', ask);
    place();
  }
}

// ---- Commissions carousel: the middle photo is current; two more show on each side ----
for (const car of document.querySelectorAll('.carousel')) {
  const items = [...car.querySelectorAll('.car-item')], n = items.length;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // how far along (in photo widths), how big and how visible a photo is at each distance from the middle
  const X = [0, 0.74, 1.14, 1.5], S = [1, 0.56, 0.44, 0.34], O = [1, 1, 0.85, 0];
  let cur = 0, timer = 0;
  const place = () => items.forEach((el, i) => {
    let d = ((i - cur) % n + n) % n; if (d > n / 2) d -= n;              // signed distance, the short way round
    const a = Math.min(Math.abs(d), 3);
    el.style.setProperty('--x', Math.sign(d) * X[a]); el.style.setProperty('--s', S[a]); el.style.setProperty('--o', O[a]);
    el.style.zIndex = 3 - a; el.classList.toggle('is-current', d === 0); el.dataset.d = d;
    el.querySelector('img').loading = 'eager';
  });
  const capT = car.parentElement.querySelector('[data-car-title]'), capN = car.parentElement.querySelector('[data-car-note]');
  const go = (to) => {
    cur = ((to % n) + n) % n; place();
    if (capT) { capT.innerHTML = items[cur].dataset.title; capN.textContent = items[cur].dataset.note; }      // the title is this page's own markup (it carries a glyph)
  };
  const play = () => { clearInterval(timer); if (!calm) timer = setInterval(() => { if (!document.hidden) go(cur + 1); }, Number(car.dataset.autoplay) || 3800); };
  place(); play();
  car.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') { go(cur + 1); play(); } else if (e.key === 'ArrowLeft') { go(cur - 1); play(); } else if (e.key === 'Enter' && car.dataset.href) location.href = car.dataset.href; });
  // drag or swipe sideways to flick; a plain click picks the photo under the pointer
  let startX = null, dx = 0;
  car.addEventListener('pointerdown', (e) => { if (e.button) return; startX = e.clientX; dx = 0; clearInterval(timer); });
  addEventListener('pointermove', (e) => {
    if (startX === null) return;
    dx = e.clientX - startX;
    if (Math.abs(dx) > 6) { car.classList.add('dragging'); items.forEach((el) => el.style.setProperty('--drag', dx * 0.6 + 'px')); }
  });
  const end = (e) => {
    if (startX === null) return;
    const moved = Math.abs(dx) > 6; startX = null;
    car.classList.remove('dragging'); items.forEach((el) => el.style.removeProperty('--drag'));
    if (moved) { const w = items[0].offsetWidth * 0.74; go(cur - Math.sign(dx) * Math.max(1, Math.round(Math.abs(dx) * 0.6 / w))); }
    else if (e.type === 'pointerup') {
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('.car-item');
      if (el && car.contains(el)) { if (el.classList.contains('is-current')) { if (car.dataset.href) location.href = car.dataset.href; } else go(cur + Number(el.dataset.d)); }
    }
    play();
  };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
}
