// Base GIS sem servidor (pedido do João, 01/12/2026): no site publicado (GitHub Pages) não existe o servidor.py, então
// as chamadas a /api/gis/... (busca-gis.js, busca-lote.js) são respondidas aqui, com os arquivos leves de
// dados/gis/ (gis/gera_gis_estatico.py, a partir da base pública: sem ponto de entrega, iluminação pública, vãos, nomes,
// telefones, CPF e IPs). No PC, com o servidor ligado, nada muda (só entra no github.io ou com ?estatico=1).
// Responde: status, busca (exato e "começa com"), perto (caixa da tela e raio), item (o ativo + as OS dele) e lote.
// O resto (grupos, grupo, historico, os_area, ss) devolve 404 e a página usa o caminho sem servidor que já tinha.
(function () {
  'use strict';
  const eu = document.currentScript;
  const RAIZ = new URL('../', eu.src).href, BASE = RAIZ + 'dados/gis/';
  const LIGADO = /\.github\.io$/i.test(location.hostname) || /[?&]estatico=1\b/.test(location.search);
  if (!LIGADO || !window.fetch) return;
  const fetch0 = window.fetch.bind(window);
  const cache = new Map(), idCel = new Map();
  let metaP = null;
  const meta = () => metaP || (metaP = fetch0(BASE + 'meta.json').then(r => (r.ok ? r.json() : null)).catch(() => null));
  // arquivo .json.gz (o Pages entrega o gzip cru): descompacta no navegador
  function gz(url) {
    if (cache.has(url)) return cache.get(url);
    const p = fetch0(url).then(async r => {
      if (!r.ok) return null;
      if (typeof DecompressionStream === 'undefined') return null;
      const txt = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).text();
      return JSON.parse(txt);
    }).catch(() => null);
    cache.set(url, p);
    if (cache.size > 400) cache.delete(cache.keys().next().value);
    return p;
  }
  const celDe = (M, lat, lon) => [Math.floor((lat + 90) / M.cel), Math.floor((lon + 180) / M.cel)];
  async function celula(i, j) {
    const c = await gz(`${BASE}c/${i}_${j}.json.gz`);
    if (c && !c.ix) { c.ix = new Map(); for (const r of c.r) { c.ix.set(r[0], r); idCel.set(r[0], [i, j]); } }
    return c;
  }
  const linha = (M, c, r, como, chave) => ({ id: r[0], cam: M.cams[r[1]], tipo: M.tipos[r[2]], rot: r[3], sub: c.s[r[4]], al: c.a[r[5]],
    lat: r[6], lon: r[7], como: como || '', chave: chave || '' });
  // a mesma chave do servidor (gis_lib.chave): maiúsculas, só letras e números; número puro sem zeros à esquerda
  const chave = s => { let k = String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^0-9A-Z]/g, '');
    if (/^\d+$/.test(k)) k = k.replace(/^0+/, '') || '0'; return k; };
  const IMP = { se: 0, rg: 1, bc: 1, is: 2, tr: 3, re: 3, cv: 3, to: 4, pr: 5, ec: 5, po: 6, ip: 7 };
  const imp = c => (c in IMP ? IMP[c] : 8);

  async function porChave(k, lim) {
    // as entradas da chave k (exatas) e as que começam com k: [[chave, id, i, j], ...] em ordem
    if (k.length < 3) return { exato: [], comeca: [] };
    const L = await gz(`${BASE}k/_${k.slice(0, 3)}.json.gz`) || [];
    let a = 0, b = L.length;
    while (a < b) { const m = (a + b) >> 1; if (L[m][0] < k) a = m + 1; else b = m; }
    const exato = [], comeca = [];
    for (let x = a; x < L.length && L[x][0].startsWith(k); x++) {
      if (L[x][0] === k) exato.push(L[x]); else if (comeca.length < lim * 3) comeca.push(L[x]);
      if (exato.length >= lim && comeca.length >= lim * 3) break;
    }
    return { exato, comeca };
  }
  async function resolve(M, ents, como, lim, vistos, out) {
    for (const [k, id, i, j] of ents) {
      if (out.length >= lim || vistos.has(id)) continue;
      const c = await celula(i, j), r = c && c.ix.get(id);
      if (!r) continue;
      vistos.add(id);
      out.push(linha(M, c, r, como, k));
    }
  }

  const ROTAS = {
    async status() {
      const M = await meta();
      return M ? [200, { ok: true, gerado: M.base_gerada, base: 'estática (dados/gis)', ativos: M.ativos, estatico: true }]
        : [200, { ok: false, msg: 'Base GIS estática não encontrada.' }];
    },
    async busca(q) {
      const M = await meta();
      if (!M) return [200, { ok: false, itens: [] }];
      const txt = (q.get('q') || '').trim().slice(0, 200), lim = Math.max(1, Math.min(+q.get('n') || 25, 200));
      const m = /^\s*(?:uc|cdc)\s*[:#nº°]?\s*([\d.\-]+)\s*$/i.exec(txt);
      const k = chave(m ? m[1] : txt);
      if (!k) return [200, { ok: true, itens: [], q: txt }];
      const { exato, comeca } = await porChave(k, lim), vistos = new Set(), itens = [];
      await resolve(M, exato, 'exato', lim, vistos, itens);
      await resolve(M, comeca, 'começa', lim, vistos, itens);
      if (m) for (let x = itens.length - 1; x >= 0; x--) if (itens[x].tipo !== 'UC') itens.splice(x, 1);
      itens.sort((a, b) => (a.como !== b.como ? (a.como === 'exato' ? -1 : 1) : (a.tipo !== 'UC') - (b.tipo !== 'UC') || a.chave.length - b.chave.length));
      return [200, { ok: true, q: txt, chave: k, filtro: m ? ['UC'] : [], itens, estatico: true }];
    },
    async perto(q) {
      const M = await meta();
      if (!M) return [200, { ok: false, itens: [] }];
      let s, w, n, e, lim = 1500;
      if (q.has('bbox')) {
        [s, w, n, e] = q.get('bbox').split(',').map(Number);
        lim = Math.max(100, Math.min(+q.get('n') || 4000, 6000));
        if (![s, w, n, e].every(Number.isFinite) || n <= s || e <= w || (n - s) * (e - w) > 0.05) return [400, { ok: false }];
      } else {
        const lat = +q.get('lat'), lon = +q.get('lon'), raio = Math.min(+q.get('r') || 80, 400);
        if (![lat, lon, raio].every(Number.isFinite)) return [400, { ok: false }];
        const dl = raio / 111320, dn = dl / Math.max(Math.cos(lat * Math.PI / 180), 0.2);
        [s, w, n, e] = [lat - dl, lon - dn, lat + dl, lon + dn];
      }
      const soEq = q.get('so') === 'equip', fora = soEq ? new Set(['po', 'ip', 'pe', 'pr', 'ec', 'uc']) : new Set(['pe', 'uc']);
      const [i0, j0] = celDe(M, s, w), [i1, j1] = celDe(M, n, e), pedidos = [];
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) pedidos.push(celula(i, j));
      const todos = [];
      for (const c of await Promise.all(pedidos)) {
        if (!c) continue;
        for (const r of c.r) {
          const cam = M.cams[r[1]];
          if (fora.has(cam) || r[6] < s || r[6] > n || r[7] < w || r[7] > e) continue;
          todos.push([imp(cam), c, r]);
        }
      }
      todos.sort((a, b) => a[0] - b[0]);
      return [200, { ok: true, itens: todos.slice(0, lim).map(([, c, r]) => linha(M, c, r)), total: todos.length, estatico: true }];
    },
    async item(q) {
      const M = await meta(), id = +q.get('id');
      if (!M || !id) return [400, { ok: false }];
      const ij = idCel.get(id);
      if (!ij) return [404, { ok: false }];
      const c = await celula(ij[0], ij[1]), r = c && c.ix.get(id);
      if (!r) return [404, { ok: false }];
      const out = Object.assign(linha(M, c, r), { ok: true, grupos: [], estatico: true });
      const o = await gz(`${BASE}o/${ij[0]}_${ij[1]}.json.gz`), lst = o && o[String(id)];
      if (lst) {
        out.os = lst[1].map(x => ({ num: x[0], ligacao: '', dist: null, esquema: x[1], situacao: x[2], criada: x[3], fim: x[4], equipe: x[5] }));
        out.os_total = lst[0];
      }
      return [200, out];
    },
    async lote(q, corpo) {
      const M = await meta();
      if (!M) return [200, { ok: false, itens: [] }];
      const t0 = performance.now();
      let texto = q.get('q') || '';
      try { if (corpo) texto = JSON.parse(corpo).q || texto; } catch (_) { /* corpo não é JSON */ }
      const cods = [], vistos = new Set();
      let ignorados = 0;
      for (const parte of String(texto).slice(0, 200000).split(/[\r\n\t;,|]+/)) {
        const uc = /^\s*(?:u\.?\s?c|cdc)\b\.?\s*[:#nº°]?\s*(\d[\d.\-]*)\s*$/i.exec(parte);
        const ps = uc ? ['UC ' + uc[1]] : parte.split(/\s+/).filter(Boolean);
        for (const p of ps) {
          if (!/\d/.test(p) || p.replace(/[^0-9A-Za-z]/g, '').length < 2) { if (p.trim()) ignorados++; continue; }
          const k = p.toUpperCase();
          if (!vistos.has(k)) { vistos.add(k); cods.push(p); }
        }
      }
      const cortados = Math.max(0, cods.length - 500), out = [];
      for (const cod of cods.slice(0, 500)) {
        const so = /^UC /.test(cod), k = chave(so ? cod.slice(3) : cod);
        const { exato } = await porChave(k, 20), its = [];
        await resolve(M, exato, 'exato', 20, new Set(), its);
        const lst = so ? its.filter(x => x.tipo === 'UC') : its;
        const sit = lst.length === 1 ? 'ok' : lst.length ? 'amb' : 'nao';
        out.push({ q: cod, sit, item: lst[0] || null, cands: sit === 'amb' ? lst.slice(0, 10) : [], n: lst.length });
      }
      const tipos = {};
      for (const o of out) if (o.sit === 'ok') tipos[o.item.tipo] = (tipos[o.item.tipo] || 0) + 1;
      const dom = Object.entries(tipos).sort((a, b) => b[1] - a[1])[0], soma = Object.values(tipos).reduce((a, b) => a + b, 0);
      if (dom && dom[1] >= 3 && dom[1] >= 0.6 * soma) {
        for (const o of out) if (o.sit === 'amb') { const c = o.cands.filter(x => x.tipo === dom[0]); if (c.length === 1) Object.assign(o, { sit: 'ok', item: c[0], auto: `pelo tipo da maioria da lista (${dom[0]})` }); }
      }
      const cont = { ok: 0, amb: 0, nao: 0 };
      for (const o of out) cont[o.sit]++;
      return [200, { ok: true, itens: out, cont, ignorados, cortados, ms: Math.round(performance.now() - t0), estatico: true }];
    },
  };

  window.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const m = /(?:^|\/)api\/gis\/([a-z_]+)\/?(\?[^#]*)?/.exec(url);
    if (!m) return fetch0(input, init);
    const f = ROTAS[m[1]];
    if (!f) return Promise.resolve(new Response('{"ok":false}', { status: 404, headers: { 'Content-Type': 'application/json' } }));
    const corpo = init && typeof init.body === 'string' ? init.body : null;
    return f(new URLSearchParams(m[2] || ''), corpo)
      .catch(() => [200, { ok: false }])
      .then(([st, obj]) => new Response(JSON.stringify(obj), { status: st, headers: { 'Content-Type': 'application/json' } }));
  };
})();
