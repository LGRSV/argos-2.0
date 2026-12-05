// Ativos de proteção a partir de dados/trechos/<AL>.js (06/12): as mesmas contas do Priorizador do mapa (alimentador-no-mapa.js
// linhasAl + priorizador-mapa.js zonas), em módulo único para a página priorizacao/ e para o gerador do resumo
// (gis/resumo_priorizador.js). Uma "zona" = o ativo de proteção (DJ, religador, chave) + o trecho que ele abre + as derivações
// sem chave abaixo dele. A nota usa o motor (VERA.avaliar) e os pesos de quem chama. Sem DOM. Reclassificações do navegador
// (ARGOS_RECLASS) não entram: a classe é a do arquivo.
// (04/12/2026, pedido do dono) NAE, DEC e FEC só depois da última limpeza efetiva do trecho ou da zona do ativo, pelos vãos
// (VERA.cortes); sem ela, os 12 meses. A janela usada vai em x.jan (VERA.janelaTxt: "desde a limpeza de 12/03/2026" ou "12 meses").
(function (root, fabrica) {
  const m = fabrica();
  if (typeof module !== 'undefined' && module.exports) module.exports = m; else root.ARGOS_ATIVOS = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function decodifica(X) {
    if (!X || !Array.isArray(X.trechos) || !Array.isArray(X.va) || typeof X.nos !== 'string') return null;
    const n = X.va.length, V = new Array(n), vt = [];
    for (let k = 0; k < X.vt.length; k += 2) for (let q = 0; q < X.vt[k + 1]; q++) vt.push(X.vt[k]);
    let id = 0;
    for (let j = 0; j < n; j++) { id = j ? id + X.vid[j] : X.vid[0]; V[j] = [0, 0, 0, 0, vt[j], id, 0, 0, X.vm[j] / 10]; }   // só trecho, id e metros (sem a geometria)
    return { D: { trechos: X.trechos, vaos: V, nae: X.nae || null, meta: X.meta || {} }, LP: X.limpeza || null };
  }
  // os trechos de um alimentador com o que a nota pede (PZ = ARGOS_PRAZO, hoje = PZ.hoje())
  function linhas(cod, X, PZ, hoje) {
    const u = decodifica(X); if (!u) return null;
    const { D, LP } = u, T = D.trechos, V = D.vaos, N = X.nota || {}, d0 = Date.parse(((N.decfec && N.decfec.d0) || '2026-01-01') + 'T00:00:00Z');
    const CL = T.map(t => { const c = String(t.nome).split('-')[0]; return c === 'T1' || c === 'T2' ? c : 'T3'; });
    const ultV = new Map(), ksV = new Map(), exV = new Map();   // exV: o dia da última OS EXECUTADA de cada vão (o corte da nota)
    if (LP && LP.vaos && Array.isArray(LP.os)) for (const id in LP.vaos) { let m = null, mx = null; ksV.set(id, LP.vaos[id]); for (const k of LP.vaos[id]) { const o = LP.os[k], d = o && o.data; if (d && (!m || d > m)) m = d; if (d && o.sit === 'EXECUTADA' && (!mx || d > mx)) mx = d; } if (m) ultV.set(id, m); if (mx) exV.set(id, mx); }
    const vt = T.map(() => []); V.forEach((v, j) => { if (vt[v[4]]) vt[v[4]].push(j); });
    const naeN = {}, todas = [...((D.nae && D.nae.oc) || []), ...((D.nae && D.nae.ext) || [])];
    for (const o of todas) if (o.trecho) naeN[o.trecho] = (naeN[o.trecho] || 0) + 1;
    const dia = iso => Math.round((Date.parse(iso + 'T00:00:00Z') - d0) / 864e5), ocT = {};
    for (const o of todas) { if (!o.trecho || !o.mes || !o.dia) continue; (ocT[o.trecho] = ocT[o.trecho] || []).push([dia(o.mes.slice(0, 4) + '-' + o.dia.slice(3, 5) + '-' + o.dia.slice(0, 2)), o.cons || 0, o.dur || 0, o.col ? 1 : 0, 0, o.df || null, o.xp ? 1 : 0]); }
    const porNome = new Map(T.map(t => [t.nome, t]));
    const zona = t => { let x = t, k = 0; while (x && x.inicio_tipo !== 'DJ' && x.inicio_tipo !== 'RL' && x.inicio_tipo !== 'FU' && x.pai && k++ < 200) x = porNome.get(x.pai); return x && /^(DJ|RL|FU)$/.test(x.inicio_tipo) ? x.nome : t.nome; };
    const meta = D.meta || {};
    const rows = T.map((t, i) => {
      const m = { dia: 0, vence: 0, vencida: 0, sem: 0 }, cov = new Map(), lv = new Map(); let ext = 0;
      for (const j of vt[i]) {
        const v = V[j], c = CL[v[4]] || 'T3', d = ultV.get(String(v[5])), dx = exV.get(String(v[5])); ext += v[8]; m[d ? PZ.situacao(d, c, hoje) : 'sem'] += v[8];
        if (dx) { const n = dia(dx); lv.set(n, (lv.get(n) || 0) + v[8]); }
        const kk = ksV.get(String(v[5])); if (kk) for (const k of kk) cov.set(k, (cov.get(k) || 0) + v[8]);
      }
      const os = [];   // OS de faixa [dia, executada, fração do trecho coberta, número]
      for (const [k, mm] of cov) { const o = LP.os[k]; if (!o) continue; const ex = o.sit === 'EXECUTADA', d = ex ? o.data : o.criada; if (d) os.push([dia(d), ex ? 1 : 0, Math.min(1, mm / (ext || 1)), o.os_completa || o.os]); }
      return { t: t.nome, cls: CL[i], m: ext || (t.ext || 0), nae: naeN[t.nome] || 0, dia: m.dia, vence: m.vence, vencida: m.vencida, sem: m.sem, ini: t.inicio, tipo: t.inicio_tipo, sub: t.sub || '', elo: t.elo || '', loc: t.loc || '',
        ll: t.ll || null, pai: t.pai || null, z: zona(t), oc: ocT[t.nome] || [], os, li: t.li || null, sol: t.sol || null,
        lv: [...lv] };   // [dia da última OS executada, metros] dos vãos limpos (o corte da nota: VERA.cortes)
    });
    return { cod, se: meta.se || '', lente: Number.isInteger(meta.lente) ? meta.lente : null, ocAte: (N.decfec && N.decfec.oc_ate) || null, d0: (N.decfec && N.decfec.d0) || '2026-01-01', temDf: !!N.decfec, rows };
  }
  const TIPO = { DJ: 'Disjuntor', RD: 'Religador', RL: 'Religador', FU: 'Chave fusível', FR: 'Fusível religadora', CF: 'Chave faca', IS: 'Interruptora', CT: 'Chave tripolar' };
  const tipoDe = r => (r.tipo === 'DJ' ? TIPO.DJ : r.tipo === 'RL' ? TIPO.RL : TIPO[r.sub] || (r.tipo === 'FU' ? 'Proteção' : 'Derivação sem proteção'));
  // as zonas (VERA = o motor)
  function zonas(c, cod, VERA) {
    const zs = []; if (!c || !c.rows.length) return zs;
    let R = null, CT = null, JW = null; const ref = c.ocAte;
    if (ref && VERA) {
      const P = VERA.parametrosPadrao({ oc_ate: ref }), d0 = Date.parse(c.d0 + 'T00:00:00Z'), fim = Math.round((Date.parse(ref + 'T00:00:00Z') - d0) / 864e5);
      // (04/12) o corte de cada trecho: a última limpeza efetiva dele ou da zona do ativo, pelos vãos (VERA.cortes)
      CT = VERA.cortes ? VERA.cortes(c.rows, P.cobEfetiva) : null;
      JW = { d0, fim, jan: P.janela * 30.44 };
      const ts = c.rows.map((r, i) => { const ex = new Set(); r.oc.forEach((o, j) => { if (o[6]) ex.add(j); }); return { i, n: r.t, al: cod, a: 0, c: r.cls === 'T1' ? 1 : r.cls === 'T2' ? 2 : 3, km: r.m / 1000, oc: r.oc.map(o => o.slice(0, 5)), os: r.os, dfc: c.temDf ? r.oc.map(o => o[5]) : null, exp: ex.size ? ex : null, lente: c.lente, reg: '', cf: '', lf: CT ? CT.lf[i] : null }; });
      try { R = VERA.avaliar({ d0, trechos: ts, dfc: c.temDf ? {} : null, exp: {}, ucs: null, excecao: new Set(), ocIni: 0, ocFim: fim }, VERA.PESOS, P, { ga: new Set(), plano: new Set() }).res; } catch (e) { R = null; }
    }
    const porZ = new Map(), idx = new Map(c.rows.map((r, i) => [r.t, i]));
    c.rows.forEach((r, i) => { const z = idx.has(r.z) ? r.z : r.t; if (!porZ.has(z)) porZ.set(z, []); porZ.get(z).push(i); });
    // o trecho principal de cada zona (para "por trecho"): sobe pelo pai até o T1 ou o T2 de um religador
    const ehP = r => r.cls === 'T1' || (r.cls === 'T2' && r.tipo === 'RL');
    const principal = t => { let r = c.rows[idx.get(t)], k = 0; while (r && !ehP(r) && r.pai && idx.has(r.pai) && k++ < 400) r = c.rows[idx.get(r.pai)]; return r && ehP(r) ? r.t : t; };
    for (const [z, is] of porZ) {
      const h = c.rows[idx.get(z)], li = Array.isArray(h.li) ? h.li : null;
      const x = { al: cod, se: c.se, t: z, pr: principal(z), ativo: h.tipo === 'DJ' ? cod : h.ini, tipo: tipoDe(h), elo: h.elo, loc: h.loc, ll: h.ll, cls: h.cls, n: is.length,
        m: 0, nae: 0, nae0: 0, dec: 0, fec: 0, nSem: 0, nExp: 0, antes: 0, f5: false, kmvs: 0, sol: new Set(),
        img: li ? li[0] || 0 : c.lente || 0, ma: li ? li[1] || 0 : 0, seg: li ? li[2] || 0 : 0, lo: li ? li[3] : c.lente ? 'al' : 's' };
      for (const i of is) {
        const r = c.rows[i];
        x.m += r.m; x.nae0 += r.nae; x.kmvs += (r.vencida + r.sem) / 1000; (r.sol || []).forEach(n => x.sol.add(n));
        const q = R && R[i]; if (!q) continue;
        x.nae += q.f.n; x.dec += q.f.dec; x.fec += q.f.fec; x.nSem += q.f.nSem; x.nExp += q.f.nExp; x.antes += q.f.nJan - q.f.n;
        if (q.topo) x.f5 = true;
      }
      x.jan = VERA && VERA.janelaZona ? VERA.janelaZona(R, is, idx.get(z), CT && CT.zona.get(z), JW) : null;
      if (!R) x.nae = x.nae0;
      if (x.m > 0 || x.nae0 > 0) zs.push(x);
    }
    return zs;
  }
  // "por trecho": soma os ativos de cada trecho principal (os componentes; a nota se refaz com aplica)
  function porTrecho(zs, VERA) {
    const gs = new Map();
    const clsT = new Map(zs.map(z => [z.al + '|' + z.t, z.cls]));   // (revisão 04/12) classe REAL do trecho, já reclassificada
    const clsDe = (z, t) => clsT.get(z.al + '|' + t) || (t.startsWith('T1') ? 'T1' : 'T2');
    for (const z of zs) {
      // (04/12) só soma no trecho principal o ativo da mesma classe (o T1 só com o que derruba o DJ); o de outra classe fica na linha dele
      const pr = z.cls === clsDe(z, z.pr) ? z.pr : z.t, k = z.al + '|' + pr; let g = gs.get(k);
      if (!g) { g = { grupo: true, al: z.al, se: z.se, t: pr, ativo: pr, tipo: '', elo: '', loc: '', ll: z.ll, cls: pr === z.t ? z.cls : clsDe(z, pr), n: 0, nAt: 0, m: 0, nae: 0, nae0: 0, dec: 0, fec: 0, nSem: 0, nExp: 0, antes: 0, f5: false, kmvs: 0, img: 0, ma: 0, seg: 0, lo: 's', sol: new Set(), solS: new Set(), ativos: [], jan: { z: null, h: null, hn: '', t: 0, ult: null } }; gs.set(k, g); }
      if (z.t === pr) { g.ativo = z.ativo; g.tipo = z.tipo; g.elo = z.elo; g.loc = z.loc; g.ll = z.ll; g.cls = z.cls; }
      g.nAt++; g.n += z.n; g.m += z.m; g.nae += z.nae; g.nae0 += z.nae0; g.dec += z.dec; g.fec += z.fec; g.nSem += z.nSem; g.nExp += z.nExp; g.antes += z.antes; g.kmvs += z.kmvs;
      if (z.f5 && z.cls === 'T1') g.f5 = true;
      g.img = Math.max(g.img, z.img); g.ma = Math.max(g.ma, z.ma); g.seg = Math.max(g.seg, z.seg);
      (z.solS || z.sol).forEach(n => g.solS.add(n)); g.ativos.push(z.ativo);
      if (VERA && VERA.somaJan) VERA.somaJan(g.jan, z);
    }
    return [...gs.values()];
  }
  // a nota com os pesos W ({t1, dem}) e a divisão por bloco (imp = lentes, his = NAE, DEC e FEC)
  function aplica(x, W) {
    const w = x.cls === 'T1' ? W.t1 : W.dem, p = k => w[k] || 0;
    x.w = w; x.g = x.cls === 'T1' ? 'T1' : 'Demais';
    x.pNae = p('nae') * x.nae; x.pDec = p('dec') * x.dec; x.pFec = p('fec') * x.fec; x.pImg = p('img') * x.img; x.pMa = p('ma') * x.ma; x.pSeg = p('seg') * x.seg;
    x.nota = Math.round((x.pNae + x.pDec + x.pFec + x.pImg + x.pMa + x.pSeg) * 1e6) / 1e6;
    x.topo = x.cls === 'T1' && x.f5;
    return x;
  }
  return { decodifica, linhas, zonas, porTrecho, aplica, tipoDe };
});
