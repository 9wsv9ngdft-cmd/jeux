// Règles du jeu et glisse. Aucun dessin ici : la simulation publie des événements que l'image, le son et l'interface écoutent.
import { clamp, lerp, sat, damp, sstep } from './math.js';
import { CHUNK, NIGHT, ZONES } from './mountain.js';

const G = 15.5, JUMP = 6.3, PATH = 1024, STEP = 0.16;
export const HEAT_MAX = 38, FEVER = 6;
const wrap = (a) => { while (a > Math.PI) a -= 6.283185; while (a < -Math.PI) a += 6.283185; return a; };
const SOLID = { chalet: 3.5, mazot: 2.5, chapel: 4.2, bigfir: 2.0, hut: 1.5 };

export class Sim {
  constructor(mtn, pals) {
    this.m = mtn; this.pals = pals || [0, 1, 2]; this.P = {}; for (const k of ['d', 'x', 'y', 's', 'psi', 'lean', 'pitch', 'air', 'cr', 'flip']) this.P[k] = new Float64Array(PATH);
    this.ev = []; this.fallen = []; this.t = 0; this.score = 0; this.over = false; this.running = false;
    this.heat = 0; this.fever = 0; this.inv = 0; this.slow = 0; this.combo = 0; this.comboT = 0; this.gust = 0; this.gustT = 9; this.gustDir = 1; this.shield = 0;
    this.stats = { embers: 0, graze: 0, jumps: 0, air: 0, recruits: 0, line: this.pals.length, gates: 0, missed: 0, over: 0, snowmen: 0, flips: 0, fevers: 0, crashes: 0, dist: 0, clean: 0, zone: 0, night: 0, streak: 0 };
    this.cleanFrom = 0; this.zoneK = 0; this.count = 0; this.av = null; this.avDone = -1;
    const s = 6; this.L = { x: mtn.cx(s), s, y: 0, vy: 0, v: 0, psi: 0, dir: 0, om: 0, lean: 0, air: false, airT: 0, coy: 0, cr: 0, flip: 0, flipV: 0, pitch: 0, buf: 0, edge: 0 };
    this.L.y = mtn.height(this.L.x, s);
    // Au départ, la file attend côte à côte, puis s'étire dans la pente
    this.line = this.pals.map((p, i) => { const k = Math.ceil(i / 2), x = this.L.x + (i % 2 ? -1 : 1) * 1.75 * k, q = s - 0.55 * k; return { id: this.count++, pal: p, join: i ? 0 : 1, seed: (p * 7.31) % 6.28, from: { x, y: mtn.height(x, q), s: q, psi: (i % 2 ? 1 : -1) * 0.12 } }; }); this.seedPath();
  }
  seedPath() {
    // La file attend, en ligne, au-dessus du départ
    this.pd = 0; this.pn = 0; const L = this.L, m = this.m;
    for (let i = 400; i >= 0; i--) { const s = L.s - i * STEP, x = m.cx(Math.max(0, s)) + Math.sin((L.s - s) * 0.16) * 1.5 * sstep(0, 6, L.s - s), y = m.height(x, s); this.push(x, y, s, 0, 0, m.slope(Math.max(0, s)), 0, 0, 0, i === 400 ? 0 : STEP); }
  }
  push(x, y, s, psi, lean, pitch, air, cr, flip, dd) {
    this.pd += dd; const i = this.pn % PATH, P = this.P; P.d[i] = this.pd; P.x[i] = x; P.y[i] = y; P.s[i] = s; P.psi[i] = psi; P.lean[i] = lean; P.pitch[i] = pitch; P.air[i] = air; P.cr[i] = cr; P.flip[i] = flip; this.pn++;
  }
  sample(d, o) {
    const P = this.P, last = this.pn - 1, first = Math.max(0, this.pn - PATH + 1); let i = last - Math.floor((this.pd - d) / STEP); i = clamp(i, first, last - 1);
    while (i > first && P.d[i % PATH] > d) i--; while (i < last - 1 && P.d[(i + 1) % PATH] < d) i++;
    const a = i % PATH, b = (i + 1) % PATH, w = P.d[b] - P.d[a], t = w > 1e-6 ? sat((d - P.d[a]) / w) : 0;
    for (const k in P) o[k] = P[k][a] + (P[k][b] - P[k][a]) * t; if (Math.abs(P.flip[b] - P.flip[a]) > 2) o.flip = 0; return o;
  }
  get gap() { return Math.max(2.35, 3.1 - 0.035 * this.line.length); }
  speedAt(s) { return Math.min(29, 14.2 + 7.6 * (1 - Math.exp(-s / 1050)) + 1.5 * (s / NIGHT)); }
  objs(s, a, b, f) { for (let c = Math.floor((s - a) / CHUNK); c <= Math.floor((s + b) / CHUNK); c++) { if (c < 0) continue; for (const o of this.m.chunk(c).o) if (o.s > s - a && o.s < s + b) f(o); } }
  ground(x, s) {
    let y = this.m.height(x, s);
    this.objs(s, 8, 1, (o) => { if (o.t === 'ramp') { const u = (s - o.s) / o.len; if (u > 0 && u < 1) { const w = 1 - sstep(o.w - 0.15, o.w + 0.35, Math.abs(x - o.x)); y += o.h * Math.pow(u, 1.55) * w; } } });
    return y;
  }
  emit(t, p) { this.ev.push({ t, ...p }); }

  step(dt, inp) {
    if (!this.running || this.over) { this.t += dt; this.tickFallen(dt); return; }
    this.t += dt; const L = this.L, m = this.m, n = this.line.length;
    this.inv = Math.max(0, this.inv - dt); if (this.fever > 0) { this.fever -= dt; if (this.fever <= 0) { this.fever = 0; this.inv = Math.max(this.inv, 0.9); this.emit('feverEnd'); } }
    this.comboT -= dt; if (this.comboT <= 0) this.combo = 0;
    const cx = m.cx(L.s), hw = m.at('hw', L.s), ice = m.at('ice', L.s), wind = m.at('wind', L.s), e = L.x - cx, over = Math.abs(e) - hw, tau = Math.atan(m.tan(L.s + 5));
    // --- Cap : le pouce donne un angle par rapport à la piste
    let rel = clamp(inp.steer, -1, 1) * 1.0; if (over > -0.5) rel = lerp(rel, -Math.sign(e) * 0.75, sat((over + 0.5) * 0.17));
    const err = wrap(tau + rel - L.psi), auth = L.air ? 0.45 : 1; const omT = clamp(err * 6.4, -3.2, 3.2) * auth;
    L.om = damp(L.om, omT, lerp(19, 9, ice), dt); L.psi = wrap(L.psi + L.om * dt);
    const grip = L.air ? 0.7 : lerp(15, 1.9, Math.pow(ice, 1.4)); L.dir += wrap(L.psi - L.dir) * (1 - Math.exp(-grip * dt)); L.dir = wrap(L.dir);
    // rafales
    if (wind > 0.5) { this.gustT -= dt; if (this.gustT < 0) { this.gustT = 8 + 7 * Math.abs(Math.sin(this.t * 3.7)); this.gustDir = Math.sin(this.t * 12.9) > 0 ? 1 : -1; this.gust = 1; this.emit('gust', { dir: this.gustDir }); } }
    this.gust = Math.max(0, this.gust - dt / 2.4); const push = this.gustDir * Math.sin(Math.PI * this.gust) * 2.3 * (L.air ? 1.3 : 1);
    // --- Vitesse
    const c = Math.cos(L.psi - tau), vt = this.speedAt(L.s) * (this.fever > 0 ? 1.2 : 1) * (0.6 + 0.4 * c * c) * (over > 1 ? 0.72 : 1), dv = vt - L.v;
    if (!L.air) L.v += clamp(dv, -8 * dt, (L.v < 8 ? 7 : 4.2) * dt); L.v = Math.max(0, L.v);
    const dx = (L.v * Math.sin(L.dir) + push) * dt, ds = Math.max(0, L.v * Math.cos(L.dir)) * dt; L.x += dx; L.s += ds;
    // --- Sol, sauts
    L.buf = inp.jump ? 0.14 : Math.max(0, L.buf - dt); const gy = this.ground(L.x, L.s), vyG = (gy - L.y) / Math.max(dt, 1e-4); L.cr = Math.max(0, L.cr - dt * 2.6);
    if (!L.air) {
      const yb = L.y + L.vy * dt - 0.5 * G * dt * dt;
      if (L.buf > 0) { L.vy = Math.max(L.vy, clamp(vyG, -7, 4)) + JUMP; L.air = true; L.airT = 0; L.buf = 0; L.jumped = true; L.y += L.vy * dt; this.stats.jumps++; this.emit('jump', { x: L.x, y: L.y, s: L.s }); }
      else if (gy < yb - 0.02 && L.vy - vyG > 1.6) { L.air = true; L.airT = 0; L.jumped = false; L.vy -= G * dt; L.y = yb; if (L.vy > 1.2) this.emit('jump', { x: L.x, y: L.y, s: L.s, ramp: 1 }); }
      else { L.y = gy; L.vy = damp(L.vy, clamp(vyG, -14, 10), 28, dt); }
    } else {
      L.airT += dt; L.vy -= G * dt; L.y += L.vy * dt;
      if (L.buf > 0 && L.airT > 0.1 && !L.flipV && L.y - gy > 0.55) { L.flipV = 1; L.buf = 0; this.emit('flip'); }
      if (L.flipV) { const f = L.flip; L.flip += dt * 12.2; if (L.flip >= 6.2832) { L.flip = 0; L.flipV = 0; L.flips = (L.flips || 0) + 1; } }
      if (L.y <= gy && L.airT > 0.04) this.land(gy, vyG);
    }
    L.pitch = damp(L.pitch, L.air ? clamp(-L.vy * 0.045, -0.4, 0.55) : m.slope(L.s) - (gy - m.height(L.x, L.s) > 0.02 ? 0.28 : 0), 12, dt);
    L.lean = damp(L.lean, L.air ? L.om * 0.10 : clamp(Math.atan((L.om * L.v) / 13), -0.95, 0.95), 11, dt); L.edge = L.air ? 0 : Math.abs(wrap(L.psi - L.dir)) * 1.2 + Math.abs(L.lean) * 0.9;
    const moved = Math.hypot(dx, ds); this.acc = (this.acc || 0) + moved; if (this.acc >= STEP) { this.push(L.x, L.y, L.s, L.psi, L.lean, L.pitch, L.air ? 1 : 0, L.cr, L.flip, this.acc); this.acc = 0; }
    // --- Points : un par mètre et par flambeau
    this.score += ds * n * (this.fever > 0 ? 2 : 1); this.stats.dist = L.s; this.stats.clean = Math.max(this.stats.clean, L.s - this.cleanFrom);
    const zk = m.zoneRaw(L.s); if (zk.k !== this.zoneK) { this.zoneK = zk.k; this.stats.zone = Math.max(this.stats.zone, zk.k); this.stats.night = zk.night; this.emit('zone', { k: zk.k, i: zk.i, night: zk.night, nom: zk.z.nom }); }
    for (const f of this.line) if (f.join < 1) { const sl = this.slot(this.line.indexOf(f)); if (sl.s > f.from.s - 5) f.join = Math.min(1, f.join + dt / 1.15); }
    this.avalanche(dt); if (!this.over) this.touch(dt); this.tickFallen(dt);
  }
  // Avalanche : elle avale la queue de la file quand on perd du temps à carver
  avalanche(dt) {
    const L = this.L, n = this.line.length; let A = this.av;
    if (!A) { const z = this.m.slide(L.s); if (z && L.s > z.a && L.s < z.b - 60 && this.avDone !== z.a) { this.avDone = z.a; const tail = L.s - (n - 1) * this.gap; A = this.av = { s: Math.min(L.s - 44, tail - 24), end: z.b, t: 0, k: 0, out: 0, lost: 0 }; this.emit('avalanche'); } else return; }
    A.t += dt; if (A.out) { A.out += dt; A.s += Math.max(0, 1 - A.out / 1.6) * this.speedAt(L.s) * dt; A.k = Math.max(0, A.k - dt * 0.9); if (A.out > 2.4) this.av = null; return; }
    A.s += this.speedAt(L.s) * Math.min(1.0, 0.7 + A.t * 0.25) * dt; const tail = L.s - (n - 1) * this.gap, room = tail - A.s; A.k += (clamp(1 - room / 26, 0.12, 1) - A.k) * (1 - Math.exp(-dt * 3));
    if (room < 0.5) { const q = this.member(n - 1, {}); A.lost++; A.s -= 4.5; if (n > 1) { this.line.pop(); this.emit('swallow', { x: q.x, y: q.y, s: q.s, left: n - 1 }); } else { this.line.length = 0; this.over = true; this.stats.crashes++; this.emit('swallow', { x: q.x, y: q.y, s: q.s, left: 0 }); this.emit('over', { k: 'avalanche' }); return; } }
    if (L.s > A.end) { A.out = 0.001; this.emit('avalancheEnd', { lost: A.lost }); this.stats.slides = (this.stats.slides || 0) + 1; this.bonus(A.lost ? 'Avalanche passée' : 'Avalanche semée', A.lost ? 15 : 40, 3); }
  }
  land(gy, vyG) {
    const L = this.L, imp = clamp(vyG, -20, 5) - L.vy, bad = L.flipV && L.flip < 3.9; L.y = gy; L.air = false; L.vy = clamp(vyG, -12, 6); L.cr = clamp(0.25 + imp * 0.07, 0.3, 1);
    const T = L.airT, fl = L.flips || 0; this.stats.air = Math.max(this.stats.air, T); this.emit('land', { imp, x: L.x, y: gy, s: L.s, air: T }); L.flips = 0; const half = L.flipV; L.flip = 0; L.flipV = 0;
    if (bad && this.fever <= 0 && this.inv <= 0) { this.crash({ t: 'flip', x: L.x, s: L.s, y: gy }); return; }
    const k = fl + (half && !bad ? 1 : 0); if (k > 0) { this.stats.flips += k; this.bonus(k > 1 ? 'Double salto' : 'Salto', 30 * k, 3 * k); } else if (T > 1.05) this.bonus('Grand saut', 15, 1);
  }
  bonus(txt, pts, heat) { const p = Math.round(pts * this.line.length); this.score += p; if (heat) this.addHeat(heat); this.emit('bonus', { txt, pts: p }); }
  addHeat(k) {
    if (this.fever > 0) return; this.heat += k;
    if (this.heat >= HEAT_MAX) { this.heat = 0; this.fever = FEVER; this.stats.fevers++; this.emit('fever'); }
  }
  slot(i, o) { return this.sample(this.pd + (this.acc || 0) - i * this.gap, o || (this._o = this._o || {})); }
  // Position affichée d'un skieur de la file
  member(i, o) {
    const f = this.line[i], L = this.L;
    if (i === 0) { o.x = L.x; o.y = L.y; o.s = L.s; o.psi = L.psi; o.lean = L.lean; o.pitch = L.pitch; o.air = L.air ? 1 : 0; o.cr = L.cr; o.flip = L.flip; return o; }
    this.slot(i, o);
    if (f.join < 1) { const t = f.join * f.join * (3 - 2 * f.join), a = f.from; for (const k of ['x', 'y', 's', 'psi']) o[k] = lerp(a[k], o[k], t); o.lean *= t; o.flip = 0; if (f.join > 0 && f.join < 1) o.y = Math.max(o.y, this.m.height(o.x, o.s)); o.wait = 1 - t; } else o.wait = 0;
    return o;
  }

  touch(dt) {
    const L = this.L, safe = this.fever > 0 || this.inv > 0; let hit = null;
    this.objs(L.s, 5, 6, (o) => {
      if (hit || o.gone) return; const dx = L.x - o.x, dz = L.s - o.s, d = Math.hypot(dx, dz), h = L.y - o.y;
      switch (o.t) {
        case 'ember': {
          if (o.got) return; const mag = this.fever > 0 ? 5.5 : 2.5, dy = L.y + 0.9 - (o.y + o.h);
          if (d < mag && Math.abs(dy) < 2.2) { const k = 1 - Math.exp(-dt * (this.fever > 0 ? 16 : 9)); o.x += dx * k; o.s += dz * k; o.y += dy * k * 0.8; }
          if (d < 1.25 && Math.abs(dy) < 1.5) { o.got = o.gone = 1; this.stats.embers++; this.combo++; this.comboT = 1.3; this.score += 5; this.addHeat(1); this.emit('ember', { x: o.x, y: o.y + o.h, s: o.s, combo: this.combo }); }
          return;
        }
        case 'recruit': if (!o.lit && d < 2.75 && Math.abs(h) < 3) {
          o.lit = o.gone = 1; this.line.push({ id: this.count++, pal: o.pal, join: 0, seed: (o.pal * 7.31) % 6.28, from: { x: o.x, y: o.y, s: o.s, psi: 0 } });
          this.stats.recruits++; this.stats.line = Math.max(this.stats.line, this.line.length); this.score += 50; this.emit('recruit', { x: o.x, y: o.y, s: o.s, n: this.line.length });
        } return;
        case 'gate': if (!o.done && dz >= 0) {
          o.done = 1; if (Math.abs(dx) < o.hw + 0.4) {
            o.lit = 1; this.stats.gates++; this.stats.streak++; const p = (o.big ? 150 : 50) * this.line.length; this.score += p; this.addHeat(4); this.emit('gate', { x: o.x, y: o.y, s: o.s, n: this.stats.gates, pts: p, big: o.big, o });
          } else { this.stats.missed++; this.stats.streak = 0; this.emit('missed', {}); }
        } return;
        case 'snowman': if (d < o.r + 0.6 && h < 1.5) { o.gone = 1; this.stats.snowmen++; this.emit('snowman', { x: o.x, y: o.y, s: o.s }); this.bonus('Bonhomme de neige', 8, 2); } return;
        case 'tree': {
          const r = o.r + 0.3; if (d < r && h < o.H * 0.55) { hit = o; return; }
          if (!o.gz && dz > 0.1 && dz < 1.6 && Math.abs(dx) < 1.75 && h < o.H * 0.5) { o.gz = 1; o.sh = 1; this.stats.graze++; this.score += 10 * this.line.length; this.addHeat(1); this.emit('graze', { x: o.x, y: o.y, s: o.s, o, dx }); }
          return;
        }
        case 'rock': if (d < o.r * 0.86 + 0.22 && h < o.sc * 0.62) hit = o; return;
        case 'slab': if (d < o.r * 0.78 + 0.2 && h < o.sc * 0.62) hit = o; return;
        case 'serac': if (d < o.r * 0.92 + 0.2 && h < o.sc * 1.9) hit = o; return;
        case 'log': case 'woodpile': if (Math.abs(dz) < 0.5 && L.x > o.x0 - 0.25 && L.x < o.x1 + 0.25) { const top = o.t === 'log' ? 0.5 : 0.85; if (L.y - this.m.height(L.x, L.s) < top) hit = o; else if (!o.jp) { o.jp = 1; this.stats.over++; this.bonus('Franchi', 10, 1); } } return;
        case 'crev': { const u = (L.x - o.x0) / (o.x1 - o.x0); if (u > 0 && u < 1) { const w = o.w * 0.5 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(2 * u - 1), 3))); if (Math.abs(dz) < w - 0.25) { if (!L.air) hit = o; else if (!o.jp) { o.jp = 1; this.stats.over++; this.bonus('Crevasse franchie', 15, 2); } } } return; }
        case 'hole': if (d < o.r * 0.8) { if (!L.air) hit = o; else if (!o.jp) { o.jp = 1; this.stats.over++; this.bonus('Franchi', 10, 1); } } return;
        default: if (SOLID[o.t] && d < SOLID[o.t] + 0.3) hit = o;
      }
    });
    if (hit) { if (safe) { const w = hit.t === 'crev' || hit.t === 'hole' || hit.t === 'log' || hit.t === 'woodpile'; if (w && !L.air) { L.vy = Math.max(0, L.vy) + 6.6; L.air = true; L.airT = 0; } else if (!hit.sm) { hit.sm = 1; if (hit.t === 'tree') hit.sh = 1.6; this.emit('smash', { k: hit.t, x: hit.x, y: hit.y, s: hit.s, o: hit }); } } else this.crash(hit); }
  }
  // Chute : le premier tombe, entraîne parfois les suivants, et le flambeau passe au premier skieur encore debout
  crash(o) {
    const L = this.L, n = this.line.length, lost = Math.min(n, 1 + Math.floor((n - 1) * (0.18 + 0.03 * Math.min(3, this.stats.night)))), sink = o.t === 'crev' || o.t === 'hole' ? 1 : 0; this.stats.crashes++; this.cleanFrom = L.s; this.combo = 0; if (o.t === 'tree') { o.sh = 2; o.sm = 1; }
    const q = {}; for (let i = 0; i < lost; i++) { const f = this.line[i]; this.member(i, q); this.fallen.push({ pal: f.pal, seed: f.seed, x: q.x, y: q.y, s: q.s, v: L.v * (0.6 - 0.08 * i), dir: q.psi, psi: q.psi, t: -0.09 * i, k: o.t, side: (L.x > o.x ? 1 : -1) * (i % 2 ? -1 : 1), sink: i ? 0 : sink }); }
    this.emit('crash', { k: o.t, x: L.x, y: L.y, s: L.s, lost, left: n - lost, o }); L.flip = 0; L.flipV = 0; L.flips = 0;
    if (n - lost <= 0) { this.line.length = 0; this.over = true; this.emit('over', { k: o.t }); return; }
    const p = this.slot(lost, {}); this.line.splice(0, lost); this.pn -= Math.max(1, Math.floor((this.gap * lost) / STEP)); this.pd = p.d; this.acc = 0; this.line[0].join = 1;
    L.x = p.x; L.s = p.s; L.y = this.m.height(p.x, p.s); L.psi = L.dir = p.psi; L.lean = p.lean; L.om = 0; L.air = false; L.vy = 0; L.v = Math.max(9, L.v * 0.8); this.inv = 1.7; this.emit('pass', { n: this.line.length });
  }
  tickFallen(dt) {
    for (const f of this.fallen) { f.t += dt; if (f.t < 0) { f.gy = f.y; continue; } const k = Math.exp(-dt * (f.sink ? 5 : 2.4)); f.v *= k; f.x += Math.sin(f.dir) * f.v * dt + f.side * f.v * 0.25 * dt; f.s += Math.cos(f.dir) * f.v * dt; f.gy = this.m.height(f.x, f.s); f.y = f.gy - (f.sink ? Math.min(6, f.t * f.t * 6) : 0); }
    while (this.fallen.length && this.L.s - this.fallen[0].s > 60) this.fallen.shift();
  }
}
// Pilote automatique : parties simulées et démonstration
export function autopilot(sim, skill = 1) {
  const L = sim.L, m = sim.m, look = 7 + L.v * 0.42, s = L.s + look; let tx = m.safe(s), jump = false;
  sim.objs(L.s, 0, 26, (o) => { if (o.t === 'recruit' && !o.lit && o.s - L.s > 1) tx = o.s - L.s < look + 4 ? o.x - (o.side || 0) * 1.2 : tx; if (o.t === 'gate' && !o.done && o.s - L.s < look + 6) tx = o.x; });
  const lead = L.v * 0.32; sim.objs(L.s, 0, 9, (o) => { if (o.t === 'log' || o.t === 'crev' || o.t === 'woodpile') { const inx = L.x > o.x0 - 0.6 && L.x < o.x1 + 0.6; if (inx && o.s - L.s < lead + (o.w || 0) * 0.5 && !L.air) jump = true; } });
  const want = Math.atan2(tx - L.x, look) - Math.atan(m.tan(L.s + 5)); return { steer: clamp((want * 1.45) / 1.0, -1, 1) * skill, jump };
}
