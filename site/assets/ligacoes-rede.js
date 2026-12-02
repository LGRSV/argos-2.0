// Ligações que faltam no desenho da rede (pedido do João, 02/12/2026): a ponta do vão que não encosta no nó da rede (jumper
// no mesmo poste, ponte de reserva, NA), de gis/ligacoes_provaveis.py → dados/redes/ligacoes/<i>_<j>.json.gz.
// Do zoom 15 em diante, na cor da classe do vão (T1 azul, T2 verde, T3 amarelo; segue os botões T1/T2/T3); até 5 m traço
// cheio (jumper/mesmo poste), acima disso tracejado com a dica "ligação provável: não está no cadastro".
(function () {
  'use strict';
  const eu = document.currentScript;
  if (!eu) return;
  const BASE = new URL('../dados/redes/ligacoes/', eu.src).href;
  const Z_MIN = 15, COR = { 1: '#3b82f6', 2: '#22c55e', 3: '#facc15' };
  let map = null, L = null, ind = null, camada = null, rend = null, pedido = 0;
  const cache = new Map();
  const gz = url => {
    if (cache.has(url)) return cache.get(url);
    const p = fetch(url).then(async r => {
      if (!r.ok) return [];
      if (typeof DecompressionStream === 'undefined') return [];
      return JSON.parse(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).text());
    }).catch(() => []);
    cache.set(url, p);
    if (cache.size > 120) cache.delete(cache.keys().next().value);
    return p;
  };
  function cls() { try { return window.ARGOS_SATMAP.cls(); } catch (e) { return { T1: true, T2: true, T3: true }; } }
  async function desenha() {
    if (!map || !ind) return;
    const meu = ++pedido;
    if (map.getZoom() < Z_MIN) { if (camada) camada.clearLayers(); return; }
    const b = map.getBounds(), C = ind.cel, tem = new Set(ind.celulas);
    const i0 = Math.floor((b.getSouth() + 90) / C), i1 = Math.floor((b.getNorth() + 90) / C);
    const j0 = Math.floor((b.getWest() + 180) / C), j1 = Math.floor((b.getEast() + 180) / C);
    const ps = [];
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) if (tem.has(i + '_' + j)) ps.push(gz(BASE + i + '_' + j + '.json.gz'));
    const listas = await Promise.all(ps);
    if (meu !== pedido) return;
    const k = cls(), on = { 1: k.T1 !== false, 2: k.T2 !== false, 3: k.T3 !== false };
    camada.clearLayers();
    const z = map.getZoom(), w = z < 17 ? 2 : 3;
    for (const rs of listas) for (const r of rs) {
      const c = r[7] || 3;
      if (!on[c]) continue;
      const prov = r[6] === 'p';
      const pl = L.polyline([[r[0], r[1]], [r[2], r[3]]], { renderer: rend, color: COR[c], weight: w, opacity: prov ? 0.85 : 1,
        dashArray: prov ? '4 4' : null, interactive: prov, lineCap: 'round' });
      if (prov) pl.bindTooltip(`Ligação provável (${String(r[5]).replace('.', ',')} m): não está no cadastro · ${r[4]}`, { sticky: true });
      camada.addLayer(pl);
    }
  }
  function liga() {
    const S = window.ARGOS_SATMAP;
    map = S && S.map && S.map();
    L = window.L;
    if (!map || !L) { setTimeout(liga, 1000); return; }
    if (!map.getPane('st-ligacoes')) { const pn = map.createPane('st-ligacoes'); pn.style.zIndex = 401; }
    rend = L.canvas({ pane: 'st-ligacoes', padding: 0.2 });
    camada = L.layerGroup().addTo(map);
    fetch(BASE + 'indice.json').then(r => (r.ok ? r.json() : null)).then(j => { ind = j; desenha(); }).catch(() => {});
    map.on('moveend zoomend', desenha);
    document.addEventListener('argos-cls', () => setTimeout(desenha, 50));
    document.addEventListener('click', e => { if (e.target.closest && e.target.closest('.st-cls')) setTimeout(desenha, 80); }, true);
  }
  if (document.readyState === 'complete') setTimeout(liga, 500); else window.addEventListener('load', () => setTimeout(liga, 500));
})();
