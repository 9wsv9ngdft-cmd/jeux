// Petites mathématiques : interpolation, bruit, matrices, quaternions.
export const TAU = Math.PI * 2;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const sstep = (a, b, x) => { x = sat((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export class Rng {
  constructor(seed) { this.s = seed >>> 0; }
  next() {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a, b) { return a + (b - a) * this.next(); }
  int(n) { return Math.floor(this.next() * n); }
  pick(a) { return a[this.int(a.length)]; }
  chance(p) { return this.next() < p; }
  sign() { return this.next() < 0.5 ? -1 : 1; }
}

const hash = (x, y) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
// Bruit de valeur lissé, sortie -1..1
export function noise2(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}

// --- Matrices 4×4, colonne par colonne
export function perspective(out, fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2); out.fill(0);
  out[0] = f / aspect; out[5] = f; out[10] = (far + near) / (near - far); out[11] = -1; out[14] = (2 * far * near) / (near - far);
  return out;
}
export function ortho(out, l, r, b, t, n, f) {
  out.fill(0); out[0] = 2 / (r - l); out[5] = 2 / (t - b); out[10] = -2 / (f - n);
  out[12] = -(r + l) / (r - l); out[13] = -(t + b) / (t - b); out[14] = -(f + n) / (f - n); out[15] = 1; return out;
}
export function mul4(out, a, b) {
  for (let c = 0; c < 4; c++) {
    const x = b[c * 4], y = b[c * 4 + 1], z = b[c * 4 + 2], w = b[c * 4 + 3];
    for (let r = 0; r < 4; r++) out[c * 4 + r] = a[r] * x + a[4 + r] * y + a[8 + r] * z + a[12 + r] * w;
  }
  return out;
}
// Matrice de vue à partir d'axes (droite, haut, arrière) et d'une position
export function viewFrom(out, X, Y, Z, p) {
  out[0] = X[0]; out[4] = X[1]; out[8] = X[2]; out[1] = Y[0]; out[5] = Y[1]; out[9] = Y[2]; out[2] = Z[0]; out[6] = Z[1]; out[10] = Z[2];
  out[3] = out[7] = out[11] = 0; out[15] = 1;
  out[12] = -(X[0] * p[0] + X[1] * p[1] + X[2] * p[2]); out[13] = -(Y[0] * p[0] + Y[1] * p[1] + Y[2] * p[2]); out[14] = -(Z[0] * p[0] + Z[1] * p[1] + Z[2] * p[2]);
  return out;
}
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// --- Matrices 3×4 pour le squelette : [m00..m22 par lignes, tx ty tz], stockées en 12 nombres (lignes)
export const M = {
  id: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0],
  t: (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z],
  rx: (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]; },
  ry: (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]; },
  rz: (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]; },
  mul: (a, b) => {
    const o = new Array(12);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++)
      o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0);
    return o;
  },
  pt: (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3], m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7], m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11]],
  // Base orthonormée dont l'axe Y va de a vers b, Z proche de « hint »
  bone: (a, b, hint) => {
    const y = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); const x = norm(cross(y, hint)); const z = cross(x, y);
    return [x[0], y[0], z[0], a[0], x[1], y[1], z[1], a[1], x[2], y[2], z[2], a[2]];
  },
};
// Genou / coude : point milieu d'une chaîne de deux os
export function ik2(a, c, l1, l2, pole) {
  let d = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; let L = Math.hypot(...d) || 1e-5; const m = (l1 + l2) * 0.999;
  const e = Math.min(L, m); d = [d[0] / L, d[1] / L, d[2] / L];
  const k = clamp((l1 * l1 + e * e - l2 * l2) / (2 * l1 * e), -1, 1), h = l1 * Math.sqrt(Math.max(0, 1 - k * k));
  const pd = dot(pole, d); const p = norm([pole[0] - d[0] * pd, pole[1] - d[1] * pd, pole[2] - d[2] * pd]);
  const mid = [a[0] + d[0] * l1 * k + p[0] * h, a[1] + d[1] * l1 * k + p[1] * h, a[2] + d[2] * l1 * k + p[2] * h];
  return [mid, [a[0] + d[0] * e, a[1] + d[1] * e, a[2] + d[2] * e]];
}
