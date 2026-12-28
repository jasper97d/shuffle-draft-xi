// Seeded toeval. De stand leeft in de spelstatus, dus een hervat spel loopt identiek door.
export function makeRng(holder) {
  const next = () => {
    let t = (holder.rng = (holder.rng + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rng = {
    next,
    int: n => Math.floor(next() * n),
    pick: a => a[Math.floor(next() * a.length)],
    gauss: (sd = 1) => sd * Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next()),
    shuffle(a) {
      a = [...a];
      for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
      return a;
    },
    weighted(items, w) {
      const ws = items.map(w); let r = next() * ws.reduce((s, x) => s + x, 0);
      for (let i = 0; i < items.length; i++) if ((r -= ws[i]) <= 0) return items[i];
      return items[items.length - 1];
    },
    poisson(l) { const L = Math.exp(-l); let k = 0, p = 1; do { k++; p *= next(); } while (p > L); return k - 1; },
  };
  return rng;
}
