// Priorizador no mapa do estado (05/12, pedido do dono): o cartão "Priorizador" da coluna da esquerda (mapa-sat-to.js) abre
// este menu suspenso, no estilo do das Solicitações: abas Polos | Regionais | Alimentadores, busca e uma tabela
// RANQUEADA (posição, nome, 3 números), ordenável pelas colunas. Escolher um polo ou uma regional leva o mapa até a área, liga a
// divisa entre polos (desmarcar desliga) e abre AO LADO o ranking dos TRECHOS dela (do mais crítico ao menos), com o ícone que
// baixa a planilha (CSV com ; e UTF-8 com BOM). (03/12) Os trechos são os NOVOS (dados/trechos/<AL>.js, a classificação atual,
// os mesmos do painel do alimentador no mapa): os arquivos dos alimentadores do polo são lidos sob demanda (cb.linhasAl, 3 por
// vez, com cache) e a situação da faixa usa o prazo das Configurações (ARGOS_PRAZO). Clicar num trecho abre o alimentador no
// mapa e o escolhe; num alimentador (aba Alimentadores), abre o alimentador.
//
// Os números são os da página "Alimentadores por polo" (polos/, ranking-polos.js), lidos do mesmo window.POLOS
// (ranking-polos-dados.js, gerado por scripts/gera_trechos.py): nada é recalculado a partir dos trechos.
//   NAE            = ocorrências de vegetação (NAE) da Crítica do período (P.meses) no polo/regional/alimentador
//   NAE/100 km     = NAE da rede (nae_rede: onde o ativo está hoje no GIS) por 100 km de rede
//   Faixa vencida + sem registro (km) = km de rede cuja última limpeza (OS executada, prazo de cada classe das Configurações,
//                    ARGOS_PRAZO; sem ele, P.regra) já venceu, mais os km que nunca tiveram OS; a mesma conta de limpeza() de ranking-polos.js
// As abas continuam pelos indicadores acima (padrão: NAE): a nota pede o arquivo de cada alimentador (dados/trechos), lido só
// para o polo ou a regional escolhidos.
//
// (03/12, pedido do dono) O painel ao lado é o ranking dos ATIVOS DE PROTEÇÃO (DJ do T1, religador, chave fusível, fusível
// religadora, faca/interruptora com elo): cada linha é a ZONA do ativo = o trecho novo que ele abre mais as derivações sem
// chave abaixo dele (trecho "classe", que sobe pelo pai). A nota é a do priorizacao/ (assets/priorizacao-motor.js, VERA.avaliar,
// pesos da planilha, referência = último dia da Crítica, janela de 12 meses): VERA avalia cada trecho da zona (NAE, DEC e FEC
// só depois da última limpeza efetiva DELE ou da zona; F5 só no T1. 04/12: a limpeza efetiva pelos vãos, VERA.cortes; a janela
// usada aparece na linha, na dica e no CSV) e a zona soma: nota = Σ(0,3 NAE + 0,3 DEC + 0,2 FEC) dos trechos +
// 0,1 × Lente do alimentador + 3 se o T1 cai na F5. Confiança: a mesma conta do VERA (parte dos pesos com dado real).
// Clientes (opcional do priorizacao/) fica desligado.
// (03/12, pedido do dono) A nota passa a usar os pesos do navegador (tela Pesos do priorizador, priorizacao/pesos.html, pela
// engrenagem): grupo T1 e grupo dos demais (regra da planilha do dono; ver zonas() e aplica()). Lentes por ativo (imagem,
// Meio Ambiente, Segurança) vêm dos trechos novos (gera_trechos_al.py, "li"). Colunas enxutas (Nota, NAE, DEC, FEC, IMG,
// MA/Seg., Venc. km); o CSV traz tudo. Visões "Geral | App" (App = só os ativos com solicitação do app de faixa de
// 2025-26) e "Por ativo | Por trecho" (Por trecho soma os ativos de cada trecho principal: o T1 do DJ ou o T2 de cada
// religador, com os T3 que saem dele).
(function () {
  'use strict';
  const RAIZ_SITE = (() => { try { return new URL('../', document.currentScript.src).href; } catch (e) { return '../'; } })();
  let VIS = 'app', AGR = 'ativo';                        // visão e agrupamento do painel (ficam entre um polo e outro)
  const SOLAPP = { p: null, ok: false, n: 0, tot: 0, ult: '', gerado: '', porAt: null };
  const NF0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const NF1 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const SEM_ACENTO = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const POR_VEZ = 60;

  const CSS = '.pr-w{width:min(300px,calc(100vw - 40px));color:var(--vidro-fg,#f3f4f4);background:var(--vidro,rgba(15,20,23,.86));-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);' +
    'border:1px solid var(--vidro-borda,rgba(255,255,255,.12));border-radius:var(--r2,10px);box-shadow:var(--sh-vidro,0 2px 8px rgb(0 0 0 / .35));font:500 12.5px/1.35 var(--f-body,sans-serif);box-sizing:border-box;position:relative;z-index:6}' +
    '.pr-w[hidden]{display:none}.pr-h{display:flex;align-items:stretch;min-height:40px}' +
    '.pr-t{all:unset;box-sizing:border-box;flex:1;min-width:0;display:flex;align-items:center;gap:8px;padding:0 6px 0 12px;cursor:pointer;font:600 13px var(--f-body,sans-serif)}' +
    '.pr-b{all:unset;box-sizing:border-box;display:flex;align-items:center;justify-content:center;width:40px;flex:none;cursor:pointer}' +
    '.pr-t:focus-visible,.pr-b:focus-visible,.pr-m button:focus-visible,.pr-m input:focus-visible{outline:2px solid var(--foco-mapa,#fde047);outline-offset:1px}' +
    '.pr-t i{flex:none;width:10px;height:10px;border-radius:2px;background:linear-gradient(90deg,var(--polo-a,#3d8fe0) 50%,var(--polo-b,#ffa438) 50%);box-shadow:0 0 0 2px #0b0f14,0 0 0 3px #fff}' +
    '.pr-t em{margin-left:auto;font-style:normal;font-weight:500;color:rgb(243 244 244 / .7)}' +
    '.pr-b svg{width:17px!important;height:17px!important;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;opacity:.85;transition:transform .15s}' +
    '.pr-b:hover,.pr-b[aria-expanded="true"]{background:rgb(255 255 255 / .12);border-radius:0 var(--r2,10px) var(--r2,10px) 0}.pr-b[aria-expanded="true"] svg{transform:rotate(180deg)}' +
    // o menu: por cima da coluna, sem empurrar nada (posicionado por mapa-sat-to.js)
    '.pr-m{position:absolute;z-index:30;pointer-events:auto;box-sizing:border-box;width:min(430px,calc(100vw - 24px));padding:10px;border-radius:var(--r2,10px);color:var(--vidro-fg,#f3f4f4);background:rgba(15,20,23,.97);' +
    'border:1px solid var(--vidro-borda,rgba(255,255,255,.12));box-shadow:var(--sh-vidro,0 4px 16px rgb(0 0 0 / .5));display:flex;flex-direction:column;gap:8px;overflow:hidden;font:500 12.5px/1.35 var(--f-body,sans-serif)}.pr-m[hidden]{display:none}' +
    '.pr-tabs{display:flex;gap:2px;padding:3px;border-radius:9px;background:rgb(255 255 255 / .06);flex:none}.pr-tabs button{flex:1;min-height:30px;border:0;border-radius:7px;background:none;color:rgb(243 244 244 / .75);font:600 12px var(--f-body,sans-serif);cursor:pointer}' +
    '.pr-tabs button:hover{background:rgb(255 255 255 / .08)}.pr-tabs button[aria-selected="true"]{background:var(--accent,#f08a5d);color:var(--on-accent,#14181b)}' +
    '.pr-q{flex:none;box-sizing:border-box;width:100%;min-height:34px;padding:0 10px;border:1px solid rgba(255,255,255,.2);border-radius:8px;background:rgb(0 0 0 / .3);color:inherit;font:500 13px var(--f-body,sans-serif)}' +
    '.pr-sc{min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;margin:0 -4px;padding:0 4px}' +
    '.pr-tab{width:100%;border-collapse:collapse;table-layout:fixed;font-variant-numeric:tabular-nums}' +
    '.pr-tab th{position:sticky;top:0;z-index:1;background:rgba(15,20,23,.99);padding:0 0 4px;text-align:right;font:700 10px var(--f-body,sans-serif);letter-spacing:.04em;text-transform:uppercase;color:rgb(243 244 244 / .6);vertical-align:bottom}' +
    '.pr-tab th button{all:unset;cursor:pointer;display:block;width:100%;box-sizing:border-box;padding:3px 2px;border-radius:5px;line-height:1.15;white-space:normal;text-align:right}.pr-tab th button:hover{color:#fff;background:rgb(255 255 255 / .08)}' +
    '.pr-tab th[aria-sort] button{color:#fff}.pr-tab th[aria-sort=descending] button::after{content:" ↓"}.pr-tab th[aria-sort=ascending] button::after{content:" ↑"}' +
    '.pr-tab th.n,.pr-tab td.n{width:30px;text-align:left}.pr-tab th.c1{width:54px}.pr-tab th.c2{width:66px}.pr-tab th.c3{width:78px}.pr-tab th.nm{text-align:left}' +
    '.pr-tab td{padding:0;border-top:1px solid rgb(255 255 255 / .07);text-align:right;vertical-align:middle;height:38px}.pr-tab tr:first-child td{border-top:0}' +
    '.pr-tab td.n{color:rgb(243 244 244 / .55);font-weight:600;font-size:11.5px}.pr-tab tbody tr{cursor:pointer}.pr-tab tbody tr:hover td{background:rgb(255 255 255 / .09)}' +
    '.pr-nm{all:unset;display:block;box-sizing:border-box;width:100%;padding:2px 4px;cursor:pointer;font:600 12.5px/1.2 var(--f-body,sans-serif);text-align:left;overflow:hidden}' +
    '.pr-nm>span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pr-nm i{display:inline-block;width:9px;height:9px;margin-right:6px;border-radius:50%;box-shadow:0 0 0 1px rgb(0 0 0 / .5)}' +
    '.pr-nm small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:500 11px/1.25 var(--f-body,sans-serif);color:rgb(243 244 244 / .6)}' +
    '.pr-nm:focus-visible{outline:2px solid var(--foco-mapa,#fde047);outline-offset:-2px;border-radius:5px}' +
    '.pr-tab td.v{padding:0 2px;font:600 12.5px var(--f-body,sans-serif)}.pr-tab td.v small{display:block;font:500 10.5px var(--f-body,sans-serif);color:rgb(243 244 244 / .55)}' +
    '.pr-tab td.k{background:rgb(255 255 255 / .05)}' +
    '.pr-mais{all:unset;cursor:pointer;display:block;width:100%;box-sizing:border-box;margin-top:6px;padding:8px;text-align:center;border-radius:8px;border:1px solid rgb(255 255 255 / .22);font:600 12px var(--f-body,sans-serif)}.pr-mais:hover{background:rgb(255 255 255 / .1)}' +
    '.pr-n{margin:0;font:500 11px/1.4 var(--f-body,sans-serif);color:rgb(243 244 244 / .6);flex:none}.pr-vz{margin:8px 2px;color:rgb(243 244 244 / .7)}' +
    '.pr-tab tbody tr.pr-sel td{background:rgb(240 138 93 / .2)}.pr-tab tbody tr.pr-sel td.n{color:#fff}.pr-t em{max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pr-w.pr-on .pr-t em{color:var(--accent,#f08a5d);font-weight:700}' +
    '.pr-pan{display:flex}.pr-ph{display:flex;align-items:center;gap:8px;flex:none}.pr-ph b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:700 13.5px var(--f-body,sans-serif)}' +
    '.pr-ph small{font:500 11.5px var(--f-body,sans-serif);color:rgb(243 244 244 / .6)}' +
    '.pr-csv{all:unset;box-sizing:border-box;display:grid;place-items:center;width:32px;height:32px;border-radius:8px;border:1px solid rgb(255 255 255 / .22);cursor:pointer;color:inherit}.pr-csv:hover{background:rgb(255 255 255 / .12)}' +
    '.pr-csv svg{width:17px!important;height:17px!important;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}' +
    '.pr-pan .pr-tab th.c1{width:50px}.pr-pan .pr-tab th.c2{width:66px}.pr-pan .pr-tab th.c3{width:62px}.pr-pan .pr-at th.c1{width:46px}' +
    '.pr-ord{display:flex;align-items:center;gap:2px;flex:none;font:500 11.5px var(--f-body,sans-serif);color:rgb(243 244 244 / .6)}.pr-ord span{margin-right:4px}' +
    '.pr-ord button{all:unset;cursor:pointer;padding:3px 8px;border-radius:6px;font:600 11.5px var(--f-body,sans-serif);color:rgb(243 244 244 / .8)}.pr-ord button:hover{background:rgb(255 255 255 / .1)}' +
    '.pr-ord button[aria-pressed="true"]{background:var(--accent,#f08a5d);color:var(--on-accent,#14181b)}.pr-ord button:focus-visible{outline:2px solid var(--foco-mapa,#fde047)}' +
    '.pr-f5{font-style:normal;font-size:10px;font-weight:700;padding:0 4px;border-radius:4px;background:rgb(240 138 93 / .25);color:var(--accent,#f08a5d)}' +
    '.pr-nota{margin:0;font:500 11px var(--f-body,sans-serif);color:rgb(243 244 244 / .55);flex:none}.pr-nota a{color:inherit}' +
    '.pr-vis{flex-wrap:wrap;gap:6px}.pr-seg{display:inline-flex;gap:2px;padding:2px;border-radius:8px;background:rgb(255 255 255 / .06)}' +
    '.pr-pan .pr-tab th.c0{width:34px}.pr-pan .pr-tab th.c1{width:48px}.pr-pan .pr-at th.c1{width:44px}' +
    '@media (max-width:640px){.pr-pan .pr-tab th.c0{width:28px}.pr-tab th.c1{width:46px}.pr-tab th.c2{width:58px}.pr-tab th.c3{width:62px}.pr-tab td.v{font-size:11.5px}.pr-pan .pr-tab th.c1{width:44px}.pr-pan .pr-tab th.c2{width:58px}.pr-pan .pr-tab th.c3{width:58px}.pr-pan .pr-at th.c1{width:38px}.pr-pan .pr-at td.v{font-size:11px}}';

  // a limpeza como em ranking-polos.js (limpeza()): metros por situação, pela regra de cada classe, contando da última OS
  function limpeza(P, lp, hoje, umAno, hojeIso) {
    const s = { dia: 0, vence: 0, vencida: 0, sem: 0 }, PZ = window.ARGOS_PRAZO;
    for (const cl in lp) {
      const ds = lp[cl];
      for (const d in ds) {
        const m = ds[d];
        if (!d) { s.sem += m; continue; }
        if (PZ) { s[PZ.situacao(d, cl, hojeIso)] += m; continue; }
        const v = new Date(d + 'T00:00:00'); v.setFullYear(v.getFullYear() + (P.regra[cl] || 5));
        s[v < hoje ? 'vencida' : v < umAno ? 'vence' : 'dia'] += m;
      }
    }
    return s;
  }

  // os números de cada linha; um acumulador { m (metros de rede), nae (NAE da rede), nae0 (NAE), vs (metros vencidos + sem registro) }
  const novo = () => ({ m: 0, nae: 0, nae0: 0, vs: 0 });
  const soma = (x, y) => { x.m += y.m; x.nae += y.nae; x.nae0 += y.nae0; x.vs += y.vs; return x; };
  const fecha = x => { x.n100 = x.m ? x.nae / x.m * 100000 : 0; x.kmvs = x.vs / 1000; x.pvs = x.m ? x.vs / x.m : 0; return x; };

  function calcula(P) {
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    const umAno = new Date(hoje); umAno.setFullYear(umAno.getFullYear() + 1);
    const hojeIso = window.ARGOS_PRAZO ? window.ARGOS_PRAZO.hoje() : '';
    const als = new Map(), polos = [], regs = new Map();
    for (const p of P.polos) {
      const t = novo();
      for (const a of p.als) {
        const s = limpeza(P, a.lp || {}, hoje, umAno, hojeIso);
        const q = { m: a.km || 0, nae: a.nae_rede ?? a.nae ?? 0, nae0: a.nae || 0, vs: s.vencida + s.sem };
        soma(t, q);
        // alimentador que passa por mais de um polo: uma linha só (soma a rede, a NAE e a limpeza de cada polo)
        let x = als.get(a.al);
        if (!x) { x = { tipo: 'al', cod: a.al, cods: [a.al], nome: a.al, se: a.se, polos: [], muns: [], ...novo() }; als.set(a.al, x); }
        soma(x, q); x.polos.push(p.nome);
        (a.muns || []).forEach(c => { if (!x.muns.includes(c)) x.muns.push(c); });
      }
      const pol = { tipo: 'polo', nome: p.nome, reg: p.regional, nm: p.n_muns, na: p.als.length, cods: p.als.map(a => a.al), ...t };
      polos.push(pol);
      let r = regs.get(p.regional);
      if (!r) { r = { tipo: 'reg', nome: p.regional, polos: [], nm: 0, cods: new Set(), ...novo() }; regs.set(p.regional, r); }
      p.als.forEach(a => r.cods.add(a.al));
      soma(r, t); r.polos.push(p.nome); r.nm += p.n_muns || 0;
    }
    polos.forEach(fecha);
    const rl = [...regs.values()].map(fecha), al = [...als.values()].map(fecha);
    rl.forEach(r => { r.cods = [...r.cods]; });
    const nomeMun = c => P.muns[c] || c;
    al.forEach(x => { x.det = x.se + ' · ' + x.polos.join(' + '); x.munsTxt = x.muns.slice(0, 3).map(nomeMun).join(', ') + (x.muns.length > 3 ? ` e mais ${x.muns.length - 3}` : ''); });
    return { polos, regs: rl, als: al };
  }

  const COLS = [
    { k: 'nae', rot: 'NAE', tip: 'NAE: ocorrências de vegetação da Crítica no período', c: 'c1', val: x => x.nae0, fmt: x => NF0.format(x.nae0) },
    { k: 'n100', rot: 'NAE /100 km', tip: 'NAE da rede por 100 km de rede', c: 'c2', val: x => x.n100, fmt: x => NF1.format(x.n100) },
    { k: 'vs', rot: 'Venc. km', tip: 'Km com a última limpeza vencida pelo prazo da classe (Configurações), mais os km sem registro de limpeza. Classes e limpezas do ARGOS 1.0', c: 'c3', val: x => x.kmvs, fmt: x => NF0.format(x.kmvs), sub: x => NF0.format(Math.round(x.pvs * 100)) + '%' },
  ];

  // (06/12, pedido do dono: "a métrica é a dos aplicativos") as abas usam a MESMA nota do painel, a partir do resumo pré-calculado
  // (dados/trechos/resumo.json, gis/resumo_priorizador.js: componentes somados por grupo T1/Demais, Geral e App): com pesos novos
  // do navegador a nota é refeita aqui, sem baixar os arquivos dos alimentadores. Maior nota: entre as 6 maiores de cada alimentador.
  const RS = { p: null, d: null };
  const carregaResumo = () => RS.p || (RS.p = fetch(RAIZ_SITE + 'dados/trechos/resumo.json').then(r => (r.ok ? r.json() : null)).catch(() => null).then(j => { RS.d = j; return j; }));
  const pesosAgora = () => (window.VERA ? window.VERA.pesosNavegador() : (RS.d && RS.d.pesos) || { t1: { img: 0.1, ma: 0.1, nae: 0.3, dec: 0.3, fec: 0.2 }, dem: { img: 0.1, seg: 0.1, nae: 0.3, dec: 0.3, fec: 0.2 } });
  const NF2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function metrica(xs) {
    const W = pesosAgora(), app = VIS === 'app', pz = (w, c) => (w.nae || 0) * c[0] + (w.dec || 0) * c[1] + (w.fec || 0) * c[2] + (w.img || 0) * c[3] + (w.ma || 0) * c[4] + (w.seg || 0) * c[5];
    const porAl = new Map();
    const de = cod => {
      let m = porAl.get(cod);
      if (m) return m;
      const a = RS.d.als[cod]; m = { nota: 0, maior: 0, sol: 0, kv: 0 };
      if (a) {
        const g = app ? a.a : a.g;
        m.nota = pz(W.t1, g[0]) + pz(W.dem, g[1]); m.sol = a.s; m.kv = app ? a.kva : a.kv;
        for (const z of app ? a.ta : a.tg) m.maior = Math.max(m.maior, pz(z[0] ? W.t1 : W.dem, z.slice(1)));
      }
      porAl.set(cod, m); return m;
    };
    for (const x of xs) { x.mn = 0; x.mm = 0; x.ms = 0; x.mv = 0; for (const c of x.cods) { const m = de(c); x.mn += m.nota; x.mm = Math.max(x.mm, m.maior); x.ms += m.sol; x.mv += m.kv; } }
  }
  const colunas = () => (RS.d ? [
    ...(VIS === 'app' ? [{ k: 'ms', rot: 'Solic.', tip: 'Solicitações do app de faixa 2025-26 (ativos casados com a rede atual)', c: 'c1', val: x => x.ms, fmt: x => NF0.format(x.ms) }] : []),
    { k: 'mn', rot: 'Nota', tip: 'Soma das notas dos ativos de proteção (a mesma do painel, pesos do navegador)' + (VIS === 'app' ? ', só os ativos com solicitação do app' : ''), c: 'c2', val: x => x.mn, fmt: x => NF1.format(x.mn) },
    { k: 'mm', rot: 'Maior nota', tip: 'Maior nota de um ativo de proteção', c: 'c2', val: x => x.mm, fmt: x => NF2.format(x.mm) },
    { k: 'mv', rot: 'Venc. km', tip: 'Km com a última limpeza vencida pelo prazo da classe, mais os km sem registro' + (VIS === 'app' ? ' (só nos ativos com solicitação)' : ''), c: 'c3', val: x => x.mv, fmt: x => NF0.format(x.mv) },
  ] : COLS);

  // cria o menu dentro de `raiz` (o elemento já posicionado por mapa-sat-to.js)
  // cb: { P, vaiPolo(nome), vaiReg(nome), abreAl(cod), corPolo(nome), esc, fecha(), pos() }
  let SEL = null;                                          // o polo ou a regional escolhidos (continua com o menu fechado)
  function cria(cb) {
    const { raiz, P, esc } = cb;
    if (!document.getElementById('pr-css')) { const s = document.createElement('style'); s.id = 'pr-css'; s.textContent = CSS; document.head.append(s); }
    const R = calcula(P);
    let aba = 'polos', ord = 'mn', desc = true, mostra = POR_VEZ, busca = '';
    const lista = () => aba === 'polos' ? R.polos : aba === 'regs' ? R.regs : R.als;
    const quer = SEM_ACENTO;

    raiz.innerHTML = '<div class="pr-ord pr-vis"><span class="pr-seg" role="group" aria-label="Visão" data-vm="1"></span></div><div class="pr-tabs" role="tablist" aria-label="Ranking de">' +
      [['polos', 'Polos'], ['regs', 'Regionais'], ['als', 'Alimentadores']].map(([k, n]) => `<button type="button" role="tab" data-aba="${k}" aria-selected="${k === aba}">${n}</button>`).join('') + '</div>' +
      '<input type="search" class="pr-q" placeholder="Buscar" aria-label="Buscar polo, regional ou alimentador" autocomplete="off">' +
      '<div class="pr-sc"></div><p class="pr-nota">Nota dos ativos de proteção (pesos do navegador). Escolha um polo ou regional.</p>';
    const sc = raiz.querySelector('.pr-sc'), q = raiz.querySelector('.pr-q');

    const segVis = () => { const e = raiz.querySelector('[data-vm]'); if (e) e.innerHTML = [['geral', 'Geral'], ['app', 'App']].map(([v, n]) => `<button type="button" data-vm="${v}" aria-pressed="${VIS === v}">${n}</button>`).join(''); };
    function desenha() {
      segVis();
      const CS = colunas();
      if (RS.d) metrica(lista());
      const col = CS.find(c => c.k === ord) || CS[RS.d ? (VIS === 'app' ? 1 : 0) : 0];
      let xs = lista().slice();
      const t = quer(busca.trim());
      // a posição é a do ranking inteiro pela coluna escolhida (a busca só filtra, não renumera)
      xs.sort((a, b) => (desc ? -1 : 1) * (col.val(a) - col.val(b)) || b.nae0 - a.nae0 || a.nome.localeCompare(b.nome));
      xs.forEach((x, i) => { x.pos = i + 1; });
      if (t) xs = xs.filter(x => quer(x.nome + ' ' + (x.tipo === 'al' ? x.se + ' ' + x.polos.join(' ') + ' ' + x.munsTxt : x.tipo === 'polo' ? 'polo ' + x.reg : 'regional ' + x.polos.join(' '))).includes(t));
      const vis = xs.slice(0, mostra);
      const nome = x => {
        if (x.tipo === 'polo') return `<button type="button" class="pr-nm" data-i="${x.pos}"><span><i style="background:${cb.corPolo(x.nome)}"></i>${esc(x.nome)}</span><small>${esc(x.reg)} · ${NF0.format(x.nm)} mun.</small></button>`;
        if (x.tipo === 'reg') return `<button type="button" class="pr-nm" data-i="${x.pos}"><span>Regional ${esc(x.nome)}</span><small>${esc(x.polos.join(', '))}</small></button>`;
        return `<button type="button" class="pr-nm" data-i="${x.pos}" title="${esc(x.det + (x.munsTxt ? ' · ' + x.munsTxt : ''))}"><span>${esc(x.nome)}</span><small>${esc(x.det)}</small></button>`;
      };
      sc.innerHTML = vis.length ? `<table class="pr-tab"><thead><tr><th class="n" scope="col">#</th><th class="nm" scope="col"><span style="padding:0 4px">${aba === 'als' ? 'Alimentador' : aba === 'polos' ? 'Polo' : 'Regional'}</span></th>` +
        CS.map(c => `<th scope="col" class="${c.c}"${c.k === col.k ? ` aria-sort="${desc ? 'descending' : 'ascending'}"` : ''}><button type="button" data-o="${c.k}" title="${esc(c.tip)}">${esc(c.rot)}</button></th>`).join('') + '</tr></thead><tbody>' +
        vis.map(x => `<tr data-i="${x.pos}"${SEL && SEL.k === x.tipo + ':' + x.nome ? ' class="pr-sel" aria-selected="true"' : ''}><td class="n">${x.pos}º</td><td class="nm">${nome(x)}</td>` +
          CS.map(c => `<td class="v${c.k === col.k ? ' k' : ''}">${c.fmt(x)}${c.sub ? `<small>${c.sub(x)}</small>` : ''}</td>`).join('') + '</tr>').join('') + '</tbody></table>' +
        (xs.length > vis.length ? `<button type="button" class="pr-mais" data-mais="1">Mostrar mais ${NF0.format(Math.min(POR_VEZ, xs.length - vis.length))} (restam ${NF0.format(xs.length - vis.length)})</button>` : '')
        : '<p class="pr-vz">Nada com esse nome.</p>';
      sc._xs = xs;
      if (cb.pos) cb.pos();
    }
    raiz.onclick = e => {
      e.stopPropagation();
      const ab = e.target.closest('button[data-aba]');
      if (ab) { aba = ab.dataset.aba; mostra = POR_VEZ; raiz.querySelectorAll('.pr-tabs button').forEach(b => b.setAttribute('aria-selected', String(b === ab))); desenha(); return; }
      const vm = e.target.closest('button[data-vm]');
      if (vm) { VIS = vm.dataset.vm; mostra = POR_VEZ; if (SEL) SEL.mostra = POR_VEZ; desenha(); painel(); return; }
      const o = e.target.closest('button[data-o]');
      if (o) { if (ord === o.dataset.o) desc = !desc; else { ord = o.dataset.o; desc = true; } desenha(); const f = raiz.querySelector(`button[data-o="${ord}"]`); if (f) f.focus({ preventScroll: true }); return; }
      if (e.target.closest('button[data-mais]')) { mostra += POR_VEZ; desenha(); return; }
      const li = e.target.closest('tbody tr');
      if (!li) return;
      const x = (sc._xs || []).find(y => y.pos === +li.dataset.i);
      if (!x) return;
      if (x.tipo === 'al') { cb.abreAl(x.cod); cb.fecha(); return; }
      // polo ou regional: escolher liga a divisa entre polos e abre o ranking dos trechos ao lado; escolher de novo desmarca
      const k = x.tipo + ':' + x.nome;
      if (SEL && SEL.k === k) { SEL = null; cb.divisao(false); cb.rotulo(''); } else {
        SEL = { k, tipo: x.tipo, nome: x.nome, ord: 'nota', desc: true, mostra: POR_VEZ };
        if (x.tipo === 'polo') cb.vaiPolo(x.nome); else cb.vaiReg(x.nome);
        cb.divisao(true); cb.rotulo(x.nome);
      }
      desenha(); painel();
    };

    // ---- o ranking dos trechos do polo ou da regional escolhidos (ao lado do menu) ----
    const pn = cb.painel;
    // alimentadores do polo/regional escolhido, do mais ao menos NAE; os trechos novos vêm de cb.linhasAl (3 por vez, com cache)
    const NOVOS = window.ARGOS_PRIOR_CACHE || (window.ARGOS_PRIOR_CACHE = new Map());   // cod → { chave, se, rows }
    const chaveAtual = () => { let r = ''; try { r = localStorage.getItem('argos-reclass') || ''; } catch (e) { /* sem storage */ } return JSON.stringify(window.ARGOS_PRAZO ? window.ARGOS_PRAZO.get() : 0) + '|' + r; };
    let agenda = 0;
    const repinta = () => { if (agenda) return; agenda = setTimeout(() => { agenda = 0; if (SEL) painel(); }, 250); };
    function carrega() {
      const ts = SEL.ts = { k: SEL.k, mapa: new Map(), total: 0, feitos: 0, v: null, fim: false };
      const ps = P.polos.filter(p => SEL.tipo === 'polo' ? p.nome === SEL.nome : p.regional === SEL.nome);
      const fila = [];
      for (const p of ps) for (const a of p.als) if (!ts.mapa.has(a.al)) { ts.mapa.set(a.al, p.nome); fila.push({ cod: a.al, nae: a.nae || 0 }); }
      fila.sort((a, b) => b.nae - a.nae);
      ts.total = fila.length;
      const chave = chaveAtual();
      let i = 0;
      const un = async () => {
        while (i < fila.length) {
          const cod = fila[i++].cod;
          const c = NOVOS.get(cod);
          if (!c || c.chave !== chave) {
            let r = null;
            try { r = cb.linhasAl ? await cb.linhasAl(cod) : null; } catch (e) { r = null; }
            NOVOS.set(cod, r || { chave, se: '', rows: [], vazio: true });
          }
          if (SEL && SEL.ts === ts) { ts.feitos++; ts.v = null; repinta(); } else return;
        }
      };
      Promise.all([un(), un(), un()]).then(() => { if (SEL && SEL.ts === ts) { ts.fim = true; ts.v = null; painel(); } });
    }
    // ---- a nota de cada zona de ativo de proteção (VERA.avaliar por trecho dá os fatos; a zona soma) ----
    // (03/12, regra da planilha do dono) a nota usa os pesos do navegador (tela Pesos do priorizador, VERA.pesosNavegador):
    // grupo T1 (zona do DJ) = Lente de imagem, Lente de Meio Ambiente, NAE, DEC, FEC; demais = Lente de imagem, Lente de
    // Segurança, NAE, DEC, FEC. nota = Σ peso × componente (NAE, DEC e FEC somados nos trechos da zona; lentes do ativo).
    // Premissa do T1 ("mais de 3 anos desde a última execução"): a regra F5 do VERA (T1 sem limpeza efetiva nos últimos 3
    // anos, ou sem registro, com 0,5 km ou mais) marca "T1 > 3 anos" e põe o ativo ACIMA dos demais na ordem pela Nota; o
    // T1 limpo há menos de 3 anos fica com a nota do grupo T1, sem o topo. Nada soma fora dos pesos (o "+3" antigo saiu).
    const TIPO = { DJ: 'Disjuntor', RD: 'Religador', RL: 'Religador', FU: 'Chave fusível', FR: 'Fusível religadora', CF: 'Chave faca', IS: 'Interruptora', CT: 'Chave tripolar' };
    const tipoDe = r => (r.tipo === 'DJ' ? TIPO.DJ : r.tipo === 'RL' ? TIPO.RL : TIPO[r.sub] || (r.tipo === 'FU' ? 'Proteção' : 'Derivação sem proteção'));
    // as zonas de um alimentador (guardadas no cache dele: só dependem do arquivo, do prazo e das reclassificações)
    function zonas(c, cod) {
      if (c.zs) return c.zs;
      const V = window.VERA, zs = [];
      if (!c.rows || !c.rows.length) return (c.zs = zs);
      let R = null, ref = c.ocAte, CT = null, JW = null;
      if (V && ref) {
        const P = V.parametrosPadrao({ oc_ate: ref }), d0 = Date.parse(c.d0 + 'T00:00:00Z'), fim = Math.round((Date.parse(ref + 'T00:00:00Z') - d0) / 864e5);
        // (04/12, pedido do dono) o corte de cada trecho: a última limpeza efetiva dele ou da zona do ativo, pelos vãos (VERA.cortes):
        // NAE, DEC e FEC só depois dela; sem ela, os 12 meses
        CT = V.cortes ? V.cortes(c.rows, P.cobEfetiva) : null;
        JW = { d0, fim, jan: P.janela * 30.44 };
        // um "trecho" do VERA por trecho novo: oc [d, cons, dur, col, rg], dfc (DEC/FEC de cada ocorrência, null = sem dado), exp
        const ts = c.rows.map((r, i) => {
          const ex = new Set(); r.oc.forEach((o, j) => { if (o[6]) ex.add(j); });
          return { i, n: r.t, al: cod, a: 0, c: r.cls === 'T1' ? 1 : r.cls === 'T2' ? 2 : 3, km: r.m / 1000, oc: r.oc.map(o => o.slice(0, 5)), os: r.os,
            dfc: c.temDf ? r.oc.map(o => o[5]) : null, exp: ex.size ? ex : null, lente: c.lente, reg: '', cf: '', lf: CT ? CT.lf[i] : null };
        });
        const ctx = { d0, trechos: ts, dfc: c.temDf ? {} : null, exp: {}, ucs: null, excecao: new Set(), ocIni: 0, ocFim: fim };
        try { R = V.avaliar(ctx, V.PESOS, P, { ga: new Set(), plano: new Set() }).res; } catch (e) { R = null; }
      }
      const porZ = new Map(), idx = new Map(c.rows.map((r, i) => [r.t, i]));
      c.rows.forEach((r, i) => { const z = idx.has(r.z) ? r.z : r.t; if (!porZ.has(z)) porZ.set(z, []); porZ.get(z).push(i); });
      // o trecho "principal" de cada zona (para Por trecho): sobe pelo pai até o T1 ou o T2 de um religador
      const principal = t => { let r = c.rows[idx.get(t)], k = 0; while (r && !(r.cls === 'T1' || (r.cls === 'T2' && r.tipo === 'RL')) && r.pai && idx.has(r.pai) && k++ < 400) r = c.rows[idx.get(r.pai)]; return r && (r.cls === 'T1' || (r.cls === 'T2' && r.tipo === 'RL')) ? r.t : t; };
      for (const [z, is] of porZ) {
        const h = c.rows[idx.get(z)], li = Array.isArray(h.li) ? h.li : null;
        const x = { al: cod, se: c.se, t: z, mt: h.m, pr: principal(z), ativo: h.tipo === 'DJ' ? cod : h.ini, tipo: tipoDe(h), elo: h.elo, loc: h.loc, ll: h.ll, cls: h.cls, n: is.length,
          m: 0, nae: 0, nae0: 0, dec: 0, fec: 0, nSem: 0, nExp: 0, antes: 0, f5: false, nota: 0, conf: 0, sol: new Set(),
          img: li ? li[0] || 0 : c.lente || 0, ma: li ? li[1] || 0 : 0, seg: li ? li[2] || 0 : 0, lo: li ? li[3] : c.lente ? 'al' : 's',
          s: { dia: 0, vence: 0, vencida: 0, sem: 0 } };
        for (const i of is) {
          const r = c.rows[i];
          x.m += r.m; x.nae0 += r.nae; x.s.dia += r.dia; x.s.vence += r.vence; x.s.vencida += r.vencida; x.s.sem += r.sem;
          (r.sol || []).forEach(n => x.sol.add(n));
          const q = R && R[i];
          if (!q) continue;
          x.nae += q.f.n; x.dec += q.f.dec; x.fec += q.f.fec; x.nSem += q.f.nSem; x.nExp += q.f.nExp; x.antes += q.f.nJan - q.f.n;
          if (q.topo) x.f5 = true;
          if (i === idx.get(z)) x.sit = q.status;
        }
        x.jan = V && V.janelaZona ? V.janelaZona(R, is, idx.get(z), CT && CT.zona.get(z), JW) : null;
        if (!R) x.nae = x.nae0;
        x.semDf = !c.temDf || (x.nae > 0 && x.nSem === x.nae);
        x.kmvs = (x.s.vencida + x.s.sem) / 1000;
        if (x.m > 0 || x.nae0 > 0) zs.push(x);
      }
      return (c.zs = zs);
    }
    // a nota com os pesos de agora (grupo T1 na zona/trecho T1, demais no resto) e a confiança (parte dos pesos com dado real)
    function aplica(x, W) {
      const w = x.cls === 'T1' ? W.t1 : W.dem, p = k => w[k] || 0;
      x.g = x.cls === 'T1' ? 'T1' : 'Demais'; x.w = w;
      x.pNae = p('nae') * x.nae; x.pDec = p('dec') * x.dec; x.pFec = p('fec') * x.fec; x.pImg = p('img') * x.img; x.pMa = p('ma') * x.ma; x.pSeg = p('seg') * x.seg;
      x.nota = Math.round((x.pNae + x.pDec + x.pFec + x.pImg + x.pMa + x.pSeg) * 1e6) / 1e6;
      x.lms = x.ma;                                     // (04/12) a lente de Meio Ambiente nos dois grupos (a de Segurança saiu)
      x.topo = x.cls === 'T1' && x.f5;                  // premissa do T1: mais de 3 anos sem execução → acima dos demais
      const tot = ['nae', 'dec', 'fec', 'img', 'ma', 'seg'].reduce((s, k) => s + p(k), 0) || 1;
      x.conf = (p('nae') + (x.semDf ? 0 : p('dec') + p('fec')) + (x.img ? p('img') : 0) + (x.ma ? p('ma') : 0) + (x.seg ? p('seg') : 0)) / tot;
      return x;
    }
    // solicitações do app de 2025-26 (dados/solicitacoes-app.json): a data e, além do "sol" de cada trecho (o gerador casou
    // o Ativo Inicial no vão), o código do ativo inicial igual ao do ativo da zona
    const chaveAt = t => { let k = String(t || '').toUpperCase().replace(/[^0-9A-Z]/g, ''); if (/^\d+$/.test(k)) k = k.replace(/^0+/, '') || '0'; return k; };
    function solApp() {
      if (SOLAPP.p) return SOLAPP.p;
      SOLAPP.p = fetch(RAIZ_SITE + 'dados/solicitacoes-app.json').then(r => (r.ok ? r.json() : null)).catch(() => null).then(j => {
        const s = ((j && j.s) || []).filter(x => /^202[56]/.test(String(x.d || '')));
        SOLAPP.n = s.length; SOLAPP.tot = j && j.s ? j.s.length : 0; SOLAPP.gerado = j && j.gerado; SOLAPP.ult = s.reduce((m, x) => (x.d > m ? x.d : m), '');
        SOLAPP.porAt = new Map();
        for (const x of s) { const k = chaveAt(x.ai); if (k && k !== '0') { if (!SOLAPP.porAt.has(k)) SOLAPP.porAt.set(k, []); SOLAPP.porAt.get(k).push(x.i); } }
        SOLAPP.ok = !!j; if (SEL) painel();
      });
      return SOLAPP.p;
    }
    const solDe = x => { const s = new Set(x.sol); const a = SOLAPP.porAt && SOLAPP.porAt.get(chaveAt(x.ativo)); if (a) a.forEach(n => s.add(n)); return s; };
    const trechos = () => {
      if (!SEL) return [];
      if (!SEL.ts || SEL.ts.k !== SEL.k) carrega();
      const ts = SEL.ts;
      if (ts.v) return ts.v;
      const v = [];
      for (const [cod, polo] of ts.mapa) {
        const c = NOVOS.get(cod);
        if (!c) continue;
        const p = P.polos.find(q => q.nome === polo);
        for (const z of zonas(c, cod)) v.push(Object.assign(z, { polo, reg: p ? p.regional : '' }));
      }
      return (ts.v = v);
    };
    // a lista da visão (Geral | App) e do agrupamento (Por ativo | Por trecho), já com a nota dos pesos de agora
    function linhas() {
      const W = window.VERA ? window.VERA.pesosNavegador() : { t1: { img: 0.1, ma: 0.1, nae: 0.3, dec: 0.3, fec: 0.2 }, dem: { img: 0.1, seg: 0.1, nae: 0.3, dec: 0.3, fec: 0.2 } };
      let zs = trechos();
      zs.forEach(z => { z.solS = solDe(z); });
      const clsT = new Map(zs.map(z => [z.al + '|' + z.t, z.cls]));   // (revisão 04/12) classe REAL do trecho, já reclassificada
      const clsDe = (z, t) => clsT.get(z.al + '|' + t) || (/^T1/.test(t) ? 'T1' : 'T2');
      if (VIS === 'app') zs = zs.filter(z => z.solS.size);
      if (AGR === 'ativo') return zs.map(z => aplica(z, W));
      // Por trecho: soma os ativos de cada trecho principal (o T1 do DJ ou o T2 de um religador). (04/12, pedido do dono: "o
      // ativo que deveria contabilizar no T1 seria somente um ativo que derrubaria o DJ, não um ativo que abre o T3 ou T2; a
      // mesma coisa para as demais classes") só entra no trecho principal o ativo da MESMA classe; o de outra classe (o
      // fusível que abre T3 pendurado no T1, por ex.) fica na linha dele
      const gs = new Map();
      for (const z of zs) {
        const pr = z.cls === clsDe(z, z.pr) ? z.pr : z.t, k = z.al + '|' + pr;
        let g = gs.get(k);
        if (!g) {
          g = { grupo: true, al: z.al, se: z.se, polo: z.polo, reg: z.reg, t: pr, ativo: '', tipo: '', elo: '', loc: '', ll: null, cls: pr === z.t ? z.cls : clsDe(z, pr), n: 0, nAt: 0,
            m: 0, nae: 0, nae0: 0, dec: 0, fec: 0, nSem: 0, nExp: 0, antes: 0, f5: false, img: 0, ma: 0, seg: 0, lo: 's', sol: new Set(), solS: new Set(), semDf: true,
            s: { dia: 0, vence: 0, vencida: 0, sem: 0 }, kmvs: 0, sit: '', ativos: [], jan: { z: null, h: null, hn: '', t: 0, ult: null } };
          gs.set(k, g);
        }
        if (z.t === pr) { g.ativo = z.ativo; g.tipo = z.tipo; g.elo = z.elo; g.loc = z.loc; g.ll = z.ll; g.sit = z.sit; g.cls = z.cls; }
        g.nAt++; g.n += z.n; g.m += z.m; g.nae += z.nae; g.nae0 += z.nae0; g.dec += z.dec; g.fec += z.fec; g.nSem += z.nSem; g.nExp += z.nExp; g.antes += z.antes; g.kmvs += z.kmvs;
        for (const k2 in g.s) g.s[k2] += z.s[k2];
        if (z.f5 && z.cls === 'T1') g.f5 = true;
        // as lentes do trecho: a maior entre os ativos dele (risco); a origem, a melhor
        g.img = Math.max(g.img, z.img); g.ma = Math.max(g.ma, z.ma); g.seg = Math.max(g.seg, z.seg);
        if (z.lo === 'a' || (z.lo === 'al' && g.lo === 's')) g.lo = z.lo;
        if (!z.semDf) g.semDf = false;
        z.solS.forEach(n => g.solS.add(n));
        g.ativos.push(z.ativo);
        if (window.VERA && window.VERA.somaJan) window.VERA.somaJan(g.jan, z);
      }
      for (const g of gs.values()) { if (!g.ll) { const z = zs.find(q => q.al === g.al && q.pr === g.t); if (z) { g.ll = z.ll; g.loc = z.loc; } } if (!g.ativo) g.ativo = g.t; }
      return [...gs.values()].map(g => aplica(g, W));
    }
    const NF2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const f2 = x => (x > 0 && x < 0.005 ? '<0,01' : NF2.format(x));
    const lz = x => (x ? NF0.format(x) : '–');
    const PCOLS = [
      { k: 'nota', rot: 'Nota', tip: 'Σ peso × componente (pesos do navegador: T1 ou demais). T1 com mais de 3 anos sem execução fica acima', c: 'c1', val: x => x.nota, fmt: x => f2(x.nota) },
      { k: 'nae', rot: 'NAE', tip: 'Ocorrências de vegetação dos últimos 12 meses; com limpeza efetiva (≥ 50% do trecho ou da zona do ativo, OS executadas somadas) nesse período, só as posteriores a ela. DEC e FEC também', c: 'c1', val: x => x.nae, fmt: x => NF0.format(x.nae) },
      { k: 'dec', rot: 'DEC', tip: 'Horas de DEC do conjunto (Crítica)', c: 'c1', val: x => x.dec, fmt: x => f2(x.dec) },
      { k: 'fec', rot: 'FEC', tip: 'Interrupções de FEC do conjunto (Crítica)', c: 'c1', val: x => x.fec, fmt: x => f2(x.fec) },
      { k: 'img', rot: 'IMG', tip: 'Lente de imagem (1 a 4) do ativo; sem dado do ativo, a do alimentador', c: 'c0', val: x => x.img, fmt: x => lz(x.img) },
      { k: 'lms', rot: 'MA', tip: 'Lente de Meio Ambiente (MER), 1 a 4 (T1 e demais)', c: 'c0', val: x => x.lms, fmt: x => lz(x.lms) },
      { k: 'vs', rot: 'Venc. km', tip: 'Km vencidos pelo prazo da classe (Configurações) mais os sem registro de limpeza', c: 'c1', val: x => x.kmvs, fmt: x => NF1.format(x.kmvs) },
    ];
    const ORD = [['nota', 'Nota'], ['nae', 'NAE'], ['vs', 'Venc. km']];
    const ordena = () => {
      const col = PCOLS.find(c => c.k === SEL.ord) || PCOLS[0];
      // pela Nota (decrescente), o T1 da premissa dos 3 anos vem antes de todos
      const topo = col.k === 'nota' && SEL.desc;
      const v = linhas().sort((a, b) => (topo ? b.topo - a.topo : 0) || (SEL.desc ? -1 : 1) * (col.val(a) - col.val(b)) || b.nota - a.nota || b.nae - a.nae || b.dec - a.dec || b.kmvs - a.kmvs || a.al.localeCompare(b.al) || a.t.localeCompare(b.t));
      v.forEach((x, i) => { x.pos = i + 1; });
      return v;
    };
    const dataBr = d => (d ? d.slice(0, 10).split('-').reverse().join('/') : '');
    const janTxt = x => (window.VERA && window.VERA.janelaTxt ? window.VERA.janelaTxt(x.jan) : '12 meses');
    function painel() {
      if (!pn) return;
      if (!SEL) { pn.hidden = true; pn.innerHTML = ''; if (cb.pos) cb.pos(); return; }
      solApp();
      const v = ordena(), vis = v.slice(0, SEL.mostra), ts = SEL.ts, rolo = pn.querySelector('.pr-sc'), top = rolo ? rolo.scrollTop : 0;
      const un = AGR === 'trecho' ? ['trecho', 'trechos'] : ['ativo', 'ativos'];
      pn.hidden = false;
      const seg = (k, ops, at) => `<span class="pr-seg" role="group" aria-label="${k === 'vis' ? 'Visão' : 'Agrupar'}">` + ops.map(([v2, n]) => `<button type="button" data-${k}="${v2}" aria-pressed="${at === v2}">${n}</button>`).join('') + '</span>';
      pn.innerHTML = `<div class="pr-ph"><b>${esc(SEL.tipo === 'reg' ? 'Regional ' + SEL.nome : SEL.nome)}</b><small>${ts && !ts.fim ? `carregando ${NF0.format(ts.feitos)}/${NF0.format(ts.total)}…` : NF0.format(v.length) + ' ' + un[v.length === 1 ? 0 : 1]}</small>` +
        '<button type="button" class="pr-csv" data-csv="1" title="Baixar planilha (CSV)" aria-label="Baixar planilha (CSV)"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:17px!important;height:17px!important;min-height:0!important;max-height:none!important"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14"/></svg></button></div>' +
        '<div class="pr-ord pr-vis">' + seg('vis', [['geral', 'Geral'], ['app', 'App']], VIS) + seg('agr', [['ativo', 'Por ativo'], ['trecho', 'Por trecho']], AGR) + '</div>' +
        '<div class="pr-ord" role="group" aria-label="Ordenar"><span>Ordenar:</span>' + ORD.map(([k, n]) => `<button type="button" data-po="${k}" aria-pressed="${SEL.ord === k}">${n}</button>`).join('') + '</div>' +
        '<div class="pr-sc">' + (vis.length ? '<table class="pr-tab pr-at"><thead><tr><th class="n" scope="col">#</th><th class="nm" scope="col"><span style="padding:0 4px">' + (AGR === 'trecho' ? 'Trecho' : 'Ativo') + '</span></th>' +
        PCOLS.map(c => `<th scope="col" class="${c.c}"${c.k === SEL.ord ? ` aria-sort="${SEL.desc ? 'descending' : 'ascending'}"` : ''}><button type="button" data-po="${c.k}" title="${esc(c.tip)}">${esc(c.rot)}</button></th>`).join('') + '</tr></thead><tbody>' +
        vis.map((x, i) => {
          const tag = x.topo ? ' <em class="pr-f5" title="T1 com mais de 3 anos desde a última execução de faixa (ou sem registro): acima dos demais">T1 &gt;3a</em>' : '';
          const nm = x.grupo ? `${esc(x.al)} · ${esc(x.t)}` : `${esc(x.tipo)} ${esc(x.ativo)}`;
          const jc = window.VERA && window.VERA.janelaCurta ? window.VERA.janelaCurta(x.jan) : '';
          // (04/12, incongruência com o painel do alimentador: "T1 · 716,9 km" ali era a ZONA do ativo, o trecho mais as derivações
          // sem chave, e o painel mostra o T1 com 270,7 km) o trecho com os km dele e a zona à parte, quando é maior
          const kmZ = !x.grupo && x.mt != null && x.m - x.mt > 50 ? ` ${esc(x.t)} ${NF1.format(x.mt / 1000)} km · zona ${NF1.format(x.m / 1000)} km` : ` ${esc(x.t)} · ${NF1.format(x.m / 1000)} km`;
          const sub = (x.grupo ? `${NF0.format(x.nAt)} ${x.nAt === 1 ? 'ativo' : 'ativos'} · ${NF1.format(x.m / 1000)} km` : `${esc(x.al)} ·${kmZ}`) + (jc ? ' · ' + esc(jc) : '') + (x.loc ? ' · ' + esc(x.loc) : '');
          const dica = (x.grupo ? x.al + ' · ' + x.t + ' · ' + x.nAt + ' ativos' : x.tipo + ' ' + x.ativo + ' · ' + x.al + ' · trecho ' + x.t + (x.mt != null ? ' (' + NF1.format(x.mt / 1000) + ' km; zona do ativo com as derivações sem chave: ' + NF1.format(x.m / 1000) + ' km)' : '')) + ' · ' + x.se + ' · ' + x.polo + (x.loc ? ' · ' + x.loc : '') + ' · pesos ' + x.g + (x.solS.size ? ' · ' + x.solS.size + ' solicitação(ões) do app 2025-26' : '') + ' · NAE, DEC e FEC: ' + janTxt(x) + (x.antes ? ' (' + x.antes + ' ocorrência(s) antes da limpeza não contam)' : '');
          return `<tr data-p="${i}"><td class="n">${x.pos}º</td><td class="nm"><button type="button" class="pr-nm" title="${esc(dica)}"><span>${nm}${tag}</span><small>${sub}</small></button></td>` +
            PCOLS.map(c => `<td class="v${c.k === SEL.ord ? ' k' : ''}">${c.fmt(x)}</td>`).join('') + '</tr>';
        }).join('') + '</tbody></table>' +
        (v.length > vis.length ? `<button type="button" class="pr-mais" data-pmais="1">+ ${NF0.format(Math.min(POR_VEZ, v.length - vis.length))}</button>` : '') : '<p class="pr-vz">' + (ts && !ts.fim ? 'carregando…' : VIS === 'app' ? 'Nenhum ativo com solicitação do app de 2025-26.' : '–') + '</p>') + '</div>' +
        '<p class="pr-nota">NAE, DEC e FEC: 12 meses ou, com limpeza efetiva nesse período, só depois dela (data na linha).</p>' +
        `<p class="pr-nota">${SOLAPP.ok ? `App: ${NF0.format(SOLAPP.n)} solicitações de 2025-26 · até ${dataBr(SOLAPP.ult)} · base de ${dataBr(SOLAPP.gerado)}` : 'App: solicitações não carregadas'} · <a href="#" data-pesos="1">pesos</a></p>`;
      pn._v = vis;
      const r2 = pn.querySelector('.pr-sc'); if (r2 && top) r2.scrollTop = top;
      if (cb.pos) cb.pos();
    }
    if (pn) {
      pn.onclick = e => {
        e.stopPropagation();
        const o = e.target.closest('button[data-po]');
        if (o && SEL) { if (SEL.ord === o.dataset.po) SEL.desc = !SEL.desc; else { SEL.ord = o.dataset.po; SEL.desc = true; } painel(); const f = pn.querySelector(`button[data-po="${SEL.ord}"]`); if (f) f.focus({ preventScroll: true }); return; }
        const vb = e.target.closest('button[data-vis],button[data-agr]');
        if (vb && SEL) { if (vb.dataset.vis) { VIS = vb.dataset.vis; desenha(); } else AGR = vb.dataset.agr; SEL.mostra = POR_VEZ; painel(); const f = pn.querySelector(vb.dataset.vis ? `button[data-vis="${VIS}"]` : `button[data-agr="${AGR}"]`); if (f) f.focus({ preventScroll: true }); return; }
        if (e.target.closest('[data-pesos]')) { e.preventDefault(); if (cb.pesos) cb.pesos(); return; }
        if (e.target.closest('button[data-pmais]') && SEL) { SEL.mostra += POR_VEZ; painel(); return; }
        if (e.target.closest('button[data-csv]')) { baixaCsv(ordena()); return; }
        const li = e.target.closest('tbody tr');
        const x = li && (pn._v || [])[+li.dataset.p];
        if (x) { cb.abreTrecho(x.al, x.t, x.ll); cb.fecha(); }
      };
    }
    // pesos mudados (tela Pesos do priorizador: nesta página pelo 'argos-pesos', em outra aba ou no iframe pelo 'storage')
    const repesa = () => { if (raiz.isConnected) desenha(); if (SEL && pn && pn.isConnected) painel(); };
    if (!window.__argosPesosOuve) {
      window.__argosPesosOuve = true;
      document.addEventListener('argos-pesos', () => { if (window.__argosRepesa) window.__argosRepesa(); });
      window.addEventListener('storage', e => { if (e.key === 'argos-pesos-prior' && window.__argosRepesa) window.__argosRepesa(); });
      window.addEventListener('pageshow', e => { if (e.persisted && window.__argosRepesa) window.__argosRepesa(); });
    }
    window.__argosRepesa = repesa;
    const baixaCsv = v => {
      const num = (n, d) => n.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: false });
      const cel = t => { t = String(t == null ? '' : t); return /[;"\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
      const ORIG = { a: 'ativo', al: 'alimentador', s: 'sem dado' };
      const cab = ['Posição', 'Visão', 'Agrupamento', AGR === 'trecho' ? 'Ativo do trecho' : 'Ativo', 'Tipo', 'Elo', 'Latitude', 'Longitude', 'Localidade', 'Alimentador', 'Subestação', 'Polo', 'Regional', 'Classe',
        'Grupo de pesos', 'Trecho', AGR === 'trecho' ? 'Ativos no trecho' : 'Trechos na zona', 'Km',
        'Nota', 'NAE', 'DEC (h)', 'FEC', 'Lente de imagem', 'Lente de Meio Ambiente', 'Lente de Segurança', 'Origem das lentes',
        'Peso NAE', 'Peso DEC', 'Peso FEC', 'Peso Lente imagem', 'Peso Lente MA', 'Peso Lente Seg.', 'Parcela NAE', 'Parcela DEC', 'Parcela FEC', 'Parcela Lente imagem', 'Parcela Lente MA', 'Parcela Lente Seg.',
        'T1 > 3 anos sem execução (acima dos demais)', 'Confiança (0 a 10)', 'Solicitações do app 2025-26', 'Nº das solicitações (dados/solicitacoes-app.json)',
        'Situação no trecho do ativo (OS de faixa)', 'Ocorrências sem DEC/FEC', 'Expurgadas', 'Ocorrências antes da última limpeza', 'Janela do NAE, DEC e FEC', 'NAE total do mapa', 'Km em dia', 'Km a vencer', 'Km vencida', 'Km sem registro', 'Km vencida + sem registro'].concat(AGR === 'trecho' ? ['Ativos'] : []);
      const lin = v.map(x => [x.pos, VIS === 'app' ? 'App' : 'Geral', AGR === 'trecho' ? 'Por trecho' : 'Por ativo', x.ativo, x.tipo, x.elo, x.ll ? num(x.ll[0], 6) : '', x.ll ? num(x.ll[1], 6) : '', x.loc, x.al, x.se, x.polo, x.reg, x.cls,
        x.g, x.t, x.grupo ? x.nAt : x.n, num(x.m / 1000, 3),
        num(x.nota, 4), x.nae, num(x.dec, 6), num(x.fec, 6), x.img || '', x.ma || '', x.seg || '', ORIG[x.lo] || '',
        ...['nae', 'dec', 'fec', 'img', 'ma', 'seg'].map(k => num(x.w[k] || 0, 4)), num(x.pNae, 4), num(x.pDec, 4), num(x.pFec, 4), num(x.pImg, 4), num(x.pMa, 4), num(x.pSeg, 4),
        x.topo ? 'sim' : 'não', num(10 * x.conf, 1), x.solS.size, [...x.solS].sort((a, b) => a - b).join(' '),
        x.sit || '', x.nSem, x.nExp, x.antes, janTxt(x), x.nae0, num(x.s.dia / 1000, 3), num(x.s.vence / 1000, 3), num(x.s.vencida / 1000, 3), num(x.s.sem / 1000, 3), num(x.kmvs, 3)].concat(AGR === 'trecho' ? [x.ativos.join(' ')] : []));
      const txt = '﻿' + [cab].concat(lin).map(l => l.map(cel).join(';')).join('\r\n') + '\r\n';
      const slug = SEM_ACENTO(SEL.nome).replace(/[^a-z0-9]+/g, '-');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' }));
      a.download = `${AGR === 'trecho' ? 'trechos' : 'ativos'}-${VIS === 'app' ? 'app-' : ''}${SEL.tipo === 'reg' ? 'regional-' : ''}${slug}-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    };
    q.addEventListener('input', () => { busca = q.value; mostra = POR_VEZ; desenha(); });
    q.addEventListener('keydown', e => { if (e.key === 'Enter') { const b = sc.querySelector('.pr-nm'); if (b) { e.preventDefault(); b.click(); } } });
    desenha(); painel();
    carregaResumo().then(() => { if (raiz.isConnected) desenha(); });
    return { sel: !!SEL, foco: () => q.focus({ preventScroll: true }), polos: R.polos.length, regs: R.regs.length, als: R.als.length };
  }

  // o cartão (pr-w) precisa do estilo antes de o menu abrir: entra junto com o módulo
  if (!document.getElementById('pr-css')) { const st = document.createElement('style'); st.id = 'pr-css'; st.textContent = CSS; document.head.append(st); }
  window.ARGOS_PRIOR = { cria, calcula };
})();
