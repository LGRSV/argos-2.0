// Priorização de limpeza de faixa e poda (/teste/priorizacao/): a TELA. O motor (VERA) está em priorizacao-motor.js
// (carregado antes), o mesmo que o Priorizador do mapa (priorizador-mapa.js) usa.
'use strict';
(() => {
  const V = VERA, D = window.DADOS, ctx = V.preparar(D);   // window.UCS_TRECHOS (dados/ucs-trechos.js) alimenta os clientes por trecho
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const { fmtN, fmt1, fmtP, fmtD, fmtH, fmtV, fmtKm, pct, qtd } = V;
  // validações gravadas no navegador: a chave é a mesma desde o início. As anteriores ao modelo da planilha (16/11/2026) têm a
  // nota de 0 a 100 (escala soma100 ou soma); só a decisão, o motivo, a data e a nota são lidos de volta, e o que vier
  // estragado é ignorado
  const CHAVE_VAL = 'vera-prior-validacoes';
  let validacoes = {};
  try {
    const x = JSON.parse(localStorage.getItem(CHAVE_VAL) || '{}');
    validacoes = x && typeof x === 'object' && !Array.isArray(x) ? x : {};
  } catch (e) { validacoes = {}; }
  const valDe = (id) => { const v = validacoes[id]; return v && typeof v === 'object' && typeof v.decisao === 'string' ? v : null; };
  const salvarVal = () => { try { localStorage.setItem(CHAVE_VAL, JSON.stringify(validacoes)); } catch (e) {} };

  const clonaT = (t) => JSON.parse(JSON.stringify(t));
  // (03/12/2026) os pesos são os dois grupos da planilha do dono (T1 e demais), os mesmos do mapa, editados na tela "Pesos do
  // priorizador" (pesos.html, guardados no navegador); aqui ficam só Clientes (opcional) e a soma do T1 da F5
  const PESO_CLI = V.PESOS.cli;
  const pesosT = () => Object.assign(V.pesosNavegador(), { cli: S && S.T ? S.T.cli : PESO_CLI });
  // pesos editados: diferentes dos da planilha (ou Clientes, ou a soma do T1 da F5)
  const editada = () => V.editados() || S.T.cli !== PESO_CLI || S.P.t1Bonus !== V.parametrosPadrao(D).t1Bonus;
  // filtros: conjunto vazio = todos (seleção múltipla, como o segmentador do Power BI); faixa idem, pelos quadros P1–P4
  const S = {
    T: Object.assign(V.pesosNavegador(), { cli: PESO_CLI }), P: V.parametrosPadrao(D),
    flags: { ga: new Set(), plano: new Set() },
    f: { reg: new Set(), polo: new Set(), cls: new Set(), zona: new Set(), sol: new Set(['com']), mun: new Set(), faixa: new Set(), busca: '', ocultos: false },
    out: null, sel: null,
    pk: { polo: 'NORTE', raio: 10, cap: 20, limAprov: 30, scoreMin: 0.6, fator: 1.4, max: 12 },
  };
  const REGIONAIS = ['NORTE', 'CENTRO', 'SUL', 'Sem regional'];   // a[3] do alimentador; o polo é a equipe (a[4])
  const POLO_NOME = { 'ETO-RD-AR': 'Araguaína', 'ETO-RD-AG': 'Augustinópolis', 'ETO-RD-GR': 'Guaraí', 'ETO-RD-PA': 'Palmas', 'ETO-RD-PS': 'Paraíso', 'ETO-RD-PO': 'Porto Nacional', 'ETO-RD-GU': 'Gurupi', 'ETO-RD-DP': 'Dianópolis' };
  const poloTxt = (p) => (POLO_NOME[p] ? POLO_NOME[p] + ' (' + p + ')' : p);
  const temUrb = !!ctx.urb;
  const gaveta = matchMedia('(max-width:860px)');   // celular: a ficha do trecho abre por cima da página

  // ---------- ativos de proteção do mapa (06/12, pedido do dono: "os mesmos critérios do mapa") ----------
  // A lista passa a ser por ATIVO DE PROTEÇÃO (ou por trecho principal), sobre os trechos NOVOS (dados/trechos/<AL>.js, a
  // classificação do mapa), com a mesma nota (VERA + pesos do navegador, grupos T1 e Demais). Sem filtro de polo/regional/município
  // a lista é a visão geral dos alimentadores, a partir de dados/trechos/resumo.json (gis/resumo_priorizador.js); com filtro, os
  // arquivos dos alimentadores do escopo são lidos sob demanda (3 por vez, "carregando x/y"). Pesos, P1 a P4 e a ficha
  // "de onde vem a nota" são os mesmos. Urbano/rural: sem base para os trechos novos (filtro desligado).
  const AT = window.ARGOS_ATIVOS, POL = window.POLOS, PZ = window.ARGOS_PRAZO;
  const N = { cache: new Map(), escopo: null, feitos: 0, total: 0, rs: null, sol: null, modo: 'ativo', res: [], rodando: false };
  const SOLU = {};   // solicitações do app 2025-26 por número (para a ficha) e por ativo
  const chaveAt = (t) => { let k = String(t || '').toUpperCase().replace(/[^0-9A-Z]/g, ''); if (/^\d+$/.test(k)) k = k.replace(/^0+/, '') || '0'; return k; };
  fetch('../dados/trechos/resumo.json').then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => { N.rs = j; if (S.out) renderRanking(true); });
  fetch('../dados/solicitacoes-app.json').then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => {
    const s = ((j && j.s) || []).filter((x) => /^202[56]/.test(String(x.d || '')));
    SOLU.porAt = new Map(); SOLU.por = new Map(s.map((x) => [x.i, x])); SOLU.n = s.length; SOLU.gerado = j && j.gerado;
    for (const x of s) { const k = chaveAt(x.ai); if (k && k !== '0') { if (!SOLU.porAt.has(k)) SOLU.porAt.set(k, []); SOLU.porAt.get(k).push(x.i); } }
    N.sol = true; if (S.out) renderRanking(true);
  });
  const poloDeAl = {};
  for (const p of POL.polos) for (const a of p.als) if (!poloDeAl[a.al]) poloDeAl[a.al] = p;
  // os alimentadores do filtro de regional, polo e município (null = nenhum filtro: visão geral)
  function escopoCods() {
    const f = S.f;
    if (!f.reg.size && !f.polo.size && !f.mun.size) return null;
    const set = new Set();
    for (const p of POL.polos) {
      if ((f.reg.size && !f.reg.has(p.regional)) || (f.polo.size && !f.polo.has(p.nome))) continue;
      for (const a of p.als) if (!f.mun.size || (a.muns || []).some((c) => f.mun.has(POL.muns[c] || c))) set.add(a.al);
    }
    return [...set];
  }
  const leAl = (cod) => fetch('../dados/trechos/' + encodeURIComponent(cod) + '.js').then((r) => (r.ok ? r.text() : null)).then((t) => { if (!t) return null; const w = {}; new Function('window', t)(w); return w.ALREDE || null; }).catch(() => null);
  let repT = 0;
  function carregaEscopo() {
    const falta = (N.escopo || []).filter((c) => !N.cache.has(c));
    N.total = (N.escopo || []).length; N.feitos = N.total - falta.length;
    if (!falta.length || N.rodando) return;
    N.rodando = true;
    let i = 0;
    const un = async () => {
      while (i < falta.length) {
        const cod = falta[i++];
        if (N.cache.has(cod)) continue;
        const X = await leAl(cod), p = poloDeAl[cod];
        let zs = [];
        try { zs = X ? AT.zonas(AT.linhas(cod, X, PZ, PZ.hoje()), cod, V) : []; } catch (e) { zs = []; }
        N.cache.set(cod, { zs, polo: p ? p.nome : '—', reg: p ? p.regional : '—', ok: !!X });
        N.feitos = (N.escopo || []).filter((c) => N.cache.has(c)).length;
        if (!repT) repT = setTimeout(() => { repT = 0; renderRanking(true); }, 350);
      }
    };
    Promise.all([un(), un(), un()]).then(() => { N.rodando = false; N.feitos = (N.escopo || []).filter((c) => N.cache.has(c)).length; carregaEscopo(); renderRanking(true); });
  }
  const visApp = () => S.f.sol.size === 1 && S.f.sol.has('com');
  const faixaDe = (score, topo) => { const L = S.P.lim; return topo || score >= L.p1 ? 1 : score >= L.p2 ? 2 : score >= L.p3 ? 3 : 4; };
  const solDe = (z) => { const s = new Set(z.sol || []); const a = SOLU.porAt && SOLU.porAt.get(chaveAt(z.ativo)); if (a) a.forEach((n) => s.add(n)); return s; };
  function montaLinha(z, i, polo, reg) {
    const score = z.nota, faixa = faixaDe(score, z.topo);
    const id = z.grupo ? z.al + ' · ' + z.t + ' (' + z.nAt + (z.nAt === 1 ? ' ativo)' : ' ativos)') : z.tipo + ' ' + z.ativo + ' · ' + z.al;
    return { t: { i, id, reg, polo, mun: '', cls: z.cls, km: z.m / 1000, urb: 0, al: z.al, n: z.t, sol: z.solS.size ? [...z.solS] : null }, score, faixa, status: 'Elegível', topo: z.topo,
      segs: { imp: z.pImg + z.pMa + z.pSeg, his: z.pNae + z.pDec + z.pFec, man: 0 }, bonus: 0, f: {}, z, pos: null, mov: 0 };
  }
  // as linhas do escopo com os pesos de agora; sem escopo, a visão geral dos alimentadores pelo resumo
  function linhasN() {
    const W = S.T, app = visApp(), rows = [];
    if (!N.escopo) {
      if (!N.rs) return rows;
      const pz = (w, c) => (w.nae || 0) * c[0] + (w.dec || 0) * c[1] + (w.fec || 0) * c[2] + (w.img || 0) * c[3] + (w.ma || 0) * c[4] + (w.seg || 0) * c[5];
      for (const [cod, a] of Object.entries(N.rs.als)) {
        const g = app ? a.a : a.g, n = g[0][6] + g[1][6];
        if (!n) continue;
        const p = poloDeAl[cod], nota = pz(W.t1, g[0]) + pz(W.dem, g[1]);
        rows.push({ t: { i: rows.length, id: cod + ' · ' + a.se, reg: p ? p.regional : '—', polo: p ? p.nome : '—', mun: '', cls: '', km: 0, urb: 0, al: cod, n: '', sol: app && a.s ? new Array(a.s).fill(0) : null }, score: nota, faixa: 0, status: 'Elegível', topo: false, segs: { imp: 0, his: 0, man: 0 }, bonus: 0, f: {}, resumo: { n, kv: app ? a.kva : a.kv, s: a.s }, pos: null, mov: 0 });
      }
      rows.sort((a, b) => b.score - a.score); rows.forEach((r, i) => { r.t.i = i; });
      return rows;
    }
    let zs = [];
    for (const cod of N.escopo) {
      const c = N.cache.get(cod); if (!c) continue;
      let l = c.zs.map((z) => Object.assign(z, { solS: solDe(z) }));
      if (N.modo === 'trecho') l = AT.porTrecho(l, V);
      for (const z of l) { AT.aplica(z, W); zs.push([z, c.polo, c.reg]); }
    }
    zs.sort((a, b) => (b[0].topo - a[0].topo) || b[0].nota - a[0].nota || b[0].nae - a[0].nae || b[0].dec - a[0].dec);
    return zs.map(([z, p, r], i) => montaLinha(z, i, p, r));
  }
  const rotaF5 = 'T1 com mais de 3 anos desde a última execução de faixa (ou sem registro)';

  // ---------- controles ----------
  function tituloRef() { $('#pz-tit').title = 'Limpeza de faixa · referência ' + S.P.ref.split('-').reverse().join('/'); }
  $('#ref').value = S.P.ref;
  // filtro de seleção múltipla: botão com o resumo ("Todas", "Norte", "T1 e T2", "Norte e mais 2") e lista de caixas
  const MS = {};
  const nomeReg = (p) => (p === 'Sem regional' ? p : p[0] + p.slice(1).toLowerCase());
  function rotuloMs(k) {
    const m = MS[k], sel = m.ops.filter(([v]) => S.f[k].has(v)).map(([, n]) => n);
    m.val.textContent = !sel.length || sel.length === m.ops.length ? m.todos : sel.length === 1 ? sel[0] : sel.length === 2 ? sel[0] + ' e ' + sel[1] : sel[0] + ' e mais ' + (sel.length - 1);
    m.el.classList.toggle('on', sel.length > 0 && sel.length < m.ops.length);
    m.btn.title = sel.length ? sel.join(', ') : m.todos;
  }
  function opcoesMs(k, ops) {
    const m = MS[k];
    m.ops = ops;
    for (const v of [...S.f[k]]) if (!ops.some(([o]) => o === v)) S.f[k].delete(v);   // some da lista: sai do filtro
    m.lista.innerHTML = ops.map(([v, n]) => '<label><input type="checkbox" value="' + esc(v) + '"' + (S.f[k].has(v) ? ' checked' : '') + '> ' + esc(n) + '</label>').join('');
    rotuloMs(k);
  }
  function fechaMs(foco) {
    for (const m of Object.values(MS)) if (!m.pop.hidden) { m.pop.hidden = true; m.btn.setAttribute('aria-expanded', 'false'); if (foco) m.btn.focus(); }
  }
  function abreMs(k) {
    const m = MS[k], abrir = m.pop.hidden;
    fechaMs();
    if (!abrir) return;
    m.pop.hidden = false; m.btn.setAttribute('aria-expanded', 'true');
    m.pop.style.left = '0px';
    const r = m.pop.getBoundingClientRect(), sobra = r.right - (document.documentElement.clientWidth - 8);
    if (sobra > 0) m.pop.style.left = -Math.min(sobra, r.left - 8) + 'px';   // não passa da borda direita da tela
    const b = m.pop.querySelector('.ms-busca');
    (b || m.pop.querySelector('input')).focus();
  }
  function multi(k, todos, ops, aoMudar, busca) {
    const el = document.querySelector('.ms[data-f="' + k + '"]');
    const m = MS[k] = { el, todos, ops: [], btn: el.querySelector('.ms-btn'), val: el.querySelector('.ms-val'), pop: el.querySelector('.ms-pop') };
    m.pop.innerHTML = (busca ? '<input class="ms-busca" type="search" placeholder="Buscar" aria-label="Buscar ' + esc(el.querySelector('.rot').textContent.toLowerCase()) + '" autocomplete="off">' : '') +
      '<div class="ms-lista"></div><div class="ms-pe"><button type="button" class="ms-limpar">Limpar</button></div>';
    m.lista = m.pop.querySelector('.ms-lista');
    m.btn.addEventListener('click', () => abreMs(k));
    m.lista.addEventListener('change', (e) => {
      const i = e.target; i.checked ? S.f[k].add(i.value) : S.f[k].delete(i.value);
      rotuloMs(k); aoMudar();
    });
    m.pop.querySelector('.ms-limpar').addEventListener('click', () => {
      S.f[k].clear(); m.lista.querySelectorAll('input').forEach((i) => { i.checked = false; }); rotuloMs(k); aoMudar();
    });
    if (busca) m.pop.querySelector('.ms-busca').addEventListener('input', (e) => {
      const q = e.target.value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      m.lista.querySelectorAll('label').forEach((l) => { l.hidden = !!q && !l.textContent.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q); });
    });
    opcoesMs(k, ops);
  }
  document.addEventListener('click', (e) => { if (!e.target.closest('.ms')) fechaMs(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && Object.values(MS).some((m) => !m.pop.hidden)) { e.stopPropagation(); fechaMs(true); } }, true);
  // regional, polo e município: os de ranking-polos-dados.js (os do mapa); o polo lista só os das regionais escolhidas
  const ptc = (a, b) => a.localeCompare(b, 'pt-BR');
  const opsPolo = () => POL.polos.filter((p) => !S.f.reg.size || S.f.reg.has(p.regional)).map((p) => p.nome).sort(ptc).map((p) => [p, p]);
  const filtroMudou = () => renderRanking();
  multi('reg', 'Todas', [...new Set(POL.polos.map((p) => p.regional))].sort(ptc).map((r) => [r, r]), () => { opcoesMs('polo', opsPolo()); renderRanking(); });
  multi('polo', 'Todos', opsPolo(), filtroMudou);
  multi('cls', 'Todas', [['T1', 'T1'], ['T2', 'T2'], ['T3', 'T3']], filtroMudou);
  multi('zona', 'Todos', [['urbano', 'Urbano'], ['rural', 'Rural']], filtroMudou);
  multi('sol', 'Geral', [['com', 'App 2025–26 (com solicitação)'], ['sem', 'Sem solicitação']], filtroMudou);
  multi('mun', 'Todos', Object.values(POL.muns).sort(ptc).map((m) => [m, m]), filtroMudou, true);
  const pkPolo = $('#pk-polo');
  pkPolo.add(new Option('Todos', 'todos'));
  REGIONAIS.forEach((p) => pkPolo.add(new Option(p, p)));
  $('#plano-polos').innerHTML = REGIONAIS.map((p) => '<label><input type="checkbox" value="' + esc(p) + '"> ' + esc(p) + '</label>').join('');

  const corGrupo = (c) => V.BLOCOS.find((b) => b.k === c.b).cor;
  const per = () => V.periodo(ctx, S.P).txt;   // período real das ocorrências (Crítica) dentro da janela de 12 meses
  const anos = () => fmtP(S.P.t1Anos) + (S.P.t1Anos === 1 ? ' ano' : ' anos');
  const semDF = ctx.dfc ? '' : ' Base de DEC e FEC por ocorrência não carregada: vale 0.';
  // como cada critério é medido: uma linha abaixo do nome, no painel de pesos
  const REGRA = {
    nae: () => 'Ocorrências por vegetação de ' + per() + ' no trecho, depois da última limpeza efetiva. Valor cru, sem dividir pela extensão.',
    dec: () => 'Horas que essas ocorrências pesam no DEC do conjunto ANEEL, pela Crítica (momentânea, dia crítico e expurgada valem 0).' + semDF,
    fec: () => 'Interrupções que elas pesam no FEC do conjunto ANEEL, pela Crítica (mesmas exclusões).' + semDF,
    img: () => 'Nota do alimentador de 1 a 4 (aba Lente de imagem da planilha); sem lente vale 0.' + (ctx.img ? '' : ' Lente de imagem não carregada.'),
    ma: () => 'Só no grupo T1. Por ativo de proteção (mapa); aqui, sem dado por trecho: vale 0.',
    seg: () => 'Só no grupo dos demais trechos. Por ativo de proteção (mapa); aqui, sem dado por trecho: vale 0.',
    cli: () => 'UCs ligadas nos trafos do trecho e a jusante (planilha UC por trafo), por mil. Entra só com Clientes marcado no topo.',
    f5: () => 'Soma na nota (padrão 0: a planilha de 03/12 põe o T1 acima dos demais pela ordem). T1 com a última limpeza efetiva há mais de ' + anos() + ', ou sem nenhuma, e com ' + fmtP(S.P.t1KmMin ?? 0.5) + ' km ou mais. Vai também a P1 e ao topo (regra F5).',
  };
  function formula() {
    const g = (G) => ['nae', 'dec', 'fec', 'img', 'ma', 'seg'].filter((k) => k in G).map((k) => fmtP(G[k]) + ' × ' + V.CRIT.find((c) => c.k === k).curto).join(' + ');
    $('#formula').innerHTML = '<b>Nota T1</b> = ' + g(S.T.t1) + '<br><b>Nota demais</b> = ' + g(S.T.dem) +
      (S.P.usa.cli ? ' + ' + fmtP(S.T.cli) + ' × mil UCs' : '') + (S.P.t1Bonus ? ' <span>+ ' + fmtP(S.P.t1Bonus) + ' no T1 da F5</span>' : ' <span>· T1 da F5 no topo</span>') +
      ' · <a href="pesos.html">Pesos do priorizador</a>';
  }
  function desenharPesos() {
    const linha = (cor, nome, k, campo) => '<div class="pt-crit"><div class="pt-nome"><span class="amostra" style="background:' + cor + '"></span><b>' + esc(nome) + '</b><span class="pt-max">' +
      (k === 'cli' ? (S.P.usa.cli ? 'marcado' : 'desmarcado') : '') + '</span><p class="pt-regra" id="regra-' + k + '"></p></div><div class="pt-faixas">' + campo + '</div></div>';
    // os critérios dos grupos só mostram o peso (T1 · demais); editar é na tela Pesos do priorizador
    const so = (k) => [S.T.t1[k], S.T.dem[k]].map((x) => (x === undefined ? '–' : fmtP(x))).join(' · ');
    $('#pesos').innerHTML = V.CRIT.map((c) => linha(corGrupo(c), c.nome, c.k, c.k === 'cli' ? '<label class="fx"><span>peso por mil UCs</span><input type="number" data-k="cli" min="0" max="10" step="0.05" value="' + S.T.cli + '" aria-label="Peso de Clientes"></label>'
      : '<span class="fx"><span>T1 · demais</span><b>' + so(c.k) + '</b></span>')).join('') +
      linha('var(--c-man)', 'T1 sem limpeza (F5)', 'f5', '<label class="fx"><span>soma na nota</span><input type="number" id="p-t1b" min="0" max="20" step="0.5" value="' + S.P.t1Bonus + '" aria-label="Quanto o T1 da regra F5 soma na nota"></label>');
    atualizarRegras(); formula();
  }
  function atualizarRegras() {
    for (const k of Object.keys(REGRA)) { const el = $('#regra-' + k); if (el) el.textContent = REGRA[k](); }
  }
  function preencherParams() {
    $('#p-avenc').value = S.P.aVencer;
    $('#p-cob').value = S.P.cobBloqueio; $('#p-car').value = [1, 2, 3].map((c) => fmtP(S.P.carencia[c])).join(' / ');
    $('#p-bonus').value = S.P.bonus;
    for (const k of ['p1', 'p2', 'p3']) if (document.activeElement !== $('#c-' + k)) $('#c-' + k).value = S.P.lim[k];
    $('#p-t1').value = S.P.t1Anos;
    $('#u-cli').checked = S.P.usa.cli; $('#u-ga').checked = S.P.usa.ga;
    for (const [k, v] of Object.entries(S.pk)) { const el = $('#pk-' + ({ limAprov: 'aprov', scoreMin: 'min' }[k] || k)); if (el) el.value = v; }
  }
  // três números de um campo de texto ("6 / 9 / 12", "7,5/5/3"); null se não forem três números
  const tres = (s) => {
    const txt = String(s).trim();
    if (txt.includes('-')) return null;
    const le = (t) => { const p = t.split(/[^\d.]+/).filter(Boolean).map(Number); return p.length === 3 && p.every((x) => !isNaN(x) && x >= 0) ? p : null; };
    return le(txt.replace(/(\d),(\d)/g, '$1.$2')) || le(txt);
  };

  let tmr = null;
  let pend = false;
  function agendar() { clearTimeout(tmr); pend = true; tmr = setTimeout(recalcular, 140); }
  let recalcular = function () {
    clearTimeout(tmr); pend = false;
    const antes = new Map();
    if (S.out) for (const r of S.out.ranked) if (r.pos) antes.set(r.t.i, r.pos);
    S.out = V.avaliar(ctx, S.T, S.P, S.flags);
    atualizarRegras(); formula(); textoRecorte(); linhaRef();
    for (const r of S.out.ranked) r.mov = r.pos && antes.has(r.t.i) ? antes.get(r.t.i) - r.pos : r.pos && antes.size ? 'novo' : 0;
    renderRanking(true);
    if (S.sel !== null) abrirFicha(S.sel, true);
    if ($('#sec-pacotes').open) renderPacotes();
    retroPendente = true;
    if ($('#sec-dados').open) renderRetro();
  };

  $('#restaurar').addEventListener('click', () => {
    S.T = Object.assign(V.pesosNavegador(), { cli: PESO_CLI }); S.P.t1Bonus = V.parametrosPadrao(D).t1Bonus;
    desenharPesos(); agendar();
  });
  // pesos mudados na tela Pesos do priorizador (outra aba: 'storage'; esta: 'argos-pesos')
  const novosPesos = () => { S.T = pesosT(); desenharPesos(); agendar(); };
  document.addEventListener('argos-pesos', novosPesos);
  window.addEventListener('storage', (e) => { if (e.key === V.CHAVE_PESOS) novosPesos(); });
  $('#pesos').addEventListener('input', (e) => {
    const el = e.target, v = Number(String(el.value).replace(',', '.'));
    if (el.value === '' || !isFinite(v)) return;
    if (el.dataset.k) S.T[el.dataset.k] = Math.min(10, Math.max(0, v));
    else if (el.id === 'p-t1b') S.P.t1Bonus = Math.min(20, Math.max(0, v));
    else return;
    formula(); agendar();
  });
  // ao sair do campo, mostra o valor que valeu (vazio volta ao anterior)
  $('#pesos').addEventListener('change', (e) => {
    const el = e.target;
    if (el.dataset.k) el.value = S.T[el.dataset.k]; else if (el.id === 'p-t1b') el.value = S.P.t1Bonus;
  });
  // critérios opcionais (desligados no padrão): Clientes soma na nota; Grupo A liga a regra F2 no trecho marcado na ficha
  for (const k of ['cli', 'ga']) $('#u-' + k).addEventListener('change', (e) => { S.P.usa[k] = e.target.checked; if (k === 'cli') desenharPesos(); agendar(); });
  $('#ref').addEventListener('change', (e) => { if (e.target.value) { S.P.ref = e.target.value; tituloRef(); agendar(); } else e.target.value = S.P.ref; });
  { const z = MS.zona.btn; z.disabled = true; z.title = 'Sem a base de área urbanizada para os trechos novos do mapa: filtro indisponível'; $('#aviso-zona').hidden = false; }
  let tmrBusca = null;
  $('#f-busca').addEventListener('input', (e) => { S.f.busca = e.target.value.trim().toUpperCase(); clearTimeout(tmrBusca); tmrBusca = setTimeout(renderRanking, 160); });
  $('#f-ocultos').addEventListener('change', (e) => { S.f.ocultos = e.target.checked; renderRanking(); });
  $('#plano-polos').addEventListener('change', () => { S.P.planoPolos = [...document.querySelectorAll('#plano-polos input:checked')].map((i) => i.value); agendar(); });
  const numParam = (id, fn) => $(id).addEventListener('change', (e) => {
    const v = Number(String(e.target.value).replace(',', '.'));
    if (e.target.value !== '' && !isNaN(v)) { fn(v); agendar(); }
    preencherParams();
  });
  numParam('#p-t1', (v) => { S.P.t1Anos = Math.min(20, Math.max(0.5, v)); atualizarRegras(); formula(); });
  numParam('#p-avenc', (v) => { S.P.aVencer = Math.min(12, Math.max(1, Math.round(v))); });
  numParam('#p-cob', (v) => { S.P.cobBloqueio = Math.min(1, Math.max(0.1, v)); });
  numParam('#p-bonus', (v) => { S.P.bonus = Math.max(0, v); });
  // texto ilegível volta ao valor anterior (o campo é reescrito); cortes em qualquer ordem viram P1 ≥ P2 ≥ P3
  $('#p-car').addEventListener('change', (e) => { const p = tres(e.target.value); if (p) { S.P.carencia = { 1: p[0], 2: p[1], 3: p[2] }; agendar(); } preencherParams(); });
  // cortes das faixas (nota mínima de P1, P2 e P3; P4 é o resto): valem na hora; ao sair do campo viram P1 ≥ P2 ≥ P3
  for (const k of ['p1', 'p2', 'p3']) {
    $('#c-' + k).addEventListener('input', (e) => {
      const v = Number(String(e.target.value).replace(',', '.'));
      if (e.target.value === '' || !isFinite(v)) return;
      S.P.lim[k] = Math.min(50, Math.max(0, v)); agendar();
    });
    $('#c-' + k).addEventListener('change', () => {
      const p = [S.P.lim.p1, S.P.lim.p2, S.P.lim.p3].sort((a, b) => b - a);
      S.P.lim = { p1: p[0], p2: p[1], p3: p[2] };
      for (const k2 of ['p1', 'p2', 'p3']) $('#c-' + k2).value = S.P.lim[k2];   // também com o campo em foco (Enter)
      agendar();
    });
  }
  for (const [k, id] of [['polo', 'polo'], ['raio', 'raio'], ['cap', 'cap'], ['limAprov', 'aprov'], ['scoreMin', 'min'], ['fator', 'fator'], ['max', 'max']]) {
    $('#pk-' + id).addEventListener('change', (e) => {
      const el = e.target, v = Number(String(el.value).replace(',', '.'));
      if (k === 'polo') S.pk[k] = el.value;
      else if (el.value !== '' && !isNaN(v)) { const x = Math.min(Number(el.max), Math.max(Number(el.min), v)); S.pk[k] = k === 'max' ? Math.round(x) : x; }
      preencherParams(); renderPacotes();
    });
  }

  // linha fixa acima da lista: referência, perfil, cobertura das ocorrências e a data de cada base; abaixo, os avisos da
  // Crítica (lacuna entre o fim dos dados e a referência, set/2026 com registros expurgados como situação de emergência)
  function linhaRef() {
    const pe = V.periodo(ctx, S.P), refBr = V.dataDe(ctx, V.diaDe(ctx, S.P.ref));
    $('#pz-ref').innerHTML = ['Referência <b>' + refBr + '</b>', 'Pesos <b>' + (editada() ? 'editados' : 'da planilha') + (S.P.usa.cli ? ' + Clientes' : '') + (S.P.usa.ga ? ' + Grupo A' : '') + '</b>',
      'NAE e DEC/FEC <b>' + esc(pe.cob) + '</b>', 'OS de <b>' + (osData || '—') + '</b>', 'Trechos <b>novos do mapa</b>'].map((x) => '<span>' + x + '</span>').join('');
    const lac = pe.lacuna, el = $('#pz-lacuna');
    const avisos = (lac.length ? ['As ocorrências param em ' + pe.fimTxt + ': os critérios de histórico recente (NAE, DEC, FEC, F1 de 90 dias e F4) não enxergam ' + (lac[0] === lac[1] ? lac[0] : 'de ' + lac[0] + ' a ' + lac[1]) + '. Sem evento recente pode ser falta de dado.'] : []).concat(pe.avisos);
    el.hidden = !avisos.length;
    el.textContent = avisos.join(' ');
  }

  // ---------- ranking ----------
  const FAIXA = (n) => '<span class="faixa f' + n + '"><span class="ponto"></span>P' + n + '</span>';
  // barra da nota: cheia no dobro do corte de P1 (6 no padrão); cada bloco com a sua parte (o +3 da F5 é o bloco da limpeza)
  function barra(r) {
    const cheia = Math.max(2 * S.P.lim.p1, 1e-9);
    let h = '', usado = 0;
    const seg = (x, attr) => {
      const w = Math.max(0, Math.min(100 - usado, (x / cheia) * 100));
      usado += w;
      return w >= 0.5 ? '<span ' + attr.replace('W', w.toFixed(2)) + '></span>' : '';
    };
    for (const b of V.BLOCOS) h += seg(r.segs[b.k], 'style="width:W%;background:' + b.cor + '"');
    if (r.bonus > 0) h += seg(r.bonus, 'class="plano" style="width:W%"');
    return '<div class="score"><div class="barra" role="img" aria-label="Nota ' + fmtV(r.score) + '">' + h + '</div><b>' + fmtV(r.score) + '</b></div>';
  }
  function filtrar(semFaixa) {
    const f = S.f, so = f.sol.size === 1 ? [...f.sol][0] : '';
    return N.res.filter((r) => {
      if (r.resumo) return !f.busca || r.t.id.toUpperCase().includes(f.busca);
      if (f.cls.size && !f.cls.has(r.t.cls)) return false;
      if (so === 'com' && !r.t.sol) return false;
      if (so === 'sem' && r.t.sol) return false;
      if (f.busca && !r.t.id.toUpperCase().includes(f.busca)) return false;
      if (!semFaixa && f.faixa.size && !f.faixa.has(r.faixa)) return false;
      return true;
    });
  }
  // a lista desenha PASSO linhas por vez e diz quantas mostra: desenhar os milhares de trechos de uma vez trava a página
  const PASSO = 100;
  let mostrar = PASSO, listaAtual = [];
  // marca discreta abaixo do trecho: T1 no topo pela regra F5 ("efetiva" = OS executada cobrindo ≥ 50% do trecho; com OS só
  // parcial, a marca diz). Bandeira ao lado do trecho: pedido de limpeza do app de faixa (planilha do Ranking de faixa)
  const marcaF5 = (r) => (r.z ? rotaF5 : r.f.ult === null ? 'T1 sem limpeza efetiva registrada' + (r.f.parcial ? ' (só OS parcial)' : '') : 'T1 com limpeza efetiva há mais de ' + fmtP(S.P.t1Anos) + (S.P.t1Anos === 1 ? ' ano' : ' anos'));
  const BANDEIRA = '<svg class="pz-band" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 1.5v13" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M4.3 2.2h8.4l-2.1 3 2.1 3H4.3z" fill="currentColor"/></svg>';
  function linha(r) {
    const t = r.t;
    const mv = r.mov === 'novo' ? '<span class="mov sobe">novo</span>' : r.mov > 0 ? '<span class="mov sobe">▲ ' + r.mov + '</span>' : r.mov < 0 ? '<span class="mov desce">▼ ' + -r.mov + '</span>' : '';
    const marcas = r.topo ? [marcaF5(r)] : [];
    const sol = t.sol ? '<span class="pz-sol" title="' + qtd(t.sol.length, 'solicitação', 'solicitações') + ' do app de faixa" role="img" aria-label="' + qtd(t.sol.length, 'solicitação', 'solicitações') + ' do app de faixa">' + BANDEIRA + (t.sol.length > 1 ? '<small>' + t.sol.length + '</small>' : '') + '</span>' : '';
    return '<tr data-i="' + t.i + '" tabindex="0"' + (S.sel === t.i ? ' class="sel"' : '') + '>' +
      '<td class="r num muted">' + (r.pos ?? '—') + mv + '</td>' +
      '<td><span class="trecho-id">' + esc(t.id) + '</span>' + sol + (marcas.length ? '<span class="sub pz-marca">' + esc(marcas.join(' · ')) + '</span>' : '') + '</td>' +
      '<td>' + (r.resumo ? '<span class="sub">' + fmtN(r.resumo.n) + ' ativos</span>' : FAIXA(r.faixa)) + '</td><td>' + barra(r) + '</td></tr>';
  }
  function rodapeLista() {
    const m = listaAtual.length, n = Math.min(mostrar, m), btn = $('#mais');
    const un = N.escopo ? (N.modo === 'trecho' ? ['trecho', 'trechos'] : ['ativo', 'ativos']) : ['alimentador', 'alimentadores'];
    $('#exibindo').textContent = m ? 'Exibindo ' + fmtN(n) + ' de ' + qtd(m, un[0], un[1]) : '';
    btn.hidden = n >= m;
    btn.textContent = 'Carregar mais ' + fmtN(Math.min(PASSO, m - n));
  }
  $('#mais').addEventListener('click', () => {
    const de = mostrar; mostrar += PASSO;
    $('#corpo').insertAdjacentHTML('beforeend', listaAtual.slice(de, mostrar).map(linha).join(''));
    rodapeLista();
  });
  // manter: recálculo ou validação mantém quantas linhas já estavam abertas; filtro novo volta ao começo
  function renderRanking(manter) {
    if (!S.out) return;   // filtro usado antes da primeira conta: a lista sai com ele quando a conta terminar
    if (manter !== true) mostrar = PASSO;
    N.escopo = escopoCods(); carregaEscopo(); N.res = linhasN();
    const base = filtrar(true), lista = filtrar(false);
    lista.forEach((r, k) => { r.pos = k + 1; });
    const carga = $('#pz-carga'), ger = !N.escopo;
    carga.hidden = false;
    carga.textContent = ger ? (N.rs ? 'Visão geral dos alimentadores (resumo de ' + String(N.rs.gerado).split('-').reverse().join('/') + '): escolha regional, polo ou município para listar os ativos de proteção.' : 'Carregando o resumo…')
      : N.feitos < N.total ? 'carregando ' + fmtN(N.feitos) + '/' + fmtN(N.total) + ' alimentadores…' : fmtN(N.total) + ' alimentadores carregados' + (S.f.mun.size ? ' (os que atendem o município)' : '') + (visApp() ? ' · App 2025–26: só ativos com solicitação' : '');
    const cont = { 1: [0, 0], 2: [0, 0], 3: [0, 0], 4: [0, 0] };
    for (const r of base) if (r.status === 'Elegível' && r.faixa) { cont[r.faixa][0]++; cont[r.faixa][1] += r.t.km; }
    const nomes = { 1: 'P1', 2: 'P2', 3: 'P3', 4: 'P4' };
    $('#resumo').innerHTML = ger ? '' : [1, 2, 3, 4].map((n) =>
      '<button type="button" class="tile' + (S.f.faixa.has(n) ? ' on' : '') + '" data-faixa="' + n + '" aria-pressed="' + S.f.faixa.has(n) + '"><span class="t f' + n + '"><span class="ponto"></span>' + nomes[n] + '</span><span class="v">' + fmtN(cont[n][0]) + '</span></button>').join('');
    listaAtual = lista;
    $('#corpo').innerHTML = lista.length ? lista.slice(0, mostrar).map(linha).join('') : '<tr><td colspan="4" class="vazio">' + (N.escopo && N.feitos < N.total ? 'Carregando…' : 'Nenhum resultado.') + '</td></tr>';
    rodapeLista();
    // computador: a ficha da direita nunca fica vazia; abre o primeiro trecho da lista
    if (S.sel === null && lista.length && !lista[0].resumo && !gaveta.matches) abrirFicha(lista[0].t.i, true);
  }
  document.querySelectorAll('#pz-modo button').forEach((b) => b.addEventListener('click', () => {
    N.modo = b.dataset.modo; S.sel = null;
    document.querySelectorAll('#pz-modo button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    renderRanking();
  }));
  $('#resumo').addEventListener('click', (e) => {
    const b = e.target.closest('[data-faixa]'); if (!b) return;
    const n = Number(b.dataset.faixa); S.f.faixa.has(n) ? S.f.faixa.delete(n) : S.f.faixa.add(n); renderRanking();   // várias faixas ao mesmo tempo
  });
  $('#corpo').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-i]'); if (tr) abrirFicha(Number(tr.dataset.i)); });
  $('#corpo').addEventListener('keydown', (e) => { if (e.key === 'Enter') { const tr = e.target.closest('tr[data-i]'); if (tr) { e.preventDefault(); abrirFicha(Number(tr.dataset.i)); } } });

  function csvN(lista) {
    const n4 = (x) => String(Math.round(x * 1e4) / 1e4).replace('.', ','), q = (x) => '"' + String(x).replace(/"/g, '""') + '"';
    const ls = ['posicao;ativo_ou_trecho;alimentador;classe;regional;polo;km;nota;faixa;nae;dec_h;fec;lente_imagem;lente_ma;lente_seg;km_vencidos_sem_registro;solicitacoes_app'];
    for (const r of lista) {
      if (r.resumo) ls.push([r.pos, q(r.t.id), q(r.t.al), '', q(r.t.reg), q(r.t.polo), '', n4(r.score), '', '', '', '', '', '', '', n4(r.resumo.kv), r.resumo.s].join(';'));
      else { const z = r.z; ls.push([r.pos, q(r.t.id), q(r.t.al), z.cls, q(r.t.reg), q(r.t.polo), n4(r.t.km), n4(r.score), 'P' + r.faixa, z.nae, n4(z.dec), n4(z.fec), z.img, z.ma, z.seg, n4(z.kmvs), r.t.sol ? r.t.sol.length : 0].join(';')); }
    }
    return ls.join('\n');
  }
  $('#copiar').addEventListener('click', (e) => {
    const todos = filtrar(false), lista = todos.slice(0, 500);
    const q = (s) => '"' + String(s).replace(/"/g, '""') + '"';
    const CLS = { T1: 'T1', T2: 'T2', T3: 'T3' };
    const linhas = ['posicao;trecho;classe;regional;polo;municipio;km;nota;faixa;nae;dec_h;fec;lente_imagem;ucs_jusante;' + V.CRIT.map((c) => 'parcela_' + ({ img: 'lente', cli: 'clientes' }[c.k] || c.k)).join(';') + ';soma_t1_f5;soma_plano;situacao;regras;solicitacoes;ultima_solicitacao;justificativa'];
    for (const r of lista) {
      if (r.z || r.resumo) break;
      const sl = r.t.sol, s0 = sl ? sl[0] : null;
      const n4 = (x) => String(Math.round(x * 1e4) / 1e4).replace('.', ',');
      linhas.push([r.pos ?? '', q(r.t.id), q(CLS[r.t.cls]), q(r.t.reg), q(r.t.polo), q(r.t.mun), fmtKm(r.t.km), n4(r.score), 'P' + r.faixa, r.f.n, n4(r.f.dec), n4(r.f.fec), r.t.lente || '', r.v.cli.uc ? r.v.cli.uc[1] : '',
        ...V.CRIT.map((c) => n4(r.pts[c.k])), n4(r.bonusT1), n4(r.bonus), q(r.status), q(r.regras.map((g) => g.id).join(' ')), sl ? sl.length : 0, q(s0 ? [s0.criado ? s0.criado.split('-').reverse().join('/') : '', s0.prio, s0.os].filter(Boolean).join(' · ') : ''), q(V.justificar(ctx, r, S.P, S.T))].join(';'));
    }
    const txt = todos[0] && (todos[0].z || todos[0].resumo) ? csvN(lista) : linhas.join('\n'), btn = e.currentTarget;
    const ok = () => { btn.textContent = 'Copiado: ' + fmtN(lista.length) + ' de ' + qtd(todos.length, 'linha', 'linhas'); setTimeout(() => { btn.textContent = 'Copiar ranking (CSV)'; }, 2500); };
    const falha = () => {
      const ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); ok(); } catch (err) { btn.textContent = 'Não foi possível copiar'; }
      ta.remove();
    };
    try { navigator.clipboard.writeText(txt).then(ok, falha); } catch (err) { falha(); }
  });

  // ---------- ficha do trecho ----------
  const gav = $('#gaveta'), fundo = $('#fundo');
  let focoAnterior = null;
  function fecharFicha() {
    if (!gav.classList.contains('aberta')) return;
    gav.classList.remove('aberta'); fundo.hidden = true;
    const alvo = focoAnterior && document.contains(focoAnterior) ? focoAnterior : document.querySelector('#corpo tr[data-i="' + S.sel + '"]');
    if (alvo) alvo.focus();
  }
  fundo.addEventListener('click', fecharFicha);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && gav.classList.contains('aberta')) fecharFicha(); });
  gaveta.addEventListener('change', () => { if (!gaveta.matches) { fecharFicha(); if (S.sel === null) renderRanking(); } });
  // ficha de um ativo (ou trecho) do mapa: de onde vem a nota (valor × peso do grupo) e as solicitações do app
  function abrirFichaN(i, manter) {
    const r = N.res[i];
    if (!r) return;
    if (r.resumo) {   // linha da visão geral: abre o polo do alimentador na lista
      const p = poloDeAl[r.t.al];
      if (p) { S.f.polo.add(p.nome); opcoesMs('polo', opsPolo()); rotuloMs('polo'); renderRanking(); }
      return;
    }
    const z = r.z, t = r.t, w = z.w;
    if (!manter) focoAnterior = document.activeElement;
    S.sel = i;
    document.querySelectorAll('#corpo tr').forEach((tr) => tr.classList.toggle('sel', Number(tr.dataset.i) === i));
    const lin = (nome, cor, dado, sub, valor, peso, p) => '<tr' + (p > 0 ? '' : ' class="zero"') + '><td><span class="amostra" style="background:' + cor + '"></span> ' + nome + '</td><td>' + dado + (sub ? '<span class="sub">' + esc(sub) + '</span>' : '') +
      '</td><td class="r num"><b>' + fmtV(p) + '</b><span class="sub">× ' + fmtP(peso) + '</span></td></tr>';
    const imp = V.BLOCOS.find((b) => b.k === 'imp').cor, his = V.BLOCOS.find((b) => b.k === 'his').cor;
    const lenteG = z.cls === 'T1' ? ['Lente de Meio Ambiente', z.ma, w.ma, z.pMa] : ['Lente de Segurança', z.seg, w.seg, z.pSeg];
    const extrato = lin('NAE', his, fmtN(z.nae), z.antes ? fmtN(z.antes) + ' até a última limpeza (não ' + (z.antes === 1 ? 'conta' : 'contam') + ')' : '', z.nae, w.nae, z.pNae) +
      lin('DEC', his, fmtH(z.dec) + ' h', z.nSem ? fmtN(z.nSem) + ' sem dado na Crítica' : '', z.dec, w.dec, z.pDec) +
      lin('FEC', his, fmtH(z.fec), z.nExp ? fmtN(z.nExp) + ' expurgada(s)' : '', z.fec, w.fec, z.pFec) +
      lin('Lente de imagem', imp, z.img ? 'nota ' + fmtN(z.img) : 'sem dado', '', z.img, w.img, z.pImg) +
      lin(lenteG[0], imp, lenteG[1] ? 'nota ' + fmtN(lenteG[1]) : 'sem dado', '', lenteG[1], lenteG[2], lenteG[3]) +
      '<tr class="total"><td colspan="2">Nota</td><td class="r num"><b>' + fmtV(r.score) + '</b></td></tr>';
    const Lm = S.P.lim;
    const porque = 'P' + r.faixa + ': ' + (r.topo ? rotaF5 + ' (no topo, P1)' : ['nota ' + fmtP(Lm.p1) + ' ou mais', 'nota de ' + fmtP(Lm.p2) + ' a ' + fmtP(Lm.p1), 'nota de ' + fmtP(Lm.p3) + ' a ' + fmtP(Lm.p2), 'nota abaixo de ' + fmtP(Lm.p3)][r.faixa - 1]);
    const dBr = (x) => (x ? x.split('-').reverse().join('/') : 'sem data');
    const ids = t.sol || [];
    const evSol = ids.length ? '<ul class="regras sol-lista">' + ids.map((n) => { const x = SOLU.por && SOLU.por.get(n); return x ? '<li><span class="chip' + (x.p === 'Emergencial' ? ' corr' : '') + '">' + esc(x.p || 'sem prioridade') + '</span><span><b>' + dBr(x.d) + '</b> · ' +
      esc([x.dep, x.c, typeof x.km === 'number' ? fmtD(x.km) + ' km' : '', x.os ? 'OS ' + x.os : 'sem OS'].filter(Boolean).join(' · ')) + (x.info ? '<span class="sub">' + esc(String(x.info).slice(0, 220)) + '</span>' : '') + '<span class="sub">nº ' + n + ' do app</span></span></li>' : '<li>nº ' + n + '</li>'; }).join('') + '</ul>' : '';
    const sub = z.grupo ? fmtN(z.nAt) + ' ativos do trecho: ' + z.ativos.slice(0, 12).join(', ') + (z.ativos.length > 12 ? '…' : '') : z.tipo + ' ' + z.ativo + (z.elo ? ' · elo ' + z.elo : '');
    gav.innerHTML =
      '<div class="g-cab"><div class="g-topo"><div><h2 id="g-titulo">' + esc(t.id) + '</h2></div><button class="fechar" type="button" id="fechar">Fechar</button></div>' +
      '<div class="chips"><a class="botao g-mapa" href="../alimentadores/' + encodeURIComponent(t.al) + '/?t=' + encodeURIComponent(z.t) + '">Ver no mapa</a><span class="chip">' + fmtKm(t.km) + ' km</span><span class="chip">' + esc(t.reg) + ' · ' + esc(t.polo) + '</span><span class="chip">' + esc(z.cls) + ' · pesos ' + esc(z.g) + '</span>' +
      (z.se ? '<span class="chip">' + esc(z.se) + '</span>' : '') + (z.kmvs ? '<span class="chip">' + fmt1(z.kmvs) + ' km vencidos ou sem registro</span>' : '') + '</div>' +
      '<p class="sub">' + esc(sub) + (z.loc ? ' · ' + esc(z.loc) : '') + '</p></div>' +
      '<div class="g-nota"><span class="rot">Nota</span><b>' + fmtV(r.score) + '</b>' + FAIXA(r.faixa) + '<span class="por">' + esc(porque) + '</span></div>' +
      '<section><h3>De onde vem a nota</h3><p class="g-jan">Janela do NAE, DEC e FEC: <b>' + esc(V.janelaTxt ? V.janelaTxt(z.jan) : '12 meses') + '</b></p>' +
      '<div class="tabela-wrap"><table class="tab-mini extrato"><thead><tr><th>Critério</th><th>No ' + (z.grupo ? 'trecho' : 'ativo') + '</th><th class="r">Na nota</th></tr></thead><tbody>' + extrato + '</tbody></table></div>' +
      '<p class="dica">Soma dos trechos da zona do ativo; as lentes são do ativo. NAE, DEC e FEC: os 12 meses da Crítica ou, se o trecho (ou a zona do ativo) teve limpeza efetiva nesse período, só as ocorrências posteriores a ela. Limpeza efetiva: OS de faixa executadas que, somadas, cobrem ≥ 50% dos vãos (cada vão pela última execução). Os mesmos números do Priorizador do mapa.</p></section>' +
      (ids.length ? '<details class="g-mais" open><summary>Solicitações do app 2025-26 (' + ids.length + ')</summary>' + evSol + '<p class="dica">Pedidos de limpeza do app de faixa: não mudam a nota.</p></details>' : '');
    if (gaveta.matches && !manter) { gav.classList.add('aberta'); fundo.hidden = false; $('#fechar').focus(); }
    $('#fechar').addEventListener('click', fecharFicha);
  }
  function abrirFicha(i, manter) { abrirFichaN(i, manter); }
  function abrirFichaVelha(i, manter) {
    const r = S.out.res[i], t = r.t, f = r.f;
    if (!manter) focoAnterior = document.activeElement;
    const abertos = manter ? [...gav.querySelectorAll('details.g-mais')].map((d) => d.open) : [];
    S.sel = i;
    document.querySelectorAll('#corpo tr').forEach((tr) => tr.classList.toggle('sel', Number(tr.dataset.i) === i));
    // extrato: de onde vem a nota (valor cru do trecho × peso de cada critério, a limpeza com o +3 do T1 da F5 e o Grupo A)
    const X = V.textos(ctx, r, S.P);
    const td = (st) => (st === 'est' ? ' class="st-est"' : st === 'falta' ? ' class="st-falta"' : '');
    const subTxt = (x) => (x ? '<span class="sub">' + esc(x) + '</span>' : '');
    const eGA = S.flags.ga.has(t.i);
    const extrato = V.CRIT.filter((c) => !c.opc || S.P.usa[c.k]).map((c) => {
      const x = r.v[c.k], [dado, obs] = X.d[c.k], p = r.pts[c.k];
      return '<tr' + (p > 0 ? '' : ' class="zero"') + '><td><span class="amostra" style="background:' + corGrupo(c) + '"></span> ' + esc(c.curto) + '</td>' +
        '<td' + td(x.st) + '>' + esc(dado) + subTxt(obs) + '</td><td class="r num"><b>' + fmtV(p) + '</b><span class="sub">× ' + fmtP(V.pesoDe(S.T, t, c.k)) + '</span></td></tr>';
    }).join('') +
      '<tr' + (r.bonusT1 ? '' : ' class="zero"') + '><td><span class="amostra" style="background:var(--c-man)"></span> Limpeza</td><td' + td(r.limpeza.semReg ? 'est' : 'real') + '>' + esc(X.d.limp[0]) + subTxt(X.d.limp[1]) +
      '</td><td class="r num"><b>' + (r.bonusT1 ? '+' + fmtP(r.bonusT1) : '0') + '</b><span class="sub">' + (r.bonusT1 ? 'T1 da F5' : 'só T1 da F5') + '</span></td></tr>' +
      (S.P.usa.ga ? '<tr' + (eGA ? '' : ' class="zero"') + '><td><span class="amostra" style="background:var(--c-imp)"></span> Grupo A</td><td' + td(eGA ? 'real' : 'falta') + '>' + (eGA ? 'tem (marcado neste teste)' : 'sem dado na base') +
        '</td><td class="r num"><b>' + (eGA ? 'P2' : '—') + '</b><span class="sub">mínimo</span></td></tr>' : '') +
      (r.bonus > 0 ? '<tr><td>Plano climático</td><td>bônus da regra A1</td><td class="r num"><b>+' + fmtP(r.bonus) + '</b></td></tr>' : '') +
      '<tr class="total"><td colspan="2">Nota</td><td class="r num"><b>' + fmtV(r.score) + '</b></td></tr>';
    const Lm = S.P.lim, pisos = r.regras.filter((g) => g.tipo === 'piso').map((g) => g.id).join(', ');
    const porque = (r.faixa < r.fScore ? 'P' + r.faixa + ' pela regra ' + pisos + '; a nota sozinha daria P' + r.fScore
      : 'P' + r.faixa + ': ' + ['nota ' + fmtP(Lm.p1) + ' ou mais', 'nota de ' + fmtP(Lm.p2) + ' a ' + fmtP(Lm.p1), 'nota de ' + fmtP(Lm.p3) + ' a ' + fmtP(Lm.p2), 'nota abaixo de ' + fmtP(Lm.p3)][r.faixa - 1]) +
      (r.topo ? '; no topo do ranking pela regra F5' : '');
    const ocs = f.usadas.slice().sort((a, b) => b.d - a.d);
    // associação: chave de início do trecho (disjuntor no T1, religador no T2, fusível no T3), vão mais próximo do ativo
    // ou abrangência do DJ. † = defeito em ponto desconhecido da zona de proteção
    const rgNome = (o) => o.rg === 1 ? 'vão mais próximo' : o.rg === 2 ? 'abrangência do disjuntor †' : ['', 'disjuntor do trecho †', 'religador do trecho †', 'fusível do trecho'][t.c];
    const curta = ocs.filter((o) => o.dur < 3).length;
    // DEC (h) e FEC de cada ocorrência: § = expurgada como situação de emergência (0, decisão de 16/11/2026); — = sem dado
    const dfTxt = (o, k) => (o.ex ? '0 §' : o[k] === null ? '—' : fmtH(o[k]));
    const evOc = ocs.length ? '<div class="lista-ev"><table class="tab-mini"><thead><tr><th>Data</th><th class="r">Consum.</th><th class="r">Min</th><th>Tipo</th><th>Associação</th><th>Conta</th><th class="r">DEC (h)</th><th class="r">FEC</th></tr></thead><tbody>' +
      ocs.map((o) => '<tr><td class="num">' + V.dataDe(ctx, o.d) + '</td><td class="r num">' + fmtN(o.cons) + '</td><td class="r num">' + fmtN(o.dur) + (o.dur < 3 ? ' ‡' : '') + '</td><td>' + (o.col ? 'coletiva' : 'individual') + '</td><td>' + rgNome(o) + '</td><td>' + (o.pre ? 'não *' : 'sim') + '</td><td class="r num">' + dfTxt(o, 'dh') + '</td><td class="r num">' + dfTxt(o, 'fc') + '</td></tr>').join('') +
      '</tbody></table></div>' +
      '<p class="dica">DEC (h) e FEC: o que a ocorrência pesa no DEC e no FEC do conjunto ANEEL, pela Crítica' + (ctx.dfc ? (ocs.some((o) => !o.ex && o.dh === null) ? '; “—” = ocorrência não achada na Crítica (conta 0, sem dado)' : '') : '; base de DEC e FEC por ocorrência não carregada') + '.</p>' +
      (ocs.some((o) => o.ex) ? '<p class="dica">§ expurgada (situação de emergência): não conta no DEC/FEC.</p>' : '') +
      (ocs.some((o) => V.deProtecao(t, o)) ? '<p class="dica">† abertura de disjuntor ou religador: o defeito está em algum ponto da zona protegida, não necessariamente neste trecho.</p>' : '') +
      (curta ? '<p class="dica">‡ interrupção de menos de 3 minutos (o PRODIST não conta no DEC e FEC); aqui ainda entra no NAE (no DEC e no FEC vale 0).</p>' : '') +
      (ocs.some((o) => o.pre) ? '<p class="dica">* anterior à última limpeza efetiva: não conta no NAE, DEC e FEC.</p>' : '') : '<p class="dica">Nenhuma ocorrência por vegetação em ' + esc(V.periodo(ctx, S.P).txt) + '.</p>';
    // solicitações de limpeza do trecho (planilha do Ranking de faixa, aba Base de solicitações), da mais recente para a mais antiga
    const dBr = (x) => (x ? x.split('-').reverse().join('/') : 'sem data');
    const sitOs = (x) => (x.os ? 'OS ' + x.os + (x.sit ? ' · ' + x.sit.toLowerCase() : '') : 'sem OS');
    // como o pedido foi ligado a este trecho: pelo ativo (início, chave irmã, dentro do trecho, fim, descrição); pedido feito
    // para outra classe ou para um trecho criado depois da segmentação do Priorizador (que aqui está dentro deste) é explicado
    const COMO = { 'ativo inicial (no trecho)': 'ativo inicial, que fica dentro dele', 'ativo na descrição': 'ativo citado na descrição' };
    const cl = 'T' + t.c, ligTxt = (x) => {
      const como = x.como ? COMO[x.como] || x.como : '';
      if (x.de) return 'pedido para o ' + x.de + ', trecho criado depois de ' + dBr(D.gerado).slice(0, 5) + ' que aqui está dentro deste ' + cl + (como ? ' (ligado pelo ' + como + ')' : '');
      if (x.cls && x.cls !== cl) return 'pedido como ' + x.cls + ' e ligado a este ' + cl + (como ? ' pelo ' + como : '');
      return como ? 'ligada pelo ' + como : '';
    };
    const evSol = t.sol ? '<ul class="regras sol-lista">' + t.sol.map((x) => '<li><span class="chip' + (x.prio === 'Emergencial' ? ' corr' : '') + '">' + esc(x.prio || 'sem prioridade') + '</span><span><b>' + dBr(x.criado) + '</b> · ' +
      esc([x.dep, x.cls && x.cls === cl && !x.de ? 'pedido como ' + x.cls : '', typeof x.km === 'number' ? fmtD(x.km) + ' km' : '', sitOs(x)].filter(Boolean).join(' · ')) +
      (x.obs ? '<span class="sub">' + esc(x.obs) + '</span>' : '') +
      '<span class="sub">' + esc(['nº ' + x.n + ' da planilha', ligTxt(x), x.al_planilha ? 'na planilha: ' + x.al_planilha : ''].filter(Boolean).join(' · ')) + '</span></span></li>').join('') + '</ul>' : '';
    const sitN = { 1: 'executada', 2: 'criada', 3: 'reprogramar', 9: 'outra' };
    const evOs = t.os.length ? '<div class="lista-ev"><table class="tab-mini"><thead><tr><th>Data</th><th>OS</th><th>Situação</th><th class="r">Cobertura</th></tr></thead><tbody>' +
      t.os.slice().sort((a, b) => b[0] - a[0]).map((o) => '<tr><td class="num">' + V.dataDe(ctx, o[0]) + '</td><td class="mono">' + esc(o[3]) + '</td><td>' + sitN[o[1]] + '</td><td class="r num">' + pct(o[2]) + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="dica">Nenhuma OS de limpeza de faixa associada.</p>';
    const val = valDe(t.id);
    gav.innerHTML =
      '<div class="g-cab"><div class="g-topo"><div><h2 id="g-titulo">' + esc(t.id) + '</h2></div><button class="fechar" type="button" id="fechar">Fechar</button></div>' +
      '<div class="chips"><a class="botao g-mapa" href="../alimentadores/' + encodeURIComponent(t.al) + '/?t=' + encodeURIComponent(t.n) + '">Ver no mapa</a><span class="chip">' + fmtKm(t.km) + ' km</span><span class="chip">' + esc(t.reg) + (t.polo !== 'Sem polo' ? ' · ' + esc(POLO_NOME[t.polo] || t.polo) : '') + '</span><span class="chip">' + esc(t.mun) + '</span>' + (t.sol ? '<span class="chip chip-sol">' + BANDEIRA + qtd(t.sol.length, 'solicitação', 'solicitações') + ' do app</span>' : '') + (r.status !== 'Elegível' ? '<span class="chip estado">' + esc(r.status) + '</span>' : '') + '</div></div>' +
      '<div class="g-nota"><span class="rot">Nota</span><b>' + fmtV(r.score) + '</b>' + FAIXA(r.faixa) + '<span class="por">' + esc(porque) + '</span></div>' +
      '<section><h3>De onde vem a nota</h3><div class="tabela-wrap"><table class="tab-mini extrato"><thead><tr><th>Critério</th><th>No trecho</th><th class="r">Na nota</th></tr></thead><tbody>' + extrato + '</tbody></table></div></section>' +
      (r.regras.length ? '<section><h3>Regras</h3><ul class="regras" style="margin-top:8px">' + r.regras.map((g) => '<li><span class="chip ' + g.tipo + '">' + g.id + '</span><span>' + esc(g.txt) + '</span></li>').join('') + '</ul></section>' : '') +
      (t.sol ? '<details class="g-mais" open><summary>Solicitações (' + t.sol.length + ')</summary>' + evSol + '<p class="dica">Pedidos de limpeza do app de faixa (planilha do Ranking de faixa): não mudam a nota.</p></details>' : '') +
      '<details class="g-mais"><summary>Testar exceções</summary><div class="excecoes">' +
      '<label><input type="checkbox" id="x-ga"' + (S.flags.ga.has(t.i) ? ' checked' : '') + '> Há cliente Grupo A no trecho' + (S.P.usa.ga ? '' : ' (vale com Grupo A marcado no topo)') + '</label>' +
      '<label><input type="checkbox" id="x-plano"' + (S.flags.plano.has(t.i) ? ' checked' : '') + '> Incluir este trecho no plano climático</label></div></details>' +
      '<details class="g-mais"><summary>Ocorrências (' + ocs.length + ')</summary>' + evOc + '</details>' +
      '<details class="g-mais"><summary>Limpezas (' + t.os.length + ')</summary>' + evOs + '</details>' +
      '<details class="g-mais"><summary>Validar' + (val ? ' · ' + esc(val.decisao) : '') + '</summary><div class="validacao"><div class="val-botoes">' +
      [['Aprovado', 'Aprovar'], ['Adiado', 'Adiar'], ['Rejeitado', 'Rejeitar']].map(([d, rot]) => '<button type="button" class="botao" data-dec="' + d + '" aria-pressed="' + Boolean(val && val.decisao === d) + '">' + rot + '</button>').join('') + '</div>' +
      '<div class="campo"><label for="v-motivo">Motivo</label><select id="v-motivo"><option>Confirmo a prioridade</option><option>Executado e não registrado</option><option>Sem acesso ou autorização</option><option>Aguardar inspeção</option><option>Dado incorreto</option><option>Outro</option></select></div>' +
      '<div class="campo"><label for="v-obs">Observação</label><input type="text" id="v-obs" value="' + esc(val ? val.obs : '') + '"></div>' +
      '<p class="val-reg">' + (val ? esc([val.decisao + ' em ' + (val.quando || '—'), val.motivo, typeof val.score === 'number' ? 'nota ' + (val.escala === 'planilha' ? fmtV(val.score) : fmtP(val.escala === 'soma' ? val.score * 10 : val.score) + '/100 (escala anterior)') : '',
        'metodologia ' + (val.perfil || '—') + (val.escala === 'planilha' ? '' : ' (anterior ao modelo da planilha)')].filter(Boolean).join(' · ')) : '') + '</p></div></details>';
    // recálculo do mesmo trecho: cada seção volta como estava (aberta ou fechada)
    const dets = gav.querySelectorAll('details.g-mais');
    if (abertos.length === dets.length) dets.forEach((d, j) => { d.open = !!abertos[j]; });
    if (val && val.motivo) $('#v-motivo').value = val.motivo;
    if (gaveta.matches && !manter) { gav.classList.add('aberta'); fundo.hidden = false; $('#fechar').focus(); }
    $('#fechar').addEventListener('click', fecharFicha);
    $('#x-ga').addEventListener('change', (e) => { e.target.checked ? S.flags.ga.add(t.i) : S.flags.ga.delete(t.i); recalcular(); });
    $('#x-plano').addEventListener('change', (e) => { e.target.checked ? S.flags.plano.add(t.i) : S.flags.plano.delete(t.i); recalcular(); });
    gav.querySelectorAll('[data-dec]').forEach((b) => b.addEventListener('click', () => {
      const motivo = $('#v-motivo').value, obs = $('#v-obs').value;
      if (pend) recalcular();
      const rr = S.out.res[i], Pp = S.P;
      validacoes[t.id] = { decisao: b.dataset.dec, motivo, obs, quando: new Date().toLocaleString('pt-BR'), score: Math.round(rr.score * 1e4) / 1e4, escala: 'planilha', metodologia: V.VERSAO, perfil: 'Planilha' + (editada() ? ' com pesos editados' : ''), pesos: clonaT(S.T),
        parametros: clonaT({ ref: Pp.ref, lim: Pp.lim, carencia: Pp.carencia, ciclo: Pp.ciclo, aVencer: Pp.aVencer, cobBloqueio: Pp.cobBloqueio, bonus: Pp.bonus, planoPolos: Pp.planoPolos, t1Anos: Pp.t1Anos, t1KmMin: Pp.t1KmMin, t1Bonus: Pp.t1Bonus, usa: Pp.usa }),
        excecoes: { grupoA: S.flags.ga.has(t.i), plano: S.flags.plano.has(t.i) } };
      salvarVal(); abrirFicha(i, true); renderRanking(true);
    }));
  }

  // ---------- pacotes ----------
  function renderPacotes() {
    if (!S.out) return;
    const o = Object.assign({}, S.pk, { limAprov: S.pk.limAprov / 100 });
    const { pacotes, elegiveis } = V.pacotes(ctx, S.out.ranked, o);
    const totKm = pacotes.reduce((s, p) => s + p.km, 0), ind = pacotes.reduce((s, p) => s + p.deslInd, 0), pac = pacotes.reduce((s, p) => s + p.deslPac, 0);
    const nTre = pacotes.reduce((s, p) => s + p.membros.length, 0), nAp = pacotes.reduce((s, p) => s + p.membros.filter((m) => m.aprov).length, 0);
    $('#pk-resumo').innerHTML = '<span><b>' + fmtN(pacotes.length) + '</b> ' + (pacotes.length === 1 ? 'pacote' : 'pacotes') + '</span><span><b>' + fmtN(nTre) + '</b> trechos (' + fmtN(nAp) + ' por aproveitamento)</span><span><b>' + fmt1(totKm) + '</b> km de faixa</span><span>Deslocamento estimado <b>' + fmtN(pac) + ' km</b> contra ' + fmtN(ind) + ' km em visitas separadas</span><span>' + fmtN(elegiveis) + ' trechos P1–P3 elegíveis na regional</span>';
    $('#pk-lista').innerHTML = pacotes.length ? pacotes.map((p, j) => {
      const L = p.lider, efic = p.deslPac > 0 ? p.km / p.deslPac : 0;
      return '<article class="pk"><div class="pk-cab">' + FAIXA(L.faixa) + '<h3>Pacote ' + (j + 1) + ' · líder ' + esc(L.t.id) + ' (#' + L.pos + ', nota ' + fmtP(L.score) + ')</h3></div>' +
        '<div class="pk-meta"><span><b>' + fmt1(p.km) + '</b> km de faixa</span><span><b>' + p.membros.length + '</b> ' + (p.membros.length === 1 ? 'trecho' : 'trechos') + '</span><span>Saída: <b>' + esc(p.base) + '</b></span><span>Equipe provável: <b>' + esc(p.equipe || '—') + '</b></span><span>Deslocamento <b>' + fmtN(p.deslPac) + ' km</b> (separado: ' + fmtN(p.deslInd) + ' km)</span><span>Eficiência <b>' + fmt1(efic) + '</b> km faixa/km estrada</span></div>' +
        '<div class="tabela-wrap"><table class="tab-mini"><thead><tr><th>Trecho</th><th>Município</th><th class="r">km</th><th class="r">Nota</th><th>Faixa</th><th class="r">Dist. do líder</th><th>Entrada</th></tr></thead><tbody>' +
        p.membros.map((m) => '<tr data-i="' + m.r.t.i + '"><td class="trecho-id">' + esc(m.r.t.id) + '</td><td>' + esc(m.r.t.mun) + '</td><td class="r num">' + fmtKm(m.r.t.km) + '</td><td class="r num">' + fmtP(m.r.score) + '</td><td>' + FAIXA(m.r.faixa) + '</td><td class="r num">' + (m.dist ? fmt1(m.dist) + ' km' : 'líder') + '</td><td>' + (m.dist === 0 && m.r === L ? 'prioridade' : m.aprov ? 'aproveitamento' : 'mesma faixa') + '</td></tr>').join('') +
        '</tbody></table></div></article>';
    }).join('') : '<p class="vazio">Nenhum trecho P1–P3 elegível nesta regional.</p>';
  }
  $('#pk-lista').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-i]'); if (tr) abrirFicha(Number(tr.dataset.i)); });

  // ---------- dados e validação ----------
  const E = D.estat, dBr = (s) => s.split('-').reverse().join('/');
  const segData = dBr(D.gerado), osData = D.os_gerado ? dBr(D.os_gerado) : null, ocFim = V.dataDe(ctx, ctx.ocFim);
  // números das bases novas (DEC/FEC por ocorrência, Lente de imagem, solicitações), contados nos próprios arquivos
  const WD = window.DECFEC_TRECHOS, WL = window.LENTE_IMAGEM, WS = window.SOLICITACOES;
  const nb = { oc: 0, nul: 0, exp: 0, alL: 0, solT: 0, solN: 0, solForaT: 0, solForaN: 0, solSobe: 0 };
  for (const t of ctx.trechos) {
    nb.oc += t.oc.length;
    if (t.dfc) for (let ix = 0; ix < t.oc.length; ix++) { if (t.exp && t.exp.has(ix)) nb.exp++; else if (!t.dfc[ix]) nb.nul++; }
    if (t.sol) { nb.solT++; nb.solN += t.sol.length; nb.solSobe += t.sol.filter((x) => x.de).length; }
  }
  nb.alL = D.alims.filter((a) => ctx.img && Number.isInteger(ctx.img[a[0]])).length;
  if (ctx.solT) {
    const ids = new Set(ctx.trechos.map((t) => t.id));
    for (const [al, tr] of Object.entries(ctx.solT)) for (const [n, l] of Object.entries(tr)) if (!ids.has(al + ' · ' + n)) { nb.solForaT++; nb.solForaN += l.length; }
  }
  const exc = D.excecao || [], excTxt = exc.length ? exc.slice(0, -1).join(', ') + (exc.length > 1 ? ' e ' : '') + exc[exc.length - 1] : '';
  const gerBr = (o) => (o && o.gerado ? dBr(o.gerado) : '—');
  $('#fontes').innerHTML = [
    '<b>' + fmtN(D.alims.length) + '</b> alimentadores · ' + fmtN(E.T1 + E.T2 + E.T3) + ' trechos da segmentação de <b>' + segData + '</b>',
    'Crítica <b>' + V.dataDe(ctx, ctx.ocIni) + ' a ' + ocFim + '</b> · ' + fmtN(Object.values(D.saz).reduce((a, b) => a + b, 0)) + ' ocorrências por vegetação',
    'OS de limpeza desde <b>' + D.os_inicio.split('-').reverse().slice(1).join('/') + '</b>' + (osData ? ', situação de <b>' + osData + '</b>' : ''),
    'Ranking de faixa <b>' + gerBr(WL || WS) + '</b> · Lente de imagem e ' + (WS ? fmtN(WS.total) : '—') + ' solicitações',
  ].map((s) => '<li>' + s + '</li>').join('');
  // datas das bases nos textos fixos da metodologia e das premissas (lidas dos dados, não escritas à mão)
  const perDados = V.dataDe(ctx, ctx.ocIni) + ' a ' + ocFim + ', ' + Object.keys(D.saz).length + ' meses';
  document.querySelectorAll('.js-periodo').forEach((el) => { el.textContent = perDados; });
  document.querySelectorAll('.js-seg').forEach((el) => { el.textContent = segData; });
  document.querySelectorAll('.js-os').forEach((el) => { el.textContent = osData || '—'; });
  const kmTot = E.km_T1 + E.km_T2 + E.km_T3;
  $('#tab-fontes').innerHTML = [
    ['Rede (GIS processado no protótipo /teste/)', 'Segmentação de ' + segData + ' (não regerada aqui; os trechos do mapa podem ter mudado depois)' + (exc.length ? ', com ' + excTxt + ' (divididos por exceção em 16/10/2026) já pela segmentação de hoje' : '') + ': ' + fmtN(D.alims.length) + ' alimentadores, ' + fmtN(E.T1) + ' T1, ' + fmtN(E.T2) + ' T2, ' + fmtN(E.T3) + ' T3, ' + fmtN(kmTot) + ' km', 'Classe, extensão, município, polo, centro do trecho'],
    ['Crítica (causa árvore)', fmtN(Object.values(D.saz).reduce((a, b) => a + b, 0)) + ' ocorrências de ' + V.dataDe(ctx, ctx.ocIni) + ' a ' + ocFim + '; ' + fmtN(D.nae_fora) + ' sem trecho associado. Jan–mar/2026: extração anterior ao expurgo. Refeito sozinho a cada Crítica enviada pelo menu', 'NAE Vegetação'],
    ['DEC e FEC por ocorrência (Crítica, conjunto ANEEL)', WD ? fmtN(nb.oc) + ' ocorrências dos trechos, de ' + V.dataDe(ctx, ctx.ocIni) + ' a ' + ocFim + ': ' + fmtN(nb.exp) + ' expurgadas como situação de emergência (valem 0) e ' + fmtN(nb.nul) + ' sem dado na Crítica (contam 0). Jan–mar/2026 pela Crítica refeita depois do expurgo; gerado em ' + gerBr(WD) + ' (refeito a cada Crítica do menu)' : 'Não carregado (dados/decfec-trechos.js)', 'DEC e FEC'],
    ['Lente de imagem (planilha RANKING_FAIXA_APP, aba Lente de imagem)', WL ? fmtN(Object.keys(WL.al).length) + ' alimentadores com nota de 1 a 4 (4 = maior risco); ' + fmtN(D.alims.length - nb.alL) + ' dos ' + fmtN(D.alims.length) + ' deste recorte sem nota' : 'Não carregada (dados/lente-imagem.js)', 'Lente de imagem'],
    ['Solicitações de limpeza (planilha RANKING_FAIXA_APP, aba Base de solicitações)', WS ? fmtN(WS.total) + ' pedidos de 2023 a 2026; ' + fmtN(WS.no_site) + ' ligados a um trecho, ' + fmtN(nb.solN) + ' deles em ' + fmtN(nb.solT) + ' trechos desta lista' + (nb.solSobe ? ' (' + fmtN(nb.solSobe) + ' feitos para trecho criado depois de ' + segData.slice(0, 5) + ', no trecho que o contém)' : '') + (nb.solForaN ? ' e ' + fmtN(nb.solForaN) + ' em ' + fmtN(nb.solForaT) + ' trechos fora do recorte' : '') + '; ' + fmtN((WS.sem_trecho || []).length) + ' sem trecho' : 'Não carregadas (dados/solicitacoes-trechos.js)', 'Bandeira na lista, ficha e filtro; fora da nota'],
    ['OS de limpeza de faixa', (D.os_fonte || 'Planilha de OS') + ' desde ' + D.os_inicio.split('-').reverse().join('/') + (D.os_fonte ? ', cobertura pelos vãos do mapa' : ', cobertura por vão estimada pela descrição'), 'Última limpeza, carência, OS abertas'],
    ['Inspeções do app de campo', fmtN(D.insp_total) + ' registros (jul–ago/2026), ' + fmtN(D.insp_casadas) + ' ligados a um poste da rede MT', 'Fora do score: não há medição de distância confiável'],
    ['Sem fonte na base', 'Grupo A e essenciais, classe de vegetação, produtividade por tipo de equipe, disponibilidade de equipes, plano climático, emergências do centro de operação', 'Marcação manual no teste ou parâmetro'],
  ].map((l) => '<tr><td>' + l[0] + '</td><td>' + l[1] + '</td><td>' + l[2] + '</td></tr>').join('');
  $('#recorte').textContent = 'Recorte do teste: ' + fmtN(D.trechos.length) + ' trechos (todos os T1 e T2 e os T3 com ocorrência, OS, inspeção ou solicitação). Ficaram de fora ' + fmtN(D.fora_recorte.n) + ' T3 (' + fmtN(D.fora_recorte.km) + ' km) sem nenhum desses sinais.';
  // T3 fora do recorte: sem ocorrência nem limpeza registrada; com os pesos atuais só a Lente do alimentador (e Clientes, se marcado)
  function textoRecorte() {
    const L = S.P.lim, cli = S.P.usa.cli ? (S.T.cli * S.out.med.cli[3]) / 1000 : 0, nMax = cli + S.T.dem.img * 4;
    const faixaP = (x) => (x >= L.p1 ? 1 : x >= L.p2 ? 2 : x >= L.p3 ? 3 : 4), comBonus = nMax + Math.max(0, S.P.bonus);
    const fx = faixaP(cli) === faixaP(nMax) ? 'P' + faixaP(cli) : 'P' + faixaP(cli) + ' a P' + faixaP(nMax);
    $('#recorte-real').textContent = ' No sistema real eles entram: sem ocorrência e sem limpeza registrada, só com a Lente de imagem do alimentador' + (S.P.usa.cli ? ' e os clientes típicos de T3' : '') + ', a nota fica de ' + fmtV(cli) + ' a ' + fmtV(nMax) + ' (' + fx + ') com os pesos atuais' +
      (S.P.planoPolos.length && comBonus > nMax ? '; nos polos do plano climático, até ' + fmtV(comBonus) + ' (P' + faixaP(comBonus) + ').' : '.');
  }
  $('#qualidade').innerHTML = [
    'A distância à MT “0” aparece junto com distância à AT “0” em quase todos os registros, então foi lida como “não informado”. O formulário precisa separar “contato” de “não se aplica”.',
    'O app mostra a distância em “cm” na exportação e em “m” em uma das telas do histórico.',
    'As inspeções são quase todas de área urbana (Enecol Centro); o risco rural ainda não tem medição de campo.',
    fmtN(D.alims.filter((a) => !a[3]).length) + ' alimentadores sem polo no cadastro.',
    fmtN(D.nae_fora) + ' ocorrências (' + pct(D.nae_fora / Object.values(D.saz).reduce((a, b) => a + b, 0)) + ') sem trecho associado: ativo fora do cadastro atual.',
    'A OS não traz o traçado; a cobertura é estimada pelos ativos citados e pelos km da descrição.',
    'Nenhuma das 2.615 OS de limpeza informa o tipo de equipe (manual ou mecanizada) nem o tipo de vegetação. Só 267 trazem a categoria do defeito (galhos em contato, obstruindo a faixa, projeção de queda, dificultando acesso) com a severidade.',
    'Ocorrências com abrangência DJ caem no T1 inteiro; em T1 muito curto o local real da falha é incerto (alerta Q4).',
    'set/2026: 3.363 registros da Crítica expurgados como situação de emergência; a NAE desse mês pode estar menor.',
    'Jan–mar/2026: a NAE é a da extração anterior ao expurgo; na Crítica refeita, ' + (WD ? fmtN(nb.exp) : 'parte') + ' dessas ocorrências estão expurgadas como situação de emergência e valem 0 no DEC e no FEC (continuam no NAE).',
    WS ? (nb.solForaN ? fmtN(nb.solForaN) + ' solicitações (' + fmtN(nb.solForaT) + ' trechos) caem em trecho fora do recorte e não aparecem na lista; ' : '') + fmtN((WS.sem_trecho || []).length) + ' solicitações não foram ligadas a um trecho (ativo não achado, sem código ou alimentador fora do site).' : '',
    exc.length ? excTxt + ' foram divididos por exceção em 16/10/2026 (GIS sem as chaves fechadas): poucos trechos e longos, a NAE por trecho é pouco confiável (alerta Q5).' : '',
  ].filter(Boolean).map((s) => '<li>' + esc(s) + '</li>').join('');

  function grafSaz() {
    const meses = Object.keys(D.saz), vals = meses.map((m) => D.saz[m]);
    // último mês incompleto (D.oc_ate antes do fim do mês): barra clara e "até dd/mm"
    const ult = meses[meses.length - 1], [ua, um] = ult.split('-').map(Number);
    const parc = D.oc_ate && D.oc_ate < new Date(Date.UTC(ua, um, 0)).toISOString().slice(0, 10) ? meses.length - 1 : -1;
    const ateTxt = parc >= 0 ? ' (até ' + dBr(D.oc_ate).slice(0, 5) + ')' : '';
    const ago = D.saz['2026-08'];
    const NOMES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
    const W = 640, H = 240, ml = 44, mr = 12, mt = 26, mb = 30, max = 1200, iw = W - ml - mr, ih = H - mt - mb, bw = iw / vals.length;
    const y = (v) => mt + ih - (v / max) * ih;
    let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Ocorrências por vegetação por mês em 2026">';
    for (const g of [0, 300, 600, 900, 1200]) s += '<line x1="' + ml + '" x2="' + (W - mr) + '" y1="' + y(g) + '" y2="' + y(g) + '"></line><text x="' + (ml - 6) + '" y="' + (y(g) + 4) + '" text-anchor="end">' + fmtN(g) + '</text>';
    vals.forEach((v, j) => {
      const x = ml + j * bw + bw * 0.18, w = bw * 0.64, h = mt + ih - y(v);
      s += '<rect class="b" data-j="' + j + '" x="' + x.toFixed(1) + '" y="' + y(v).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="3"' + (j === parc ? ' fill-opacity="0.45"' : '') + '></rect>';
      s += '<rect data-j="' + j + '" x="' + (ml + j * bw).toFixed(1) + '" y="' + mt + '" width="' + bw.toFixed(1) + '" height="' + ih + '" fill="transparent"></rect>';
      s += '<text x="' + (ml + j * bw + bw / 2).toFixed(1) + '" y="' + (H - 10) + '" text-anchor="middle">' + NOMES[Number(meses[j].slice(5)) - 1] + '</text>';
      if (j === 0 || j === vals.length - 1) s += '<text class="rotv" x="' + (ml + j * bw + bw / 2).toFixed(1) + '" y="' + (y(v) - 6).toFixed(1) + '" text-anchor="middle">' + fmtN(v) + '</text>';
    });
    s += '</svg>';
    const el = $('#graf-saz');
    el.innerHTML = '<h3 style="margin-bottom:8px">Ocorrências por vegetação por mês · Crítica 2026</h3>' + s + '<div class="valores">' + meses.map((m, j) => '<span>' + NOMES[Number(m.slice(5)) - 1] + ' ' + fmtN(vals[j]) + (j === parc ? ateTxt : '') + '</span>').join('') + '</div><p class="dica" style="margin-top:6px">' +
      (ago ? 'Janeiro tem ' + fmt1(vals[0] / ago) + ' vezes as ocorrências de agosto: o fim do período chuvoso concentra o risco. ' : '') + (parc >= 0 ? NOMES[um - 1] + '/' + ua + ' vai só' + ateTxt.replace(/[()]/g, '') + '. ' : '') + 'Em set/2026, 3.363 registros da Crítica foram expurgados como situação de emergência: a barra pode estar menor.</p>';
    const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; el.appendChild(tip);
    const svg = el.querySelector('svg');
    svg.addEventListener('mousemove', (e) => {
      const r = e.target.closest('rect[data-j]');
      svg.querySelectorAll('rect.b').forEach((b) => b.classList.toggle('hover', r && b.dataset.j === r.dataset.j));
      if (!r) { tip.hidden = true; return; }
      const j = Number(r.dataset.j), tot = vals.reduce((a, b) => a + b, 0);
      tip.textContent = NOMES[Number(meses[j].slice(5)) - 1] + '/2026' + (j === parc ? ateTxt : '') + ' · ' + fmtN(vals[j]) + ' ocorrências · ' + pct(vals[j] / tot) + ' do período';
      const box = el.getBoundingClientRect(); tip.hidden = false;
      tip.style.left = Math.min(e.clientX - box.left + 12, box.width - tip.offsetWidth - 8) + 'px'; tip.style.top = (e.clientY - box.top - 34) + 'px';
    });
    svg.addEventListener('mouseleave', () => { tip.hidden = true; svg.querySelectorAll('rect.b').forEach((b) => b.classList.remove('hover')); });
  }

  let retroPendente = true;
  function renderRetro() {
    if (!retroPendente) return;
    retroPendente = false;
    $('#tab-retro').innerHTML = '<tr><td colspan="6" class="vazio">Calculando…</td></tr>';
    setTimeout(() => {
      const rt = V.retroativo(ctx, S.T, S.P, '2026-04-30', '2026-08-31');
      const nomes = { score: 'Nota desta metodologia', nae: 'Só número de ocorrências', km: 'Só extensão' };
      $('#tab-retro').innerHTML = rt.linhas.map((l) => ['score', 'nae', 'km'].map((k, j) => {
        const x = l[k];
        return '<tr>' + (j === 0 ? '<td rowspan="3" class="num"><b>' + fmtN(l.q * 100) + '%</b><span class="sub">' + fmtN(x.n) + ' trechos</span></td>' : '') + '<td>' + (k === 'score' ? '<b>' + nomes[k] + '</b>' : nomes[k]) + '</td><td class="r num">' + fmt1(x.oc * 100) + '%</td><td class="r num">' + fmt1(x.chi * 100) + '%</td><td class="r num">' + fmt1(x.km * 100) + '%</td><td class="r num">' + fmt1(x.km ? x.chi / x.km : 0) + '</td></tr>';
      }).join('')).join('');
      $('#retro-nota').textContent = fmtN(rt.total) + ' ocorrências e ' + fmtN(rt.totalH) + ' consumidor·hora (real, não é critério da nota) entre 01/05 e 31/08/2026 nos ' + fmtN(rt.n) + ' trechos do recorte. A última coluna mostra quanto consumidor·hora futuro cada % de extensão priorizada captou (1,0 = igual ao acaso por km). Limites: só 4 meses de janela futura, limpezas feitas no meio do período e associação aproximada da falha ao trecho.';
      // a nota só vale como método se captar mais que a contagem simples; enquanto não captar, a tela diz que é experimental
      const l1 = rt.linhas[0], pior = l1.score.oc < l1.nae.oc;
      const av = $('#retro-aviso');
      av.hidden = !pior;
      if (pior) av.textContent = 'Nota experimental: no topo de 1%, ela capta ' + fmt1(l1.score.oc * 100) + '% das ocorrências futuras, contra ' + fmt1(l1.nae.oc * 100) + '% da ordenação só pelo número de ocorrências. Pesos e cortes ainda não foram calibrados por este teste.';
    }, 30);
  }

  // ---------- seções do rodapé ----------
  $('#sec-pacotes').addEventListener('toggle', (e) => { if (e.target.open) renderPacotes(); });
  let sazFeito = false;   // gráfico só quando a seção abre: não pesa na abertura da página
  $('#sec-dados').addEventListener('toggle', (e) => { if (e.target.open) { if (!sazFeito) { sazFeito = true; grafSaz(); } renderRetro(); } });
  function abrirSecao() {
    if (location.hash === '#premissas') { abrePrem(true); $('#sec-premissas').scrollIntoView(); return; }
    const sec = { opcoes: 'sec-opcoes', pacotes: 'sec-pacotes', metodologia: 'sec-metodologia', dados: 'sec-dados' }[location.hash.slice(1)];
    if (sec) { const d = document.getElementById(sec); d.open = true; d.scrollIntoView(); }
  }
  window.addEventListener('hashchange', abrirSecao);


  // pesos: o botão da barra abre e fecha o painel
  const premBtn = $('#prem-btn'), prem = $('#sec-premissas');
  function abrePrem(sim) { prem.hidden = !sim; premBtn.setAttribute('aria-expanded', String(sim)); }
  premBtn.addEventListener('click', () => abrePrem(prem.hidden));

  // abertura em partes: controles e linha de referência primeiro; nota e lista no quadro seguinte, para a página pintar antes
  tituloRef(); preencherParams();
  $('#corpo').innerHTML = '<tr><td colspan="4" class="vazio">Calculando as notas…</td></tr>';
  setTimeout(() => {
    S.out = V.avaliar(ctx, S.T, S.P, S.flags);
    linhaRef(); renderRanking();
    setTimeout(() => { desenharPesos(); textoRecorte(); abrirSecao(); }, 0);   // pesos ficam recolhidos: podem vir depois
  }, 0);
})();
