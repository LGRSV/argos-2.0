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

// as contas das zonas (ativos de proteção): as mesmas da página priorizacao/ (site/assets/priorizacao-ativos.js)
const AT = require(path.join(RAIZ, 'assets', 'priorizacao-ativos.js'));
const linhas = (cod, X) => AT.linhas(cod, X, PZ, HOJE), zonas = (c, cod) => AT.zonas(c, cod, VERA);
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
