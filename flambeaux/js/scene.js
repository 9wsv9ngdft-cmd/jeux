// Traduit la simulation en listes d'instances pour le moteur : arbres, objets, skieurs, flammes, traces.
import { pose, palette } from './skier.js';
import { CHUNK } from './mountain.js';
// Au loin, les flancs redescendent vers la vallée (même calcul que dans le sol) : ce qui est posé dessus suit
const sink = (q, m, dz) => { if (q.wh === undefined) { const b = Math.max(0, Math.abs(q.x - m.cx(q.s)) - m.at('hw', q.s) + 3); q.wh = (m.at('bank', q.s) * b * b) / (b + 9); } const u = sstep(150, 292, dz); return q.wh * u * u; };
import { clamp, lerp, sat, sstep, damp, noise2 } from './math.js';

const PROP = { log: 1, woodpile: 1, snowman: 1, chalet: 1, mazot: 1, chapel: 1, hut: 1 };
export class Scene {
  constructor(R, fx) { this.R = R; this.fx = fx; this.sc = new Map(); this.tmp = {}; this.hit = 0; }
  // Une trace : deux rails qui suivent les skis, enregistrés au fil de la descente
  reset(m) { this.tr = []; this.sc.clear(); this.m = m; }
  addTrack(id, x, s, psi, w, on, heat) { let t = this.tr.find((q) => q.id === id); if (!t) this.tr.push((t = { id, p: [] })); const p = t.p, l = p[p.length - 1]; if (l && Math.hypot(l.x - x, l.s - s) < 0.22) return; p.push({ x, s, psi, w, on, h: heat }); if (p.length > 190) p.splice(0, 40); }

  build(sim, cam, t, dt, env, o) {
    const R = this.R, m = sim.m, fx = this.fx, cx = cam.x, cy = cam.y, cz = -cam.s, L = sim.L; R.begin(); const fever = sim.fever > 0 ? Math.min(1, sim.fever * 2) : 0; const flameK0 = 1 + 0.75 * fever;
    const fz = o.focus || L; R.maps(fz.x, fz.s, fz.wide); const night = 1 - sat((env.up[2] - 0.15) * 2.4), lampK = lerp(0.35, 1, night), flameK = flameK0 * lerp(0.42, 1, night);
    // --- Terrain visible
    const lead = { d: L.s - cam.s, x: (L.x - cx) / Math.max(4, L.s - cam.s) }; // les arbres qui masquent le meneur s'effacent
    const c0 = Math.floor((cam.s - 14) / CHUNK), c1 = Math.floor((cam.s + (o.far || 300)) / CHUNK), ground = []; const kx = R.tanX * 1.06, F = R.F, Rg = R.R;
    const seen = (x, y, z, r) => { const d = x * F[0] + y * F[1] + z * F[2], l = x * Rg[0] + z * Rg[2]; return d > -r && Math.abs(l) < d * kx + r * 1.35 + 1; };
    for (let ci = c0; ci <= c1; ci++) {
      ground.push(R.chunkMesh(m, ci)); if (ci < -1) continue;
      for (const q of m.chunk(ci).o) {
        if (q.gone && q.t !== 'gate') continue; const x = q.x - cx, z = -q.s - cz, dz = -z, y = q.y - cy - (dz > 150 ? sink(q, m, dz) : 0);
        if (q.t === 'tree') {
          if (q.sh > 0) { q.sh = Math.max(0, q.sh - dt * 1.4); } const big = q.H; if (seen(x, y, z, big * 0.32)) { let f = 0; if (dz > 1 && dz < lead.d - 0.8 && !o.free) { const gap = Math.abs(x / dz - lead.x) * dz - big * 0.17; f = 1 - sstep(0.1, 1.8, gap); } q.fd = (q.fd || 0) + (f - (q.fd || 0)) * Math.min(1, dt * 9); R.put('tree', x, y, z, big, q.v, q.ph, q.sh, q.fd * 0.86); }
          if (dz > -46 && dz < 92 && Math.abs(x) < 58) R.put('treeS', x, y, z, big, q.v, q.ph, 0, 0); const dd = Math.abs(x - R.lmC[0]) + Math.abs(z - R.lmC[1] - 14); if (dd < 34) R.occ.push([x, z, 0.30 + 0.062 * big, big * 0.42, dd]); if (Math.abs(x - R.tmC[0]) < 17 && Math.abs(z - R.tmC[1]) < 17) R.put('blob', x, z, 0.16 * big + 0.4, 1, 1, 1, 0, q.v === 7 ? 0.35 : 0.8);
          continue;
        }
        if (q.t === 'ramp') { if (dz < 260 && dz > -20) { R.extraMesh(q, m); R.ramps.push(q); for (const sd of [-1, 1]) { const lx = x + sd * (q.w + 0.12), lz = z - q.len + 0.1, ly = m.height(q.x + sd * (q.w + 0.1), q.s + q.len) - cy + q.h * 0.62; R.model('pole', lx, ly - 0.55, lz, 0.52, 0); R.put('glow', lx, ly + 0.92, lz, 0.55, 5 * lampK, 1.9 * lampK, 0.5 * lampK, 1); R.light(lx, lz, 1.5 * lampK, 5.5); } } continue; }
        if (q.t === 'crev' || q.t === 'hole') { if (dz < 260 && dz > -20) { R.extraMesh(q, m); R.crevs.push(q); } continue; }
        if (q.t === 'ember') { if (dz > 190 || dz < -12) continue; const b = Math.sin(t * 2.6 + q.i * 0.9) * 0.10, yy = y + q.h + b, fl = 0.85 + 0.15 * Math.sin(t * 13 + q.i * 3), fd = 1 - sstep(130, 190, dz), f = o.flame.l; R.put('glow', x, yy, z, 0.62, f[0] * 7.5 * fl * fd, f[1] * 7.5 * fl * fd, f[2] * 7.5 * fl * fd, 1); if (dz < 60) { R.light(x, z, 0.55 * fl, 4.2); if (m.at('ice', q.s) > 0.85) R.put('glowR', x, y - q.h - b, z, 0.62, f[0] * 1.3 * fl, f[1] * 1.3 * fl, f[2] * 1.3 * fl, 1); } continue; }
        if (q.t === 'recruit') continue; const rr = { rock: 2.4 * (q.sc || 1), serac: 3 * (q.sc || 1), chalet: 8, chapel: 16, bigfir: 12, gate: 9, log: 6 }[q.t] || 3; const vis = seen(x, y, z, rr); if (!vis && (dz < -40 || dz > 60)) continue;
        if ((q.t === 'rock' || q.t === 'serac' || q.t === 'slab') && Math.abs(x - R.lmC[0]) + Math.abs(z - R.lmC[1] - 14) < 32) R.occ.push([x, z, q.r * 0.8, q.t === 'rock' ? 1.6 * q.sc : 2.4 * (q.sc || 1), Math.abs(x - R.lmC[0]) + Math.abs(z - R.lmC[1] - 14)]);
        if (q.t !== 'gate' && q.r && Math.abs(x - R.tmC[0]) < 17 && Math.abs(z - R.tmC[1]) < 17) R.put('blob', x, z, q.r * 1.35, 1, 1, 1, 0, 0.75);
        switch (q.t) {
          case 'rock': R.model('rock' + q.v, x, y - 0.12 * q.sc, z, q.sc, q.rot); break;
          case 'serac': R.model('serac' + q.v, x, y - 0.25 * q.sc, z, q.sc, q.rot); break;
          case 'slab': R.model('slab' + q.v, x, y - 0.05, z, q.sc, q.rot); break;
          case 'log': { const w = q.x1 - q.x0, sl = (m.height(q.x1, q.s) - m.height(q.x0, q.s)) / w; const n = Math.max(1, Math.round(w / 5)); for (let i = 0; i < n; i++) { const xx = lerp(q.x0, q.x1, (i + 0.5) / n); R.model('log', xx - cx, m.height(xx, q.s) - cy - 0.02, z, 1.18, i * 0.09 - 0.04, (w / n) / 1.18 * 1.04); } break; }
          case 'woodpile': { const w = q.x1 - q.x0, n = Math.max(1, Math.round(w / 1.05)); for (let i = 0; i < n; i++) { const xx = lerp(q.x0, q.x1, (i + 0.5) / n); R.model('woodpile', xx - cx, m.height(xx, q.s) - cy - 0.05, z, 1, 0.03 * Math.sin(i * 9), 1); } break; }
          case 'gate': this.gate(q, x, y, z, m, cx, cy, t, dt, o, lampK, env); break;
          case 'lamp': R.model('lamp', x, y, z, 1.05, 0.5 * q.sd); if (dz < 170) { R.put('glow', x, y + 2.15, z + 0.12, 1.5, 1.5 * lampK, 0.62 * lampK, 0.17 * lampK, 0); R.light(x, z, 4.2 * lampK, 10.5); } break;
          case 'chalet': case 'mazot': case 'hut': case 'chapel': {
            const sc = q.t === 'chapel' ? 1.0 : 1; R.model(q.t, x, y - (q.t === 'hut' ? 0.05 : 0.25), z, sc, q.rot, 1, 0, 1, ...(SHUT[(q.v || 0) % 3])); if (dz < 130) { const fx_ = Math.sin(q.rot), fz_ = Math.cos(q.rot), D = q.t === 'chalet' ? 6.2 : q.t === 'hut' ? 1.6 : 3.2; R.light(x + fx_ * D, z + fz_ * D, (q.t === 'chalet' ? 6 : 2.6) * lampK, 12); if (q.t === 'chalet') { R.put('glow', x + fx_ * 5.2, y + 3.2, z + fz_ * 5.2, 5.5, 0.30 * lampK, 0.13 * lampK, 0.036 * lampK, 0); if (dz > 0 && dz < 120 && Math.random() < dt * 1.1) fx.smoke(q.x + Math.cos(q.rot) * 2 - Math.sin(q.rot) * 1.6, q.y + 8.3, q.s + Math.cos(q.rot) * 1.6 + Math.sin(q.rot) * 2); } } break;
          }
          case 'bigfir': { R.put('tree', x, y - 0.3, z, 17, 0, 0.4, 0, 0); if (dz > -46 && dz < 92) R.put('treeS', x, y - 0.3, z, 17, 0, 0.4, 0, 0); for (let i = 0; i < 46; i++) { const h = 0.6 + (i / 46) * 15.4, a = i * 2.4 + 0.3, rr2 = 3.5 * Math.pow(1 - h / 17.6, 0.85); const px = x + Math.cos(a) * rr2, pz = z + Math.abs(Math.sin(a)) * rr2 * 0.9 + 0.35, tw = 0.6 + 0.4 * Math.sin(t * (1.2 + (i % 5) * 0.4) + i * 2.1); const c = [[6, 2.4, 0.6], [6, 0.7, 0.45], [5, 3.6, 1.6], [1.0, 3.2, 1.6]][i % 4]; R.put('glow', px, y + h, pz, 0.42, c[0] * tw, c[1] * tw, c[2] * tw, 1); } R.put('glow', x, y + 17.0, z + 0.3, 1.5, 7, 4.2, 1.6, 1); R.light(x, z + 3, 9, 13); break; }
          default: if (PROP[q.t]) R.model(q.t, x, y - 0.04, z, 1, q.rot || 0);
        }
      }
    }
    // --- Skieurs
    const list = []; const n = sim.line.length; const q = this.tmp;
    for (let i = 0; i < n; i++) { sim.member(i, q); const f = sim.line[i]; if (q.s < cam.s - 3.5 && i > 0 && !o.showAll) { f.off = true; if (q.s < cam.s - 26) break; } else f.off = false; list.push({ f, i, x: q.x, y: q.y, s: q.s, psi: q.psi, lean: q.lean, pitch: q.pitch, air: q.air, cr: q.cr, flip: q.flip, wait: q.wait || 0, lit: 1, mode: sim.running ? 'ski' : 'wait', v: L.v }); }
    for (const f of sim.fallen) if (f.s > cam.s - 6) list.push({ f: { pal: f.pal, seed: f.seed, id: 'f' }, x: f.x, y: f.y, s: f.s, psi: f.psi, lean: 0, pitch: m.slope(f.s), air: 0, cr: 0, flip: 0, lit: Math.max(0, 1 - f.t * 0.9), mode: 'fall', v: f.v, ft: f.t, side: f.side, fallen: 1 });
    for (let ci = Math.max(0, c0); ci <= Math.min(c1, c0 + 5); ci++) for (const r of m.chunk(ci).o) {
      if (r.t === 'recruit' && !r.gone && r.s > cam.s - 5 && r.s < cam.s + 170) { list.push({ f: { pal: r.pal, seed: r.pal % 6.28, id: 'r' }, x: r.x, y: r.y, s: r.s, psi: -r.side * 0.95 + Math.PI * (r.side > 0 ? -0.35 : 0.35), lean: 0, pitch: 0, air: 0, cr: 0.05, flip: 0, lit: 0, mode: 'wait', v: 0 }); const x = r.x - cx, y = r.y - cy, z = -r.s - cz, fd = 1 - sstep(120, 165, -z); this.flag(x - r.side * -0.95, y, z - 0.5, t, r.pal); R.put('glow', x, y + 1.75 + 0.06 * Math.sin(t * 3), z + 0.1, 1.05, 0.9 * fd * o.flame.l[0] * 1.6, 0.9 * fd * o.flame.l[1] * 1.6, 0.9 * fd * o.flame.l[2] * 1.6, 0); R.light(x, z, 1.4 + 0.5 * Math.sin(t * 4 + r.s), 5.5); }
      if (r.t === 'gate' && r.big && r.s < cam.s + 150 && r.s > cam.s - 6) for (let i = 0; i < 8; i++) { const sd = i % 2 ? 1 : -1, xx = r.x + sd * (r.hw + 2.0 + (i >> 1) * 1.05), ss = r.s - 4 + (i >> 1) * 2.3; list.push({ f: { pal: i * 5 + 2, seed: i * 1.7, id: 'v' }, x: xx, y: m.height(xx, ss), s: ss, psi: -sd * 1.5, lean: 0, pitch: 0, air: 0, cr: 0, flip: 0, lit: 0, mode: 'cheer', v: 0, noski: true, notorch: true }); }
    }
    let k = 0; const fl = o.flame.l;
    for (const e of list) {
      if (k >= 40) break; const pos = [e.x - cx, e.y - cy, -e.s - cz]; const pal = palette(e.f.pal), hand = Math.floor(e.f.seed * 10) % 3 === 0 ? -1 : 1; if (e.f.off) { R.light(pos[0], pos[2], 3.9 * flameK, 12.5); continue; }
      const st = { pos, psi: e.psi, pitch: e.pitch, lean: e.lean, air: e.air, cr: e.cr, flip: e.flip, v: e.v, seed: e.f.seed, mode: e.wait > 0.02 && e.wait < 1 ? 'ski' : e.wait >= 1 ? 'wait' : e.mode, t: t + e.f.seed, ft: e.ft, side: e.side, hand, noski: e.noski, notorch: e.notorch, both: 1 };
      const out = pose(st, R.bones, k, pal, e.lit * flameK * (0.92 + 0.08 * Math.sin(t * 17 + e.f.seed * 9))); k++;
      if (Math.abs(pos[0] - R.tmC[0]) < 16 && Math.abs(pos[2] - R.tmC[1]) < 16) R.put('blob', pos[0], pos[2], e.fallen ? 0.8 : 0.62, Math.cos(e.psi), 0.55, -Math.sin(e.psi), 0, 0.62 * (1 - 0.7 * e.air));
      if (e.lit > 0.01) {
        const tip = out.tip, fk = 0.90 + 0.10 * Math.sin(t * 19 + e.f.seed * 5) + 0.06 * Math.sin(t * 31 + e.f.seed), sz = (0.74 + 0.34 * fever) * e.lit; const lag = clamp(e.v * 0.030, 0, 0.75), vx = Math.sin(e.psi) * lag, vz = -Math.cos(e.psi) * lag; const ax = [-vx + o.wind[0] * o.wind[1] * 0.08, 1, -vz], l = Math.hypot(...ax);
        R.put('flame', tip[0], tip[1] - 0.05, tip[2], sz * fk, ax[0] / l, ax[1] / l, ax[2] / l, e.f.seed); const g = e.lit * flameK * fk; R.put('glow', tip[0], tip[1] + 0.12, tip[2], 1.35 + fever * 0.7, fl[0] * 0.40 * g, fl[1] * 0.40 * g, fl[2] * 0.40 * g, 0); R.light(tip[0], tip[2], 4.4 * g, 12.5 + 3 * fever);
        if (m.at('ice', Math.max(0, e.s)) > 0.85) { const yg = m.height(e.x, e.s) - cy, dy = 2 * (yg - tip[1]); R.put('flameR', tip[0], tip[1] + dy + 0.05, tip[2], sz * fk, ax[0] / l, -ax[1] / l, ax[2] / l, e.f.seed); R.put('glowR', tip[0], tip[1] + dy - 0.12, tip[2], 1.5, fl[0] * 0.20 * g, fl[1] * 0.20 * g, fl[2] * 0.20 * g, 0); }
        if (sim.running && !e.fallen && Math.random() < dt * (3 + e.v * 0.35 + fever * 14)) fx.spark(e.x + tip[0] - pos[0], e.y + tip[1] - pos[1] + 0.1, e.s - (tip[2] - pos[2]), Math.sin(e.psi) * e.v * 0.55, Math.cos(e.psi) * e.v * 0.55);
      }
      if (e.f.id !== 'r' && e.f.id !== 'v' && e.f.id !== 'f' && sim.running) { const on = e.air > 0.5 ? 0 : 1, ic = 1 - 0.62 * m.at('ice', Math.max(0, e.s)); [0, 1].forEach((i) => { const ft = out.feet[i]; this.addTrack(e.f.id * 2 + i, ft[0] + cx, -(ft[2] + cz), e.psi, (0.085 + 0.05 * Math.abs(e.lean)) * (0.35 + 0.65 * ic), on * ic * (0.62 + 0.38 * Math.min(1, Math.abs(e.lean) * 1.6)), fever); });
        if (on && !e.wait && Math.abs(e.lean) > 0.16 && e.v > 6) fx.spray(e.x, e.y, e.s, e.psi, e.lean, e.v, dt, e.i === 0 ? 1 : 0.55); }
      if (e.f.id !== 'v') this.scarf(e, out, pal, t, dt, cx, cy, cz, o);
    }
    if (o.record > cam.s - 4 && o.record < cam.s + 150) for (const sd of [-1, 1]) { const x = m.cx(o.record) + sd * (m.at('hw', o.record) - 0.6); this.flag(x - cx, m.height(x, o.record) - cy, -o.record - cz, t, sd + 2, [0.9, 0.93, 1.0]); }
    // --- Rubans des traces
    this.tracks(sim, cam, R); fx.emitTo(R, cam, t, o.flame);
    // foyers allumés, bougies de la fête
    return { ground, nsk: k, wind: o.wind };
  }
  gate(q, x, y, z, m, cx, cy, t, dt, o, lampK, env) {
    const R = this.R, big = q.big, hw = q.hw; if (q.lit) q.f = Math.min(1, (q.f || 0) + dt * 1.6);
    for (const sd of [-1, 1]) { const px = q.x + sd * hw, py = m.height(px, q.s); R.model('post', px - cx, py - cy, z, big ? 1.22 : 1.0, sd > 0 ? Math.PI : 0); const lx = px - cx - sd * 0.42 * (big ? 1.22 : 1), ly = py - cy + 3.4 * (big ? 1.22 : 1); R.put('glow', lx, ly, z + 0.1, 1.0, 2.2 * lampK, 0.9 * lampK, 0.24 * lampK, 0); R.light(lx, z, 2.6 * lampK, 9);
      if (sd < 0 || big) { const bx = q.x + sd * (hw + 1.75), by = m.height(bx, q.s + 0.4) - cy, bz = z - 0.4, f = q.f || 0, sc = big ? 1.35 : 1.05; R.model('brazier', bx - cx, by - 0.05, bz, sc, sd); const fl = o.flame.l;
        if (f > 0) { const k = f * (0.93 + 0.07 * Math.sin(t * 14 + sd)); for (let i = 0; i < 4; i++) { const a = i * 1.9 + t * 0.4; R.put('flame', bx - cx + Math.cos(a) * 0.20 * sc, by + 1.18 * sc, bz + Math.sin(a) * 0.20 * sc, (i === 0 ? 2.5 : 1.7 + 0.2 * Math.sin(t * 9 + i)) * sc * k, 0.05 * Math.sin(t * 3 + i), 0.99, 0.02, i * 1.37 + sd); } R.put('glow', bx - cx, by + 2.0 * sc, bz, 5.2 * sc, fl[0] * 0.8 * k, fl[1] * 0.8 * k, fl[2] * 0.8 * k, 0); R.light(bx - cx, bz, 22 * k * (big ? 1.5 : 1), 24); if (Math.random() < dt * 26) this.fx.spark(bx + (Math.random() - 0.5) * 0.6, by + cy + 1.8 * sc, q.s, 0, 0, 1); }
        else { R.put('glow', bx - cx, by + 1.25 * sc, bz, 0.8, fl[0] * 0.5, fl[1] * 0.5, fl[2] * 0.5, 0); } } }
    const mid = (m.height(q.x - hw, q.s) + m.height(q.x + hw, q.s)) / 2 - cy; R.model(big ? 'garlandB' : 'garland', x, mid + (big ? 0.95 : 0), z, 1, 0, 1, 0, 0);
  }
  flag(x, y, z, t, pal, c = [1.0, 0.30, 0.05]) { // fanion : orange pour un skieur qui attend, blanc pour ton record
    const R = this.R; R.model('pole', x, y, z, 1.0, 0); const P = []; for (let i = 0; i <= 5; i++) { const u = i / 5, w = Math.sin(t * 6 - u * 5 + pal) * 0.10 * u; const px = x + u * 0.72, pz = z + w, py = y + 2.62 - u * 0.10, h = 0.34 * (1 - u * 0.92); P.push([px, py, pz, px, py - h, pz]); } this.strip(P, c);
  }
  strip(P, c, back) { // bande textile à deux faces
    const S = this.R.sc, A = S.a; const push = (x, y, z, u, nx, ny, nz, v) => { const o = S.n++ * 12; A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = u; A[o + 4] = nx; A[o + 5] = ny; A[o + 6] = nz; A[o + 7] = v; A[o + 8] = c[0]; A[o + 9] = c[1]; A[o + 10] = c[2]; A[o + 11] = 1; }; if (S.n + P.length * 6 > S.cap) return;
    let L = 0; const N = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [p[3] - p[0], p[4] - p[1], p[5] - p[2]]; const n = [t[1] * w[2] - t[2] * w[1], t[2] * w[0] - t[0] * w[2], t[0] * w[1] - t[1] * w[0]], l = Math.hypot(...n) || 1; return n.map((v) => v / l); });
    for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = N[i], k = N[i + 1], v0 = L, v1 = L + d; push(a[0], a[1], a[2], 0, ...n, v0); push(a[3], a[4], a[5], 1, ...n, v0); push(b[0], b[1], b[2], 0, ...k, v1); push(a[3], a[4], a[5], 1, ...n, v0); push(b[3], b[4], b[5], 1, ...k, v1); push(b[0], b[1], b[2], 0, ...k, v1); L = v1; }
  }
  scarf(e, out, pal, t, dt, cx, cy, cz, o) { // écharpe : petite corde de Verlet dans le vent de la course
    const id = e.f.id + '_' + e.f.pal, K = 8, SEG = 0.115; let s = this.sc.get(id); const nx = out.neck[0] + cx, ny = out.neck[1] + cy, nz = out.neck[2] + cz; if (s && Math.hypot(s[0][0] - nx, s[0][1] - ny, s[0][2] - nz) > 3) s = null;
    if (!s) { s = []; for (let i = 0; i < K; i++) s.push([nx + out.back[0] * i * 0.1, ny - i * 0.06, nz + out.back[2] * i * 0.1, nx, ny - i * 0.06, nz]); this.sc.set(id, s); } const h = Math.min(dt, 0.033), vx = Math.sin(e.psi) * e.v, vz = -Math.cos(e.psi) * e.v; s.seen = t; if (this.sc.size > 60) for (const [k, q] of this.sc) if (t - q.seen > 4) this.sc.delete(k);
    const wx = -vx * 0.9 + o.wind[0] * o.wind[1] * 5, wz = -vz * 0.9, g = 9;
    for (let i = 1; i < K; i++) { const p = s[i], fl = Math.sin(t * 17 + i * 1.3 + e.f.seed) * (2 + e.v * 0.55), ax = wx * 1.9 + Math.cos(e.psi) * fl, ay = -g + e.v * 0.52 + Math.cos(t * 13 + i * 1.7) * e.v * 0.25, az = wz * 1.9 + Math.sin(e.psi) * fl; const px = p[0], py = p[1], pz = p[2]; p[0] += (p[0] - p[3]) * 0.86 + ax * h * h; p[1] += (p[1] - p[4]) * 0.86 + ay * h * h; p[2] += (p[2] - p[5]) * 0.86 + az * h * h; p[3] = px; p[4] = py; p[5] = pz; }
    const mx = nx - (s.nx === undefined ? nx : s.nx), my = ny - (s.ny === undefined ? ny : s.ny), mz = nz - (s.nz === undefined ? nz : s.nz); s.nx = nx; s.ny = ny; s.nz = nz; for (let i = 1; i < K; i++) { const p = s[i]; p[0] += mx * 0.93; p[1] += my * 0.8; p[2] += mz * 0.93; p[3] += mx * 0.93; p[4] += my * 0.8; p[5] += mz * 0.93; }
    s[0][0] = nx; s[0][1] = ny; s[0][2] = nz; for (let it = 0; it < 3; it++) for (let i = 1; i < K; i++) { const a = s[i - 1], b = s[i], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1e-4, k = (l - SEG) / l; if (i === 1) { b[0] -= dx * k; b[1] -= dy * k; b[2] -= dz * k; } else { a[0] += dx * k * 0.5; a[1] += dy * k * 0.5; a[2] += dz * k * 0.5; b[0] -= dx * k * 0.5; b[1] -= dy * k * 0.5; b[2] -= dz * k * 0.5; } }
    const P = []; for (let i = 0; i < K; i++) { const p = s[i], tw = Math.sin(t * 4 + i * 0.5 + e.f.seed) * 0.22 * (i / K), w = 0.078 * (i === 0 ? 0.7 : 1), rx = out.r[0] * Math.cos(tw) * w, ry = Math.sin(tw) * w + out.r[1] * Math.cos(tw) * w, rz = out.r[2] * Math.cos(tw) * w; const X = p[0] - cx, Y = p[1] - cy, Zz = p[2] - cz; P.push([X - rx, Y - ry, Zz - rz, X + rx, Y + ry, Zz + rz]); } this.strip(P, pal[3]);
  }
  tracks(sim, cam, R) {
    const A = R.rib.a, cx = cam.x, cz = -cam.s; const v = (x, z, s, d, h) => { const o = R.rib.n++ * 6; A[o] = x; A[o + 1] = z; A[o + 2] = s; A[o + 3] = 0; A[o + 4] = d; A[o + 5] = h; };
    for (const t of this.tr) { const p = t.p; let i0 = p.length - 1; while (i0 > 0 && p[i0].s > R.tmC[1] * -1 + cam.s - 19) i0--; for (let i = i0; i < p.length - 1; i++) { if (R.rib.n + 6 > R.rib.cap) return; const a = p[i], b = p[i + 1]; if (Math.abs(b.s - a.s) > 3) continue; const da = a.on, db = b.on; if (da <= 0 && db <= 0) continue; const dx = b.x - a.x, ds = b.s - a.s, l = Math.hypot(dx, ds) || 1, q = p[Math.min(p.length - 1, i + 2)], dx2 = q.x - b.x, ds2 = q.s - b.s, l2 = Math.hypot(dx2, ds2) || 1; const W = 1.75, nax = (ds / l) * a.w * W, naz = (dx / l) * a.w * W, nbx = ((ds2 / l2) || ds / l) * b.w * W, nbz = ((dx2 / l2) || dx / l) * b.w * W; const ax = a.x - cx, az = -a.s - cz, bx = b.x - cx, bz = -b.s - cz; const age = p.length - i, ha = a.h * Math.max(0, 1 - age / 60), hb = b.h * Math.max(0, 1 - (age - 1) / 60);
      v(ax - nax, az - naz, -1, da, ha); v(ax + nax, az + naz, 1, da, ha); v(bx - nbx, bz - nbz, -1, db, hb); v(ax + nax, az + naz, 1, da, ha); v(bx + nbx, bz + nbz, 1, db, hb); v(bx - nbx, bz - nbz, -1, db, hb); } }
    const lim = sim.L.s - 80; for (let i = this.tr.length - 1; i >= 0; i--) { const p = this.tr[i].p; if (p.length && p[p.length - 1].s < lim) this.tr.splice(i, 1); }
  }
}
const SHUT = [[0.05, 0.16, 0.10], [0.30, 0.035, 0.03], [0.06, 0.12, 0.22]];
