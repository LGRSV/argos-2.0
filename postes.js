// Postes da média tensão, de perto (como no mapa antigo): círculo branco na ponta de cada vão. Saem do arquivo da rede do alimentador,
// só dos trechos que estão na tela, e por isso seguem os botões T1, T2 e T3.
const corrida = c => { const o = []; for (let i = 0; i < c.length; i += 2) for (let k = 0; k < c[i + 1]; k++) o.push(c[i]); return o; };
// só a ponta de cada vão (mesmo formato de rede.js, sem montar a rede inteira): [número, trecho, la, lo]
export function pontas(J) {
  const t = corrida(J.t), A = new Int32Array(J.p.length), B = new Int32Array(J.p.length), L = [];
  J.g.forEach((s, i) => { const p = J.p[i] ? i - J.p[i] : -1; let a = p < 0 ? 0 : A[p], b = p < 0 ? 0 : B[p], k = s[0] === '!' ? 1 : 0; const le = () => { let r = 0, h = 0, c; do { c = s.charCodeAt(k++) - 63; r |= (c & 31) << h; h += 5; } while (c >= 32); return r & 1 ? ~(r >> 1) : r >> 1; }; while (k < s.length) { a += le(); b += le(); } A[i] = a; B[i] = b; if (J.o[i]) L.push([J.o[i], t[i], a / 1e5, b / 1e5]); });
  return L;
}
export function postes({map, url}) {
  const Z = 16, src = 'poste', FC = features => ({type: 'FeatureCollection', features}), LIN = ['t1', 't2', 't3']; let vez = 0, feito = '';
  const G = new Map(), erro = new Map(), traz = al => { if (Date.now() - (erro.get(al) || 0) < 6e4) return Promise.reject(0); const x = G.get(al) || fetch(url(al)).then(r => { if (!r.ok) throw 0; return r.json(); }).then(pontas); G.delete(al); G.set(al, x); x.catch(() => { G.delete(al); erro.set(al, Date.now()); }); return x; };      // arquivo que falhou espera 1 minuto antes de nova tentativa
  map.addSource(src, {type: 'geojson', data: FC([])});
  map.addLayer({id: 'poste', type: 'circle', source: src, minzoom: Z, paint: {'circle-radius': ['interpolate', ['linear'], ['zoom'], 16, 2.6, 18, 5, 20, 8], 'circle-color': '#fff', 'circle-stroke-color': '#0b0e10', 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 16, 1, 19, 2]}}, 'aTR');
  map.addLayer({id: 'posten', type: 'symbol', source: src, minzoom: 18, layout: {'icon-image': ['concat', 'A|', ['get', 'n']], 'icon-anchor': 'top', 'icon-offset': [0, 11], 'icon-padding': 1}}, 'aTR');
  async function atual() {
    const eu = ++vez; if (map.getZoom() < Z) { if (feito) { feito = ''; map.getSource(src).setData(FC([])); } return; }
    const F = map.queryRenderedFeatures({layers: LIN.filter(l => map.getLayer(l))}), tr = new Set(F.map(f => f.id)), als = [...new Set(F.map(f => f.properties.a))], b = map.getBounds(), dx = (b.getEast() - b.getWest()) * .3, dy = (b.getNorth() - b.getSouth()) * .3;
    const chave = [b.toString(), ...[...tr].sort()].join(); if (chave === feito) return; let caiu = false;
    const Rs = await Promise.all(als.map(a => traz(a).catch(() => { caiu = true; return null; }))); while (G.size > Math.max(24, als.length)) G.delete(G.keys().next().value); if (eu !== vez) return; const vis = new Set(), L = [];
    for (const R of Rs) for (const [n, x, la, lo] of R || []) { if (vis.has(n) || !tr.has(x) || lo < b.getWest() - dx || lo > b.getEast() + dx || la < b.getSouth() - dy || la > b.getNorth() + dy) continue; vis.add(n); L.push({type: 'Feature', properties: {n: String(n)}, geometry: {type: 'Point', coordinates: [lo, la]}}); }
    feito = chave; if (caiu) setTimeout(() => { if (feito === chave) { feito = ''; atual(); } }, 6e4); map.getSource(src).setData(FC(L));
  }
  map.on('idle', atual);
  // clique certeiro num poste; longe demais, o clique continua escolhendo o trecho
  return {em: p => map.getZoom() < 17 ? null : map.queryRenderedFeatures([[p.x - 3, p.y - 3], [p.x + 3, p.y + 3]], {layers: ['poste']})[0]};
}
