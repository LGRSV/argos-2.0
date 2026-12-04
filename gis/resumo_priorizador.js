#!/usr/bin/env node
// Resumo leve do Priorizador do mapa por alimentador -> site/dados/trechos/resumo.json
//   node gis/resumo_priorizador.js            (da raiz do repositório; só LÊ site/dados/trechos/<AL>.js)
// Reusa o motor da nota (site/assets/priorizacao-motor.js, VERA.avaliar) e as mesmas contas do Priorizador
// (alimentador-no-mapa.js linhasAl + priorizador-mapa.js zonas): uma "zona" por ativo de proteção.
// Por alimentador guarda, para as visões Geral (todas as zonas) e App (zonas com solicitação do app 2025-26), os componentes
// SOMADOS por grupo de pesos (T1 / Demais): assim o navegador recalcula a nota com pesos novos sem baixar os arquivos.
//   g/a = [[nae,dec,fec,img,ma,seg,zonas] T1, [..] Demais]   tg/ta = até 6 zonas de maior nota [grupo(1=T1),nae,dec,fec,img,ma,seg]
//   kv/kva = km vencidos + sem registro (Geral / App) · s = solicitações do app (nº distintos) · reclassificações do navegador não entram
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const RAIZ = path.join(__dirname, '..', 'site'), PASTA = path.join(RAIZ, 'dados', 'trechos');
const VERA = require(path.join(RAIZ, 'assets', 'priorizacao-motor.js'));

// prazos das Configurações (config-faixa.js), com um "navegador" de mentira
const W = { addEventListener() {}, document: { dispatchEvent() {}, addEventListener() {}, getElementById() { return null; } }, CustomEvent: function () {}, localStorage: { getItem() { return null; } } };
W.window = W;
vm.runInNewContext(fs.readFileSync(path.join(RAIZ, 'assets', 'config-faixa.js'), 'utf8'), W);
const PZ = W.ARGOS_PRAZO, HOJE = PZ.hoje();

// polos e regionais (ranking-polos-dados.js) e solicitações do app 2025-26
const PO = {}; vm.runInNewContext(fs.readFileSync(path.join(RAIZ, 'assets', 'ranking-polos-dados.js'), 'utf8'), { window: PO });
const polosDe = new Map(), regDe = {};
for (const p of PO.POLOS.polos) { regDe[p.nome] = p.regional; for (const a of p.als) { if (!polosDe.has(a.al)) polosDe.set(a.al, []); if (!polosDe.get(a.al).includes(p.nome)) polosDe.get(a.al).push(p.nome); } }
const SJ = JSON.parse(fs.readFileSync(path.join(RAIZ, 'dados', 'solicitacoes-app.json'), 'utf8'));
const sols = (SJ.s || []).filter(x => /^202[56]/.test(String(x.d || '')));
const chaveAt = t => { let k = String(t || '').toUpperCase().replace(/[^0-9A-Z]/g, ''); if (/^\d+$/.test(k)) k = k.replace(/^0+/, '') || '0'; return k; };
const porAt = new Map();
for (const x of sols) { const k = chaveAt(x.ai); if (k && k !== '0') { if (!porAt.has(k)) porAt.set(k, []); porAt.get(k).push(x.i); } }

// ---- leitura do arquivo do alimentador (as mesmas contas de alimentador-no-mapa.js: decodifica, prepara, linhasAl) ----
function decodifica(X) {
  if (!X || !Array.isArray(X.trechos) || !Array.isArray(X.va) || typeof X.nos !== 'string') return null;
  const n = X.va.length, V = new Array(n), vt = [];
  for (let k = 0; k < X.vt.length; k += 2) for (let q = 0; q < X.vt[k + 1]; q++) vt.push(X.vt[k]);
  let id = 0;
  for (let j = 0; j < n; j++) { id = j ? id + X.vid[j] : X.vid[0]; V[j] = [0, 0, 0, 0, vt[j], id, 0, 0, X.vm[j] / 10]; }   // (só trecho, id e metros: sem geometria)
  return { D: { trechos: X.trechos, vaos: V, nae: X.nae || null, meta: X.meta || {} }, LP: X.limpeza || null };
}
function linhas(cod, X) {
  const u = decodifica(X); if (!u) return null;
  const { D, LP } = u, T = D.trechos, V = D.vaos, N = X.nota || {}, d0 = Date.parse(((N.decfec && N.decfec.d0) || '2026-01-01') + 'T00:00:00Z');
  const CL = T.map(t => { const c = String(t.nome).split('-')[0]; return c === 'T1' || c === 'T2' ? c : 'T3'; });
  const ultV = new Map();
  if (LP && LP.vaos && Array.isArray(LP.os)) for (const id in LP.vaos) { let m = null; for (const k of LP.vaos[id]) { const d = LP.os[k] && LP.os[k].data; if (d && (!m || d > m)) m = d; } if (m) ultV.set(id, m); }
  const vt = T.map(() => []); V.forEach((v, j) => { if (vt[v[4]]) vt[v[4]].push(j); });
  const naeN = {}; for (const o of [...((D.nae && D.nae.oc) || []), ...((D.nae && D.nae.ext) || [])]) if (o.trecho) naeN[o.trecho] = (naeN[o.trecho] || 0) + 1;
  const dia = iso => Math.round((Date.parse(iso + 'T00:00:00Z') - d0) / 864e5), ocT = {};
  for (const o of [...((D.nae && D.nae.oc) || []), ...((D.nae && D.nae.ext) || [])]) { if (!o.trecho || !o.mes || !o.dia) continue; (ocT[o.trecho] = ocT[o.trecho] || []).push([dia(o.mes.slice(0, 4) + '-' + o.dia.slice(3, 5) + '-' + o.dia.slice(0, 2)), o.cons || 0, o.dur || 0, o.col ? 1 : 0, 0, o.df || null, o.xp ? 1 : 0]); }
  const porNome = new Map(T.map(t => [t.nome, t]));
  const zona = t => { let x = t, k = 0; while (x && x.inicio_tipo !== 'DJ' && x.inicio_tipo !== 'RL' && x.inicio_tipo !== 'FU' && x.pai && k++ < 200) x = porNome.get(x.pai); return x && /^(DJ|RL|FU)$/.test(x.inicio_tipo) ? x.nome : t.nome; };
  const meta = D.meta || {};
  const rows = T.map((t, i) => {
    const m = { dia: 0, vence: 0, vencida: 0, sem: 0 }; let ext = 0;
    for (const j of vt[i]) { const v = V[j], c = CL[v[4]] || 'T3', d = ultV.get(String(v[5])); ext += v[8]; m[d ? PZ.situacao(d, c, HOJE) : 'sem'] += v[8]; }
    return { t: t.nome, cls: CL[i], m: ext || (t.ext || 0), nae: naeN[t.nome] || 0, vencida: m.vencida, sem: m.sem, ini: t.inicio, tipo: t.inicio_tipo, z: zona(t), oc: ocT[t.nome] || [], li: t.li || null, sol: t.sol || null };
  });
  return { cod, lente: Number.isInteger(meta.lente) ? meta.lente : null, ocAte: (N.decfec && N.decfec.oc_ate) || null, d0: (N.decfec && N.decfec.d0) || '2026-01-01', temDf: !!N.decfec, rows };
}
// ---- as zonas (priorizador-mapa.js zonas) ----
function zonas(c, cod) {
  const zs = []; if (!c.rows.length) return zs;
  let R = null; const ref = c.ocAte;
  if (ref) {
    const P = VERA.parametrosPadrao({ oc_ate: ref }), d0 = Date.parse(c.d0 + 'T00:00:00Z'), fim = Math.round((Date.parse(ref + 'T00:00:00Z') - d0) / 864e5);
    const ts = c.rows.map((r, i) => { const ex = new Set(); r.oc.forEach((o, j) => { if (o[6]) ex.add(j); }); return { i, n: r.t, al: cod, a: 0, c: r.cls === 'T1' ? 1 : r.cls === 'T2' ? 2 : 3, km: r.m / 1000, oc: r.oc.map(o => o.slice(0, 5)), dfc: c.temDf ? r.oc.map(o => o[5]) : null, exp: ex.size ? ex : null, lente: c.lente, reg: '', cf: '' }; });
    try { R = VERA.avaliar({ d0, trechos: ts, dfc: c.temDf ? {} : null, exp: {}, ucs: null, excecao: new Set(), ocIni: 0, ocFim: fim }, VERA.PESOS, P, { ga: new Set(), plano: new Set() }).res; } catch (e) { R = null; }
  }
  const porZ = new Map(), idx = new Map(c.rows.map((r, i) => [r.t, i]));
  c.rows.forEach((r, i) => { const z = idx.has(r.z) ? r.z : r.t; if (!porZ.has(z)) porZ.set(z, []); porZ.get(z).push(i); });
  for (const [z, is] of porZ) {
    const h = c.rows[idx.get(z)], li = Array.isArray(h.li) ? h.li : null;
    const x = { ativo: h.tipo === 'DJ' ? cod : h.ini, cls: h.cls, m: 0, nae: 0, nae0: 0, dec: 0, fec: 0, kmvs: 0, sol: new Set(), img: li ? li[0] || 0 : c.lente || 0, ma: li ? li[1] || 0 : 0, seg: li ? li[2] || 0 : 0 };
    for (const i of is) { const r = c.rows[i]; x.m += r.m; x.nae0 += r.nae; x.kmvs += (r.vencida + r.sem) / 1000; (r.sol || []).forEach(n => x.sol.add(n)); const q = R && R[i]; if (!q) continue; x.nae += q.f.n; x.dec += q.f.dec; x.fec += q.f.fec; }
    if (!R) x.nae = x.nae0;
    if (x.m > 0 || x.nae0 > 0) zs.push(x);
  }
  return zs;
}
const Wd = VERA.pesosNavegador(), nota = (z, g) => { const w = g ? Wd.t1 : Wd.dem; return (w.nae || 0) * z[0] + (w.dec || 0) * z[1] + (w.fec || 0) * z[2] + (w.img || 0) * z[3] + (w.ma || 0) * z[4] + (w.seg || 0) * z[5]; };
const r4 = n => Math.round(n * 1e4) / 1e4;

const out = { gerado: new Date().toISOString().slice(0, 10), ref: null, pesos: Wd, regionais: regDe, solicitacoes: sols.length, als: {} };
let nArq = 0;
for (const f of fs.readdirSync(PASTA).filter(f => /^[A-Z]{2}\d+\.js$/.test(f)).sort()) {
  const cod = f.slice(0, -3), W2 = {};
  try { vm.runInNewContext(fs.readFileSync(path.join(PASTA, f), 'utf8'), { window: W2 }); } catch (e) { continue; }
  const c = W2.ALREDE && linhas(cod, W2.ALREDE); if (!c) continue;
  nArq++; if (c.ocAte && (!out.ref || c.ocAte > out.ref)) out.ref = c.ocAte;
  const g = [[0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0]], a = [[0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0]], top = { g: [], a: [] }, ids = new Set();
  let kv = 0, kva = 0, nz = 0;
  for (const z of zonas(c, cod)) {
    const s = new Set(z.sol), p = porAt.get(chaveAt(z.ativo)); if (p) p.forEach(n => s.add(n));
    const t1 = z.cls === 'T1' ? 1 : 0, v = [z.nae, r4(z.dec), r4(z.fec), z.img, z.ma, z.seg], gi = t1 ? 0 : 1;
    nz++; kv += z.kmvs;
    const soma = (dst, k) => { for (let i = 0; i < 6; i++) dst[gi][i] += v[i]; dst[gi][6]++; top[k].push([t1].concat(v)); };
    soma(g, 'g');
    if (s.size) { soma(a, 'a'); kva += z.kmvs; s.forEach(n => ids.add(n)); }
  }
  const fim = m => m.map(x => x.map(r4));
  const mx = l => l.sort((p, q) => nota(q.slice(1), q[0]) - nota(p.slice(1), p[0])).slice(0, 6);
  out.als[cod] = { se: (W2.ALREDE.meta && W2.ALREDE.meta.se) || '', p: polosDe.get(cod) || [], z: nz, s: ids.size, kv: r4(kv), kva: r4(kva), g: fim(g), a: fim(a), tg: mx(top.g), ta: mx(top.a) };
}
fs.writeFileSync(path.join(PASTA, 'resumo.json'), JSON.stringify(out));
console.log('resumo.json: ' + nArq + ' alimentadores, ' + sols.length + ' solicitações, referência ' + out.ref + ', ' + (fs.statSync(path.join(PASTA, 'resumo.json')).size / 1024).toFixed(0) + ' KB');
