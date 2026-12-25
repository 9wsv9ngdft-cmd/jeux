// Lumières de la nuit : une ambiance par zone, fondue vers la suivante. Couleurs linéaires, bien au-delà de 1 pour le soleil.
import { lerp, sat, sstep } from './math.js';
import { ZONES } from './mountain.js';
const D = Math.PI / 180, dir = (az, el) => [Math.sin(az * D) * Math.cos(el * D), Math.sin(el * D), -Math.cos(az * D) * Math.cos(el * D)];

const DUSK = {
  top: [0.026, 0.058, 0.215], mid: [0.135, 0.150, 0.40], hor: [0.84, 0.40, 0.235], glow: [1.95, 0.70, 0.20], gdir: dir(-34, 1.5),
  key: [2.35, 1.16, 0.56], kdir: dir(-52, 12), up: [0.066, 0.118, 0.315], dn: [0.105, 0.088, 0.185], cloudA: [0.20, 0.165, 0.30], cloudB: [0.86, 0.42, 0.32],
  fog: 1 / 620, aur: 0, stars: 0.16, moon: 0, pd: [1.55, 0.56, 0.29], pm: [0, 0, 0], pw: [0, 0, 0], pa: [0.046, 0.088, 0.250], haze: [0.44, 0.46, 0.80], top0: 1750, exp: 1.02, sat: 1.12, tint: [1, 1, 1], glint: 5.0, bloom: 0.11, vig: 0.46, snow: 0.35, win: 0.3,
};
const NIGHT_F = {
  top: [0.010, 0.022, 0.085], mid: [0.030, 0.068, 0.20], hor: [0.115, 0.145, 0.30], glow: [0.20, 0.13, 0.22], gdir: dir(-34, 0),
  key: [0.33, 0.48, 0.86], kdir: dir(27, 24), up: [0.034, 0.063, 0.170], dn: [0.030, 0.043, 0.100], cloudA: [0.040, 0.065, 0.145], cloudB: [0.13, 0.185, 0.35],
  fog: 1 / 270, aur: 0, stars: 0.75, moon: 0.9, pd: [0, 0, 0], pm: [0.30, 0.40, 0.66], pw: [0, 0, 0], pa: [0.036, 0.058, 0.135], haze: [0.80, 0.85, 1], top0: 1680, exp: 1.10, sat: 1.06, tint: [0.98, 1, 1.03], glint: 9, bloom: 0.13, vig: 0.50, snow: 1, win: 0.55,
};
const GLACIER = {
  ...NIGHT_F, top: [0.006, 0.016, 0.058], mid: [0.018, 0.048, 0.140], hor: [0.055, 0.110, 0.235], glow: [0.05, 0.08, 0.16], key: [0.46, 0.66, 1.08], kdir: dir(22, 27), up: [0.029, 0.062, 0.155], dn: [0.030, 0.055, 0.125],
  cloudA: [0.030, 0.060, 0.130], cloudB: [0.14, 0.215, 0.38], fog: 1 / 400, aur: 0.12, stars: 1, moon: 1, pm: [0.36, 0.48, 0.76], pa: [0.030, 0.055, 0.125], exp: 1.10, snow: 0.55, win: 0.55,
};
const AURORA = {
  ...NIGHT_F, top: [0.003, 0.010, 0.030], mid: [0.007, 0.026, 0.052], hor: [0.020, 0.062, 0.098], glow: [0, 0.02, 0.02], key: [0.34, 0.52, 0.76], kdir: dir(20, 26), up: [0.022, 0.085, 0.088], dn: [0.018, 0.045, 0.060],
  cloudA: [0.012, 0.045, 0.055], cloudB: [0.045, 0.150, 0.150], fog: 1 / 430, aur: 1, stars: 1, moon: 0.45, pm: [0.17, 0.26, 0.38], pa: [0.022, 0.066, 0.070], exp: 1.22, sat: 1.10, tint: [1, 1, 1], snow: 0.25, win: 0.6,
};
const DAWN = {
  top: [0.045, 0.085, 0.27], mid: [0.165, 0.175, 0.41], hor: [0.74, 0.40, 0.40], glow: [1.10, 0.46, 0.30], gdir: dir(38, 1.5),
  key: [1.75, 0.92, 0.72], kdir: dir(50, 11), up: [0.095, 0.130, 0.290], dn: [0.115, 0.10, 0.175], cloudA: [0.24, 0.22, 0.38], cloudB: [0.88, 0.52, 0.50],
  fog: 1 / 430, aur: 0.05, stars: 0.22, moon: 0, pd: [0, 0, 0], pm: [0, 0, 0], pw: [1.25, 0.62, 0.50], pa: [0.15, 0.17, 0.32], haze: [0.70, 0.66, 0.84], top0: 1760, exp: 1.02, sat: 1.08, tint: [1, 1, 1], glint: 4.5, bloom: 0.12, vig: 0.44, snow: 0.8, win: 0.5,
};
const ENV = [DUSK, NIGHT_F, GLACIER, AURORA, DAWN];
export const moonDir = dir(11, 11.5);

// Chaque nuit a ses aurores : vertes, puis roses, puis bleu glacier, et la lune change avec elles
const NUITS = [
  { au: [[0.10, 1, 0.50], [0.30, 0.35, 1], [0.85, 0.25, 0.75]], lune: [1, 1, 1], up: [1, 1, 1] },
  { au: [[1, 0.30, 0.62], [0.62, 0.25, 1], [0.20, 0.45, 1]], lune: [1.12, 0.84, 0.62], up: [1.5, 0.72, 1.25] },
  { au: [[0.12, 0.80, 1], [0.20, 0.36, 1], [0.60, 0.95, 1]], lune: [0.78, 0.96, 1.15], up: [0.9, 0.95, 1.35] },
];
const cache = {};
export function envAt(m, s) {
  const c = m.zoneRaw(Math.max(0, s)), u = (s - c.s0) / (c.s1 - c.s0), w = c.i === 0 ? 0.62 : 0.55; let a = ENV[c.i], b = a, t = 0;
  // on tient l'ambiance de la zone, puis on glisse vers la suivante sur la fin
  if (u > w) { b = ENV[(c.i + 1) % 5]; t = sstep(w, 1, u) * 0.5; } else if (u < 0.22 && c.k > 0) { b = a; a = ENV[(c.i + 4) % 5]; t = 0.5 + 0.5 * sstep(0, 0.22, u); }
  const o = cache; for (const k in a) { const p = a[k], q = b[k]; o[k] = typeof p === 'number' ? lerp(p, q, t) : [lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)]; }
  // la lumière principale s'éteint puis renaît ailleurs, plutôt que de balayer le ciel
  const same = Math.abs(a.kdir[0] - b.kdir[0]) < 0.2; if (!same) { const f = t < 0.5 ? 1 - sat(t * 2) : sat(t * 2 - 1), src = t < 0.5 ? a : b; o.key = src.key.map((v) => v * f); o.kdir = src.kdir; }
  const l = Math.hypot(...o.kdir); o.kdir = o.kdir.map((v) => v / l); const g = Math.hypot(...o.gdir); o.gdir = o.gdir.map((v) => v / g);
  if (c.night > 0) { const n = Math.min(1, c.night / 3); o.snow = Math.min(1.4, o.snow + 0.35 * n); o.fog *= 1 + 0.35 * n * (c.i === 1 ? 1 : 0.4); }
  const N = NUITS[c.night % 3]; o.au = N.au; o.moonC = N.lune; if (c.night % 3 && o.aur > 0.01) { const k = sat(o.aur); o.up = o.up.map((v, i) => v * lerp(1, N.up[i], k)); o.hor = o.hor.map((v, i) => v * lerp(1, N.up[i], k)); }
  o.zone = c; return o;
}
// Couleurs de flamme : cœur, corps, bord, lumière projetée
export const FLAMES = [
  { id: 'resine', nom: 'Résine', sub: 'La flamme des guides', prix: 0, f: [[1, 0.86, 0.50], [1, 0.42, 0.075], [0.85, 0.10, 0.012]], l: [1.22, 0.50, 0.125] },
  { id: 'cuivre', nom: 'Cuivre', sub: 'Vert de lichen', prix: 120, f: [[0.80, 1, 0.72], [0.12, 0.95, 0.30], [0.015, 0.42, 0.20]], l: [0.20, 1, 0.38] },
  { id: 'strontium', nom: 'Strontium', sub: 'Rouge de détresse', prix: 240, f: [[1, 0.72, 0.66], [1, 0.085, 0.075], [0.62, 0.012, 0.05]], l: [1, 0.15, 0.13] },
  { id: 'potassium', nom: 'Potassium', sub: 'Lilas des glaciers', prix: 400, f: [[1, 0.86, 1], [0.70, 0.30, 1], [0.30, 0.06, 0.72]], l: [0.72, 0.36, 1] },
  { id: 'alcool', nom: 'Génépi', sub: 'Bleu, à peine visible', prix: 600, f: [[0.80, 0.94, 1], [0.10, 0.42, 1], [0.02, 0.10, 0.72]], l: [0.22, 0.52, 1] },
  { id: 'magnesium', nom: 'Magnésium', sub: 'Blanc de midi', prix: 900, f: [[1, 1, 1], [0.86, 0.92, 1], [0.32, 0.42, 0.72]], l: [0.92, 0.96, 1] },
];
