// Squelette du skieur : on calcule quelques points clés, la cinématique inverse place genoux et coudes.
import { M, ik2, norm, cross, dot, lerp, clamp, sat } from './math.js';

const J = { hipL: [-0.1, 0.9, 0], kneeL: [-0.12, 0.5, -0.01], ankL: [-0.12, 0.12, 0.01], shL: [-0.185, 1.385, 0], elL: [-0.385, 1.19, 0], wrL: [-0.56, 1.0, -0.03] };
for (const k of Object.keys(J)) J[k.slice(0, -1) + 'R'] = [-J[k][0], J[k][1], J[k][2]];
const Z = [0, 0, 1], HA = (s) => [s * 0.35, 0.25, 1];
const SEG = [[[0, 0.9, 0], [0, 1.06, 0], Z], [[0, 1.06, 0], [0, 1.22, 0], Z], [[0, 1.22, 0], [0, 1.46, 0], Z], [[0, 1.46, 0], [0, 1.72, 0], Z],
  [J.shL, J.elL, HA(-1)], [J.elL, J.wrL, HA(-1)], [J.shR, J.elR, HA(1)], [J.elR, J.wrR, HA(1)], [J.hipL, J.kneeL, Z], [J.kneeL, J.ankL, Z], [J.hipR, J.kneeR, Z], [J.kneeR, J.ankR, Z],
  [[J.ankL[0], 0, 0], [J.ankL[0], 1, 0], Z], [[J.ankR[0], 0, 0], [J.ankR[0], 1, 0], Z], [[0, 0, 0], [0, 1, 0], Z], [[0, 0, 0], [0, 1, 0], Z]];
const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const inv = (m) => { const t = [m[3], m[7], m[11]]; return [m[0], m[4], m[8], -(m[0] * t[0] + m[4] * t[1] + m[8] * t[2]), m[1], m[5], m[9], -(m[1] * t[0] + m[5] * t[1] + m[9] * t[2]), m[2], m[6], m[10], -(m[2] * t[0] + m[6] * t[1] + m[10] * t[2])]; };
const REST = SEG.map(([a, b, h]) => inv(M.bone(a, b, h)));
const L1 = len(J.hipL, J.kneeL), L2 = len(J.kneeL, J.ankL), A1 = len(J.shL, J.elL), A2 = len(J.elL, J.wrL);
export const TEX_W = 56;

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const rotAx = (v, k, a) => { const c = Math.cos(a), s = Math.sin(a), d = dot(v, k) * (1 - c), x = cross(k, v); return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d]; };

// st : {pos (relatif caméra), psi, pitch, lean, air, cr, flip, v, seed, mode:'ski'|'wait'|'fall'|'cheer', t, wind}
export function pose(st, out, row, pal, lit) {
  const t = st.t, sd = st.seed, up0 = [0, 1, 0], cp = Math.cos(st.psi), sp = Math.sin(st.psi), pit = st.pitch * cp;
  let f = norm([sp, -Math.tan(pit), -cp]), r = norm(cross(f, up0)), u = cross(r, f); let P = st.pos; const wait = st.mode === 'wait' || st.mode === 'cheer', fall = st.mode === 'fall';
  let lean = st.lean, cr = st.cr, bob = 0;
  if (!wait && !fall) bob = Math.sin(t * 11 + sd) * 0.012 * sat(st.v / 15) + Math.sin(t * 23 + sd * 2) * 0.006 * sat(st.v / 12);
  if (fall) { // chute : roulade qui s'amortit
    const e = Math.min(1, st.ft / 1.25), k = 1 - (1 - e) * (1 - e), an = st.side * k * 5.6, ax = norm(add(f, r, 0.6)); const hop = Math.sin(Math.min(1, st.ft / 0.7) * Math.PI) * 0.75; P = add(P, up0, hop + 0.22 * k);
    f = rotAx(f, ax, an); r = rotAx(r, ax, an); u = rotAx(u, ax, an); f = rotAx(f, r, 0.9 * k); u = rotAx(u, r, 0.9 * k); lean = 0; cr = 0.55;
  }
  if (st.flip) { const c = add(P, u, 0.85), a = st.flip; f = rotAx(f, r, a); u = rotAx(u, r, a); P = add(c, u, -0.85); }
  const roll = lean * 0.92, uT = rotAx(u, f, roll), rT = rotAx(r, f, roll), uB = rotAx(u, f, roll * 0.42), rB = rotAx(r, f, roll * 0.42);
  // Pieds : carres dans le virage, ski intérieur légèrement avancé
  const spread = wait ? 0.13 : 0.13 + 0.05 * Math.abs(lean) + 0.05 * st.air, adv = lean * 0.16, inn = Math.abs(lean) * 0.17;
  const feet = [-1, 1].map((s) => { const inside = s * Math.sign(lean) > 0 ? 1 : 0; let p = add(P, r, s * spread); p = add(p, f, s * adv * 0.6 * -1 * -1); p = add(p, uT, 0.012 + inside * inn * 0.22 + (st.air ? 0.05 : 0)); if (fall) p = add(add(p, r, s * 0.22), f, s * 0.25); return p; });
  const crouch = clamp(cr + (st.air ? 0.42 : 0) + Math.abs(lean) * 0.16, 0, 1.1), hipH = (wait ? 0.86 : 0.80) - 0.30 * crouch + bob + (wait ? Math.abs(Math.sin(t * 5.2 + sd)) * 0.05 * (st.mode === 'cheer' ? 1.6 : 1) : 0);
  let pelvis = add(add(P, uT, hipH), f, wait ? 0.02 : -0.10 - 0.16 * crouch), tw = clamp(-lean * 0.35, -0.4, 0.4); const rP = norm(add(rT, f, -tw * 0.5)), fw = wait ? 0.03 : 0.24 + 0.34 * crouch;
  const spU = norm(add(uB, f, fw)), rC = norm(add(rB, f, tw)); let bC = cross(rC, spU); bC = norm([bC[0], bC[1], bC[2]]); const bP = norm(cross(rP, spU));
  const spine = add(pelvis, spU, 0.16), chest = add(add(pelvis, spU, 0.32), f, 0.015), neck = add(chest, norm(add(spU, f, 0.10)), 0.24), hdU = norm(add(add(uB, f, wait ? 0 : 0.06), rB, Math.sin(t * 0.9 + sd) * 0.05)), head = add(neck, hdU, 0.26);
  const bH = norm(cross(norm(add(rB, f, wait ? Math.sin(t * 0.7 + sd) * 0.35 : tw * 0.6)), hdU));
  const bones = new Array(16); const B = (i, a, b, h) => { bones[i] = M.mul(M.bone(a, b, h), REST[i]); };
  B(0, pelvis, spine, bP); B(1, spine, chest, norm(add(bP, bC))); B(2, chest, neck, bC); B(3, neck, head, bH);
  // Jambes
  [0, 1].forEach((i) => {
    const s = i ? 1 : -1, hip = add(add(pelvis, rP, s * 0.1), uT, 0), ank = add(add(feet[i], uT, 0.12), f, -0.01); const [k, a] = ik2(hip, ank, L1, L2, norm(add(add(f, rT, s * 0.12), uT, 0.25)));
    B(8 + i * 2, hip, k, norm(add(add([0, 0, 0], f, -1), uT, 0.35))); B(9 + i * 2, k, a, norm(add(add([0, 0, 0], f, -1), uT, -0.2)));
    const tip = st.air ? 0.16 : 0, sf = norm(add(add(f, uT, tip + (fall ? s * 0.7 : 0)), rT, (wait ? -s * 0.03 : -s * 0.012))), su = norm(cross(rT, sf)); const sk = add(a, su, -0.12); B(12 + i, sk, add(sk, su, 1), norm(add([0, 0, 0], sf, -1)));
    if (st.noski) bones[12 + i] = [0, 0, 0, P[0], 0, 0, 0, P[1], 0, 0, 0, P[2]];
  });
  // Bras : l'un porte le flambeau, l'autre le bâton
  const ts = st.hand || 1, sway = Math.sin(t * 2.1 + sd) * 0.03, C = (x, y, z) => add(add(add(chest, rC, x), spU, y), f, z); let tp, hand2;
  if (wait) { const w = Math.sin(t * 7 + sd); tp = lit ? C(ts * 0.36, 0.34, 0.20) : C(ts * 0.34, 0.02 + 0.02 * w, 0.26); hand2 = C(-ts * (0.40 + 0.10 * w), 0.58 + 0.05 * Math.abs(w), 0.06); if (st.mode === 'cheer' && st.both) tp = C(ts * (0.38 - 0.08 * w), 0.56, 0.05); }
  else if (fall) { tp = C(ts * 0.5, 0.25 + 0.2 * Math.sin(t * 9), 0.2); hand2 = C(-ts * 0.55, 0.35 + 0.2 * Math.cos(t * 8), 0.1); }
  else { tp = C(ts * (0.40 + 0.06 * st.air), 0.36 + sway + 0.10 * st.air - 0.08 * crouch, 0.22); hand2 = C(-ts * (0.44 + 0.14 * st.air), -0.04 + sway * 0.6 + 0.28 * st.air, 0.26 - 0.1 * st.air); }
  [0, 1].forEach((i) => { const s = i ? 1 : -1, sh = add(add(chest, rC, s * 0.185), spU, 0.165), h = s === ts ? tp : hand2; const [e, w] = ik2(sh, h, A1, A2, norm(add(add([0, 0, 0], rC, s * 0.9), spU, -0.8))); B(4 + i * 2, sh, e, norm(add(add([0, 0, 0], f, -1), rC, s * 0.35))); B(5 + i * 2, e, w, norm(add(add([0, 0, 0], f, -1), rC, s * 0.35))); if (s === ts) tp = w; else hand2 = w; });
  const tu = norm(add(add(add([0, 0, 0], up0, 1), rC, ts * 0.16), f, wait ? 0.05 : -0.10 + (st.flip ? 0 : 0))), tax = st.flip || fall ? norm(add(add([0, 0, 0], spU, 1), rC, ts * 0.3)) : tu; const tb = add(tp, tax, 0.03); B(14, tb, add(tb, tax, 1), norm(add([0, 0, 0], f, -1)));
  const pd = wait ? norm(add(add([0, 0, 0], up0, 1), rC, -ts * 0.1)) : norm(add(add(add([0, 0, 0], up0, 0.85), f, 0.75 + 0.3 * st.air), rC, ts * 0.12)); B(15, hand2, add(hand2, pd, 1), norm(add([0, 0, 0], f, -1)));
  if (wait && st.mode !== 'wait') bones[15] = [0, 0, 0, P[0], 0, 0, 0, P[1], 0, 0, 0, P[2]]; if (st.mode === 'wait') { const q = add(add(P, r, -ts * 0.42), up0, 1.0); B(15, q, add(q, up0, 1), norm(add([0, 0, 0], f, -1))); }
  if (st.notorch) bones[14] = [0, 0, 0, P[0], 0, 0, 0, P[1], 0, 0, 0, P[2]];
  // Écriture dans la texture : 3 texels par os, puis flambeau et couleurs
  let o = row * TEX_W * 4; for (let b = 0; b < 16; b++) { const m = bones[b]; for (let k = 0; k < 12; k++) out[o++] = m[k]; }
  const tipP = add(tb, tax, 0.50); out[o++] = tipP[0]; out[o++] = tipP[1]; out[o++] = tipP[2]; out[o++] = lit;
  for (let k = 0; k < 5; k++) { out[o++] = pal[k][0]; out[o++] = pal[k][1]; out[o++] = pal[k][2]; out[o++] = 1; }
  return { tip: tipP, neck: add(add(neck, spU, 0.02), bC, 0.10), back: bC, feet, r: rT, f, u: uT };
}

// Garde-robe : laine de deux tons, bonnet, écharpe, pantalon (valeurs linéaires)
const hex = (h) => [1, 3, 5].map((i) => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));
export const WARDROBE = [
  ['#b3262a', '#f3e6cf', '#b3262a', '#e0a63a', '#2c3140'], ['#e2ad3b', '#2b3a55', '#2b3a55', '#c4452f', '#3a3532'], ['#1f5a4e', '#f1e2c4', '#c4452f', '#f1e2c4', '#29303a'],
  ['#23406e', '#e9e4d8', '#e9e4d8', '#c4452f', '#39404d'], ['#ece2cd', '#a33327', '#a33327', '#23406e', '#4a3a30'], ['#6d2b45', '#f0cfa8', '#e2ad3b', '#6d2b45', '#2b2f3c'],
  ['#c8622b', '#f6e8d2', '#1f5a4e', '#f6e8d2', '#2d3340'], ['#4d7fa3', '#f4efe4', '#b3262a', '#4d7fa3', '#333846'], ['#3d3a4f', '#e59a4c', '#e59a4c', '#e9e4d8', '#4b4038'],
].map((r) => r.map(hex));
export const palette = (i) => WARDROBE[((i % WARDROBE.length) + WARDROBE.length) % WARDROBE.length];
