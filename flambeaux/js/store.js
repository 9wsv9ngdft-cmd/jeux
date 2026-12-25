// Mémoire du joueur (dans ce navigateur) et défis.
const KEY = 'flambeaux.v1';
const BASE = { best: 0, bestDist: 0, bestLine: 0, nights: 0, runs: 0, embers: 0, owned: ['resine'], flame: 'resine', done: [], tot: { embers: 0, graze: 0, snowmen: 0, gates: 0, recruits: 0, dist: 0 }, tuto: {}, opt: { son: true, musique: true, vibre: true, qualite: 'auto' }, scale: 0 };
export const save = load();
function load() {
  let d = {}; try { d = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { d = {}; }
  const o = { ...BASE, ...d }; o.tot = { ...BASE.tot, ...(d.tot || {}) }; o.opt = { ...BASE.opt, ...(d.opt || {}) }; o.tuto = { ...(d.tuto || {}) }; o.owned = Array.isArray(d.owned) && d.owned.length ? d.owned : ['resine']; o.done = Array.isArray(d.done) ? d.done : []; return o;
}
export function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* navigation privée : la partie reste jouable */ } }

// run : à réussir dans une même descente · tot : cumulé
export const DEFIS = [
  { id: 'l6', txt: 'Rassemble 6 flambeaux dans la même file', k: 'line', n: 6, r: 20 },
  { id: 'e40', txt: 'Ramasse 40 braises en une descente', k: 'embers', n: 40, r: 20 },
  { id: 'z1', txt: 'Descends jusqu’à La Sapinière', k: 'zone', n: 1, r: 15 },
  { id: 'f5', txt: 'Frôle 5 sapins en une descente', k: 'graze', n: 5, r: 25 },
  { id: 'g3', txt: 'Allume 3 braseros en une descente', k: 'gates', n: 3, r: 25 },
  { id: 'o2', txt: 'Saute par-dessus 2 obstacles', k: 'over', n: 2, r: 30 },
  { id: 's1', txt: 'Réussis un salto', k: 'flips', n: 1, r: 30 },
  { id: 'z2', txt: 'Descends jusqu’au Glacier', k: 'zone', n: 2, r: 30 },
  { id: 'l10', txt: 'Rassemble 10 flambeaux dans la même file', k: 'line', n: 10, r: 40 },
  { id: 'b2', txt: 'Déclenche 2 embrasements en une descente', k: 'fevers', n: 2, r: 40 },
  { id: 'n3', txt: 'Renverse 3 bonshommes de neige', k: 'snowmen', n: 3, r: 30, tot: 1 },
  { id: 'd15', txt: 'Parcours 1 500 mètres', k: 'dist', n: 1500, r: 40 },
  { id: 'z3', txt: 'Descends jusqu’au Lac gelé', k: 'zone', n: 3, r: 50 },
  { id: 'c600', txt: 'Descends 600 mètres sans une chute', k: 'clean', n: 600, r: 50 },
  { id: 'e500', txt: 'Ramasse 500 braises', k: 'embers', n: 500, r: 60, tot: 1 },
  { id: 'z4', txt: 'Arrive au Village', k: 'zone', n: 4, r: 80 },
  { id: 's3', txt: 'Réussis 3 saltos en une descente', k: 'flips', n: 3, r: 70 },
  { id: 'l15', txt: 'Rassemble 15 flambeaux dans la même file', k: 'line', n: 15, r: 80 },
  { id: 'g8', txt: 'Allume 8 braseros en une descente', k: 'gates', n: 8, r: 90 },
  { id: 'n1', txt: 'Termine la première nuit', k: 'night', n: 1, r: 120 },
  { id: 'f100', txt: 'Frôle 100 sapins', k: 'graze', n: 100, r: 120, tot: 1 },
  { id: 'l22', txt: 'Rassemble 22 flambeaux dans la même file', k: 'line', n: 22, r: 150 },
  { id: 'd4', txt: 'Parcours 4 000 mètres', k: 'dist', n: 4000, r: 200 },
  { id: 'n2', txt: 'Termine deux nuits d’affilée', k: 'night', n: 2, r: 300 },
];
export const actifs = () => DEFIS.filter((d) => !save.done.includes(d.id)).slice(0, 3);
export const avance = (d, st) => Math.min(d.n, Math.floor((d.tot ? save.tot[d.k] || 0 : 0) + ((st && st[d.k]) || 0)));
// Vérifie les défis en cours ; renvoie ceux qui viennent d'être réussis
export function verifie(st, slots) { const out = []; for (const d of slots) if (!save.done.includes(d.id) && avance(d, st) >= d.n) { save.done.push(d.id); save.embers += d.r; out.push(d); } if (out.length) persist(); return out; }
export const nombre = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
