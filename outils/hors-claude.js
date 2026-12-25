// Pour les jeux nés dans Claude : ici, sur GitHub Pages, on branche le partage du téléphone et le retour à l'accueil.
(() => {
  const accueil = new URL('../', document.currentScript.src).href, ici = location.href.split(/[?#]/)[0];
  const lien = (cls) => { const a = document.createElement('a'); a.href = accueil; a.className = 'vers-jeux ' + (cls || ''); a.textContent = '‹ Jeux'; a.setAttribute('aria-label', 'Revenir à tous les jeux'); return a; };
  async function partager(b) {
    const d = { title: document.title, url: ici };
    if (navigator.share) { try { await navigator.share(d); } catch (e) { /* partage annulé */ } return; }
    try { await navigator.clipboard.writeText(ici); const t = b.innerHTML; b.textContent = 'Lien copié'; setTimeout(() => { b.innerHTML = t; }, 1600); } catch (e) { prompt('Copie ce lien :', ici); }
  }
  document.addEventListener('click', (e) => { const s = e.target.closest && e.target.closest('claude-share'); if (s) { e.stopPropagation(); partager(e.target.closest('button') || s); } }, true);
  function pose() {
    document.querySelectorAll('claude-share[hidden]').forEach((s) => { s.hidden = false; });
    document.querySelectorAll('[data-retour-jeux]').forEach((p) => { if (!p.querySelector('.vers-jeux')) p.append(lien(p.dataset.retourJeux)); });
  }
  pose(); new MutationObserver(pose).observe(document.body, { childList: true, subtree: true });
})();
