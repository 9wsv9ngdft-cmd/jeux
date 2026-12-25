// La montagne : profil de la piste, relief, zones et placement de tout ce qu'on y croise.
// Aucune dépendance au rendu : ce module tourne aussi dans Node pour les parties simulées.
import { Rng, noise2, lerp, clamp, sat, sstep } from './math.js';

// am : méandres · hw : demi-largeur · bank : talus · und : bosses · wind : neige sculptée
export const ZONES = [
  { id: 'cretes', nom: 'Les Crêtes', len: 520, slope: 0.215, hw: 13, bank: 0.2, und: 0.85, ice: 0, wind: 1, am: 0.9 },
  { id: 'sapins', nom: 'La Sapinière', len: 720, slope: 0.185, hw: 10.5, bank: 0.46, und: 0.55, ice: 0, wind: 0.08, am: 1.05 },
  { id: 'glacier', nom: 'Le Glacier', len: 620, slope: 0.232, hw: 11.5, bank: 0.85, und: 0.6, ice: 0.5, wind: 0.6, am: 0.85 },
  { id: 'lac', nom: 'Le Lac gelé', len: 440, slope: 0.004, hw: 18, bank: 0.05, und: 0, ice: 1, wind: 0.25, am: 0.35 },
  { id: 'village', nom: 'Le Village', len: 460, slope: 0.115, hw: 10, bank: 0.24, und: 0.32, ice: 0, wind: 0, am: 0.7 },
];
export const NIGHT = ZONES.reduce((a, z) => a + z.len, 0);
export const CHUNK = 40, ROWS = 32, DS = 2;
const HALF = [1.2, 2.4, 3.6, 4.8, 6, 7.2, 8.4, 9.6, 10.8, 12, 13.4, 15, 17, 19.5, 23, 27.5, 33, 40, 50, 64, 84, 112];
export const COLS = [...HALF.map((v) => -v).reverse(), 0, ...HALF];

export class Mountain {
  constructor(seed) {
    this.seed = seed >>> 0; const r = new Rng(this.seed ^ 0x51ab); this.ph = Array.from({ length: 12 }, () => r.range(0, 6.283));
    this.n = 0; this.cap = 2048; this.F = {}; for (const k of ['cx', 'base', 'hw', 'bank', 'und', 'ice', 'wind']) this.F[k] = new Float64Array(this.cap);
    this.zones = []; this.chunks = new Map(); this.extend(400);
  }
  // ---- Profil
  zoneRaw(s) {
    s = Math.max(0, s); const night = Math.floor(s / NIGHT); let a = night * NIGHT;
    for (let i = 0; i < ZONES.length; i++) { const z = ZONES[i]; if (s < a + z.len) return { z, i, night, s0: a, s1: a + z.len, k: night * ZONES.length + i }; a += z.len; }
  }
  param(s, key) {
    const c = this.zoneRaw(s), w = 34, d0 = s - c.s0, d1 = c.s1 - s; let v = c.z[key];
    if (d0 < w && c.k > 0) { const p = ZONES[(c.i + 4) % 5][key]; v = lerp(p, v, 0.5 + 0.5 * sstep(0, w, d0)); }
    else if (d1 < w) { const q = ZONES[(c.i + 1) % 5][key]; v = lerp(q, v, 0.5 + 0.5 * sstep(0, w, d1)); }
    return v;
  }
  extend(sMax) {
    const F = this.F, need = Math.ceil(sMax / DS) + 4;
    if (need > this.cap) { while (need > this.cap) this.cap *= 2; for (const k in F) { const a = new Float64Array(this.cap); a.set(F[k]); F[k] = a; } }
    const T = 6.28318, p = this.ph;
    for (let i = this.n; i < need; i++) {
      const s = i * DS, start = sstep(50, 150, s), am = this.param(s, 'am') * start;
      if (i === 0) { F.cx[0] = 0; F.base[0] = 0; } else {
        const d = am * (0.26 * Math.sin((T * s) / 430 + p[0]) + 0.16 * Math.sin((T * s) / 187 + p[1]) + 0.06 * Math.sin((T * s) / 97 + p[2]));
        F.cx[i] = F.cx[i - 1] + d * DS;
        const sl = this.param(s, 'slope'); let g = sl * (1 + start * (0.26 * Math.sin((T * s) / 118 + p[3]) + 0.16 * Math.sin((T * s) / 53 + p[4])));
        F.base[i] = F.base[i - 1] - g * DS;
      }
      for (const k of ['hw', 'bank', 'und', 'ice', 'wind']) F[k][i] = this.param(s, k);
      F.und[i] *= 0.25 + 0.75 * start;
    }
    this.n = Math.max(this.n, need);
  }
  at(key, s) {
    if (s < 0) { const a = this.F[key]; return key === 'base' ? a[0] - (s / DS) * (a[0] - a[1]) : a[0]; }
    const t = s / DS, i = Math.floor(t); if (i + 2 > this.n) this.extend(s + 200); const a = this.F[key]; return a[i] + (a[i + 1] - a[i]) * (t - i);
  }
  cx(s) { return this.at('cx', s); }
  tan(s) { return (this.at('cx', s + 2) - this.at('cx', s - 2)) / 4; }     // dérive latérale de la piste
  slope(s) { return (this.at('base', s - 3) - this.at('base', s + 3)) / 6; }
  height(x, s) {
    const e = x - this.at('cx', s), a = Math.abs(e) - this.at('hw', s), k = this.at('bank', s), u = this.at('und', s);
    let y = this.at('base', s);
    if (u > 0.001) y += u * (noise2(x * 0.047 + 3.1, s * 0.047) * 1.05 + noise2(x * 0.14 + 9.7, s * 0.14) * 0.2);
    if (a > -3) { const b = a + 3; y += (k * b * b) / (b + 9); if (b > 4) y += noise2(x * 0.075, s * 0.075 + 40) * Math.min(1, (b - 4) / 12) * (0.4 + k * 2.2); }
    return y;
  }
  // Couloir d'avalanche : la fin du Glacier, et celle de la forêt à partir de la deuxième nuit
  slide(s) { const c = this.zoneRaw(s); if (!(c.i === 2 || (c.i === 1 && c.night > 0))) return null; const a = c.s1 - 268, b = c.s1 - 42; return s > a - 30 && s < b + 20 ? { a, b, k: sstep(a - 30, a + 20, s) * (1 - sstep(b - 10, b + 20, s)) } : null; }
  // Ligne « sûre » : le jeu garantit qu'elle reste toujours franchissable
  safe(s) {
    const p = this.ph, T = 6.28318, sl = this.slide(s), m = (Math.min(12, this.at('hw', s)) - 3.4) * 0.86 * (sl ? 1 - 0.68 * sl.k : 1);
    return this.cx(s) + m * (0.62 * Math.sin((T * s) / 172 + p[5]) + 0.38 * Math.sin((T * s) / 77 + p[6])) * sstep(20, 70, s);
  }
  difficulty(s) { return Math.min(1.5, s / 3000); }

  // ---- Plan d'une zone : les temps forts, tous les 45 m environ
  zone(k) {
    if (this.zones[k]) return this.zones[k];
    const night = Math.floor(k / 5), i = k % 5; let s0 = night * NIGHT; for (let j = 0; j < i; j++) s0 += ZONES[j].len;
    const z = ZONES[i], s1 = s0 + z.len, r = new Rng(this.seed ^ Math.imul(k + 1, 0x9e3779b1)), ev = []; this.extend(s1 + 80);
    const Z = { k, i, night, z, s0, s1, ev, mid: s0 + z.len * 0.5 };
    const seq = { cretes: 'REJERJEE', sapins: 'EJREJEJR', glacier: 'JEREJEJR', lac: 'EJERJE', village: 'RSEJESRE' }[z.id];
    let s = s0 + (k === 0 ? 62 : 42), n = k === 0 ? 0 : r.int(3);
    while (s < s1 - 34) {
      if (Math.abs(s - Z.mid) < 24) { s = Z.mid + 30; continue; }
      let t = seq[n % seq.length]; if (k === 0 && n < 3) t = 'REJ'[n]; if (t === 'R' && night > 0 && r.chance(night > 1 ? 0.5 : 0.3)) t = 'E'; const sl = this.slide(s); if (sl && sl.k > 0.1 && t !== 'E') t = r.chance(0.35) ? 'E' : ''; 
      if (t === 'R') { let side = r.sign(); ev.push({ t: 'recruit', s, x: this.safe(s) + side * 2.0, side }); }
      if (t === 'E') ev.push({ t: 'arc', s, n: 7 + r.int(4), w: r.range(0.4, 1.5), p: r.range(0, 6) });
      if (t === 'S') ev.push({ t: 'snowman', s, x: this.safe(s) + r.range(-0.6, 0.6) });
      if (t === 'J') this.planJump(z.id, s, r, ev, k);
      s += r.range(41, 51); n++;
    }
    ev.push({ t: 'gate', s: Z.mid, x: this.safe(Z.mid), big: 0 }, { t: 'gate', s: s1 - 10, x: this.cx(s1 - 10), big: i === 4 ? 1 : 0, last: 1, zone: k });
    ev.sort((a, b) => a.s - b.s); return (this.zones[k] = Z);
  }
  planJump(id, s, r, ev, k) {
    const hw = this.at('hw', s), c = this.cx(s), safe = this.safe(s), D = this.difficulty(s);
    if (id === 'cretes' || (id === 'village' && r.chance(0.6)) || (id === 'sapins' && r.chance(0.35))) {
      ev.push({ t: 'ramp', s, x: safe, w: 2.1, len: 6.2, h: id === 'village' ? 1.0 : 1.25 }); ev.push({ t: 'air', s: s + 7, x: safe, n: 5 }); return;
    }
    if (id === 'glacier') {
      const full = D > 0.45 && r.chance(0.35), side = safe > c ? -1 : 1;     // la crevasse laisse un passage du côté sûr
      const a = full ? c - hw - 5 : side > 0 ? safe + 2.6 : c - hw - 5, b = full ? c + hw + 5 : side > 0 ? c + hw + 5 : safe - 2.6;
      ev.push({ t: 'crev', s, x0: a, x1: b, w: r.range(3.6, 4.6) });
      const rx = clamp((a + b) / 2 + r.range(-2, 2), c - hw + 3, c + hw - 3);
      ev.push({ t: 'ramp', s: s - 6.4, x: rx, w: 2.0, len: 4.2, h: 0.85, ice: 1 }, { t: 'air', s: s + 0.5, x: rx, n: 4 }); return;
    }
    if (id === 'lac') {
      const side = safe > c ? -1 : 1, a = side > 0 ? safe + 3.0 : c - hw + 1, b = side > 0 ? c + hw - 1 : safe - 3.0;
      ev.push({ t: 'ridge', s, x0: a, x1: b }); ev.push({ t: 'air', s: s + 0.5, x: (safe + (side > 0 ? a : b)) / 2 + side * 3, n: 3, lo: 1 }); return;
    }
    // tronc couché : un passage au ras, un raccourci en sautant
    const side = safe > c ? -1 : 1, a = side > 0 ? safe + 2.3 : Math.max(c - hw + 0.5, safe - 11.5), b = side > 0 ? Math.min(c + hw - 0.5, safe + 11.5) : safe - 2.3;
    ev.push({ t: id === 'village' ? 'woodpile' : 'log', s, x0: a, x1: b, v: r.int(2) }); ev.push({ t: 'air', s: s + 0.3, x: clamp((a + b) / 2, c - hw + 2, c + hw - 2), n: 4, lo: 1 });
  }

  // ---- Remplissage d'un tronçon de 40 m
  chunk(ci) {
    let C = this.chunks.get(ci); if (C) return C;
    const s0 = ci * CHUNK, s1 = s0 + CHUNK, o = []; C = { ci, s0, s1, o, mesh: null }; this.chunks.set(ci, C); this.extend(s1 + 100);
    const r = new Rng(this.seed ^ Math.imul(ci + 77, 0x85ebca6b));
    const add = (t, x, s, p) => { const q = { t, x, s, y: 0, ...p }; q.y = this.height(x, s); if (q.r > 0.5 && (t === 'rock' || t === 'serac' || t === 'tree')) q.y = Math.min(q.y, this.height(x - q.r * 0.8, s), this.height(x + q.r * 0.8, s)); o.push(q); return q; };
    if (ci >= 0) {
      const za = this.zoneRaw(s0).k, zb = this.zoneRaw(s1 - 0.01).k;
      for (let k = za; k <= zb; k++) for (const e of this.zone(k).ev) if (e.s >= s0 && e.s < s1) this.expand(e, add, r);
    }
    this.scatter(s0, s1, r, o, add); o.sort((a, b) => a.s - b.s); return C;
  }
  expand(e, add, r) {
    const F = 3.1;
    switch (e.t) {
      case 'recruit': add('recruit', e.x, e.s, { side: e.side, pal: r.int(999) }); break;
      case 'arc': for (let i = 0; i < e.n; i++) { const s = e.s - e.n * F * 0.5 + i * F; add('ember', this.safe(s) + Math.sin(i * 0.8 + e.p) * e.w, s, { h: 0.95, i }); } break;
      case 'air': for (let i = 0; i < e.n; i++) { const u = e.n > 1 ? i / (e.n - 1) : 0.5, s = e.s + (i - (e.lo ? e.n / 2 : 0)) * (e.lo ? 2.2 : 3.2); add('ember', e.x, s, { h: e.lo ? 1.2 + 1.0 * Math.sin(u * 3.14) : 2.2 + 1.15 * Math.sin(0.5 + u * 2.4), i, air: 1 }); } break;
      case 'ramp': add('ramp', e.x, e.s, { w: e.w, len: e.len, h: e.h, ice: e.ice || 0 }); break;
      case 'log': add('log', (e.x0 + e.x1) / 2, e.s, { x0: e.x0, x1: e.x1, v: e.v }); break;
      case 'woodpile': add('woodpile', (e.x0 + e.x1) / 2, e.s, { x0: e.x0, x1: e.x1 }); break;
      case 'crev': add('crev', (e.x0 + e.x1) / 2, e.s, { x0: e.x0, x1: e.x1, w: e.w }); break;
      case 'ridge': { const n = Math.max(2, Math.round((e.x1 - e.x0) / 1.9)); for (let i = 0; i < n; i++) add('slab', lerp(e.x0, e.x1, (i + 0.5) / n) + r.range(-0.2, 0.2), e.s + r.range(-0.5, 0.5), { r: 0.95, v: r.int(3), rot: r.range(0, 6.28), sc: r.range(0.85, 1.25) }); break; }
      case 'snowman': add('snowman', e.x, e.s, { r: 0.65, rot: r.range(-0.5, 0.5) }); break;
      case 'gate': add('gate', e.x, e.s, { big: e.big, last: e.last || 0, zone: e.zone, hw: e.big ? 6.5 : 4.6 }); break;
    }
  }
  scatter(s0, s1, r, o, add) {
    const mid = Math.max(0, (s0 + s1) / 2), Z = this.zoneRaw(mid), id = Z.z.id, D = this.difficulty(mid), len = s1 - s0;
    const near = (x, s, d) => o.some((q) => q.t !== 'ember' && Math.abs(q.s - s) < d && Math.abs((q.x0 !== undefined ? clamp(x, q.x0, q.x1) : q.x) - x) < d);
    const evs = []; for (const k of [Z.k - 1, Z.k, Z.k + 1]) if (k >= 0) for (const e of this.zone(k).ev) if (e.s > s0 - 45 && e.s < s1 + 45) evs.push(e);
    const free = (x, s, rad) => {           // rien sur la ligne sûre, ni aux abords des temps forts
      if (s < 34) return false; const ds = Math.abs(x - this.safe(s)), sl = this.slide(s); if (ds < Math.max(1.75, lerp(2.8, 1.95, D)) + (sl ? 1.5 * sl.k : 0) + rad) return false;
      for (const e of evs) {
        if (e.t === 'gate' && Math.abs(e.s - s) < 13 && Math.abs(x - e.x) < 8.5) return false;
        if (e.t === 'ramp' && s > e.s - 12 && s < e.s + 32 && Math.abs(x - e.x) < 3.2 + rad) return false;
        if (e.t === 'recruit' && Math.abs(e.s - s) < 6 && Math.abs(e.x - x) < 2.3 + rad) return false;
        if ((e.t === 'log' || e.t === 'crev' || e.t === 'ridge' || e.t === 'woodpile') && Math.abs(e.s - s) < 8) return false;
      }
      return !near(x, s, 2.4 + rad);
    };
    // obstacles sur la piste
    const put = (t, dens, f) => { let n = dens * len; n = Math.floor(n) + (r.chance(n % 1) ? 1 : 0); for (let i = 0; i < n; i++) for (let k = 0; k < 6; k++) { const s = r.range(s0, s1), hw = this.at('hw', s) - 0.4, x = this.cx(s) + r.range(-hw, hw), p = f(r); if (free(x, s, p.r)) { add(t, x, s, p); break; } } };
    const tree = (v, h) => ({ v, H: h, r: 0.42 + h * 0.012, ph: r.next() * 6.28, sh: 0, fl: 0 });
    const firs = [0, 1, 2, 3, 4];
    if (id === 'cretes') { put('rock', 0.07 + 0.15 * D, () => { const k = r.range(0.75, 1.35); return { r: k * 0.95, sc: k, v: r.int(3), rot: r.range(0, 6.28) }; }); put('tree', 0.03, () => tree(r.chance(0.5) ? 6 : 7, r.range(3.4, 6))); }
    if (id === 'sapins') { put('tree', 0.15 + 0.17 * D, () => tree(r.pick(firs), r.range(7.5, 12))); put('tree', 0.03, () => tree(6, r.range(2.6, 4))); put('rock', 0.02, () => { const k = r.range(0.6, 1.0); return { r: k * 0.95, sc: k, v: r.int(3), rot: r.range(0, 6.28) }; }); }
    if (id === 'glacier') { put('serac', 0.11 + 0.13 * D, () => { const k = r.range(0.8, 1.45); return { r: k * 1.05, sc: k, v: r.int(3), rot: r.range(0, 6.28) }; }); }
    if (id === 'lac') { put('hole', 0.05 + 0.05 * D, () => { const k = r.range(1.2, 1.9); return { r: k, rot: r.range(0, 6.28) }; }); put('slab', 0.07 + 0.07 * D, () => { const k = r.range(0.8, 1.4); return { r: 0.95 * k, sc: k, v: r.int(3), rot: r.range(0, 6.28) }; }); put('hut', 0.022, () => ({ r: 1.5, rot: r.range(-0.6, 0.6) })); }
    if (id === 'village') { put('tree', 0.055 + 0.06 * D, () => tree(r.pick(firs), r.range(6, 9))); put('snowman', 0.02, () => ({ r: 0.65, rot: r.range(-0.6, 0.6) })); }
    // décor hors piste
    const side = (n, f) => { for (let i = 0; i < n; i++) f(r.sign(), r.range(s0, s1)); };
    const off = (s, sd, a, b) => this.cx(s) + sd * (this.at('hw', s) + r.range(a, b));
    const bank = (n, a, b, mk) => side(n, (sd, s) => { const x = off(s, sd, a, a + (b - a) * Math.pow(r.next(), 1.35)); if (s > 24 && !near(x, s, 1.9)) mk(x, s); else if (s <= 24 && Math.abs(x) > 15) mk(x, s); });
    const wood = (n, a, b, lo, hi, set) => bank(n, a, b, (x, s) => { if (noise2(x * 0.035, s * 0.035 + 11) > -0.42) add('tree', x, s, tree(r.pick(set || firs), r.range(lo, hi))); });
    if (id === 'cretes') { const t = sat((mid - Z.s0 - 260) / 260); bank(3, 2, 26, (x, s) => { const k = r.range(0.9, 2.6); add('rock', x, s, { r: k * 0.95, sc: k, v: r.int(3), rot: r.range(0, 6.28) }); }); wood(3 + Math.round(30 * t), 3, 50, 4, 9, [6, 7, 7, 3, 0]); }
    if (id === 'sapins') wood(66, 1.2, 62, 8, 13.5, [0, 1, 2, 3, 4, 5, 0, 1]);
    if (id === 'glacier') { bank(7, 1.5, 34, (x, s) => { const k = r.range(1.3, 3.4); add('serac', x, s, { r: k * 1.05, sc: k, v: r.int(3), rot: r.range(0, 6.28) }); }); bank(3, 3, 30, (x, s) => { const k = r.range(1, 2.4); add('rock', x, s, { r: k * 0.95, sc: k, v: r.int(3), rot: r.range(0, 6.28) }); }); }
    if (id === 'lac') wood(34, 9, 66, 7, 12.5);
    if (id === 'village') {
      const last = Z.s1 - 10;
      for (const sd of [-1, 1]) for (let s = Math.ceil(s0 / 20) * 20; s < s1; s += 20) {
        if (s < Z.s0 + 34) continue; const fin = Math.abs(s - last) < 24; const d = r.range(6.2, 8.5) + (fin ? 3 : 0), x = this.cx(s) + sd * (this.at('hw', s) + d);
        if (fin && s < last && last - s <= 20) { const q = last + (sd < 0 ? 22 : 13); add(sd < 0 ? 'chapel' : 'bigfir', this.cx(q) + sd * (this.at('hw', q) + (sd < 0 ? 6.5 : 3.5)), q, { rot: -sd * 0.5, sd }); continue; }
        if (r.chance(0.84)) add(r.chance(0.68) ? 'chalet' : 'mazot', x, s + r.range(-2.5, 2.5), { rot: (sd < 0 ? 1.57 : -1.57) + r.range(-0.35, 0.35), v: r.int(3), sd });
      }
      for (const sd of [-1, 1]) for (let s = Math.ceil(s0 / 13.34) * 13.34; s < s1; s += 13.34) if (s > Z.s0 + 26) add('lamp', this.cx(s) + sd * (this.at('hw', s) + 1.2), s, { sd });
      wood(26, 13, 60, 7, 12);
    }
  }
  // Maillage d'un tronçon : positions locales, normales, attributs de matière
  grid(ci) {
    const s0 = ci * CHUNK, st = CHUNK / ROWS, nc = COLS.length, W = nc + 2, H = ROWS + 3, X = new Float64Array(W * H), Y = new Float64Array(W * H); this.extend(s0 + CHUNK + 20);
    for (let j = 0; j < H; j++) { const s = s0 + (j - 1) * st, c = this.cx(s); for (let i = 0; i < W; i++) { const e = i === 0 ? COLS[0] - 6 : i === W - 1 ? COLS[nc - 1] + 6 : COLS[i - 1]; X[j * W + i] = c + e; Y[j * W + i] = this.height(c + e, s); } }
    const nv = nc * (ROWS + 1), pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), ext = new Float32Array(nv * 4), y0 = this.at('base', s0), x0 = this.cx(s0); let k = 0;
    for (let j = 1; j <= ROWS + 1; j++) {
      const s = s0 + (j - 1) * st, hw = this.at('hw', s), ice = this.at('ice', s), wind = this.at('wind', s), bk = this.at('bank', s);
      for (let i = 1; i <= nc; i++, k++) {
        const q = j * W + i, gx = (Y[q + 1] - Y[q - 1]) / (X[q + 1] - X[q - 1]), dc = (X[q + W] - X[q - W]) / (2 * st), gs = (Y[q + W] - Y[q - W]) / (2 * st) - gx * dc;
        const l = 1 / Math.hypot(gx, 1, gs); pos[k * 3] = X[q] - x0; pos[k * 3 + 1] = Y[q] - y0; pos[k * 3 + 2] = -(j - 1) * st; nor[k * 3] = -gx * l; nor[k * 3 + 1] = l; nor[k * 3 + 2] = gs * l;
        ext[k * 4] = Math.abs(COLS[i - 1]) - hw; ext[k * 4 + 1] = ice; ext[k * 4 + 2] = wind; ext[k * 4 + 3] = bk;
      }
    }
    return { pos, nor, ext, x0, y0, s0 };
  }
}
export function gridIndex() {
  const nc = COLS.length, a = []; for (let j = 0; j < ROWS; j++) for (let i = 0; i < nc - 1; i++) { const p = j * nc + i; if ((i + j) & 1) a.push(p, p + 1, p + nc, p + 1, p + nc + 1, p + nc); else a.push(p, p + nc + 1, p + nc, p, p + 1, p + nc + 1); }
  return new Uint16Array(a);
}
