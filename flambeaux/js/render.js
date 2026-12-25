// Chef d'orchestre de l'image : ressources, cartes au sol, ombres, scène, halo, développement.
import { GL } from './gl.js';
import * as S from './shaders.js';
import { ortho, perspective, mul4, viewFrom, norm, cross, dot, clamp, lerp } from './math.js';
import { gridIndex, CHUNK } from './mountain.js';
import { TEX_W } from './skier.js';

const UBO = 26 * 4, NSK = 40;
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas; const G = (this.G = new GL(canvas)), gl = (this.gl = G.gl); this.P = {};
    for (const k of ['terrain', 'tree', 'treeSh', 'prop', 'propSh', 'icep', 'skier', 'skierSh', 'skyMap', 'sky', 'ribbon', 'blob', 'stamp', 'lamp', 'flame', 'glow', 'spark', 'flakes', 'puff', 'scarf', 'crevasse', 'down', 'upsm', 'final', 'unpack']) this.P[k] = G.program(k, S[k].vs, S[k].fs);
    this.ubo = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, this.ubo); gl.bufferData(gl.UNIFORM_BUFFER, UBO * 4, gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.ubo); this.u = new Float32Array(UBO);
    this.fmt = G.halfRT ? gl.RGBA16F : gl.RGBA8; this.scale = 1; this.msaa = 4; this.shSize = 2048; this.V = new Float32Array(16); this.Pm = new Float32Array(16); this.VP = this.u.subarray(0, 16); this.chunks = new Map(); this.pool = {};
  }
  // ---- Chargement
  async load(base, onProgress) {
    const G = this.G, gl = this.gl, T = (this.T = {}), names = ['snow_a', 'snow_b', 'ice', 'rock', 'mats', 'noise', 'pano', 'trees_n', 'trees_c', 'trees_a', 'puff', 'crystals', 'frost', 'jacquard'];
    const size = { snow_a: 210, snow_b: 336, ice: 227, rock: 567, mats: 692, noise: 58, pano: 516, trees_n: 1114, trees_c: 818, trees_a: 227, puff: 49, crystals: 60, frost: 72, jacquard: 1, models: 590 }; const total = Object.values(size).reduce((a, b) => a + b, 0); let done = 0;
    const tick = (n) => { done += size[n]; onProgress && onProgress(done / total); };
    const img = async (n) => { const i = new Image(); i.decoding = 'async'; i.src = base + 'tex/' + n + (n === 'jacquard' ? '.png' : '.webp'); await i.decode(); return i; };
    const models = fetch(base + 'models.json').then((r) => r.json()).then((j) => { tick('models'); return j; });
    const lin = { mips: true, repeat: true, aniso: 4 }, C = gl.RGBA8;
    const unpack = (im, tex, grid, cells, mask, layer) => {
      const src = this._src && this._src.im === im ? this._src.t : G.image(im, { fmt: gl.R8, nearest: true }); if (!this._src || this._src.im !== im) { if (this._src) gl.deleteTexture(this._src.t.tex); this._src = { im, t: src }; }
      const f = G.target(tex, null, layer); G.bind(f); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); if (mask) gl.colorMask(...mask); G.use(this.P.unpack, { uA: src, uGrid: grid, uCell: cells }); G.draw(G.quad); gl.colorMask(true, true, true, true); gl.deleteFramebuffer(f.fbo);
    };
    G.finish(this.P.unpack);
    const jobs = {
      snow_a: (i) => { T.snowA = G.texture({ w: 1024, h: 1024, fmt: C, ...lin }); unpack(i, T.snowA, [2, 2], [0, 1, 2, 3]); G.mip(T.snowA); },
      snow_b: (i) => { T.snowB = G.texture({ w: 1024, h: 1024, fmt: C, ...lin }); unpack(i, T.snowB, [2, 2], [0, 1, 2, 3]); G.mip(T.snowB); },
      ice: (i) => { T.ice = G.texture({ w: 1024, h: 1024, fmt: C, ...lin, aniso: 8 }); unpack(i, T.ice, [2, 2], [0, 1, 2, 3]); G.mip(T.ice); },
      rock: (i) => { T.rock = G.texture({ w: 1024, h: 1024, fmt: C, ...lin }); unpack(i, T.rock, [2, 2], [0, 1, 2, 3]); G.mip(T.rock); },
      noise: (i) => { T.noise = G.texture({ w: 256, h: 256, fmt: C, mips: true, repeat: true }); unpack(i, T.noise, [2, 2], [0, 1, 2, 3]); G.mip(T.noise); },
      puff: (i) => { T.puff = G.texture({ w: 512, h: 512, fmt: C, mips: true }); unpack(i, T.puff, [2, 2], [0, 1, 2, 3]); G.mip(T.puff); },
      pano: (i) => { T.panA = G.texture({ w: 2048, h: 512, fmt: C, mips: true }); unpack(i, T.panA, [2, 4], [0, 1, 2, 3]); G.mip(T.panA); T.panB = G.texture({ w: 2048, h: 512, fmt: C, mips: true }); unpack(i, T.panB, [2, 4], [4, 5, 6, 7]); G.mip(T.panB); },
      mats: (i) => { T.mats = G.texture({ w: 512, h: 512, layers: 8, fmt: C, ...lin }); for (let l = 0; l < 8; l++) { const c = ((l / 4) | 0) * 16 + (l % 4) * 2; unpack(i, T.mats, [8, 4], [c, c + 1, c + 8, c + 9], null, l); } G.mip(T.mats); },
      trees_n: (i) => { this.treeA(); unpack(i, T.treeA, [2, 1], [0, 1, -1, -1], [true, true, false, false]); },
      trees_c: (i) => { this.treeA(); unpack(i, T.treeA, [2, 1], [-1, -1, 0, -1], [false, false, true, false]); T.treeB = G.texture({ w: 2048, h: 2048, fmt: gl.R8, mips: true }); unpack(i, T.treeB, [2, 1], [1, -1, -1, -1]); G.mip(T.treeB); },
      trees_a: (i) => { this.treeA(); unpack(i, T.treeA, [1, 1], [-1, -1, -1, 0], [false, false, false, true]); },
      crystals: (i) => { T.crys = G.image(i, { fmt: gl.R8, mips: true }); }, frost: (i) => { T.frost = G.image(i, { fmt: gl.R8 }); }, jacquard: (i) => { T.jac = G.image(i, { fmt: gl.R8, mips: true, repeat: true }); },
    };
    // les images se téléchargent ensemble, le GPU les reçoit une par une
    const loads = names.map((n) => img(n).then((i) => [n, i])); for (const p of loads) p.catch(() => {});
    for (const p of loads) { const [n, i] = await p; jobs[n](i); tick(n); await new Promise((r) => setTimeout(r, 0)); }
    if (this._src) gl.deleteTexture(this._src.t.tex); this._src = null; G.mip(T.treeA);
    for (const k in this.P) if (!this.P[k].u) G.finish(this.P[k]);
    this.build(await models); this.targets();
  }
  treeA() { if (!this.T.treeA) this.T.treeA = this.G.texture({ w: 2048, h: 2048, fmt: this.gl.RGBA8, mips: true, aniso: 2 }); }
  build(models) {
    const G = this.G, gl = this.gl, dec = (s, T) => new T(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer); this.mdl = {};
    const mk = (d) => {
      const p = dec(d.p, Int16Array), n = dec(d.nr, Int8Array), u = dec(d.u, Int16Array), P = new Float32Array(p.length), U = new Float32Array(u.length); for (let i = 0; i < p.length; i++) P[i] = (p[i] / 32767) * d.s; for (let i = 0; i < u.length; i++) U[i] = (u[i] / 32767) * d.us;
      return [{ data: P, size: 3, loc: 0 }, { data: n, size: 4, loc: 1, type: gl.BYTE, norm: true }, { data: U, size: 2, loc: 2 }, { data: dec(d.m, Uint8Array), size: 4, loc: 3, type: gl.UNSIGNED_BYTE, norm: true }];
    };
    const inst = (name, attrs, idx) => { const buf = G.buffer(new Float32Array(12 * 8), true); this.mdl[name] = { m: G.vao([...attrs, ...[0, 1, 2].map((k) => ({ buf, size: 4, loc: 4 + k, stride: 48, off: k * 16, div: 1 }))], idx), buf, a: new Float32Array(12 * 8), n: 0, cap: 8 }; };
    for (const k in models) if (k !== 'skier') inst(k, mk(models[k]), dec(models[k].f, Uint16Array));
    const sk = models.skier; this.skier = G.vao([...mk(sk), { data: dec(sk.b, Uint8Array), size: 4, loc: 4, type: gl.UNSIGNED_BYTE, int: true }, { data: dec(sk.w, Uint8Array), size: 4, loc: 5, type: gl.UNSIGNED_BYTE, norm: true }], dec(sk.f, Uint16Array));
    this.bones = new Float32Array(TEX_W * NSK * 4); this.boneT = G.texture({ w: TEX_W, h: NSK, fmt: gl.RGBA32F, nearest: true });
    // guirlandes de fanions entre les mâts
    for (const [nm, W] of [['garland', 9.2], ['garlandB', 13]]) { const p = [], n = [], u = [], m = [], f = [], N = Math.round(W / 0.62); for (let i = 0; i < N; i++) { const x0 = (i / N - 0.5) * W + 0.05, x1 = x0 + 0.42, y = (x) => 4.12 - 0.95 * (1 - Math.pow((2 * x) / W, 2)), k = p.length / 3; p.push(x0, y(x0), 0, x1, y(x1), 0, (x0 + x1) / 2, y((x0 + x1) / 2) - 0.46, 0.03); for (let j = 0; j < 3; j++) { n.push(0, 40, 118, 120); u.push(0, 0); m.push(12, 0, 0, (i % 3) * 127); } f.push(k, k + 1, k + 2); const a = (i / N - 0.5) * W, b = ((i + 1) / N - 0.5) * W, q = p.length / 3; p.push(a, y(a), 0, b, y(b), 0, b, y(b) + 0.025, 0, a, y(a) + 0.025, 0); for (let j = 0; j < 4; j++) { n.push(0, 60, 110, 127); u.push(0, 0); m.push(13, 0, 0, 30); } f.push(q, q + 1, q + 2, q, q + 2, q + 3); } inst(nm, [{ data: new Float32Array(p), size: 3, loc: 0 }, { data: new Int8Array(n), size: 4, loc: 1, type: gl.BYTE, norm: true }, { data: new Float32Array(u), size: 2, loc: 2 }, { data: new Uint8Array(m), size: 4, loc: 3, type: gl.UNSIGNED_BYTE, norm: true }], new Uint16Array(f)); }
    this.gridIdx = G.buffer(gridIndex(), false, gl.ELEMENT_ARRAY_BUFFER); this.gridN = gridIndex().length;
    // quads instanciés
    const q1 = new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), q2 = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]); const dyn = (name, quad, cap) => { const buf = G.buffer(new Float32Array(cap * 8), true); this.pool[name] = { a: new Float32Array(cap * 8), n: 0, cap, buf, m: G.vao([{ data: quad, size: 2, loc: 0 }, { buf, size: 4, loc: 1, stride: 32, off: 0, div: 1 }, { buf, size: 4, loc: 2, stride: 32, off: 16, div: 1 }], null, 4) }; };
    dyn('tree', q1, 1200); dyn('treeS', q1, 500); dyn('flame', q2, 90); dyn('glow', q2, 420); dyn('spark', q2, 420); dyn('puff', q2, 260); dyn('blob', q2, 90); dyn('flameR', q2, 40); dyn('glowR', q2, 60);
    { const buf = G.buffer(new Float32Array(160 * 4), true); this.pool.lamp = { a: new Float32Array(160 * 4), n: 0, cap: 160, st: 4, buf, m: G.vao([{ data: q2, size: 2, loc: 0 }, { buf, size: 4, loc: 1, div: 1 }], null, 4) }; }
    const rnd = (n) => { const a = new Float32Array(n * 4); let s = 12345; for (let i = 0; i < a.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; a[i] = s / 0x7fffffff; } return a; };
    this.flk = G.vao([{ data: q2, size: 2, loc: 0 }, { data: rnd(1500), size: 4, loc: 1, div: 1 }], null, 4); this.flkH = G.vao([{ data: q2, size: 2, loc: 0 }, { data: rnd(70), size: 4, loc: 1, div: 1 }], null, 4);
    { const cap = 9000; this.rib = { a: new Float32Array(cap * 6), n: 0, cap, buf: G.buffer(new Float32Array(cap * 6), true) }; this.rib.m = G.vao([{ buf: this.rib.buf, size: 4, loc: 0, stride: 24, off: 0 }, { buf: this.rib.buf, size: 2, loc: 1, stride: 24, off: 16 }], null, 0); }
    { const cap = 3000; this.sc = { a: new Float32Array(cap * 12), n: 0, cap, buf: G.buffer(new Float32Array(cap * 12), true) }; this.sc.m = G.vao([0, 1, 2].map((k) => ({ buf: this.sc.buf, size: 4, loc: k, stride: 48, off: k * 16 })), null, 0); }
    this.quad2 = G.vao([{ data: q2, size: 2, loc: 0 }], null, 4);
  }
  // ---- Cibles
  targets() {
    const G = this.G, gl = this.gl; const cb = (this.canBlend = this.fmt === gl.RGBA16F);
    this.trackTarget(2048); this.tLight = G.texture({ w: 256, h: 256, fmt: this.fmt }); this.fLight = G.target(this.tLight); this.tSky = G.texture({ w: 512, h: 256, fmt: this.fmt, mips: false }); this.fSky = G.target(this.tSky); this.shadowTarget(this.shSize); this.resize(true);
  }
  trackTarget(n) { const G = this.G, gl = this.gl; if (this.tTrack) { gl.deleteTexture(this.tTrack.tex); gl.deleteFramebuffer(this.fTrack.fbo); } this.trSize = n; this.tTrack = G.texture({ w: n, h: n, fmt: gl.RGBA8 }); this.fTrack = G.target(this.tTrack); }
  shadowTarget(n) { const G = this.G, gl = this.gl; if (this.tShadow) { gl.deleteTexture(this.tShadow.tex); gl.deleteFramebuffer(this.fShadow.fbo); } this.shSize = n; this.tShadow = G.texture({ w: n, h: n, fmt: gl.DEPTH_COMPONENT24, compare: true }); this.fShadow = G.target(null, this.tShadow); }
  resize(force) {
    const c = this.canvas, dpr = Math.min(window.devicePixelRatio || 1, 2.5), W = Math.max(2, Math.round(c.clientWidth * dpr)), H = Math.max(2, Math.round(c.clientHeight * dpr)); const w = Math.max(2, Math.round((W * this.scale) / 2) * 2), h = Math.max(2, Math.round((H * this.scale) / 2) * 2);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; force = true; } if (!force && this.w === w && this.h === h) return; if (!this.tTrack) return; this.w = w; this.h = h;
    const G = this.G, gl = this.gl; const del = (f) => { if (!f) return; gl.deleteFramebuffer(f.fbo); if (f.color) gl.deleteTexture(f.color.tex); (f.rb || []).forEach((r) => gl.deleteRenderbuffer(r)); }; del(this.fRes); del(this.fMs); (this.bl || []).forEach(del);
    this.fRes = G.target(G.texture({ w, h, fmt: this.fmt }));
    let ms = this.msaa; const sup = gl.getInternalformatParameter(gl.RENDERBUFFER, this.fmt, gl.SAMPLES); ms = sup && sup.length ? Math.min(ms, sup[0]) : 0; this.ms = ms; const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); const rb = [];
    const mk = (fmt, at) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, ms, fmt, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); rb.push(r); }; mk(this.fmt, gl.COLOR_ATTACHMENT0); mk(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT);
    this.fMs = { fbo: f, w, h, rb }; if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && ms > 0) { this.msaa = 0; return this.resize(true); }
    this.bl = []; let a = Math.max(2, w >> 1), b = Math.max(2, h >> 1); for (let i = 0; i < 6 && Math.min(a, b) > 6; i++) { this.bl.push(G.target(G.texture({ w: a, h: b, fmt: this.fmt }))); a >>= 1; b >>= 1; }
  }
  // ---- Géométrie du sol
  chunkMesh(m, ci) {
    let c = this.chunks.get(ci); if (c) return c; const g = m.grid(ci), gl = this.gl;
    const mk = () => this.G.vao([{ data: g.pos, size: 3, loc: 0 }, { data: g.nor, size: 3, loc: 1 }, { data: g.ext, size: 4, loc: 2 }], this.gridIdx, this.gridN); c = { m: mk(), x0: g.x0, y0: g.y0, s0: g.s0, extra: [] }; c.m.itype = gl.UNSIGNED_SHORT; this.chunks.set(ci, c); return c;
  }
  extraMesh(o, m) { // tremplins et crevasses : posés sur le relief, donc fabriqués à la demande
    if (o.mesh) return o.mesh; const G = this.G, p = [], n = [], e = [], f = []; const y0 = o.y;
    if (o.t === 'ramp') {
      const X = [-o.w - 0.75, -o.w - 0.32, -o.w - 0.06, -o.w * 0.5, 0, o.w * 0.5, o.w + 0.06, o.w + 0.32, o.w + 0.75], NS = 12, prof = (u) => o.h * Math.pow(clamp(u, 0, 1), 1.55); const H = (i, j) => { const u = j / NS, k = i === 0 || i === 8 ? 0 : i === 1 || i === 7 ? 0.62 : 1; return prof(u) * k - (k === 0 ? 0.12 : 0); };
      const P = (i, j) => { const s = o.s + (j / NS) * o.len, x = o.x + X[i]; return [X[i], m.height(x, s) - y0 + H(i, j) + 0.015, -(s - o.s)]; };
      for (let j = 0; j <= NS; j++) for (let i = 0; i < 9; i++) { const a = P(Math.max(0, i - 1), j), b = P(Math.min(8, i + 1), j), c = P(i, Math.max(0, j - 1)), d = P(i, Math.min(NS, j + 1)); const nn = norm(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - c[0], d[1] - c[1], d[2] - c[2]])); p.push(...P(i, j)); n.push(...(nn[1] < 0 ? nn.map((v) => -v) : nn)); e.push(-9, 0, 0, 0); }
      for (let j = 0; j < NS; j++) for (let i = 0; i < 8; i++) { const a = j * 9 + i; f.push(a, a + 1, a + 9, a + 1, a + 10, a + 9); }
      const k = p.length / 3; for (let i = 0; i < 9; i++) { const t = P(i, NS); p.push(...t, t[0] * 1.02, t[1] - H(i, NS) - 0.35, t[2] + 0.18); n.push(0, 0.25, -0.97, 0, 0.1, -0.99); e.push(-9, 0, 0, 0, -9, 0, 0, 0); if (i < 8) f.push(k + i * 2, k + i * 2 + 1, k + i * 2 + 2, k + i * 2 + 1, k + i * 2 + 3, k + i * 2 + 2); }
      o.mesh = G.vao([{ data: new Float32Array(p), size: 3, loc: 0 }, { data: new Float32Array(n), size: 3, loc: 1 }, { data: new Float32Array(e), size: 4, loc: 2 }], new Uint16Array(f));
    } else if (o.t === 'crev') {
      const L = o.x1 - o.x0, N = 40, a = [], b = []; for (let i = 0; i <= N; i++) { const u = i / N, hw = o.w * 0.5 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(2 * u - 1), 3))) * (1 + 0.10 * Math.sin(u * 23 + o.s)) + 0.03, x = o.x0 + u * L, off = 0.32 * Math.sin(u * 9 + o.s * 1.7); for (const v of [-1.4, -0.7, 0, 0.7, 1.4]) { const s = o.s - v * hw + off; a.push(x - o.x, m.height(x, s) - y0 + 0.03, -(s - o.s), 0); b.push(u, v, hw, L); } }
      for (let i = 0; i < N; i++) for (let j = 0; j < 4; j++) { const q = i * 5 + j; f.push(q, q + 1, q + 5, q + 1, q + 6, q + 5); } o.mesh = G.vao([{ data: new Float32Array(a), size: 4, loc: 0 }, { data: new Float32Array(b), size: 4, loc: 1 }], new Uint16Array(f));
    } else { const a = [], b = [], c = Math.cos(o.rot), s = Math.sin(o.rot); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const X = (x * c - z * s) * o.r * 1.25, Zz = (x * s + z * c) * o.r * 1.25 * 0.82; a.push(X, m.height(o.x + X, o.s - Zz) - y0 + 0.02, Zz, 0); b.push(x * 1.2, z * 1.2, 1, 1); } o.mesh = G.vao([{ data: new Float32Array(a), size: 4, loc: 0 }, { data: new Float32Array(b), size: 4, loc: 1 }], new Uint16Array([0, 1, 2, 1, 3, 2])); }
    return o.mesh;
  }
  forget(m, ciMin) { for (const [k, c] of this.chunks) if (k < ciMin) { this.G.free(c.m); this.chunks.delete(k); const C = m.chunks.get(k); if (C) { for (const o of C.o) if (o.mesh) this.G.free(o.mesh); m.chunks.delete(k); } } }
  clearWorld(m) { for (const [, c] of this.chunks) this.G.free(c.m); this.chunks.clear(); if (m) for (const [, C] of m.chunks) for (const o of C.o) if (o.mesh) { this.G.free(o.mesh); o.mesh = null; } }
  // ---- Listes instanciées
  // Maillage du titre : chaque point du sol retrouve sa place dans le texte vu par la caméra
  stampMesh(m, cam, box) { this.camera(cam); const A = [], I = [], nx = 36, ns = 64, V = this.VP; for (let j = 0; j <= ns; j++) for (let i = 0; i <= nx; i++) { const x = cam.x + (i / nx - 0.5) * 44, s = cam.s + 9 + (j / ns) * 54, X = x - cam.x, Y = m.height(x, s) - cam.y, Zz = cam.s - s; const q = (r) => V[r] * X + V[4 + r] * Y + V[8 + r] * Zz + V[12 + r], w = q(3); A.push(x, -s, ((q(0) / w - box.x + box.w) / (2 * box.w)) * w, ((box.y + box.h - q(1) / w) / (2 * box.h)) * w, w); if (i < nx && j < ns) { const p = j * (nx + 1) + i; I.push(p, p + 1, p + nx + 1, p + 1, p + nx + 2, p + nx + 1); } } const buf = this.G.buffer(new Float32Array(A)), o = this.G.vao([{ buf, size: 2, loc: 0, stride: 20, off: 0 }, { buf, size: 3, loc: 1, stride: 20, off: 8 }], new Uint16Array(I)); o.bufs.push(buf); return o; }
  begin() { for (const k in this.pool) this.pool[k].n = 0; for (const k in this.mdl) this.mdl[k].n = 0; this.rib.n = 0; this.sc.n = 0; this.ramps = []; this.crevs = []; this.occ = []; }
  put(name, a, b, c, d, e, f, g, h) { const p = this.pool[name]; if (p.n >= p.cap) return; const o = p.n++ * 8, A = p.a; A[o] = a; A[o + 1] = b; A[o + 2] = c; A[o + 3] = d; A[o + 4] = e; A[o + 5] = f; A[o + 6] = g; A[o + 7] = h; }
  light(x, z, i, r) { const p = this.pool.lamp; if (p.n >= p.cap || Math.abs(x - this.lmC[0]) > 40 + r || Math.abs(z - this.lmC[1]) > 40 + r) return; const o = p.n++ * 4; p.a[o] = x; p.a[o + 1] = z; p.a[o + 2] = i; p.a[o + 3] = r; }
  model(name, x, y, z, sc, rot, sx = 1, tint = 0, c0 = 0, c1 = 0, c2 = 0, c3 = 0) {
    const M = this.mdl[name]; if (M.n >= M.cap) { M.cap *= 2; const a = new Float32Array(M.cap * 12); a.set(M.a); M.a = a; M.grow = true; } const o = M.n++ * 12, A = M.a; A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = sc; A[o + 4] = Math.cos(rot); A[o + 5] = Math.sin(rot); A[o + 6] = sx; A[o + 7] = tint; A[o + 8] = c0; A[o + 9] = c1; A[o + 10] = c2; A[o + 11] = c3;
  }
  upload() {
    const gl = this.gl; const up = (buf, arr, n, grow) => { gl.bindBuffer(gl.ARRAY_BUFFER, buf); if (grow) gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW); else gl.bufferSubData(gl.ARRAY_BUFFER, 0, arr, 0, n); };
    for (const k in this.pool) { const p = this.pool[k]; if (p.n) up(p.buf, p.a, p.n * (p.st || 8)); } for (const k in this.mdl) { const p = this.mdl[k]; if (p.n) { up(p.buf, p.a, p.n * 12, p.grow); p.grow = false; } } if (this.rib.n) up(this.rib.buf, this.rib.a, this.rib.n * 6); if (this.sc.n) up(this.sc.buf, this.sc.a, this.sc.n * 12);
  }
  // ---- Caméra et constantes d'image
  camera(c) {
    this.cam = c; const cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), cp = Math.cos(c.pitch), sp = Math.sin(c.pitch); const F = [sy * cp, sp, -cy * cp]; let R = norm(cross(F, [0, 1, 0])), U = cross(R, F); if (c.roll) { const a = Math.cos(c.roll), b = Math.sin(c.roll); const r = R.map((v, i) => v * a + U[i] * b); U = U.map((v, i) => v * a - R[i] * b); R = r; }
    this.R = R; this.U = U; this.F = F; const as = this.w / this.h; this.tanY = Math.tan(c.fov / 2); this.tanX = this.tanY * as; perspective(this.Pm, c.fov, as, 0.25, 900); viewFrom(this.V, R, U, F.map((v) => -v), [0, 0, 0]); mul4(this.VP, this.Pm, this.V);
  }
  frameData(env, st) {
    const u = this.u, c = this.cam, set = (i, a, b, d, e) => { const o = i * 4; u[o] = a; u[o + 1] = b; u[o + 2] = d; u[o + 3] = e; }, W = [c.x, c.y, -c.s];
    // ombres : grille calée au texel, dans le repère de la lumière
    const L = env.kdir, X = norm(cross([0, 0, 1], L)), Y = cross(L, X), RX = 34, RY = 50, n = this.shSize, foc = [0, -4, -30]; const cxw = dot(W, X), cyw = dot(W, Y), tx = (2 * RX) / n, ty = (2 * RY) / n, sx = Math.round((cxw + dot(foc, X)) / tx) * tx, sy = Math.round((cyw + dot(foc, Y)) / ty) * ty, zc = dot(foc, L), RZ = 95; const m = u, o = 16;
    for (let i = 0; i < 3; i++) { m[o + i * 4] = X[i] / (2 * RX); m[o + i * 4 + 1] = Y[i] / (2 * RY); m[o + i * 4 + 2] = -L[i] / (2 * RZ); m[o + i * 4 + 3] = 0; } m[o + 12] = (cxw - sx) / (2 * RX) + 0.5; m[o + 13] = (cyw - sy) / (2 * RY) + 0.5; m[o + 14] = zc / (2 * RZ) + 0.5; m[o + 15] = 1;
    const mod = (a, b) => ((a % b) + b) % b; set(8, mod(c.x, 64), mod(-c.s, 64), st.t % 3600, this.h); set(9, ...L, st.shadowK === undefined ? 1 : st.shadowK); set(10, ...env.key, env.glint); set(11, ...env.up, env.win); set(12, ...env.dn, 0); set(13, env.fog, 1.45, 1, env.aur);
    set(14, this.lmO[0], this.lmO[1], 1 / 80, 0); set(15, this.tmO[0], this.tmO[1], 1 / this.tmW, 1 / this.trSize); set(16, ...st.flame.l.map((v) => v * st.flameK), 1); set(17, ...this.R, this.tanX); set(18, ...this.U, this.tanY); set(19, ...this.F, this.scale); set(20, st.wind[0], st.wind[1], 0, 0);
    const gl = this.gl; gl.bindBuffer(gl.UNIFORM_BUFFER, this.ubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, u);
  }
  // Origines des cartes au sol, calées pour éviter tout scintillement
  maps(px, ps, wide) {
    const c = this.cam, cz = -c.s, snap = (v, t) => Math.round(v / t) * t; const tl = 80 / 256, lx = snap(px, tl), lz = snap(-(ps + 14), tl); this.lmO = [lx - 40 - c.x, lz - 40 - cz]; this.lmC = [lx - c.x, lz - cz]; const W = (this.tmW = wide || 30), tt = W / this.trSize, tx = snap(px, tt), tz = snap(-(ps - (wide ? 0 : 3)), tt); this.tmO = [tx - W / 2 - c.x, tz - W / 2 - cz]; this.tmC = [tx - c.x, tz - cz];
  }
  // Premier passage à vide pendant le chargement : chaque programme est dessiné une fois, pour ne pas saccader plus tard
  warm(m, env, flame) {
    this.camera({ x: 0, y: m.height(0, 0) + 6, s: -8, yaw: 0, pitch: -0.4, fov: 1.1 }); this.maps(0, 0); this.begin(); for (const k in this.mdl) this.model(k, 0, -4, -9, 0.01, 0); for (const k of ['tree', 'treeS', 'flame', 'glow', 'spark', 'puff', 'blob', 'flameR', 'glowR']) this.put(k, 0, -3, -9, 0.02, 0, 1, 0, 0.5); this.light(0, -9, 0.01, 1); this.occ.push([1, -9, 0.1, 1, 0]);
    for (const [q, w] of [[this.rib, 6], [this.sc, 12]]) { for (let i = 0; i < 3 * w; i++) q.a[i] = 0.001 * i; q.n = 3; } const b = this.bones; for (let i = 0; i < 16; i++) { b[i * 12] = b[i * 12 + 5] = b[i * 12 + 10] = 0.01; b[i * 12 + 11] = -9; }
    let left = 3; const want = { crev: 1, hole: 1, ramp: 1 }; for (let c = 0; c < 75 && left; c++) for (const o of m.chunk(c).o) if (want[o.t]) { want[o.t] = 0; left--; this.extraMesh(o, m); (o.t === 'ramp' ? this.ramps : this.crevs).push({ mesh: o.mesh, t: o.t, x: 0, y: -40, s: 10 }); }
    this.draw(env, { ground: [this.chunkMesh(m, 0)], nsk: 1, t: 0, flame, flameK: 1, wind: [1, 0.2], moon: [0, 0.2, -1], flakes: 0.2, camV: [0, 0, 0], stamp: null, frost: 0.2, speedK: 0.3, fade: 0, warm: 0, glowK: 1 }); this.gl.finish();
  }
  draw(env, st) {
    const G = this.G, gl = this.gl, P = this.P, T = this.T; this.upload(); this.frameData(env, st); if (st.nsk) { gl.bindTexture(gl.TEXTURE_2D, this.boneT.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TEX_W, st.nsk, gl.RGBA, gl.FLOAT, this.bones); }
    const strip = gl.TRIANGLE_STRIP, inst = (name) => { const p = this.pool[name]; if (p.n) G.draw(p.m, p.n, strip); };
    // 1. traces dans la neige
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); G.bind(this.fTrack); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
    if (st.stamp) { G.use(P.stamp, { uT: st.stamp.tex, uOff: [-this.cam.x, this.cam.s], uK: [st.stamp.k, st.stamp.glow] }); G.draw(st.stamp.mesh); }
    if (this.rib.n) { G.use(P.ribbon); this.rib.m.count = this.rib.n; G.draw(this.rib.m); } if (this.pool.blob.n) { G.use(P.blob); inst('blob'); }
    // 2. lumière des flambeaux
    G.bind(this.fLight); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.blendEquation(gl.FUNC_ADD); if (this.pool.lamp.n) { const oc = new Float32Array(28 * 4); this.occ.sort((a, b) => a[4] - b[4]); const n = Math.min(28, this.occ.length); for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) oc[i * 4 + k] = this.occ[i][k]; G.use(P.lamp, { uOcc: oc, uNO: n }); inst('lamp'); } gl.disable(gl.BLEND);
    // 3. ombres portées
    G.bind(this.fShadow); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); if (Math.max(...env.key) > 0.02) { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 6); if (this.pool.treeS.n) { G.use(P.treeSh, { uTA: T.treeA }); inst('treeS'); } G.use(P.propSh); for (const k in this.mdl) if (this.mdl[k].n && k !== 'garland') G.draw(this.mdl[k].m, this.mdl[k].n); if (st.nsk) { G.use(P.skierSh, { uBones: this.boneT }); G.draw(this.skier, st.nsk); } gl.disable(gl.POLYGON_OFFSET_FILL); }
    // 4. petite carte du ciel
    gl.disable(gl.DEPTH_TEST); G.bind(this.fSky); G.use(P.skyMap, { uTop: env.top, uMidC: env.mid, uHor: env.hor, uSunGlow: env.glow, uCloudA: env.cloudA, uCloudB: env.cloudB, uGlowDir: [...env.gdir, 0], uAur: env.aur, uAu0: env.au[0], uAu1: env.au[1], uAu2: env.au[2], uNoise: T.noise }); G.draw(G.quad);
    // 5. scène
    G.bind(this.fMs); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); const LT = { uShadow: this.tShadow, uLight: this.tLight, uSky: this.tSky };
    G.use(P.terrain, { ...LT, uSnowA: T.snowA, uSnowB: T.snowB, uIce: T.ice, uNoise: T.noise, uTrack: this.tTrack, uGlow: st.glowK || 0 }); const c = this.cam, md = (a) => ((a % 64) + 64) % 64;
    for (const q of st.ground) { G.set({ uOff: [q.x0 - c.x, q.y0 - c.y, -q.s0 + c.s], uUv0: [md(q.x0), md(-q.s0)] }); G.draw(q.m); }
    for (const o of this.ramps) { G.set({ uOff: [o.x - c.x, o.y - c.y, -o.s + c.s], uUv0: [md(o.x), md(-o.s)] }); G.draw(o.mesh); }
    if (this.crevs.length) { G.use(P.crevasse, { ...LT, uIce: T.ice, uSnowA: T.snowA }); for (const o of this.crevs) { G.set({ uOff: [o.x - c.x, o.y - c.y, -o.s + c.s], uWater: o.t === 'hole' ? 1 : 0 }); G.draw(o.mesh); } }
    if (this.pool.glowR.n) { // reflets des flammes dans la glace du lac : dessinés « sous » la surface
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.depthFunc(gl.GREATER); const f = st.flame.f; G.use(P.glow); inst('glowR'); if (this.pool.flameR.n) { G.use(P.flame, { uNoise: T.noise, uF0: f[0], uF1: f[1], uF2: f[2], uK: 0.22 }); inst('flameR'); } gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND);
    }
    if (st.nsk) { G.use(P.skier, { ...LT, uMat: T.mats, uJac: T.jac, uBones: this.boneT }); G.draw(this.skier, st.nsk); }
    G.use(P.prop, { ...LT, uMat: T.mats, uSnowA: T.snowA, uRock: T.rock, uRampA: RA, uRampB: RB }); for (const k in this.mdl) if (this.mdl[k].n && !ICE[k]) G.draw(this.mdl[k].m, this.mdl[k].n);
    if (['serac0', 'serac1', 'serac2', 'slab0', 'slab1', 'slab2'].some((k) => this.mdl[k].n)) { G.use(P.icep, { ...LT, uIce: T.ice, uSnowA: T.snowA }); for (const k in ICE) if (this.mdl[k].n) G.draw(this.mdl[k].m, this.mdl[k].n); }
    if (this.sc.n) { G.use(P.scarf, { ...LT, uMat: T.mats }); this.sc.m.count = this.sc.n; G.draw(this.sc.m); }
    if (this.pool.tree.n) { if (this.ms) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); G.use(P.tree, { ...LT, uTA: T.treeA, uTB: T.treeB, uNoise: T.noise }); inst('tree'); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); }
    gl.depthMask(false); G.use(P.sky, { uSky: this.tSky, uPanA: T.panA, uPanB: T.panB, uNoise: T.noise, uPD: env.pd, uPM: env.pm, uPW: env.pw, uPAmb: env.pa, uMoon: [...st.moon, env.moon], uMoonC: env.moonC, uStar: [env.stars, 0.045, env.top0, 0], uHaze: env.haze, uGlowDir: [...env.gdir, 0], uCloudB: env.cloudB, uLights: 1 }); G.draw(G.quad);
    // 6. transparences (couleurs prémultipliées : l'additif sort simplement alpha = 0)
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); if (this.pool.puff.n) { G.use(P.puff, { ...LT, uPuff: T.puff }); inst('puff'); }
    const F = st.flame.f; if (this.pool.glow.n) { G.use(P.glow); inst('glow'); } if (this.pool.flame.n) { G.use(P.flame, { uNoise: T.noise, uF0: F[0], uF1: F[1], uF2: F[2], uK: 1 }); inst('flame'); } if (this.pool.spark.n) { G.use(P.spark); inst('spark'); }
    if (st.flakes > 0) { const mv = [c.x, c.y, -c.s], B = [24, 15, 32]; const v = { uBox: [...B, 0.93], uMove: [...mv.map((a, i) => ((a % B[i]) + B[i]) % B[i]), 1], uSlide: [...st.camV.map((a) => -a), 0.011], uHero: 0, uCrys: T.crys, ...LT }; G.use(P.flakes, v); G.draw(this.flk, Math.round(st.flakes * 1000), strip); const B2 = [7, 5, 9]; G.set({ uBox: [...B2, 0.95], uMove: [...mv.map((a, i) => ((a % B2[i]) + B2[i]) % B2[i]), 0.6], uSlide: [...st.camV.map((a) => -a), 0.0016], uHero: 1 }); G.draw(this.flkH, Math.round(Math.min(1, st.flakes) * 46), strip); }
    gl.disable(gl.BLEND); gl.depthMask(true);
    // 7. résolution, halo, développement
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fMs.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.fRes.fbo); gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    gl.disable(gl.DEPTH_TEST); let src = this.fRes.color; G.use(P.down); this.bl.forEach((b, i) => { G.bind(b); G.set({ uT: src, uFirst: i === 0 ? 1 : 0 }); G.draw(G.quad); src = b.color; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); G.use(P.upsm); for (let i = this.bl.length - 2; i >= 0; i--) { G.bind(this.bl[i]); G.set({ uT: this.bl[i + 1].color, uK: 0.80 }); G.draw(G.quad); } gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height); G.use(P.final, { uT: this.fRes.color, uBloom: this.bl[0].color, uFrost: T.frost, uGrade: [env.exp * (st.expK || 1), env.sat * (st.satK === undefined ? 1 : st.satK), env.vig, env.bloom * 0.42 * (st.bloomK || 1)], uFx: [st.frost || 0, st.speedK || 0, st.fade || 0, st.warm || 0], uTint: env.tint, uFrostC: env.up.map((v, i) => v * 1.3 + env.hor[i] * 0.55 + 0.05) }); G.draw(G.quad);
  }
}
const ICE = { serac0: 1, serac1: 1, serac2: 1, slab0: 1, slab1: 1, slab2: 1 };
// Teintes des matières (sombre, claire) : planches, écorce, pierre, tavaillons, laine, fer, toile, bois scié, roche, neige, crépi, vitre, tissu, laiton
const RA = new Float32Array([0.045, 0.026, 0.017, 0.026, 0.019, 0.015, 0.048, 0.048, 0.056, 0.040, 0.032, 0.028, 0.2, 0.2, 0.2, 0.014, 0.014, 0.017, 0.4, 0.4, 0.4, 0.062, 0.036, 0.022, 0.055, 0.053, 0.060, 0.85, 0.9, 0.96, 0.30, 0.25, 0.21, 0.02, 0.02, 0.02, 0.42, 0.045, 0.030, 0.09, 0.05, 0.02, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1]);
const RB = new Float32Array([0.33, 0.19, 0.105, 0.24, 0.165, 0.12, 0.40, 0.375, 0.34, 0.33, 0.265, 0.21, 0.9, 0.9, 0.9, 0.16, 0.13, 0.115, 0.9, 0.9, 0.9, 0.42, 0.265, 0.155, 0.34, 0.315, 0.30, 0.87, 0.91, 0.965, 0.66, 0.58, 0.48, 0.02, 0.02, 0.02, 0.86, 0.80, 0.70, 0.75, 0.42, 0.14, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5]);
export { CHUNK };
