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
// só depois da última limpeza efetiva DELE; F5 só no T1) e a zona soma: nota = Σ(0,3 NAE + 0,3 DEC + 0,2 FEC) dos trechos +
// 0,1 × Lente do alimentador + 3 se o T1 cai na F5. Confiança: a mesma conta do VERA (parte dos pesos com dado real).
// Clientes (opcional do priorizacao/) fica desligado.
(function () {
  'use strict';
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
    '.pr-nota{margin:0;font:500 11px var(--f-body,sans-serif);color:rgb(243 244 244 / .55);flex:none}' +
    '@media (max-width:640px){.pr-tab th.c1{width:46px}.pr-tab th.c2{width:58px}.pr-tab th.c3{width:62px}.pr-tab td.v{font-size:11.5px}.pr-pan .pr-tab th.c1{width:44px}.pr-pan .pr-tab th.c2{width:58px}.pr-pan .pr-tab th.c3{width:58px}.pr-pan .pr-at th.c1{width:38px}.pr-pan .pr-at td.v{font-size:11px}}';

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
        if (!x) { x = { tipo: 'al', cod: a.al, nome: a.al, se: a.se, polos: [], muns: [], ...novo() }; als.set(a.al, x); }
        soma(x, q); x.polos.push(p.nome);
        (a.muns || []).forEach(c => { if (!x.muns.includes(c)) x.muns.push(c); });
      }
      const pol = { tipo: 'polo', nome: p.nome, reg: p.regional, nm: p.n_muns, na: p.als.length, ...t };
      polos.push(pol);
      let r = regs.get(p.regional);
      if (!r) { r = { tipo: 'reg', nome: p.regional, polos: [], nm: 0, ...novo() }; regs.set(p.regional, r); }
      soma(r, t); r.polos.push(p.nome); r.nm += p.n_muns || 0;
    }
    polos.forEach(fecha);
    const rl = [...regs.values()].map(fecha), al = [...als.values()].map(fecha);
    const nomeMun = c => P.muns[c] || c;
    al.forEach(x => { x.det = x.se + ' · ' + x.polos.join(' + '); x.munsTxt = x.muns.slice(0, 3).map(nomeMun).join(', ') + (x.muns.length > 3 ? ` e mais ${x.muns.length - 3}` : ''); });
    return { polos, regs: rl, als: al };
  }

  const COLS = [
    { k: 'nae', rot: 'NAE', tip: 'NAE: ocorrências de vegetação da Crítica no período', c: 'c1', val: x => x.nae0, fmt: x => NF0.format(x.nae0) },
    { k: 'n100', rot: 'NAE /100 km', tip: 'NAE da rede por 100 km de rede', c: 'c2', val: x => x.n100, fmt: x => NF1.format(x.n100) },
    { k: 'vs', rot: 'Venc. km', tip: 'Km com a última limpeza vencida pelo prazo da classe (Configurações), mais os km sem registro de limpeza. Classes e limpezas do ARGOS 1.0', c: 'c3', val: x => x.kmvs, fmt: x => NF0.format(x.kmvs), sub: x => NF0.format(Math.round(x.pvs * 100)) + '%' },
  ];

  // cria o menu dentro de `raiz` (o elemento já posicionado por mapa-sat-to.js)
  // cb: { P, vaiPolo(nome), vaiReg(nome), abreAl(cod), corPolo(nome), esc, fecha(), pos() }
  let SEL = null;                                          // o polo ou a regional escolhidos (continua com o menu fechado)
  function cria(cb) {
    const { raiz, P, esc } = cb;
    if (!document.getElementById('pr-css')) { const s = document.createElement('style'); s.id = 'pr-css'; s.textContent = CSS; document.head.append(s); }
    const R = calcula(P);
    let aba = 'polos', ord = 'nae', desc = true, mostra = POR_VEZ, busca = '';
    const lista = () => aba === 'polos' ? R.polos : aba === 'regs' ? R.regs : R.als;
    const quer = SEM_ACENTO;

    raiz.innerHTML = '<div class="pr-tabs" role="tablist" aria-label="Ranking de">' +
      [['polos', 'Polos'], ['regs', 'Regionais'], ['als', 'Alimentadores']].map(([k, n]) => `<button type="button" role="tab" data-aba="${k}" aria-selected="${k === aba}">${n}</button>`).join('') + '</div>' +
      '<input type="search" class="pr-q" placeholder="Buscar" aria-label="Buscar polo, regional ou alimentador" autocomplete="off">' +
      '<div class="pr-sc"></div><p class="pr-nota">A nota é por ativo: escolha um polo ou regional.</p>';
    const sc = raiz.querySelector('.pr-sc'), q = raiz.querySelector('.pr-q');

    function desenha() {
      const col = COLS.find(c => c.k === ord) || COLS[0];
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
        COLS.map(c => `<th scope="col" class="${c.c}"${c.k === ord ? ` aria-sort="${desc ? 'descending' : 'ascending'}"` : ''}><button type="button" data-o="${c.k}" title="${esc(c.tip)}">${esc(c.rot)}</button></th>`).join('') + '</tr></thead><tbody>' +
        vis.map(x => `<tr data-i="${x.pos}"${SEL && SEL.k === x.tipo + ':' + x.nome ? ' class="pr-sel" aria-selected="true"' : ''}><td class="n">${x.pos}º</td><td class="nm">${nome(x)}</td>` +
          COLS.map(c => `<td class="v${c.k === ord ? ' k' : ''}">${c.fmt(x)}${c.sub ? `<small>${c.sub(x)}</small>` : ''}</td>`).join('') + '</tr>').join('') + '</tbody></table>' +
        (xs.length > vis.length ? `<button type="button" class="pr-mais" data-mais="1">Mostrar mais ${NF0.format(Math.min(POR_VEZ, xs.length - vis.length))} (restam ${NF0.format(xs.length - vis.length)})</button>` : '')
        : '<p class="pr-vz">Nada com esse nome.</p>';
      sc._xs = xs;
      if (cb.pos) cb.pos();
    }
    raiz.onclick = e => {
      e.stopPropagation();
      const ab = e.target.closest('button[data-aba]');
      if (ab) { aba = ab.dataset.aba; mostra = POR_VEZ; raiz.querySelectorAll('.pr-tabs button').forEach(b => b.setAttribute('aria-selected', String(b === ab))); desenha(); return; }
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
    // ---- a nota de cada zona de ativo de proteção (VERA.avaliar por trecho; a zona soma) ----
    const TIPO = { DJ: 'Disjuntor', RD: 'Religador', RL: 'Religador', FU: 'Chave fusível', FR: 'Fusível religadora', CF: 'Chave faca', IS: 'Interruptora', CT: 'Chave tripolar' };
    const tipoDe = r => (r.tipo === 'DJ' ? TIPO.DJ : r.tipo === 'RL' ? TIPO.RL : TIPO[r.sub] || (r.tipo === 'FU' ? 'Proteção' : 'Derivação sem proteção'));
    // as zonas de um alimentador (guardadas no cache dele: só dependem do arquivo, do prazo e das reclassificações)
    function zonas(c, cod) {
      if (c.zs) return c.zs;
      const V = window.VERA, zs = [];
      if (!c.rows || !c.rows.length) return (c.zs = zs);
      let R = null, ref = c.ocAte;
      if (V && ref) {
        const P = V.parametrosPadrao({ oc_ate: ref }), d0 = Date.parse(c.d0 + 'T00:00:00Z'), fim = Math.round((Date.parse(ref + 'T00:00:00Z') - d0) / 864e5);
        // um "trecho" do VERA por trecho novo: oc [d, cons, dur, col, rg], dfc (DEC/FEC de cada ocorrência, null = sem dado), exp
        const ts = c.rows.map((r, i) => {
          const ex = new Set(); r.oc.forEach((o, j) => { if (o[6]) ex.add(j); });
          return { i, n: r.t, al: cod, a: 0, c: r.cls === 'T1' ? 1 : r.cls === 'T2' ? 2 : 3, km: r.m / 1000, oc: r.oc.map(o => o.slice(0, 5)), os: r.os,
            dfc: c.temDf ? r.oc.map(o => o[5]) : null, exp: ex.size ? ex : null, lente: c.lente, reg: '', cf: '' };
        });
        const ctx = { d0, trechos: ts, dfc: c.temDf ? {} : null, exp: {}, ucs: null, excecao: new Set(), ocIni: 0, ocFim: fim };
        try { R = V.avaliar(ctx, V.PESOS, P, { ga: new Set(), plano: new Set() }).res; } catch (e) { R = null; }
      }
      const porZ = new Map(), idx = new Map(c.rows.map((r, i) => [r.t, i]));
      c.rows.forEach((r, i) => { const z = idx.has(r.z) ? r.z : r.t; if (!porZ.has(z)) porZ.set(z, []); porZ.get(z).push(i); });
      for (const [z, is] of porZ) {
        const h = c.rows[idx.get(z)], x = { al: cod, se: c.se, t: z, ativo: h.tipo === 'DJ' ? cod : h.ini, tipo: tipoDe(h), elo: h.elo, loc: h.loc, ll: h.ll, cls: h.cls, n: is.length,
          m: 0, nae: 0, nae0: 0, dec: 0, fec: 0, nSem: 0, nExp: 0, antes: 0, pNae: 0, pDec: 0, pFec: 0, pImg: 0, f5: false, bonus: 0, nota: 0, conf: 0,
          lente: c.lente, s: { dia: 0, vence: 0, vencida: 0, sem: 0 } };
        for (const i of is) {
          const r = c.rows[i];
          x.m += r.m; x.nae0 += r.nae; x.s.dia += r.dia; x.s.vence += r.vence; x.s.vencida += r.vencida; x.s.sem += r.sem;
          const q = R && R[i];
          if (!q) continue;
          x.nae += q.f.n; x.dec += q.f.dec; x.fec += q.f.fec; x.nSem += q.f.nSem; x.nExp += q.f.nExp; x.antes += q.f.nJan - q.f.n;
          x.pNae += q.pts.nae; x.pDec += q.pts.dec; x.pFec += q.pts.fec;
          if (q.topo) { x.f5 = true; x.bonus = Math.max(x.bonus, q.bonusT1); }
          if (i === idx.get(z)) { x.pImg = q.pts.img; x.sit = q.status; }
        }
        if (!R) x.nae = x.nae0;
        x.nota = R ? Math.round((x.pNae + x.pDec + x.pFec + x.pImg + x.bonus) * 1e6) / 1e6 : 0;
        // confiança (a do VERA): parte dos pesos com dado real; DEC e FEC sem dado quando todas as ocorrências que contam estão sem
        const W = V ? V.PESOS : { nae: 0.3, dec: 0.3, fec: 0.2, img: 0.1 }, semDf = !c.temDf || (x.nae > 0 && x.nSem === x.nae);
        x.conf = (W.nae + (semDf ? 0 : W.dec + W.fec) + (x.lente ? W.img : 0)) / (W.nae + W.dec + W.fec + W.img);
        x.kmvs = (x.s.vencida + x.s.sem) / 1000;
        if (x.m > 0 || x.nae0 > 0) zs.push(x);
      }
      return (c.zs = zs);
    }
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
    const NF2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const f2 = x => (x > 0 && x < 0.005 ? '<0,01' : NF2.format(x));
    const PCOLS = [
      { k: 'nota', rot: 'Nota', tip: 'Nota do priorizador: 0,3 NAE + 0,3 DEC + 0,2 FEC + 0,1 Lente + 3 no T1 da F5', c: 'c1', val: x => x.nota, fmt: x => f2(x.nota) },
      { k: 'nae', rot: 'NAE', tip: 'Ocorrências de vegetação na zona depois da última limpeza efetiva (12 meses)', c: 'c1', val: x => x.nae, fmt: x => NF0.format(x.nae) },
      { k: 'dec', rot: 'DEC', tip: 'Horas de DEC do conjunto (Crítica)', c: 'c1', val: x => x.dec, fmt: x => f2(x.dec) },
      { k: 'fec', rot: 'FEC', tip: 'Interrupções de FEC do conjunto (Crítica)', c: 'c1', val: x => x.fec, fmt: x => f2(x.fec) },
      { k: 'vs', rot: 'Venc. km', tip: 'Km vencidos pelo prazo da classe (Configurações) mais os sem registro de limpeza', c: 'c1', val: x => x.kmvs, fmt: x => NF1.format(x.kmvs) },
    ];
    const ORD = [['nota', 'Nota'], ['nae', 'NAE'], ['vs', 'Venc. km']];
    const ordena = () => {
      const col = PCOLS.find(c => c.k === SEL.ord) || PCOLS[0];
      const v = trechos().slice().sort((a, b) => (SEL.desc ? -1 : 1) * (col.val(a) - col.val(b)) || b.nota - a.nota || b.nae - a.nae || b.dec - a.dec || b.kmvs - a.kmvs || a.al.localeCompare(b.al) || a.t.localeCompare(b.t));
      v.forEach((x, i) => { x.pos = i + 1; });
      return v;
    };
    function painel() {
      if (!pn) return;
      if (!SEL) { pn.hidden = true; pn.innerHTML = ''; if (cb.pos) cb.pos(); return; }
      const v = ordena(), vis = v.slice(0, SEL.mostra), ts = SEL.ts, rolo = pn.querySelector('.pr-sc'), top = rolo ? rolo.scrollTop : 0;
      pn.hidden = false;
      pn.innerHTML = `<div class="pr-ph"><b>${esc(SEL.tipo === 'reg' ? 'Regional ' + SEL.nome : SEL.nome)}</b><small>${ts && !ts.fim ? `carregando ${NF0.format(ts.feitos)}/${NF0.format(ts.total)}…` : NF0.format(v.length) + ' ativos'}</small>` +
        '<button type="button" class="pr-csv" data-csv="1" title="Baixar planilha (CSV)" aria-label="Baixar planilha (CSV)"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:17px!important;height:17px!important;min-height:0!important;max-height:none!important"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14"/></svg></button></div>' +
        '<div class="pr-ord" role="group" aria-label="Ordenar"><span>Ordenar:</span>' + ORD.map(([k, n]) => `<button type="button" data-po="${k}" aria-pressed="${SEL.ord === k}">${n}</button>`).join('') + '</div>' +
        '<div class="pr-sc">' + (vis.length ? '<table class="pr-tab pr-at"><thead><tr><th class="n" scope="col">#</th><th class="nm" scope="col"><span style="padding:0 4px">Ativo</span></th>' +
        PCOLS.map(c => `<th scope="col" class="${c.c}"${c.k === SEL.ord ? ` aria-sort="${SEL.desc ? 'descending' : 'ascending'}"` : ''}><button type="button" data-po="${c.k}" title="${esc(c.tip)}">${esc(c.rot)}</button></th>`).join('') + '</tr></thead><tbody>' +
        vis.map((x, i) => `<tr data-p="${i}"><td class="n">${x.pos}º</td><td class="nm"><button type="button" class="pr-nm" title="${esc(x.tipo + ' ' + x.ativo + ' · ' + x.al + ' · ' + x.se + ' · ' + x.polo + (x.loc ? ' · ' + x.loc : '') + (x.f5 ? ' · T1 sem limpeza (F5)' : ''))}"><span>${esc(x.tipo)} ${esc(x.ativo)}${x.f5 ? ' <em class="pr-f5">F5</em>' : ''}</span><small>${esc(x.al)} · ${esc(x.cls)} · ${NF1.format(x.m / 1000)} km${x.loc ? ' · ' + esc(x.loc) : ''}</small></button></td>` +
          PCOLS.map(c => `<td class="v${c.k === SEL.ord ? ' k' : ''}">${c.fmt(x)}</td>`).join('') + '</tr>').join('') + '</tbody></table>' +
        (v.length > vis.length ? `<button type="button" class="pr-mais" data-pmais="1">+ ${NF0.format(Math.min(POR_VEZ, v.length - vis.length))}</button>` : '') : '<p class="pr-vz">' + (ts && !ts.fim ? 'carregando…' : '–') + '</p>') + '</div>';
      pn._v = vis;
      const r2 = pn.querySelector('.pr-sc'); if (r2 && top) r2.scrollTop = top;
      if (cb.pos) cb.pos();
    }
    if (pn) {
      pn.onclick = e => {
        e.stopPropagation();
        const o = e.target.closest('button[data-po]');
        if (o && SEL) { if (SEL.ord === o.dataset.po) SEL.desc = !SEL.desc; else { SEL.ord = o.dataset.po; SEL.desc = true; } painel(); const f = pn.querySelector(`button[data-po="${SEL.ord}"]`); if (f) f.focus({ preventScroll: true }); return; }
        if (e.target.closest('button[data-pmais]') && SEL) { SEL.mostra += POR_VEZ; painel(); return; }
        if (e.target.closest('button[data-csv]')) { baixaCsv(ordena()); return; }
        const li = e.target.closest('tbody tr');
        const x = li && (pn._v || [])[+li.dataset.p];
        if (x) { cb.abreTrecho(x.al, x.t, x.ll); cb.fecha(); }
      };
    }
    const baixaCsv = v => {
      const num = (n, d) => n.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: false });
      const cel = t => { t = String(t == null ? '' : t); return /[;"\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
      const cab = ['Posição', 'Ativo', 'Tipo', 'Elo', 'Latitude', 'Longitude', 'Localidade', 'Alimentador', 'Subestação', 'Polo', 'Regional', 'Classe', 'Trecho do ativo', 'Trechos na zona', 'Km',
        'Nota', 'NAE', 'DEC (h)', 'FEC', 'Lente de imagem', 'T1 sem limpeza (F5)', 'Soma F5', 'Confiança (0 a 10)', 'Parcela NAE', 'Parcela DEC', 'Parcela FEC', 'Parcela Lente',
        'Situação no trecho do ativo (OS de faixa)', 'Ocorrências sem DEC/FEC', 'Expurgadas', 'Ocorrências antes da última limpeza', 'NAE total do mapa', 'Km em dia', 'Km a vencer', 'Km vencida', 'Km sem registro', 'Km vencida + sem registro'];
      const lin = v.map(x => [x.pos, x.ativo, x.tipo, x.elo, x.ll ? num(x.ll[0], 6) : '', x.ll ? num(x.ll[1], 6) : '', x.loc, x.al, x.se, x.polo, x.reg, x.cls, x.t, x.n, num(x.m / 1000, 3),
        num(x.nota, 4), x.nae, num(x.dec, 6), num(x.fec, 6), x.lente || '', x.f5 ? 'sim' : 'não', num(x.bonus, 2), num(10 * x.conf, 1), num(x.pNae, 4), num(x.pDec, 4), num(x.pFec, 4), num(x.pImg, 4),
        x.sit || '', x.nSem, x.nExp, x.antes, x.nae0, num(x.s.dia / 1000, 3), num(x.s.vence / 1000, 3), num(x.s.vencida / 1000, 3), num(x.s.sem / 1000, 3), num(x.kmvs, 3)]);
      const txt = '﻿' + [cab].concat(lin).map(l => l.map(cel).join(';')).join('\r\n') + '\r\n';
      const slug = SEM_ACENTO(SEL.nome).replace(/[^a-z0-9]+/g, '-');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' }));
      a.download = `ativos-${SEL.tipo === 'reg' ? 'regional-' : ''}${slug}-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    };
    q.addEventListener('input', () => { busca = q.value; mostra = POR_VEZ; desenha(); });
    q.addEventListener('keydown', e => { if (e.key === 'Enter') { const b = sc.querySelector('.pr-nm'); if (b) { e.preventDefault(); b.click(); } } });
    desenha(); painel();
    return { sel: !!SEL, foco: () => q.focus({ preventScroll: true }), polos: R.polos.length, regs: R.regs.length, als: R.als.length };
  }

  // o cartão (pr-w) precisa do estilo antes de o menu abrir: entra junto com o módulo
  if (!document.getElementById('pr-css')) { const st = document.createElement('style'); st.id = 'pr-css'; st.textContent = CSS; document.head.append(st); }
  window.ARGOS_PRIOR = { cria, calcula };
})();
