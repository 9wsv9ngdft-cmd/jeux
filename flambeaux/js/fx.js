import { lerp } from './math.js';
// Particules : étincelles, poudreuse, fumée. Positions en monde (x, y, s).
export class Fx {
  constructor() { this.sp = []; this.pf = []; }
  clear() { this.sp.length = 0; this.pf.length = 0; }
  spark(x, y, s, vx, vs, up = 0) { if (this.sp.length > 380) this.sp.shift(); const a = Math.random() * 6.28, k = Math.random(); this.sp.push({ x, y, s, vx: vx + Math.cos(a) * 0.9 * k, vy: 1.1 + 2.0 * k + up * 2.2 * Math.random(), vs: vs + Math.sin(a) * 0.9 * k, t: 0, l: 0.45 + 0.9 * Math.random(), r: 0.012 + 0.014 * Math.random() }); }
  burst(x, y, s, n, v = 4, up = 3) { for (let i = 0; i < n; i++) { if (this.sp.length > 380) this.sp.shift(); const a = Math.random() * 6.28, k = 0.3 + 0.7 * Math.random(); this.sp.push({ x, y, s, vx: Math.cos(a) * v * k, vy: up * k + Math.random() * 1.5, vs: Math.sin(a) * v * k, t: 0, l: 0.5 + 0.9 * Math.random(), r: 0.014 + 0.018 * Math.random() }); } }
  puff(x, y, s, vx, vy, vs, r, l, o, gy) { if (this.pf.length > 230) this.pf.shift(); this.pf.push({ x, y, s, vx, vy, vs, r, l, o, t: 0, a: Math.random() * 6.28, w: (Math.random() - 0.5) * 1.2, k: (Math.random() * 4) | 0, gy: gy === undefined ? y - 0.2 : gy }); }
  spray(x, y, s, psi, lean, v, dt, k) { const e = Math.abs(lean), sd = -Math.sign(lean); this.acc = (this.acc || 0) + dt * (8 + 52 * e) * k * Math.min(1, v / 14); while (this.acc > 1) { this.acc--; const f = 0.35 + 0.65 * Math.random(); const cx = Math.cos(psi), sx = Math.sin(psi); this.puff(x + cx * sd * 0.22 + (Math.random() - 0.5) * 0.2, y + 0.06, s - sx * sd * 0.22 - Math.random() * 0.5, cx * sd * (1.4 + 3.6 * e) * f + sx * v * 0.42, (0.9 + 2.3 * e) * f, -sx * sd * (1.4 + 3.6 * e) * f + Math.cos(psi) * v * 0.42, 0.09 + 0.17 * Math.random(), 0.42 + 0.42 * Math.random(), 0.20 + 0.26 * e, y); } }
  boom(x, y, s, n, r = 0.7, v = 3, o = 0.65) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, k = Math.random(); this.puff(x + Math.cos(a) * r * 0.5, y + 0.2 + k * r, s + Math.sin(a) * r * 0.5, Math.cos(a) * v * k, 0.8 + v * 0.55 * Math.random(), Math.sin(a) * v * k, r * (0.6 + 0.8 * Math.random()), 0.45 + 0.5 * Math.random(), o, y); } }
  shed(x, y, s, H, n) { for (let i = 0; i < n; i++) { const h = H * (0.15 + 0.6 * Math.random()), w = 0.18 * H * (1 - h / H); this.puff(x + (Math.random() - 0.5) * w * 2, y + h, s - 0.5 - Math.random() * 0.8, (Math.random() - 0.5) * 0.8, -0.6 - 1.4 * Math.random(), (Math.random() - 0.5) * 0.6, 0.26 + 0.34 * Math.random(), 0.7 + 0.7 * Math.random(), 0.36, y); } }
  smoke(x, y, s) { this.puff(x, y, s, 0.35 + 0.2 * Math.random(), 0.9, 0.05, 0.42, 5.5, 0.17, y - 5); }
  // Avalanche : les deux talus se déversent vers la piste, et la poudreuse remonte derrière la file
  slide(A, sim, dt, camS) {
    const m = sim.m, L = sim.L, v = sim.speedAt(L.s), R = Math.random; this.av = (this.av || 0) + dt * (A.out ? 18 : 62 + 30 * A.k);
    while (this.av > 1) {
      this.av--; const sd = R() < 0.5 ? -1 : 1; if (this.pf.length > 226) this.pf.splice(0, 6);
      if (R() < 0.8 && !A.out) { const s = L.s + 5 + 48 * Math.pow(R(), 0.8), hw = m.at('hw', s), x = m.cx(s) + sd * (hw + 2 + 15 * R() * R()), y = m.height(x, s); this.puff(x, y + 1 + 1.5 * R(), s, -sd * (4 + 7 * R()) * (0.5 + 0.7 * A.k), -0.5 + 1.5 * R(), v * (0.45 + 0.4 * R()), 1.5 + 2.4 * R() * R() + 0.8 * R(), 1.2 + 1.0 * R(), 0.95, y - 1.5); this.pf[this.pf.length - 1].k += 10; }
      else { const s = Math.max(A.s, (camS || L.s - 14) + 4 + 5 * R()), x = L.x + (R() - 0.5) * 13, y = m.height(x, s); this.puff(x, y + 0.3 + R(), s, (R() - 0.5) * 2, 0.8 + 1.8 * R(), v * 0.97, 0.9 + 1.2 * R(), 0.8 + 0.7 * R(), 0.10 + 0.42 * A.k, y); }
      this.pf[this.pf.length - 1].d = 0.3;
    }
  }
  step(dt, m, wind) {
    for (let i = this.sp.length - 1; i >= 0; i--) { const p = this.sp[i]; p.t += dt; if (p.t > p.l) { this.sp[i] = this.sp[this.sp.length - 1]; this.sp.pop(); continue; } const k = Math.exp(-dt * 1.6); p.vx = p.vx * k + (wind[0] * wind[1] * 2 + (Math.random() - 0.5) * 9) * dt; p.vs = p.vs * k + (Math.random() - 0.5) * 9 * dt; p.vy = p.vy * Math.exp(-dt * 0.9) + (Math.random() - 0.35) * 5 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.s += p.vs * dt; }
    for (let i = this.pf.length - 1; i >= 0; i--) { const p = this.pf[i]; p.t += dt; if (p.t > p.l) { this.pf[i] = this.pf[this.pf.length - 1]; this.pf.pop(); continue; } const k = Math.exp(-dt * (p.d || (p.l > 4 ? 0.3 : 2.4))); p.vx = p.vx * k + wind[0] * wind[1] * 1.5 * dt; p.vs *= k; p.vy = p.vy * k - (p.l > 4 ? -0.05 : 1.5) * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.s += p.vs * dt; p.a += p.w * dt; }
  }
  emitTo(R, cam) {
    const cx = cam.x, cy = cam.y, cs = cam.s; for (const p of this.sp) { const u = p.t / p.l, s = cs - p.s, i = (1 - u) * (1 - u) * 9 * (0.6 + 0.4 * Math.sin(p.t * 40 + p.x)); R.put('spark', p.x - cx, p.y - cy, s, p.r, (p.vx - cam.vx * 0.0) * 0.012, p.vy * 0.012, -p.vs * 0.012, i); }
    const L = this.pf.map((p) => [p, p.s - cs]).filter((q) => q[1] > 0.6).sort((a, b) => b[1] - a[1]); for (const [p] of L) { const u = p.t / p.l, r = p.r * (1 + (p.l > 4 ? 3.2 : 1.9) * Math.sqrt(u)), o = p.o * Math.min(1, u * (p.k > 9 ? 5 : 9)) * Math.pow(1 - u, p.k > 9 ? 0.85 : 1.4); R.put('puff', p.x - cx, p.y - cy, cs - p.s, r, p.a, o, p.k, p.gy - cy); }
  }
}
