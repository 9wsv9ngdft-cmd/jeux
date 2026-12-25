// Caméra : derrière la file, elle recule et s'élève à mesure que les flambeaux se rassemblent.
import { lerp, sat, damp, clamp } from './math.js';
export class Rig {
  constructor() { this.c = { x: 0, y: 0, s: 0, yaw: 0, pitch: -0.3, roll: 0, fov: 1.15, vx: 0, vy: 0, vz: 0 }; this.first = true; this.shake = 0; this.yaw = 0; this.fy = 0; this.big = 0; this.kick = 0; this.off = { x: 0, y: 0, s: 0 }; }
  jolt(k) { this.shake = Math.min(1.2, this.shake + k); }
  fovFor(aspect) { return clamp(2 * Math.atan(0.335 / aspect), 0.80, 1.30); }
  place(p, look, dt, k) {
    const c = this.c, ox = c.x, oy = c.y, os = c.s; if (this.first) { Object.assign(c, p); this.first = false; } else { c.x = damp(c.x, p.x, k, dt); c.y = damp(c.y, p.y, k * 0.9, dt); c.s = damp(c.s, p.s, k * 3, dt); }
    const dx = look.x - c.x, dy = look.y - c.y, ds = look.s - c.s, h = Math.hypot(dx, ds); c.yaw = Math.atan2(dx, ds); c.pitch = Math.atan2(dy, h); if (dt > 0) { c.vx = (c.x - ox) / dt; c.vy = (c.y - oy) / dt; c.vz = -(c.s - os) / dt; }
  }
  run(sim, dt, aspect, t) {
    const L = sim.L, m = sim.m, c = this.c, n = sim.line.length; this.big = damp(this.big, sat((n - 1) / 11), 0.9, dt || 1); const want = Math.atan(m.tan(L.s + 13)); this.yaw = this.first ? want : damp(this.yaw, want * 0.92 + L.psi * 0.05, 2.6, dt);
    const gy = m.height(L.x, L.s) * 0.35 + L.y * 0.65; this.fy = this.first ? gy : damp(this.fy, gy, L.air ? 6 : 15, dt); this.av = damp(this.av || 0, sim.av && !sim.av.out ? 1 : 0, 1.6, dt); const slope = m.slope(L.s + 4), D = lerp(10.2, 15.2, this.big) + 3.2 * this.av, H = lerp(4.9, 7.6, this.big) + 1.7 * this.av; const f = [Math.sin(this.yaw), Math.cos(this.yaw)], wide = aspect > 0.9 ? 0.86 : 1;
    const side = 1.7 * Math.sin(t * 0.13 + 0.6) + clamp(-L.lean * 1.4, -1, 1); const p = { x: L.x - f[0] * D * wide + f[1] * side, s: L.s - f[1] * D * wide - f[0] * side }; p.y = Math.max(this.fy + H * wide + slope * D * 0.62, m.height(p.x, p.s) + 2.4); const A = 12.5, lk = { x: L.x * 0.75 + m.cx(L.s + A) * 0.25 + f[0] * A * 0.75, s: L.s + f[1] * A }; lk.y = this.fy - slope * A + lerp(1.0, 0.5, this.big);
    const oy = c.y, ox = c.x, os = c.s; if (this.first) { c.x = p.x; c.y = p.y; c.s = p.s; this.first = false; } else { c.x = damp(c.x, p.x, 7.5, dt); c.y = damp(c.y, p.y, 9, dt); c.s = damp(c.s, p.s, 26, dt); }
    if (dt > 0) { c.vx = (c.x - ox) / dt; c.vy = (c.y - oy) / dt; c.vz = -(c.s - os) / dt; }
    const dx = lk.x - c.x, ds = lk.s - c.s; c.yaw = Math.atan2(dx, ds); c.pitch = Math.atan2(lk.y - c.y, Math.hypot(dx, ds)); c.roll = damp(c.roll || 0, clamp(-L.lean * 0.055, -0.05, 0.05), 4, dt); this.kick = damp(this.kick, sat((L.v - 13) / 14) + (sim.fever > 0 ? 0.55 : 0), 2, dt); c.fov = this.fovFor(aspect) + 0.075 * this.kick; this.jitter(dt, t, sim.av ? sim.av.k : 0);
  }
  jitter(dt, t, av = 0) { const c = this.c; this.shake = Math.max(0.42 * av, this.shake - dt * 1.9); const k = this.shake * this.shake; if (k > 0) { c.pitch += Math.sin(t * 61) * 0.020 * k; c.yaw += Math.sin(t * 53 + 1) * 0.017 * k; c.roll += Math.sin(t * 47 + 2) * 0.02 * k; } }
  title(sim, dt, aspect, t) {
    const m = sim.m, L = sim.L, sw = Math.sin(t * 0.16), wide = aspect > 0.9, back = wide ? 8.5 : 12.4; const p = { x: m.cx(0) + 0.32 * sw, s: L.s - back, y: 0 }; p.y = m.height(m.cx(0), L.s - back) + (wide ? 5.0 : 7.4) + 0.10 * Math.sin(t * 0.23); const lk = { x: m.cx(20), s: L.s + 15, y: 0 }; lk.y = m.height(lk.x, lk.s) + (wide ? 1.0 : 1.3); this.place(p, lk, dt, 2.2); this.c.roll = 0; this.c.fov = this.fovFor(aspect); this.yaw = Math.atan(m.tan(L.s + 13)); this.fy = L.y; this.kick = 0; this.big = sat((sim.line.length - 1) / 11);
  }
  over(sim, dt, aspect, t, k) {
    const f = sim.fallen[sim.fallen.length - 1] || sim.L, m = sim.m, a = 0.5 + t * 0.10, r = 7.6 + k * 0.5; const p = { x: f.x + Math.sin(a) * r * 0.75, s: f.s - Math.cos(a * 0.6) * r, y: 0 }; p.y = m.height(p.x, p.s) + 3.3 + Math.min(3, k * 0.28); this.place(p, { x: f.x, s: f.s + 5, y: f.y + 0.7 }, dt, 1.5); this.c.roll = damp(this.c.roll, 0, 2, dt); this.c.fov = damp(this.c.fov, this.fovFor(aspect), 2, dt); this.jitter(dt, t);
  }
}
