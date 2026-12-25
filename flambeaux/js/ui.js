// Interface : compteurs, annonces, feuilles, carte postale.
import { save, persist, DEFIS, actifs, avance, nombre } from './store.js';
import { FLAMES } from './env.js';
import { HEAT_MAX } from './sim.js';
export const $ = (id) => document.getElementById(id);
const FLAMME = 'M17 0c2 8 13 14 13 28 0 10-6 17-14 17S2 39 2 29C2 20 9 17 9 9c5 3 6 8 6 12 3-5 4-13 2-21z';
const css = (c) => '#' + c.map((v) => Math.round(255 * Math.pow(Math.min(1, v), 1 / 2.2)).toString(16).padStart(2, '0')).join('');
const el = (t, a = {}, ...k) => { const e = document.createElement(t); for (const n in a) { if (n === 'text') e.textContent = a[n]; else if (n.startsWith('on')) e[n] = a[n]; else e.setAttribute(n, a[n]); } e.append(...k); return e; };
const svg = (vb, d, w, h) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', vb); s.setAttribute('aria-hidden', 'true'); if (w) { s.setAttribute('width', w); s.setAttribute('height', h); } for (const p of [].concat(d)) { const q = document.createElementNS('http://www.w3.org/2000/svg', 'path'); if (typeof p === 'string') q.setAttribute('d', p); else for (const k in p) q.setAttribute(k, p[k]); s.append(q); } return s; };

export class UI {
  constructor(cb) {
    this.cb = cb; this.last = {}; const on = (id, f) => ($(id).onclick = (e) => { e.stopPropagation(); cb.tap(); f(e); });
    on('b-pause', cb.pause); on('b-suite', cb.resume); on('b-refaire', cb.restart); on('b-quitter', cb.home); on('b-regp', () => this.reglages()); on('b-encore', cb.restart); on('b-accueil', cb.home); on('b-garder', cb.keep);
    on('b-flammes', () => this.flammes()); on('b-defis', () => this.defis()); on('b-aide', () => this.aide()); on('b-reg', () => this.reglages()); on('voile', () => this.close());
    this.flameColor();
  }
  flameColor() { const f = FLAMES.find((q) => q.id === save.flame) || FLAMES[0]; const s = document.documentElement.style; s.setProperty('--flamme', css(f.id === 'resine' ? [1, 0.46, 0.07] : f.f[0].map((v, i) => v * 0.45 + f.f[1][i] * 0.55))); s.setProperty('--braise', css(f.f[1])); return f; }
  show(id, on) { $(id).hidden = !on; }
  // --- Accueil
  home() { $('bourse').textContent = nombre(save.embers); $('record').textContent = save.best ? `Record ${nombre(save.best)}, ${nombre(save.bestDist)} m` : ''; $('accueil').hidden = false; requestAnimationFrame(() => $('accueil').classList.remove('part')); $('hud').hidden = true; $('fin').hidden = true; $('pause').hidden = true; $('geste').hidden = true; }
  leave() { $('accueil').classList.add('part'); setTimeout(() => { if ($('accueil').classList.contains('part')) $('accueil').hidden = true; }, 460); $('hud').hidden = false; $('fin').hidden = true; $('pause').hidden = true; this.last = {}; }
  // --- En descente : on n'écrit dans la page que ce qui change
  hud(sim, next) {
    const L = this.last, s = Math.floor(sim.score / 10) * 10, d = Math.floor(sim.L.s / 10) * 10 - 0, n = sim.line.length, k = sim.fever > 0 ? 100 * Math.min(1, sim.fever / 6.5) : Math.round((100 * sim.heat) / HEAT_MAX), av = sim.av && !sim.av.out ? Math.max(0, Math.round(sim.L.s - (n - 1) * sim.gap - sim.av.s)) : -1, g = av >= 0 ? -100 - av : next ? Math.max(0, Math.ceil((next - sim.L.s) / 10) * 10) : -1;
    if (L.s !== s) $('score').textContent = nombre((L.s = s)); if (L.d !== d) $('dist').textContent = nombre((L.d = d)) + ' m'; if (L.k !== k) $('jauge').style.setProperty('--k', (L.k = k) + '%'); if (L.g !== g) { L.g = g; $('but').textContent = g >= 0 ? `brasero ${g} m` : g <= -100 ? `avalanche à ${-100 - g} m` : ''; $('cap').classList.toggle('danger', g <= -100); }
    if (L.n !== n) { $('nb').textContent = '×' + n; const f = $('file'); f.classList.remove('monte'); if (L.n !== undefined && n > L.n) { void f.offsetWidth; f.classList.add('monte'); } L.n = n; } const e = sim.fever > 0; if (L.e !== e) $('hud').classList.toggle('embrase', (L.e = e));
  }
  say(txt, sub, cls = '') { const a = $('annonces'), rank = { zone: 3, '': 2, petit: 1 }[cls], now = performance.now(); if (this.rank > rank && now < this.until) return; this.rank = rank; this.until = now + (cls === 'zone' ? 1900 : cls === 'petit' ? 500 : 1000); const e = el('div', { class: cls, text: txt }); if (sub) e.append(el('small', { text: sub })); a.replaceChildren(e); clearTimeout(this.tm); this.tm = setTimeout(() => e.remove(), cls === 'zone' ? 3000 : 1750); }
  hint(txt, kind) { const g = $('geste'); if (!txt) { g.hidden = true; return; } g.className = 'ombre ' + (kind || ''); g.lastElementChild.textContent = txt; g.hidden = false; }
  // --- Feuilles
  sheet(titre, sous, ...body) { const f = $('feuille'); this.back = document.activeElement; f.replaceChildren(el('button', { class: 'fermer', 'aria-label': 'Fermer', onclick: () => { this.cb.tap(); this.close(); } }, svg('0 0 22 22', 'M3 1l8 8 8-8 2 2-8 8 8 8-2 2-8-8-8 8-2-2 8-8-8-8z', 22, 22)), el('h2', { text: titre })); if (sous) f.append(el('p', { class: 'sous', text: sous })); f.append(...body); f.hidden = false; $('voile').hidden = false; f.scrollTop = 0; f.querySelector('.fermer').focus({ preventScroll: true }); this.cb.sheet(titre); }
  close() { if ($('feuille').hidden) return; $('feuille').hidden = true; $('voile').hidden = true; this.cb.closed(); this.flameColor(); if (this.back && this.back.focus) this.back.focus({ preventScroll: true }); $('bourse').textContent = nombre(save.embers); }
  flammes() {
    let sel = FLAMES.find((f) => f.id === save.flame) || FLAMES[0]; const row = el('div', { class: 'flammes' }), b = el('button', { class: 'panneau', id: 'b-allume' }), info = el('p', { class: 'sous' });
    const paint = () => { [...row.children].forEach((c, i) => c.setAttribute('aria-pressed', FLAMES[i] === sel)); const own = save.owned.includes(sel.id); b.disabled = !own && save.embers < sel.prix; b.textContent = own ? (save.flame === sel.id ? 'Flamme en main' : 'Prendre cette flamme') : `Débloquer pour ${sel.prix} braises`; info.textContent = `Tu as ${nombre(save.embers)} braises.` + (!own && b.disabled ? ` Il en manque ${nombre(sel.prix - save.embers)}.` : ''); this.cb.flame(sel); };
    for (const f of FLAMES) { const c = css(f.f[1]), q = el('button', { onclick: () => { this.cb.tap(); sel = f; paint(); q.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); } }, svg('0 0 32 46', [{ d: FLAMME, fill: c }, { d: 'M16 20c1 5 6 8 6 14 0 5-3 8-6.500 8S9 39 9 34c0-4 3-6 3-10 2 1 3 3 3 5 1-2 1.500-5 1-9z', fill: css(f.f[0]) }]), el('span', { text: f.nom }), el('small', { text: save.owned.includes(f.id) ? f.sub : `${f.prix} braises` })); q.style.color = c; row.append(q); }
    b.onclick = () => { if (!save.owned.includes(sel.id)) { if (save.embers < sel.prix) return; save.embers -= sel.prix; save.owned.push(sel.id); this.cb.bought(); const i = FLAMES.indexOf(sel); row.children[i].querySelector('small').textContent = sel.sub; } else this.cb.tap(); save.flame = sel.id; persist(); this.flameColor(); paint(); };
    this.sheet('Flammes', '', info, row, b); paint();
  }
  defis() {
    const l = el('ul', { class: 'liste' }), A = actifs(); for (const d of A) { const v = avance(d), bar = el('i'); bar.style.width = (100 * v) / d.n + '%'; l.append(el('li', {}, el('span', { text: d.txt + (d.tot ? ` (${nombre(v)} sur ${nombre(d.n)})` : '') }), el('em', { text: `${d.r} braises` }), ...(d.tot ? [el('div', { class: 'barre' }, bar)] : []))); }
    if (!A.length) l.append(el('li', {}, el('span', { text: 'Tous les défis sont réussis. La montagne n’a plus de secret pour toi.' }))); const c = (b, t) => el('div', {}, el('b', { text: b }), t);
    this.sheet('Défis', `${save.done.length} réussis sur ${DEFIS.length}`, l, el('div', { class: 'chiffres' }, c(nombre(save.best), 'meilleur score'), c(nombre(save.bestDist) + ' m', 'plus longue descente'), c(String(save.bestLine), 'plus longue file')));
  }
  aide() {
    const g = (d, t) => el('div', {}, svg('0 0 52 52', d), el('p', { text: t })); const st = { fill: 'none', stroke: 'currentColor', 'stroke-width': 3.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }; const main = { d: 'M22 48c-5-6-9-10-12-14-2-3 2-6 5-3l5 5V20a3.500 3.500 0 0 1 7 0v10l10 2c3 1 5 3 4 7l-3 9z', fill: 'currentColor' };
    this.sheet('Comment jouer', '', el('div', { class: 'gestes' },
      g([main, { ...st, d: 'M8 10H2m0 0l4-4M2 10l4 4M34 10h14m0 0l-4-4m4 4l-4 4M14 10h14' }], 'Garde le pouce posé et glisse à gauche ou à droite pour tourner. Relâche, et la file reprend la pente.'),
      g([main, { ...st, d: 'M36 24V4m0 0l-6 6m6-6l6 6' }], 'Balaye vers le haut pour sauter. Balaye encore en l’air pour un salto, mais retombe sur tes skis.'),
      g([{ d: 'M27 2c2 8 13 14 13 28 0 10-6 17-14 17S12 41 12 31c0-9 7-12 7-20 5 3 6 8 6 12 3-5 4-13 2-21z', fill: css([1, 0.46, 0.07]) }], 'Passe près des skieurs au fanion orange : leur flambeau s’allume et ils rejoignent la file. Chaque flambeau rapporte un point par mètre.'),
      g([{ ...st, d: 'M8 44l10-14 8 6 9-16 9 24' }, { d: 'M33 4l3 6 6 1-4.500 4.500 1 6.500-5.500-3-5.500 3 1-6.500L24 11l6-1z', fill: css([1, 0.46, 0.07]) }], 'Si tu tombes, le flambeau passe au suivant. La descente s’arrête quand il n’y a plus personne pour le porter.'), ...(matchMedia('(pointer: fine)').matches ? [g([{ ...st, d: 'M8 26h12v12H8zM20 26h12v12H20zM32 26h12v12H32zM20 12h12v12H20z' }], 'Au clavier : flèches gauche et droite pour tourner, espace ou flèche haut pour sauter, P pour la pause.')] : [])), el('button', { class: 'panneau', text: 'Compris', onclick: () => { this.cb.tap(); this.close(); } }));
  }
  reglages() {
    const t = (k, n) => { const i = el('input', { type: 'checkbox', id: 'r-' + k }); i.checked = save.opt[k]; i.onchange = () => { save.opt[k] = i.checked; persist(); this.cb.opt(k); }; return el('label', { for: 'r-' + k }, n, i); }; const s = el('select', { id: 'r-q' }); for (const [v, n] of [['auto', 'Automatique'], ['haute', 'Haute'], ['legere', 'Légère']]) { const o = el('option', { value: v, text: n }); if (save.opt.qualite === v) o.selected = true; s.append(o); } s.onchange = () => { save.opt.qualite = s.value; persist(); this.cb.opt('qualite'); };
    this.sheet('Réglages', '', el('div', { class: 'reg' }, t('son', 'Bruitages'), t('musique', 'Musique'), t('vibre', 'Vibrations'), el('label', { for: 'r-q' }, 'Qualité de l’image', s)), el('p', { class: 'sous', text: 'Musique : arrangement d’« Un flambeau, Jeannette, Isabelle », noël du XVIIᵉ siècle.' }));
  }
  // --- Fin
  end(o) {
    $('mot').textContent = o.mot; $('detail').replaceChildren(...o.detail.map(([b, t]) => el('div', {}, el('b', { text: b }), t))); $('reussis').textContent = o.reussis.length ? `${o.reussis.length > 1 ? "Défis réussis" : "Défi réussi"} : ${o.reussis.map((d) => d.txt[0].toLowerCase() + d.txt.slice(1)).join(', ')} (+${o.reussis.reduce((a, d) => a + d.r, 0)} braises)` : ''; $('fin').hidden = false; $('hud').hidden = true; $('geste').hidden = true; $('b-garder').hidden = !o.keep;
    const T = $('total'), t0 = performance.now(), run = (n) => { const k = Math.min(1, (n - t0) / 900), e = 1 - Math.pow(1 - k, 3); T.textContent = nombre(o.score * e); if (k < 1 && !$('fin').hidden) requestAnimationFrame(run); }; run(t0); const c = $('carte'); c.style.animation = 'none'; void c.offsetWidth; c.style.animation = '';
  }
  postcard(photo, o) { // tirage dentelé des années 50
    const c = $('carte'), g = c.getContext('2d'), W = c.width, H = c.height; g.clearRect(0, 0, W, H); const step = 17.5, r = 5.4, m = 7; g.save(); g.beginPath(); g.moveTo(m, m);
    const edge = (x0, y0, x1, y1) => { const L = Math.hypot(x1 - x0, y1 - y0), n = Math.round(L / step), dx = (x1 - x0) / n, dy = (y1 - y0) / n, a = Math.atan2(dy, dx); for (let i = 0; i < n; i++) { const cx = x0 + dx * (i + 0.5), cy = y0 + dy * (i + 0.5); g.arc(cx, cy, r, a + Math.PI, a, true); g.lineTo(x0 + dx * (i + 1), y0 + dy * (i + 1)); } };
    edge(m, m, W - m, m); edge(W - m, m, W - m, H - m); edge(W - m, H - m, m, H - m); edge(m, H - m, m, m); g.closePath(); g.fillStyle = '#f4f3ef'; g.fill(); g.clip(); let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 2600; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(90,96,120,.05)' : 'rgba(255,255,255,.35)'; g.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 3, 1 + rnd() * 2); }
    const px = 40, py = 40, pw = W - 80, ph = H - 262; g.save(); g.beginPath(); g.rect(px, py, pw, ph); g.clip(); const k = Math.max(pw / photo.width, ph / photo.height), dw = photo.width * k, dh = photo.height * k; g.drawImage(photo, px + (pw - dw) / 2, py + (ph - dh) / 2, dw, dh); const v = g.createRadialGradient(W / 2, py + ph * 0.5, ph * 0.35, W / 2, py + ph * 0.5, ph * 0.80); v.addColorStop(0, 'rgba(20,16,40,0)'); v.addColorStop(1, 'rgba(20,16,40,.38)'); g.fillStyle = v; g.fillRect(px, py, pw, ph); g.restore();
    g.fillStyle = '#1d2748'; g.textBaseline = 'alphabetic'; let fs = 66; g.font = `${fs}px Rakkas`; while (g.measureText(o.zone).width > 500 && fs > 40) g.font = `${(fs -= 2)}px Rakkas`; g.fillText(o.zone, 44, H - 138); g.font = '500 34px Grenze'; g.fillStyle = '#47527a'; g.fillText(o.date, 45, H - 92); g.fillText(o.legende, 45, H - 50);
    // timbre
    const tx = W - 214, ty = H - 200, tw = 158, th = 156; g.save(); g.translate(tx + tw / 2, ty + th / 2); g.rotate(0.035); g.translate(-tw / 2, -th / 2); g.fillStyle = '#fbfaf6'; g.shadowColor = 'rgba(20,25,60,.35)'; g.shadowBlur = 7; g.shadowOffsetY = 2; g.beginPath(); g.moveTo(0, 0); const ed = (x0, y0, x1, y1) => { const n = 11, dx = (x1 - x0) / n, dy = (y1 - y0) / n, a = Math.atan2(dy, dx); for (let i = 0; i < n; i++) { g.lineTo(x0 + dx * (i + 0.25), y0 + dy * (i + 0.25)); g.arc(x0 + dx * (i + 0.5), y0 + dy * (i + 0.5), Math.hypot(dx, dy) * 0.25, a + Math.PI, a, true); g.lineTo(x0 + dx * (i + 1), y0 + dy * (i + 1)); } }; ed(0, 0, tw, 0); ed(tw, 0, tw, th); ed(tw, th, 0, th); ed(0, th, 0, 0); g.fill(); g.shadowColor = 'transparent';
    g.fillStyle = '#b8322b'; g.fillRect(13, 13, tw - 26, th - 26); g.save(); g.translate(26, 34); g.scale(1.55, 1.55); g.fillStyle = '#ffcf7a'; g.fill(new Path2D(FLAMME)); g.restore(); g.fillStyle = '#fbf3e2'; g.textAlign = 'right'; g.font = `${o.n > 9 ? 66 : 74}px Rakkas`; g.fillText(o.n, tw - 21, 84); g.font = '700 19px Grenze'; g.fillText(o.n > 1 ? 'flambeaux' : 'flambeau', tw - 21, 112); g.textAlign = 'left'; g.restore();
    // oblitération
    g.save(); g.translate(tx - 6, ty + 92); g.rotate(-0.16); g.strokeStyle = g.fillStyle = 'rgba(35,42,86,.62)'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 54, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, 38, 0, 7); g.lineWidth = 1.6; g.stroke(); g.textAlign = 'center'; g.font = '27px Rakkas'; g.fillText(o.dist, 0, 2); g.font = '700 17px Grenze'; g.fillText('mètres', 0, 20); for (let i = 0; i < 4; i++) { g.beginPath(); for (let x = 0; x <= 118; x += 4) g.lineTo(60 + x, -27 + i * 17 + Math.sin(x * 0.11) * 4.5); g.lineWidth = 2.6; g.stroke(); } g.restore(); g.restore();
  }
}
