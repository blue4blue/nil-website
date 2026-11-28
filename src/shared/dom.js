// Write-through helpers for per-frame rendering: each value is written to the DOM only when it changes.
const written = new WeakMap();

function memo(el) {
  let m = written.get(el);
  if (!m) written.set(el, (m = new Map()));
  return m;
}

export function setStyle(el, prop, value) {
  const m = memo(el), key = 's:' + prop, v = String(value);
  if (m.get(key) === v) return;
  m.set(key, v);
  el.style.setProperty(prop, v);
}

export function setAttr(el, name, value) {
  const m = memo(el), key = 'a:' + name, v = String(value);
  if (m.get(key) === v) return;
  m.set(key, v);
  el.setAttribute(name, v);
}

export function setClass(el, name, on) {
  const m = memo(el), key = 'c:' + name;
  if (m.get(key) === on) return;
  m.set(key, on);
  el.classList.toggle(name, on);
}

export function setHidden(el, hidden) {
  const m = memo(el);
  if (m.get('hidden') === hidden) return;
  m.set('hidden', hidden);
  el.hidden = hidden;
}
