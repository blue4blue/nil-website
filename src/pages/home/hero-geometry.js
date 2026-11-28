// Geometry of the hero for progress p (0 = the NIL sign beside the headline, 1 = the card carousel).
// Pure: the same inputs always give the same layout, so it can be tested on its own.

export const CARDS = 5; // the sign card + four world cards
export const SETTLED_AT = 0.82; // from here on the carousel is interactive
export const WORLD_CARD = { w: 306, h: 450 }; // world cards are drawn at one base size and scaled

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const r1 = (n) => Math.round(n * 10) / 10;

// the sign's wave: flat, an S-step (the logotype's curve), flat
const sStep = (x0, y, run, dr) =>
  `C ${r1(x0 + 0.1233 * run)} ${r1(y)} ${r1(x0 + 0.2405 * run)} ${r1(y + 0.0926 * dr)} ${r1(x0 + 0.3216 * run)} ${r1(y + 0.2516 * dr)} ` +
  `L ${r1(x0 + 0.5105 * run)} ${r1(y + 0.6216 * dr)} C ${r1(x0 + 0.634 * run)} ${r1(y + 0.8633 * dr)} ${r1(x0 + 0.8124 * run)} ${r1(y + dr)} ${r1(x0 + run)} ${r1(y + dr)}`;

/**
 * @param {number} p hero progress, 0..1
 * @param {{ W: number, H: number, ctaH: number, carB: number }} view stage size, the CTA block's height, carousel index
 */
export function heroGeometry(p, { W, H, ctaH, carB: carIndex }) {
  const seg = (a, b) => clamp01((p - a) / (b - a));
  const mob = W < 700, tab = !mob && W < 1100;

  // rest: a big sign beside the copy
  let D0, cx0, top0;
  if (mob) { D0 = Math.min(W * 1.25, H * 0.62); cx0 = W / 2; top0 = H - D0 * 0.72; }
  else { D0 = Math.min(H * 0.95, W * (tab ? 0.56 : 0.54)); cx0 = W * 0.25; top0 = H * 0.3 + 20; }
  const cy0 = top0 + D0 / 2;

  // end: a portrait card in the middle of a carousel; cards start below the second hero's copy
  const cardT = Math.round(Math.max(H * (mob ? 0.44 : 0.42), 72 + 40 + (ctaH || 200) + 28));
  const cardH = Math.round(Math.min(H * (mob ? 0.46 : 0.5), 540, H - cardT - 56));
  const cardW = Math.round(cardH * 0.68);
  const cardL = Math.round((W - cardW) / 2);
  const cardCx = W / 2, cardCy = cardT + cardH / 2;

  // phases
  const a = ease(seg(0, 0.3)); // gather to centre
  const b = ease(seg(0.26, 0.56)); // disc -> card
  const w = ease(seg(0.22, 0.58)); // wave wipes black -> white
  const e = ease(seg(0.56, 0.82)); // carousel fans out, CTA in
  const settled = p >= SETTLED_AT;

  // lens (disc -> card)
  const cx = lerp(cx0, cardCx, a), cy = lerp(cy0, cardCy, a);
  const d = lerp(D0, cardH * 1.02, a);
  const lw = lerp(d, cardW, b), lh = lerp(d, cardH, b), lr = lerp(d / 2, 28, b);
  const LX = cx - lw / 2, LY = cy - lh / 2;
  // the sign exactly as drawn (1000-unit artwork, disc r = 291.31 at 500,500): one uniform scale, centred on the lens
  const s = lw / 582.62, ccx = LX + lw / 2, ccy = LY + lh / 2;
  const vh2 = lh / s;
  const lvb = `208.69 ${r1(500 - vh2 / 2)} 582.62 ${r1(vh2)}`;
  // side lines start exactly where the wave's flat edges meet the disc
  const xl = ccx + (222.74 - 500) * s, yl = ccy + (410.77 - 500) * s;
  const xr = ccx + (777.26 - 500) * s, yr = ccy + (589.23 - 500) * s;
  // 2px stroke: flush on the sign's flat edges (left: on top of the edge, right: under it), tucked 2px under the disc
  const line = `M 0 ${r1(yl - 1)} H ${r1(xl + 2)} M ${r1(xr - 2)} ${r1(yr + 1)} H ${r1(W)}`;

  // wipe: a green band in the same wave, white behind it
  const wy = lerp(H + 80, -0.38 * H, w);
  const xw = W * (mob ? 0.12 : 0.3), rw = W * (mob ? 0.74 : 0.36), dw = H * 0.16, bt = H * 0.11;
  const wave = (y) => `M 0 ${r1(y)} H ${r1(xw)} ${sStep(xw, y, rw, dw)} H ${r1(W)} V ${r1(H + 20)} H 0 Z`;

  // copy beside the sign, kept clear of the line
  const lowY0 = top0 + 0.66 * D0;
  const copyL = mob ? 20 : Math.round(Math.max(W * 0.45, cx0 + D0 / 2 + 48));
  const copyR = mob ? 20 : (tab ? 40 : 64);
  const h1 = mob ? Math.min(44, W * 0.11) : Math.max(40, Math.min(84, (W - copyL - copyR) * 0.15, H * 0.09));

  // carousel slots (RTL: the next card sits on the left)
  const off = cardW * 0.92 + (mob ? 14 : 24);
  const carB = settled ? carIndex : 0;
  const slot = (i) => {
    const k = (((i - carB) % CARDS) + 7) % CARDS - 2;
    return { k, s: k === 0 ? 1 : Math.abs(k) === 1 ? 0.9 : 0.7, x: -k * off };
  };
  const cs = cardW / WORLD_CARD.w;
  const worldCard = (i) => {
    const q = slot(i);
    const tx = q.x * e, sc = lerp(0.86, q.s, e);
    // side cards only show once they clear the (see-through) sign card
    const o = Math.abs(q.k) === 2 ? 0 : q.k === 0 ? 1 : clamp01((Math.abs(tx) - cardW * 0.55) / (cardW * 0.35));
    return { t: `translate(${r1(tx)}px, 0px) scale(${sc.toFixed(4)}) scale(${cs.toFixed(4)})`, o: o.toFixed(3), z: 10 - Math.abs(q.k) * 2 };
  };
  const q0 = slot(0);
  const k0 = settled
    ? { t: `translate(${r1(q0.x)}px, 0px) scale(${q0.s})`, o: Math.abs(q0.k) === 2 ? 0 : 1, z: 10 - Math.abs(q0.k) * 2 + 1 }
    : { t: 'translate(0px, 0px) scale(1)', o: 1, z: 11 };

  const hx = {
    settled,
    vb: `0 0 ${Math.round(W)} ${Math.round(H)}`,
    line, lineO: (1 - seg(0.02, 0.16)).toFixed(3),
    band: wave(wy - bt), wipe: wave(wy),
    copyL, copyR,
    copyT: mob ? '104px' : 'auto',
    copyB: mob ? 'auto' : `${Math.round(H - (lowY0 - 48))}px`,
    copyY: r1(-70 * ease(seg(0, 0.2))), copyO: (1 - seg(0, 0.14)).toFixed(3),
    h1: Math.round(h1),
    cl: cardL, ct: cardT, cw: cardW, ch: cardH,
    lw: r1(lw), lh: r1(lh), lr: r1(lr), lx: r1(LX - cardL), ly: r1(LY - cardT),
    lvb,
    lsh: `0 0 0 1px rgba(17,23,15,${(0.1 * w).toFixed(3)})`,
    logoO: b.toFixed(3),
    ctaB: Math.round(H - cardT + 28), ctaO: e.toFixed(3), ctaY: r1(24 * (1 - e)), ctaV: e > 0.02 ? 'visible' : 'hidden',
    dotsT: Math.round(Math.min(cardT + cardH + 22, H - 22)), dotsO: e.toFixed(3),
    navNL: r1(cardL - off), navPL: r1(cardL + off),
    wl: r1(cardL - (WORLD_CARD.w - cardW) / 2), wt: r1(cardT - (WORLD_CARD.h - cardH) / 2),
  };

  return {
    hx, k0, k1: worldCard(1), k2: worldCard(2), k3: worldCard(3), k4: worldCard(4), carB,
    // the white has passed under the header: switch it to its light look
    dark: wy + dw * 0.5 < 40,
  };
}
