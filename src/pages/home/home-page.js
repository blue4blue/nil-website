import { CARDS, SETTLED_AT, heroGeometry } from './hero-geometry.js';
import { setAttr, setClass, setHidden, setStyle } from '../../shared/dom.js';

const PHONE = '(max-width: 900px)';
const HERO_TWEEN_MS = 3400; // sign -> carousel, and back
const AUTOPLAY_MS = 6000; // the carousel advances on its own while the hero is on screen
const VALUE_ITEMS = 3;
const OFFERS = 5;

const clamp01 = (x) => Math.min(1, Math.max(0, x));

// value-list titles fade from grey (#959595) to ink (#11170F) as their item opens
const greyToInk = (w) => {
  const a = [149, 149, 149], b = [17, 23, 15];
  return `rgb(${a.map((x, k) => Math.round(x + (b[k] - x) * w)).join(', ')})`;
};

/**
 * The home page: a hero that unfolds the NIL sign into a carousel, then full-screen sections the page
 * steps through one at a time (wheel, swipe or keys). Sections with items (value on desktop, services)
 * step through their items in place before the page moves on.
 */
export class HomePage {
  constructor(root) {
    const $ = (sel) => root.querySelector(sel);
    const $$ = (sel) => [...root.querySelectorAll(sel)];
    this.root = root;
    this.html = document.documentElement;
    this.scroller = document.scrollingElement || document.documentElement;
    this.phone = window.matchMedia(PHONE);
    this.sections = [...root.children].filter((n) => n.tagName === 'SECTION' || n.tagName === 'FOOTER');

    this.el = {
      header: $('.hdr'),
      hero: $('.hero'),
      stage: $('.h-stage'),
      layers: $$('.h-layer'),
      line: $('.h-line'),
      band: $('.h-band'),
      wipe: $('.h-wipe'),
      copy: $('.h-copy'),
      h1: $('.h-copy h1'),
      cta: $('.h-cta'),
      cards: $$('.h-card'),
      slot: $('.h-slot'),
      lens: $('.h-lens'),
      lensSvg: $('.h-lens svg'),
      lensLogo: $('.h-lens-logo'),
      navNext: $('.h-nav[data-dir="next"]'),
      navPrev: $('.h-nav[data-dir="prev"]'),
      dotsBox: $('.h-dots'),
      dots: $$('.h-dots .dot'),
      value: $('#value'),
      railDots: $$('.rdot'),
      mCards: $$('.mcard'),
      mButtons: $$('.mbtn'),
      mTitles: $$('.mbtn .mt'),
      mDescs: $$('.md'),
      mDescTexts: $$('.md p'),
      services: $('#services'),
      offers: $$('.o-item').map((n) => ({ tw: n.querySelector('.o-tw'), btn: n.querySelector('.o-btn'), title: n.querySelector('.o-t'), desc: n.querySelector('.o-d') })),
      steps: $$('.pc').map((n) => ({ card: n, pill: n.querySelector('.pc-pill'), body: n.querySelector('.pc-c') })),
    };
    // headings reveal once their section comes into view
    this.reveals = [
      { trigger: $('.money'), target: $('.m-sticky') },
      { trigger: $('.banks'), target: $('.b-head') },
      { trigger: $('.pay'), target: $('.p-head') },
      { trigger: $('.sec'), target: $('.s-text') },
    ];

    this.state = {
      vhPx: 0, vw: 0, ctaH: 0, // screen height (frozen on phones), stage width, hero CTA block height
      hp: 0, // hero progress, 0 = sign, 1 = carousel (animated)
      carB: 0, // carousel: index of the centred card
      cur: 0, secN: 0, // section at the top of the screen, number of sections
      q: 0, // value: open item (fractional while it moves)
      offer: 0, offerHover: -1, // services: open and hovered offer
      pay: 0, // how to join: open step
    };
    this.heroTo = 0; // where the hero is headed
    this.vi = 0; // value: the item the page has stepped to
    this.raf = 0;
    this.lastAuto = 0;
    this.holdUntil = 0;
    this.keyT = 0;
    this.wheelT = 0;
    this.lastSideSwipe = 0;
  }

  start() {
    this.doubleBelts();
    this.bindEvents();
    this.html.classList.add('snap');
    this.measure();
    this.compute();
    this.render();
    this.el.hero.classList.add('is-ready');
    this.lastAuto = Date.now();
    setInterval(() => this.autoplay(), 200);
    // text heights change once the brand font arrives (the CTA block feeds the hero layout)
    document.fonts?.ready.then(() => this.measure());
    setTimeout(() => this.measure(), 600);
  }

  setState(patch) {
    Object.assign(this.state, patch);
    this.kick();
  }

  // ---------- frame loop: advance animations, read the page, write the DOM ----------
  kick() {
    if (!this.raf) this.raf = requestAnimationFrame((now) => this.frame(now));
  }

  frame(now) {
    this.raf = 0;
    let busy = this.stepGlide(now);
    busy = this.stepHeroTween(now) || busy;
    busy = this.stepValue() || busy;
    this.compute();
    this.render();
    if (busy) this.kick();
  }

  measure() {
    const prev = this.state;
    const iw = this.el.stage.clientWidth || window.innerWidth;
    // on phones and tablets the browser bar grows and shrinks while scrolling: keep the screen height
    // fixed (only a width change, i.e. a rotation, re-measures it) so no section moves under the reader
    const frozen = this.phone.matches && prev.vhPx && iw === prev.vw;
    const vhPx = frozen ? prev.vhPx : Math.max(530, window.innerHeight);
    // short screens get tighter type; the tiers follow the frozen height too (data-h rules in home.css)
    const tier = vhPx <= 680 ? 's2' : vhPx <= 780 ? 's1' : '';
    if (tier) this.html.setAttribute('data-h', tier);
    else this.html.removeAttribute('data-h');
    this.setState({ vhPx, vw: iw, ctaH: this.el.cta.offsetHeight });
  }

  compute() {
    const st = this.state;
    if (Math.abs(this.heroTo - st.hp) > 0.0005) this.startHeroTween();
    if (this.heroTo < 0.8 && st.carB !== 0) st.carB = 0;

    // the sections next to the current one are blurred (they only show while the page moves)
    const secs = this.sectionGeometry();
    const cur = this.sectionAt(secs, this.scroller.scrollTop);
    st.cur = cur;
    st.secN = secs.length;
    secs.forEach((s, k) => setStyle(s.n, 'filter', Math.abs(k - cur) === 1 ? 'blur(20px)' : ''));

    for (const r of this.reveals) {
      if (!r.shown && r.trigger.getBoundingClientRect().top < st.vhPx * 0.82) r.shown = true;
    }
    if (Math.abs(this.vi - st.q) > 0.0005) this.startValue();
  }

  render() {
    const st = this.state, E = this.el;
    if (!st.vhPx || !st.vw) return; // not laid out yet (e.g. a hidden tab)
    setStyle(this.root, '--v', `${(st.vhPx / 100).toFixed(3)}px`);

    // hero
    const g = heroGeometry(st.hp, { W: st.vw, H: st.vhPx, ctaH: st.ctaH, carB: st.carB });
    const hx = g.hx;
    setClass(E.stage, 'settled', hx.settled);
    for (const svg of E.layers) setAttr(svg, 'viewBox', hx.vb);
    setAttr(E.line, 'd', hx.line);
    setStyle(E.line, 'opacity', hx.lineO);
    setAttr(E.band, 'd', hx.band);
    setAttr(E.wipe, 'd', hx.wipe);

    setStyle(E.copy, 'left', `${hx.copyL}px`);
    setStyle(E.copy, 'right', `${hx.copyR}px`);
    setStyle(E.copy, 'top', hx.copyT);
    setStyle(E.copy, 'bottom', hx.copyB);
    setStyle(E.copy, 'transform', `translateY(${hx.copyY}px)`);
    setStyle(E.copy, 'opacity', hx.copyO);
    setStyle(E.h1, 'font-size', `${hx.h1}px`);

    setStyle(E.cta, 'bottom', `${hx.ctaB}px`);
    setStyle(E.cta, 'opacity', hx.ctaO);
    setStyle(E.cta, 'transform', `translateY(${hx.ctaY}px)`);
    setStyle(E.cta, 'visibility', hx.ctaV);

    E.cards.forEach((card, j) => {
      const k = g[`k${j + 1}`];
      setStyle(card, 'left', `${hx.wl}px`);
      setStyle(card, 'top', `${hx.wt}px`);
      setStyle(card, 'transform', k.t);
      setStyle(card, 'opacity', k.o);
      setStyle(card, 'z-index', k.z);
    });

    setStyle(E.slot, 'left', `${hx.cl}px`);
    setStyle(E.slot, 'top', `${hx.ct}px`);
    setStyle(E.slot, 'width', `${hx.cw}px`);
    setStyle(E.slot, 'height', `${hx.ch}px`);
    setStyle(E.slot, 'transform', g.k0.t);
    setStyle(E.slot, 'opacity', g.k0.o);
    setStyle(E.slot, 'z-index', g.k0.z);
    setStyle(E.lens, 'width', `${hx.lw}px`);
    setStyle(E.lens, 'height', `${hx.lh}px`);
    setStyle(E.lens, 'border-radius', `${hx.lr}px`);
    setStyle(E.lens, 'transform', `translate(${hx.lx}px, ${hx.ly}px)`);
    setStyle(E.lens, 'box-shadow', hx.lsh);
    setAttr(E.lensSvg, 'viewBox', hx.lvb);
    setStyle(E.lensLogo, 'opacity', hx.logoO);

    // once settled, the side cards are buttons (RTL: the next card is on the left)
    for (const [btn, left] of [[E.navNext, hx.navNL], [E.navPrev, hx.navPL]]) {
      setHidden(btn, !hx.settled);
      setStyle(btn, 'left', `${left}px`);
      setStyle(btn, 'top', `${hx.ct}px`);
      setStyle(btn, 'width', `${hx.cw}px`);
      setStyle(btn, 'height', `${hx.ch}px`);
    }
    setStyle(E.dotsBox, 'top', `${hx.dotsT}px`);
    setStyle(E.dotsBox, 'opacity', hx.dotsO);
    E.dots.forEach((d, i) => setClass(d, 'on', g.carB === i));

    // header: dark over the hero, light once the white has passed under it, ink over the footer
    const ink = st.secN > 1 && st.cur === st.secN - 1;
    const light = !ink && (g.dark || st.cur >= 1);
    setClass(E.header, 'ink', ink);
    setClass(E.header, 'dark', light);
    setClass(E.header, 'solid', light);

    for (const r of this.reveals) setClass(r.target, 'in', !!r.shown);

    // value: the open item's card slides up over the previous one, its title darkens, its text opens
    for (let i = 0; i < VALUE_ITEMS; i++) {
      const w = Math.max(0, 1 - Math.abs(st.q - i));
      const ty = i === 0 ? 0 : (1 - clamp01(st.q - (i - 1))) * 100;
      const sc = 1 - 0.15 * clamp01(st.q - i);
      setStyle(E.railDots[i], 'height', `${(6 + 18 * w).toFixed(1)}px`);
      setStyle(E.mCards[i], 'transform', `translateY(${ty.toFixed(2)}%) scale(${sc.toFixed(4)})`);
      setStyle(E.mTitles[i], 'color', greyToInk(w));
      setStyle(E.mDescs[i], 'max-height', `${(w * 96).toFixed(1)}px`);
      setStyle(E.mDescs[i], 'opacity', w.toFixed(3));
      setStyle(E.mDescTexts[i], 'transform', `translateY(${((1 - w) * 20).toFixed(1)}px)`);
    }

    // services: one offer open at full size, the rest shrunk (a hovered one a little less)
    const desk = st.vw > 900;
    const lineH = desk && st.vhPx <= 680 ? 40 : desk && st.vhPx <= 780 ? 44 : !desk && st.vhPx <= 780 ? 46 : 56;
    E.offers.forEach((o, i) => {
      const open = st.offer === i, hover = !open && st.offerHover === i;
      const sc = open ? 1 : hover ? 0.78 : 0.625;
      setStyle(o.tw, 'height', `${(lineH * sc).toFixed(2)}px`);
      setAttr(o.btn, 'aria-expanded', open ? 'true' : 'false');
      setStyle(o.btn, 'transform', `scale(${sc})`);
      setStyle(o.title, 'color', open ? '#11170F' : hover ? '#5E5E5E' : '#959595');
      setStyle(o.desc, 'grid-template-rows', open ? '1fr' : '0fr');
      setStyle(o.desc, 'opacity', open ? 1 : 0);
    });

    // how to join: the open step widens and shows its text
    E.steps.forEach((s, i) => {
      const open = st.pay === i;
      setStyle(s.card, 'flex-grow', open ? 3 : 1);
      setStyle(s.pill, 'padding', `${open ? 16 : 8}px`);
      setStyle(s.pill, 'border-radius', `${open ? 20 : 32}px`);
      setStyle(s.body, 'max-width', `${open ? 340 : 0}px`);
      setStyle(s.body, 'max-height', `${open ? 160 : 0}px`);
      setStyle(s.body, 'opacity', open ? 1 : 0);
      setStyle(s.body, 'transform', `scale(${open ? 1 : 0.94})`);
    });
  }

  // ---------- hero ----------
  setHero(v) {
    this.heroTo = v;
    this.startHeroTween();
  }

  startHeroTween() {
    if (this.heroTween && this.heroTween.to === this.heroTo) return;
    this.heroTween = { from: this.state.hp, to: this.heroTo, t0: performance.now() };
    this.kick();
  }

  stepHeroTween(now) {
    const tw = this.heroTween;
    if (!tw) return false;
    const t = clamp01((now - tw.t0) / HERO_TWEEN_MS);
    if (t >= 1) {
      this.heroTween = null;
      this.state.hp = tw.to;
      return false;
    }
    this.state.hp = tw.from + (tw.to - tw.from) * (-(Math.cos(Math.PI * t) - 1) / 2);
    return true;
  }

  carNext() {
    this.lastAuto = Date.now();
    this.setState({ carB: (this.state.carB + 1) % CARDS });
  }

  carPrev() {
    this.lastAuto = Date.now();
    this.setState({ carB: (this.state.carB + CARDS - 1) % CARDS });
  }

  autoplay() {
    const st = this.state;
    if (st.hp >= SETTLED_AT && st.cur === 0 && !document.hidden && Date.now() - this.lastAuto >= AUTOPLAY_MS) this.carNext();
  }

  // ---------- value: which of its three items is open (stepped, not scrolled) ----------
  setVi(v) {
    this.vi = v;
    this.startValue();
  }

  startValue() {
    this.valueMoving = true;
    this.kick();
  }

  stepValue() {
    if (!this.valueMoving) return false;
    const q = this.state.q, nq = q + (this.vi - q) * 0.16;
    if (Math.abs(this.vi - nq) < 0.001) {
      this.state.q = this.vi;
      this.valueMoving = false;
      return false;
    }
    this.state.q = nq;
    return true;
  }

  // ---------- paging: one step = the next stop (section top, next item, or the end of a tall section) ----------
  sectionGeometry() {
    const y = this.scroller.scrollTop;
    return this.sections.map((n) => {
      const r = n.getBoundingClientRect();
      return { n, top: Math.round(r.top + y), h: Math.round(r.height) };
    });
  }

  sectionAt(secs, y) {
    let i = 0;
    for (let k = 0; k < secs.length; k++) if (secs[k].top <= y + 4) i = k;
    return i;
  }

  // every position a step can land on, in order
  stops(secs) {
    const vh = this.state.vhPx, step = Math.max(200, vh * 0.85), out = [];
    for (const g of secs) {
      const end = g.top + Math.max(0, g.h - vh);
      out.push(g.top);
      for (let y = g.top + step; y < end - 4; y += step) out.push(y);
      if (end > g.top + 2) out.push(end);
    }
    const res = [];
    out.map(Math.round).sort((a, b) => a - b).forEach((v) => { if (!res.length || v - res[res.length - 1] > 3) res.push(v); });
    return res;
  }

  // where the page is headed: the glide's target while moving, else where it is
  headedTo() {
    return this.gliding ? this.glideTo : this.scroller.scrollTop;
  }

  // sections whose items step in place: the value items (desktop) and the services (every size)
  itemsOf(g) {
    if (g.n === this.el.services) return { n: OFFERS, get: () => this.state.offer, set: (v) => this.setState({ offer: v }) };
    if (g.n === this.el.value && !this.phone.matches) return { n: VALUE_ITEMS, get: () => this.vi, set: (v) => this.setVi(v) };
    return null;
  }

  // one user intent = one step. Steps chain onto a running glide; the hero's own change holds the
  // input briefly so it plays, and a runaway pile-up (more than ~1.5 screens ahead) is ignored
  intent(dir) {
    const now = performance.now();
    if (now < this.holdUntil) return false;
    if (this.gliding) {
      const ahead = this.glideTo - this.scroller.scrollTop;
      if (Math.sign(ahead) === dir && Math.abs(ahead) > this.state.vhPx * 1.5) return false;
    }
    const heroBefore = this.heroTo;
    const moved = this.stepTo(dir);
    if (moved && this.heroTo !== heroBefore) this.holdUntil = now + 900;
    return moved;
  }

  // moves one step; returns false when there is nothing that way
  stepTo(dir) {
    const secs = this.sectionGeometry();
    if (!secs.length) return false;
    const y = this.headedTo(), i = this.sectionAt(secs, y);
    // resting at a section with items: its items step first, then the page moves on
    if (Math.abs(y - secs[i].top) <= 3) {
      const it = this.itemsOf(secs[i]);
      if (it) {
        const v = it.get();
        if (dir > 0 && v < it.n - 1) { it.set(v + 1); return true; }
        if (dir < 0 && v > 0) { it.set(v - 1); return true; }
      }
    }
    // the first screen has two states (sign, then cards)
    if (i === 0 && y <= 2) {
      if (dir > 0 && this.heroTo === 0) { this.setHero(1); return true; }
      if (dir < 0 && this.heroTo === 1) { this.setHero(0); return true; }
    }
    const list = this.stops(secs);
    let next = null;
    if (dir > 0) next = list.find((s) => s > y + 3) ?? null;
    else for (let k = list.length - 1; k >= 0; k--) if (list[k] < y - 3) { next = list[k]; break; }
    if (next == null) return false;
    // arriving at a section with items: its first item from above, its last from below
    const arriving = secs.find((g) => Math.abs(next - g.top) <= 3);
    const it = arriving && this.itemsOf(arriving);
    if (it) it.set(dir > 0 ? 0 : it.n - 1);
    this.glide(next);
    return true;
  }

  // moves the page to a stop with a critically damped spring: smooth start, soft landing,
  // and a new target mid-flight bends the motion instead of restarting it
  glide(target) {
    this.glideTo = Math.round(target);
    if (!this.gliding) {
      this.gliding = true;
      this.gX = this.scroller.scrollTop;
      this.gV = 0;
      this.gT = performance.now();
    }
    this.kick();
  }

  stepGlide(now) {
    if (!this.gliding) return false;
    const dt = Math.min(0.05, Math.max(0, (now - this.gT) / 1000));
    this.gT = now;
    const w = 12, n = 4, h = dt / n;
    let x = this.gX, v = this.gV;
    for (let i = 0; i < n; i++) {
      const a = w * w * (this.glideTo - x) - 2 * w * v;
      v += a * h;
      x += v * h;
    }
    this.gX = x;
    this.gV = v;
    if (Math.abs(this.glideTo - x) < 0.75 && Math.abs(v) < 25) {
      this.scroller.scrollTop = this.glideTo;
      this.gliding = false;
      return false;
    }
    this.scroller.scrollTop = Math.round(x);
    return true;
  }

  // ---------- input ----------
  bindEvents() {
    const E = this.el;
    window.addEventListener('scroll', () => this.kick(), { passive: true });
    window.addEventListener('resize', () => this.measure());
    window.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    window.addEventListener('touchstart', (e) => this.onTouchStart(e), { passive: true });
    window.addEventListener('touchmove', (e) => this.onTouchMove(e), { passive: false });
    window.addEventListener('touchend', () => this.onTouchEnd(), { passive: true });
    window.addEventListener('touchcancel', () => { this.touch = null; }, { passive: true });
    window.addEventListener('keydown', (e) => this.onKey(e));

    E.navNext.addEventListener('click', () => this.carNext());
    E.navPrev.addEventListener('click', () => this.carPrev());
    E.mButtons.forEach((b, i) => b.addEventListener('click', () => this.setVi(i)));
    E.offers.forEach((o, i) => {
      o.btn.addEventListener('click', () => this.setState({ offer: i }));
      o.btn.addEventListener('mouseenter', () => this.setState({ offerHover: i }));
      o.btn.addEventListener('mouseleave', () => this.setState({ offerHover: -1 }));
    });
    E.steps.forEach((s, i) => {
      const open = () => { if (this.state.pay !== i) this.setState({ pay: i }); };
      s.card.addEventListener('mouseenter', open);
      s.card.addEventListener('focus', open);
    });
  }

  onWheel(e) {
    if (e.ctrlKey) return; // pinch-zoom on a trackpad
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      // sideways: the hero's card carousel; other horizontal scrollers keep their own behaviour
      if (this.state.cur === 0 && this.heroTo === 1 && Math.abs(e.deltaX) > 6) {
        e.preventDefault();
        const now = Date.now();
        if (now - this.lastSideSwipe > 650) {
          this.lastSideSwipe = now;
          if (e.deltaX < 0) this.carNext();
          else this.carPrev();
        }
      }
      return;
    }
    e.preventDefault();
    const d = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? this.state.vhPx : 1);
    if (!d) return;
    const now = performance.now(), a = Math.abs(d), dir = Math.sign(d);
    const gap = now - this.wheelT;
    this.wheelT = now;
    let g = this.wheelGesture;
    // a wheel stream is one gesture until it pauses or turns. Inside it, a trackpad's momentum only
    // ever fades; a new swipe on top of it makes the deltas surge again, and a mouse wheel that keeps
    // rolling (no fade) steps again every 420ms
    let fresh = !g || gap > 170 || dir !== g.dir;
    if (!fresh && g.fired) {
      if (a < g.peak * 0.55) g.decay = true;
      if (g.decay && a > g.last * 1.5 + 6 && a > 12) fresh = true;
      else if (!g.decay && !g.dense && now - g.firedAt > 420) { g.fired = false; g.acc = 0; g.peak = a; }
    }
    if (fresh) g = this.wheelGesture = { dir, peak: a, last: a, acc: 0, fired: false, decay: false, firedAt: 0, t0: now, n: 0, dense: false };
    g.peak = Math.max(g.peak, a);
    g.last = a;
    g.acc += a;
    g.n++;
    // trackpads (and smooth-scrolling wheels) send a frame-rate stream; a notched wheel sends sparse events
    if (g.n >= 4 && (now - g.t0) / (g.n - 1) < 30) g.dense = true;
    if (!g.fired && g.acc >= 20) {
      g.fired = true;
      g.firedAt = now;
      g.peak = a;
      g.decay = false;
      this.intent(dir);
    }
  }

  onTouchStart(e) {
    // two fingers: leave pinch-zoom to the browser
    if (e.touches.length !== 1) { this.touch = null; return; }
    const t = e.touches[0];
    this.touch = { x: t.clientX, y: t.clientY, lastX: t.clientX, t: performance.now(), axis: null, dy: 0 };
  }

  onTouchMove(e) {
    const T = this.touch;
    if (!T || e.touches.length !== 1) return;
    const t = e.touches[0];
    T.lastX = t.clientX;
    const dx = t.clientX - T.x, dy = t.clientY - T.y;
    if (T.axis == null) {
      if (Math.abs(dx) + Math.abs(dy) < 6) return;
      T.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    }
    if (T.axis !== 'y') return;
    if (e.cancelable) e.preventDefault();
    T.dy = T.y - t.clientY; // positive: finger moved up, so the page moves down
  }

  onTouchEnd() {
    const T = this.touch;
    if (!T) return;
    this.touch = null;
    if (T.axis === 'x') {
      const dx = T.lastX - T.x;
      if (this.state.cur === 0 && this.heroTo === 1 && Math.abs(dx) > 40) {
        if (dx > 0) this.carNext();
        else this.carPrev();
      }
      return;
    }
    // a drag past 30px, or a short quick flick, is one step
    const dy = Math.abs(T.dy), dt = Math.max(1, performance.now() - T.t);
    if (T.axis === 'y' && (dy > 30 || (dy > 12 && dy / dt > 0.35))) this.intent(Math.sign(T.dy));
  }

  onKey(e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const dir = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1, ' ': e.shiftKey ? -1 : 1 }[e.key];
    if (!dir) return;
    const t = e.target instanceof Element ? e.target : null;
    if (t?.closest('input,textarea,select,[contenteditable]')) return;
    if (e.key === ' ' && t?.closest('button,a')) return;
    e.preventDefault();
    const now = performance.now();
    if (e.repeat && now - this.keyT < 260) return;
    this.keyT = now;
    this.intent(dir);
  }

  // phones run the bank logos past on belts; each belt holds its tiles twice so it loops seamlessly
  doubleBelts() {
    for (const track of this.root.querySelectorAll('.b-track')) {
      for (const tile of [...track.children]) {
        const copy = tile.cloneNode(true);
        copy.classList.add('dup');
        copy.setAttribute('aria-hidden', 'true');
        copy.querySelector('img').alt = '';
        track.append(copy);
      }
    }
  }
}
