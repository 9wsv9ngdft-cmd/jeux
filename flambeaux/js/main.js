// Flambeaux — démarrage, boucle de jeu, gestes, passage d'un écran à l'autre.
import { Renderer } from './render.js';
import { Scene } from './scene.js';
import { Fx } from './fx.js';
import { Mountain, CHUNK } from './mountain.js';
import { Sim } from './sim.js';
import { Rig } from './camera.js';
import { envAt, FLAMES, moonDir } from './env.js';
import { UI, $ } from './ui.js';
import { Audio } from './audio.js';
import { save, persist, actifs, verifie, nombre } from './store.js';
import { clamp, damp, sat, lerp } from './math.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = $('vue');
const S = { mode: 'boot', t: 0, m: null, sim: null, scale: 1, slow: 0, flame: FLAMES.find((f) => f.id === save.flame) || FLAMES[0], frost: 0.2, speed: 0, fade: 1, over: 0, warm: 0 };
let R, scene, fx, rig, ui, son, stamp, slots = [], last = 0, paused = false, photo = null, photoVal = -1, photoT = 0, downloads = null, tuto = 0, expK = 1;

// ---------- Une nouvelle montagne à chaque départ
function world() {
  if (S.m) R.clearWorld(S.m); S.m = new Mountain((Math.random() * 1e9) | 0); const p = (Math.random() * 9) | 0; S.sim = new Sim(S.m, [p, p + 1, p + 2]); fx.clear(); scene.reset(S.m); rig.first = true; if (stamp) layStamp(); S.over = 0; S.scale = 1; S.slow = 0; S.passed = false; photo = null; photoVal = -1; S.done = []; S.lastPhoto = 0;
}
function goHome() { paused = false; son.pause(false); ui.close(); world(); S.mode = 'title'; S.fade = 1; ui.home(); son.scene('title'); }
function start() {
  if (S.mode !== 'title') return; S.mode = 'run'; S.sim.running = true; shoot(2.4); if (!save.runs) save.scale = Q.lvl; save.runs++; slots = actifs(); ui.leave(); son.scene('run'); tuto = save.tuto.glisse ? 9 : 1; if (tuto === 1) ui.hint('Garde le pouce posé et glisse à gauche ou à droite pour tourner'); setTimeout(() => S.mode === 'run' && ui.say('Les Crêtes', '', 'zone'), 900);
}
function restart() { paused = false; son.pause(false); world(); S.mode = 'title'; S.fade = 0.9; $('fin').hidden = true; $('pause').hidden = true; start(); }
function pause(on) { if (S.mode !== 'run' || paused === on) return; paused = on; $('pause').hidden = !on; son.pause(on); if (!on) last = performance.now(); }

// ---------- Gestes : le pouce mène la file
const inp = { steer: 0, want: 0, jump: false, id: null, ax: 0, x: 0, y: 0, t: 0, arm: true, ly: 0, lx: 0, lt: 0, my: 0, tt: 0, keys: {} };
const reach = () => clamp(innerWidth * 0.21, 58, 110);
const grab = (e) => { inp.id = e.pointerId; inp.ax = inp.x = inp.x0 = e.clientX; inp.y = inp.y0 = e.clientY; inp.t = e.timeStamp; inp.arm = true; inp.ly = e.clientY; inp.lx = e.clientX; inp.lt = e.timeStamp; try { canvas.setPointerCapture(e.pointerId); } catch (_) {} };
canvas.addEventListener('pointerdown', (e) => {
  son.unlock(); canvas.focus({ preventScroll: true }); if (S.mode === 'title') { if ($('feuille').hidden && inp.id === null) { grab(e); expK = 1.12; } return; } if (S.mode === 'over' && S.over > 0.9) { finish(); return; } if (S.mode !== 'run') return; if (inp.id !== null) { inp.jump = true; return; } grab(e);
});
// Sur téléphone, le son ne peut démarrer qu'au lever du doigt
for (const n of ['pointerup', 'touchend', 'click']) addEventListener(n, () => son && son.unlock(), { passive: true });
const move = (e) => {
  if (e.pointerId !== inp.id) return; if (S.mode === 'title') { if (Math.hypot(e.clientX - inp.x0, e.clientY - inp.y0) > 14) start(); else return; } const r = reach(); inp.x = e.clientX; inp.y = e.clientY; if (inp.x - inp.ax > r) inp.ax = inp.x - r; if (inp.x - inp.ax < -r) inp.ax = inp.x + r; { const u = clamp((inp.x - inp.ax) / r, -1, 1); inp.want = Math.sign(u) * Math.pow(Math.abs(u), 1.2); }
  // Balayage vers le haut : 24 px en moins de 170 ms ; il faut redescendre ou marquer un temps avant le suivant
  const x = e.clientX, y = e.clientY, t = e.timeStamp; if (!inp.arm) { inp.my = Math.min(inp.my, y); if (y > inp.my + 5 || t - inp.tt > 260) { inp.arm = true; inp.ly = y; inp.lx = x; inp.lt = t; } } else if (y >= inp.ly || t - inp.lt > 170) { inp.ly = y; inp.lx = x; inp.lt = t; } else if (inp.ly - y > 24 && inp.ly - y > Math.abs(x - inp.lx) * 1.1) { inp.jump = true; inp.arm = false; inp.my = y; inp.tt = t; }
};
canvas.addEventListener('pointermove', move);
const lift = (e) => { if (e.pointerId !== inp.id) return; if (S.mode === 'title') { inp.id = null; if (e.type === 'pointerup') start(); return; } if (e.type === 'pointerup' && e.timeStamp - inp.t < 190 && Math.hypot(e.clientX - inp.x0, e.clientY - inp.y0) < 12 && S.sim.L.s > 14) inp.jump = true; inp.id = null; inp.want = 0; };
canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase(); if (e.target.closest && e.target.closest('#feuille,#fin,#pause') && k !== 'escape') return; if (k === 'escape' || k === 'p') { if (!$('feuille').hidden) ui.close(); else pause(!paused); return; }
  if (['arrowleft', 'arrowright', 'arrowup', ' ', 'a', 'd', 'q', 'enter'].includes(k)) { if (e.target.tagName === 'BUTTON' && (k === ' ' || k === 'enter')) return; e.preventDefault(); son.unlock(); if (S.mode === 'title' && !e.repeat) start(); if ((k === ' ' || k === 'arrowup') && !e.repeat) inp.jump = true; inp.keys[k] = 1; }
});
addEventListener('keyup', (e) => { inp.keys[e.key.toLowerCase()] = 0; });
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(true); son.hide(true); } else { son.hide(false); S.redraw = true; } }); addEventListener('resize', () => { S.redraw = true; });
const buzz = (p) => { if (save.opt.vibre && navigator.vibrate) try { navigator.vibrate(p); } catch (_) {} };

// ---------- La simulation raconte, on met en image et en son
function hear(e) {
  const sim = S.sim, L = sim.L;
  switch (e.t) {
    case 'ember': son.play('ember', e.combo); fx.burst(e.x, e.y, e.s, 5, 1.8, 1.2); if (!save.tuto.braise) { save.tuto.braise = 1; } break;
    case 'recruit': son.play('join', e.n); fx.burst(e.x, e.y + 1.6, e.s, 26, 3.2, 3); fx.boom(e.x, e.y, e.s, 4, 0.4, 1.5, 0.4); buzz(18); if (tuto === 2) { save.tuto.allume = 1; tuto = 3; ui.hint(''); ui.say('Il te suit !', 'Chaque flambeau rapporte un point par mètre'); } shoot(0.7); break;
    case 'gate': son.play('gate', e.big); buzz([20, 40, 30]); rig.jolt(0.35); expK = 1.25; fx.burst(e.x - (e.o.hw + 1.7), e.y + 1.8, e.s, 46, 4.5, 6); if (e.big) { fx.burst(e.x + e.o.hw + 1.7, e.y + 1.8, e.s, 60, 5, 7); S.slow = Math.max(S.slow, 0.9); ui.say(e.o.zone >= 5 ? 'Une nuit de plus' : 'Le village s’illumine', '+' + nombre(e.pts), 'zone'); S.fire = 7; } else ui.say('Brasero allumé', '+' + nombre(e.pts)); shoot(0.5); break;
    case 'missed': ui.say('Brasero manqué', '', 'petit'); son.play('miss'); break;
    case 'bonus': ui.say(e.txt, '+' + nombre(e.pts), 'petit'); son.play('bonus'); break;
    case 'graze': fx.shed(e.o.x, e.o.y, e.o.s, e.o.H, 13); son.play('graze', e.dx > 0 ? -1 : 1); buzz(8); ui.say('Frôlé', '', 'petit'); break;
    case 'jump': son.play('jump'); if (!e.ramp) fx.boom(e.x, e.y, e.s, 3, 0.35, 1.4, 0.4); if (tuto === 5) { save.tuto.saut = 1; tuto = 9; ui.hint(''); persist(); } break;
    case 'flip': son.play('flip'); break;
    case 'land': son.play('land', sat(e.imp / 14)); if (e.imp > 3.5) { fx.boom(e.x, e.y, e.s, Math.min(12, 3 + e.imp * 0.7) | 0, 0.42, 2.2, 0.5); rig.jolt(sat(e.imp / 22)); buzz(10); } break;
    case 'gust': son.play('gust'); if (!calm) S.gust = 1; break;
    case 'snowman': fx.boom(e.x, e.y + 0.4, e.s, 12, 0.5, 3.6, 0.6); son.play('smash'); buzz(14); break;
    case 'smash': fx.boom(e.x, e.y + 0.4, e.s, 9, 0.5, 3.6, 0.45); if (e.k === 'tree') fx.shed(e.x, e.y, e.s, e.o.H, 11); else if (e.k === 'rock' || e.k === 'slab' || e.k === 'snowman') e.o.gone = 1; son.play('smash'); buzz(14); rig.jolt(0.3); break;
    case 'fever': ui.say('Embrasement !', 'Rien ne peut t’arrêter'); son.play('fever'); buzz([15, 30, 15, 30, 40]); S.slow = Math.max(S.slow, 0.28); fx.burst(L.x, L.y + 1.8, L.s, 50, 4, 5); expK = 1.35; shoot(0.9); break;
    case 'feverEnd': son.play('feverEnd'); break;
    case 'crash': fx.boom(e.x, e.y, e.s, 9, 0.45, 3.2, 0.42); if (e.k === 'tree') fx.shed(e.o.x, e.o.y, e.o.s, e.o.H, 12); fx.burst(e.x, e.y + 1.2, e.s, 22, 3, 2.5); son.play('crash', e.k); buzz([60, 40, 90]); rig.jolt(0.95); S.slow = Math.max(S.slow, 0.5); if (e.left > 0) ui.say('Le flambeau passe !', (e.lost > 1 ? `${e.lost} skieurs à terre, ` : '') + (e.left > 1 ? `encore ${e.left} dans la file` : 'dernier flambeau')); break;
    case 'avalanche': ui.say('Avalanche !', 'File tout droit', 'zone'); son.play('avalanche'); buzz([80, 50, 80, 50, 120]); break;
    case 'swallow': fx.boom(e.x, e.y, e.s, 12, 1.2, 4, 0.7); son.play('crash'); buzz(40); if (e.left) ui.say('La queue est avalée', e.left > 1 ? `Encore ${e.left} dans la file` : 'Dernier flambeau'); break;
    case 'avalancheEnd': rig.jolt(0.4); break;
    case 'zone': if (e.i === 0 && e.night > 0) { ui.say(`Nuit ${e.night + 1}`, e.nom, 'zone'); if (e.night > save.nights) save.nights = e.night; } else ui.say(e.nom, '', 'zone'); son.zone(e.i); break;
    case 'over': S.av = e.k === 'avalanche'; S.mode = 'over'; S.over = 0; S.slow = 1.3; son.scene('over'); ui.hint(''); setTimeout(finish, 2300); break;
  }
}
function lessons(sim) { // conseils donnés au moment où ils servent
  const s = sim.L.s; if (tuto === 1 && (Math.abs(inp.steer) > 0.5 && s > 16)) { tuto = 2; save.tuto.glisse = 1; ui.hint(''); setTimeout(() => tuto === 2 && S.mode === 'run' && ui.hint('Passe près du skieur au fanion pour allumer son flambeau', 'lire'), 500); }
  if (tuto === 1 && s > 58) { tuto = 2; ui.hint('Passe près du skieur au fanion pour allumer son flambeau', 'lire'); } if (tuto === 2 && s > 84) { tuto = 3; ui.hint(''); }
  if (tuto === 3 && s > 118) { tuto = 4; ui.hint(''); } if (tuto === 4 || tuto === 3) sim.objs(s, 0, 34, (o) => { if (o.t === 'ramp' || o.t === 'log' || o.t === 'crev') { tuto = 5; ui.hint('Balaye vers le haut pour sauter', 'saut'); S.tutoS = o.s + 14; } }); if (tuto === 5 && s > S.tutoS) { tuto = 4; ui.hint(''); if (s > 420) { tuto = 9; save.tuto.saut = 1; } }
}

// ---------- Photo souvenir et fin de descente
function shoot(d) { S.lastPhoto = Math.min(S.lastPhoto || 1e9, S.t + d) || S.t + d; }
function snap() {
  const sim = S.sim, val = sim.line.length * 10 + Math.min(12, sim.zoneK * 4) + Math.abs(sim.L.lean) * 16 + (sim.fever > 0 ? 6 : 0); if (val < photoVal + 3) return; photoVal = val; const w = 760, h = 868; photo = photo || Object.assign(document.createElement('canvas'), { width: w, height: h }); const W = canvas.width, H = canvas.height, k = Math.min(W / w, H / h), sw = w * k, sh = h * k; photo.getContext('2d').drawImage(canvas, (W - sw) / 2, Math.min(H - sh, H * 0.24), sw, sh, 0, 0, w, h); photo.zone = S.m.zoneRaw(sim.L.s).z.nom;
}
function finish() {
  if (S.mode !== 'over') return; S.mode = 'end'; const sim = S.sim, st = sim.stats, d = Math.floor(st.dist), sc = Math.floor(sim.score); if (!photo) snap(); const zone = S.m.zoneRaw(st.dist).z.nom, rec = sc > save.best && save.best > 0;
  save.embers += st.embers; const done = verifie(st, slots); for (const k in save.tot) if (st[k] !== undefined) save.tot[k] += Math.floor(st[k]); const first = !save.best; save.best = Math.max(save.best, sc); save.bestDist = Math.max(save.bestDist, d); save.bestLine = Math.max(save.bestLine, st.line); persist();
  const date = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1ᵉʳ '); ui.postcard(photo, { zone: photo.zone || zone, date: 'Nuit du ' + date, legende: st.gates ? `${st.gates} brasero${st.gates > 1 ? 's allumés' : ' allumé'}` : `${st.embers} braise${st.embers > 1 ? 's ramassées' : ' ramassée'}`, n: st.line, dist: nombre(d) });
  const mot = rec ? 'Nouveau record' : first ? 'Première descente' : save.best - sc < save.best * 0.12 && sc < save.best ? `À ${nombre(save.best - sc)} points de ton record` : `La file s’est éteinte ${{ 'Les Crêtes': 'sur Les Crêtes', 'La Sapinière': 'dans La Sapinière', 'Le Glacier': 'sur Le Glacier', 'Le Lac gelé': 'sur Le Lac gelé', 'Le Village': 'aux portes du Village' }[zone]}`, fin = S.av ? 'L’avalanche a soufflé le dernier flambeau' : '';
  ui.end({ mot: rec || first ? mot : fin || mot, score: sc, detail: [[nombre(d) + ' m', 'descendus'], [String(st.line), st.line > 1 ? 'flambeaux' : 'flambeau'], [nombre(st.embers), st.embers > 1 ? 'braises' : 'braise']], reussis: [...(S.done || []), ...done], keep: true }); son.play(rec ? 'record' : 'card');
}
async function keep() { const b = await new Promise((r) => $('carte').toBlob(r, 'image/png')); if (!downloads) { const f = new File([b], 'flambeaux-carte-postale.png', { type: 'image/png' }); if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch (_) { /* partage annulé */ } return; } const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); return; } try { await downloads.save({ filename: 'flambeaux-carte-postale.png', data: b }); } catch (_) { /* refus : rien à faire */ } }

// ---------- Qualité : on allège l'image tant qu'elle ne suit pas
const Q = { lvl: 0, acc: 0, n: 0, base: 0, from: 0, lock: false, wait: 2 };
function quality(first) {
  const o = save.opt.qualite; if (first) Q.lvl = o === 'legere' ? 3 : o === 'haute' ? 0 : clamp(save.runs ? save.scale | 0 : devine(), 0, 4); const dpr = Math.min(devicePixelRatio || 1, 2.5), px = canvas.clientWidth * canvas.clientHeight * dpr * dpr, base = Math.min(1, Math.sqrt((o === 'haute' ? 2.2e6 : 1.35e6) / px)); R.scale = base * [1, 0.86, 0.74, 0.62, 0.52][Q.lvl]; const ms = Q.lvl >= 4 ? 0 : Q.lvl >= 3 ? 2 : 4, sh = Q.lvl >= 2 ? 1024 : 2048; if (R.msaa !== ms) { R.msaa = ms; R.w = 0; } if (R.shSize !== sh) R.shadowTarget(sh); const tk = Q.lvl >= 2 ? 1024 : 2048; if (R.trSize !== tk) R.trackTarget(tk); R.resize();
}
function pace(dt) {
  if (save.opt.qualite !== 'auto' || Q.lock || paused || document.hidden || dt > 0.25 || (S.sim && S.sim.av)) return; Q.acc += dt; Q.n++; if (Q.acc < 1.5) return; const a = Q.acc / Q.n; Q.acc = Q.n = 0; if (Q.wait) { Q.wait--; return; }
  if (a <= 0.0205) { Q.base = 0; Q.good = a < 0.0174 ? (Q.good || 0) + 1 : 0; if (Q.good > 12 && Q.lvl > 0 && !Q.up) { Q.up = true; Q.good = 0; Q.lvl--; Q.wait = 1; quality(); save.scale = Q.lvl; persist(); } return; } if (!Q.base) { Q.base = a; Q.from = Q.lvl; }
  // toujours aussi lent après trois crans : l'appareil plafonne à 30 images (économie d'énergie), autant garder une belle image
  if (Q.lvl - Q.from >= 3 && a > 0.030 && a > Q.base * 0.9) { Q.lvl = Q.from; Q.lock = true; } else if (Q.lvl < 4) Q.lvl++; else return; Q.wait = 1; quality(); save.scale = Q.lvl; persist();
}

// ---------- Boucle
function update(dt) {
  const sim = S.sim, aspect = R.w / R.h; let k = 1; if (S.slow > 0) { S.slow -= dt; k = lerp(1, 0.36, sat(S.slow * 5)); } const h = dt * k; S.t += h; const ks = inp.keys, kb = (ks.arrowright || ks.d ? 1 : 0) - (ks.arrowleft || ks.a || ks.q ? 1 : 0); inp.steer = damp(inp.steer, kb || inp.want, inp.id !== null || kb ? 22 : 9, dt);
  if (S.mode === 'run' || S.mode === 'over' || S.mode === 'end') { const n = Math.max(1, Math.ceil(h / 0.0112)); for (let i = 0; i < n; i++) { sim.step(h / n, { steer: S.mode === 'run' ? inp.steer : 0, jump: i === 0 && inp.jump && S.mode === 'run' }); if (sim.ev.length) { const ev = sim.ev.splice(0); ev.forEach(hear); } } inp.jump = false; }
  if (S.mode === 'title') { sim.t += h; rig.title(sim, h, aspect, S.t); } else if (S.mode === 'run') rig.run(sim, h, aspect, S.t); else { S.over += dt; rig.over(sim, dt, aspect, S.t, S.over); } if (calm) rig.shake = 0;
  const env = envAt(S.m, sim.L.s), w = S.m.at('wind', Math.max(0, sim.L.s)); S.wind = damp(S.wind || 0.3, 0.25 + 0.55 * w + 2.6 * Math.sin(Math.PI * sim.gust) * (sim.gust > 0 ? 1 : 0), 3, h); const wd = [sim.gust > 0 ? sim.gustDir : 1, S.wind]; if (sim.av && S.mode === 'run') fx.slide(sim.av, sim, h, rig.c.s); fx.step(h, S.m, wd); R.camera(rig.c);
  const b = scene.build(sim, rig.c, S.t, h, env, { flame: S.flame, wind: wd, record: save.bestDist > 120 && S.mode === 'run' ? save.bestDist : -99, focus: S.mode === 'title' || sim.L.s < 24 ? { x: S.m.cx(8), s: 23, wide: 48 } : null }); const c = rig.c, alone = sim.line.length === 1 && S.mode === 'run';
  S.frost = damp(S.frost, S.mode === 'title' ? 0.16 : S.mode === 'over' || S.mode === 'end' ? 0.62 : alone ? 0.36 + 0.05 * Math.sin(S.t * 3) : 0, S.mode === 'over' ? 0.7 : 1.6, dt); S.speed = damp(S.speed, calm || S.mode !== 'run' ? 0 : sat((sim.L.v - 17) / 13) * 0.55 + (sim.fever > 0 ? 0.65 : 0), 2.5, dt); S.fade = Math.max(0, S.fade - dt * 1.5); expK = damp(expK, 1, 3, dt); S.warm = damp(S.warm, sim.fever > 0 ? 1 : 0, 4, dt); if (S.fire > 0) fireworks(h);
  R.draw(env, { ...b, t: S.t, flame: S.flame, flameK: 1, wind: wd, moon: moonDir, flakes: env.snow, camV: [c.vx, c.vy, c.vz], stamp: stamp && stamp.mesh && sim.L.s < 40 ? { ...stamp, k: 1, glow: 0.88 + 0.07 * Math.sin(S.t * 7) + 0.05 * Math.sin(S.t * 13) } : null, frost: S.frost, speedK: S.speed, fade: S.fade, warm: S.warm, glowK: Math.max(S.warm * 2.2, sim.L.s < 40 ? 2 : 0), expK, satK: S.mode === 'over' || S.mode === 'end' ? lerp(1, 0.62, sat(S.over / 2)) : 1 });
  if (S.lastPhoto && S.t > S.lastPhoto && S.mode === 'run') { S.lastPhoto = 0; snap(); } if ((S.tick = (S.tick || 0) + 1) % 40 === 0) { R.forget(S.m, Math.floor((c.s - 70) / CHUNK)); if (S.mode === 'run' && Math.abs(sim.L.lean) > 0.35) shoot(0.05); }
  if (S.mode === 'run') { ui.hud(sim, nextGate(sim)); if (tuto < 9) lessons(sim); if (!S.passed && save.bestDist > 120 && sim.L.s > save.bestDist) { S.passed = true; ui.say('Plus loin que jamais', nombre(save.bestDist) + ' m dépassés'); son.play('record'); } if (S.tick % 20 === 0) for (const d of verifie(sim.stats, slots.filter((q) => !q.tot))) { slots = slots.filter((q) => q !== d); (S.done = S.done || []).push(d); ui.say('Défi réussi', `${d.txt}, +${d.r} braises`); son.play('bonus'); } }
  son.update({ v: sim.L.v, edge: S.mode === 'run' ? sim.L.edge : 0, air: sim.L.air, wind: S.wind, n: sim.line.length, fever: sim.fever > 0, av: sim.av && S.mode === 'run' ? sim.av.k : 0, ice: S.m.at('ice', Math.max(0, sim.L.s)), mode: S.mode, dt });
}
function nextGate(sim) { const z = S.m.zone(S.m.zoneRaw(sim.L.s).k); return sim.L.s < z.mid ? z.mid : z.s1 - 10 > sim.L.s ? z.s1 - 10 : S.m.zone(z.k + 1).mid; }
function fireworks(dt) { S.fire -= dt; if (Math.random() < dt * 3.2) { const L = S.sim.L, x = L.x + (Math.random() - 0.5) * 34, s = L.s + 26 + Math.random() * 26; fx.burst(x, L.y + 13 + Math.random() * 9, s, 46, 8, 5); son.play('boom'); } }
function tick(now) {
  requestAnimationFrame(tick); const raw = (now - last) / 1000; last = now; if (document.hidden || S.mode === 'boot') return; if (paused) { if (S.redraw) { S.redraw = false; R.resize(); update(0.0001); } return; } R.resize(); if (S.mode === 'title' && stamp && Math.abs(stamp.a - R.w / R.h) > 0.01) layStamp(); pace(raw); update(clamp(raw, 0.001, 0.05));
}

// ---------- Démarrage
function makeStamp() { // le titre, creusé dans la neige du départ et éclairé de l'intérieur
  const c = document.createElement('canvas'); c.width = 1024; c.height = 400; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 400); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '240px Rakkas'; const w = g.measureText('Flambeaux').width; g.filter = 'blur(2.5px)'; g.translate(512, 0); const k = 980 / w; g.scale(k, k); g.fillText('Flambeaux', 0, 250 / k + 40); stamp = { tex: R.G.image(c, { fmt: R.gl.R8 }), mesh: null };
}
function layStamp() { const a = R.w / R.h; if (stamp.mesh) R.G.free(stamp.mesh); const r = new Rig(); r.title(S.sim, 0, a, 0); const w = Math.min(0.90, 0.62 / a); stamp.mesh = R.stampMesh(S.m, r.c, { x: 0, y: a > 0.9 ? 0.02 : -0.02, w, h: w * (400 / 1024) * a }); stamp.a = a; }
function panne(titre, texte) { S.mode = 'boot'; const p = document.createElement('div'), h = document.createElement('h2'), q = document.createElement('p'), b = document.createElement('button'); p.id = 'panne'; h.textContent = titre; q.textContent = texte; b.className = 'panneau'; b.textContent = 'Relancer'; b.onclick = () => location.reload(); p.append(h, q, b); document.body.append(p); }
// Première estimation de la puissance de l'appareil ; la mesure en jeu l'affine ensuite
function devine() { try { const gl = R.gl, x = gl.getExtension('WEBGL_debug_renderer_info'), n = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); if (/Mali-(4|T|G3|G5[127])|Adreno \(TM\) (3|4|5[0-3]|61)|PowerVR|SwiftShader|llvmpipe/i.test(n) || navigator.deviceMemory <= 3) return 3; if (/Adreno \(TM\) (5|62|64[0-2])|Mali-G(6|7[126])/i.test(n) || navigator.deviceMemory <= 4) return 1; } catch (_) {} return 0; }
async function boot() {
  try {
    ui = new UI({ tap: () => { son.unlock(); son.play('tap'); }, pause: () => pause(true), resume: () => pause(false), restart, home: goHome, keep, sheet: () => {}, closed: () => { S.flame = FLAMES.find((f) => f.id === save.flame) || FLAMES[0]; }, flame: (f) => { S.flame = f; }, bought: () => son.play('fever'), opt: (k) => { if (k === 'qualite') { Q.lock = false; Q.base = 0; quality(true); } else son.opt(); } });
    son = new Audio(); R = new Renderer(canvas); fx = new Fx(); rig = new Rig(); scene = new Scene(R, fx);
    const etat = $('etat'); const fonts = document.fonts ? Promise.all([document.fonts.load('40px Rakkas'), document.fonts.load('500 20px Grenze'), document.fonts.load('700 20px Grenze')]) : 0; await R.load('./', (p) => { etat.textContent = p < 0.97 ? `La neige se pose… ${Math.round(p * 100)} %` : 'On allume les flambeaux…'; }); await fonts; quality(true); makeStamp(); R.resize(); { const m = new Mountain(7); R.warm(m, envAt(m, 1300), S.flame); R.clearWorld(m); } world(); S.mode = 'title'; ui.home(); last = performance.now(); update(0.016); $('charge').classList.add('fini'); setTimeout(() => $('charge').remove(), 1000); requestAnimationFrame(tick); son.load('./audio/');
    if (self.claude && claude.use) claude.use('downloads').then((d) => { downloads = d; }).catch(() => {});
  } catch (err) {
    console.error(err); panne('La montagne ne s’affiche pas', /webgl2/i.test(String(err && err.message)) ? 'Ce navigateur n’a pas WebGL 2. Mets-le à jour, ou ouvre le jeu dans Safari ou Chrome récent.' : 'Un fichier n’est pas arrivé. Vérifie ta connexion, puis relance.');
  }
}
// Contexte graphique perdu (mémoire, veille) : on relance une fois, en plus léger ; ensuite on demande
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault(); save.scale = Math.min(4, (save.scale | 0) + 2); persist(); let t = 0; try { t = +sessionStorage.getItem('flambeaux.perte') || 0; sessionStorage.setItem('flambeaux.perte', String(Date.now())); } catch (_) { t = Date.now(); }
  if (Date.now() - t > 60000) location.reload(); else panne('L’image s’est arrêtée', 'Ton téléphone manque de mémoire. Ferme d’autres applis, puis relance.');
});
if (location.hash === '#essai') self.essai = { S, get son() { return son; }, get tuto() { return tuto; }, get R() { return R; }, get rig() { return rig; }, inp, update, hear, get ui() { return ui; }, start, goHome, finish, save, stop() { paused = true; }, snap };
boot();
