// Priorização de limpeza de faixa e poda (/teste/priorizacao/): motor e tela do Artifact "VERA Priorização de Faixa".
// Dados: window.DADOS (priorizacao-dados.js; ocorrências até D.oc_ate), DECFEC_TRECHOS (dados/decfec-trechos.js: DEC e FEC
// de cada ocorrência, na ordem de oc, e as expurgadas), LENTE_IMAGEM (dados/lente-imagem.js: nota 1 a 4 por alimentador),
// SOLICITACOES (dados/solicitacoes-trechos.js: pedidos de limpeza do app de faixa por trecho), UCS_TRECHOS e URBANO_TRECHOS.
// Nota no modelo da planilha do Ranking de faixa (RANKING_FAIXA_APP, aba Base de solicitações, coluna Ranking2; decisão do
// dono em 16/11/2026): soma ponderada dos valores crus do trecho, sem dividir pela extensão:
//   0,3 × NAE (ocorrências) + 0,3 × DEC (h) + 0,2 × FEC + 0,1 × Lente de imagem (1 a 4) + 3 no T1 da regra F5,
// sem as lentes de Meio Ambiente e de Segurança. (03/12/2026, nova regra da planilha do dono) Dois grupos de pesos, T1 e
// demais (GRUPOS abaixo), com as lentes de Meio Ambiente (T1) e de Segurança (demais); o T1 da F5 vai ao topo sem somar
// (t1Bonus 0); os pesos editáveis na tela Pesos do priorizador ficam no navegador. Opcionais, desligados no padrão: Clientes (0,3 por mil UCs ligadas a
// jusante) e Grupo A (regra F2, mínimo P2, no trecho marcado na ficha; ainda não há cadastro). Faixas: P1 nota ≥ 3,
// P2 ≥ 1,2, P3 ≥ 0,6, P4 abaixo. Pesos, bônus e cortes editáveis na tela.
// DEC e FEC: contribuição das ocorrências do trecho no DEC (horas) e no FEC (interrupções) do conjunto ANEEL, pela Crítica, já
// sem o que o PRODIST não conta; ocorrência expurgada como situação de emergência vale 0, como no indicador oficial (continua no
// NAE). Janela de 12 meses (U12M) contada da data de referência; contam só as ocorrências POSTERIORES à última limpeza efetiva
// (04/12/2026: nos trechos novos do mapa, medida pelos vãos, com a soma de OS parciais e a zona do ativo; ver corteVaos e cortes).
// Regra F5: T1 sem limpeza nos últimos P.t1Anos (3) anos ganha o "+3" da planilha, fica no mínimo P1 e vai ao topo do ranking
// (entre si, pela nota). Conta como limpeza uma OS executada cobrindo ≥ 50% do trecho ou OS executadas no período que, somadas,
// cubram ≥ 50%; T1 com menos de P.t1KmMin (0,5 km) fica fora da regra (segue pela nota). Solicitações do app de faixa não mudam
// a nota: bandeira na lista, ficha e filtro (a de trecho criado depois de 07/10 vai para o trecho que o contém).
// Este arquivo: só o MOTOR (VERA: nota, regras, faixas), separado da tela (priorizacao.js) em 03/12/2026 para o
// Priorizador do mapa (priorizador-mapa.js) usar a MESMA nota. Sem DOM.
'use strict';
/* Motor de priorização VERA (teste). Funções puras: recebem dados + pesos + parâmetros e devolvem o ranking com
   a parcela de cada critério, regras e justificativa. É o mesmo código que iria para o serviço de score do backend. */
const VERA = (() => {
  const DIA = 864e5;
  // critérios da nota: valor cru do trecho × peso. opc: só entra ligado na tela (P.usa); mil: conta por mil (UCs)
  const CRIT = [
    { k: 'nae', b: 'his', nome: 'NAE Vegetação', curto: 'NAE' },
    { k: 'dec', b: 'his', nome: 'DEC', curto: 'DEC' },
    { k: 'fec', b: 'his', nome: 'FEC', curto: 'FEC' },
    // Lente de imagem da planilha (aba Lente de imagem): risco de imagem do alimentador, 1 a 4 (4 = maior); sem lente vale 0
    { k: 'img', b: 'imp', nome: 'Lente de imagem', curto: 'Lente' },
    // (03/12/2026, regra da planilha do dono) Lente de Meio Ambiente (só no grupo T1) e Lente de Segurança (só nos demais),
    // por ativo no mapa (dados/trechos); o priorizacao/ não tem essas lentes por trecho: valem 0 (sem dado)
    { k: 'ma', b: 'imp', nome: 'Lente de Meio Ambiente', curto: 'MA' },
    { k: 'seg', b: 'imp', nome: 'Lente de Segurança', curto: 'Seg.' },
    { k: 'cli', b: 'imp', nome: 'Clientes', curto: 'Clientes', opc: true, mil: true },
  ];
  const BLOCOS = [
    { k: 'imp', nome: 'Impacto', cor: 'var(--c-imp)' },
    { k: 'his', nome: 'Histórico', cor: 'var(--c-his)' },
    { k: 'man', nome: 'T1 sem limpeza (F5)', cor: 'var(--c-man)' },
  ];
  // pesos da planilha (Ranking2 = DEC 0,3 + NAE 0,3 + FEC 0,2 + Lente de imagem 0,1 + Lente de Meio Ambiente 0,1, sem a de
  // Meio Ambiente). Clientes não está na planilha: 0,3 por mil UCs (proposta de 16/11/2026), desligado no padrão
  const PESOS = { nae: 0.3, dec: 0.3, fec: 0.2, img: 0.1, ma: 0, seg: 0, cli: 0.3 };
  const VERSAO = 'planilha-2026-12-03';   // gravada nas validações; as de antes usavam a nota de 0 a 100 por faixas
  // (03/12/2026, planilha do dono) dois grupos de pesos, a MESMA fórmula (soma de peso × componente):
  //   Priorização de T1: Lente de imagem 10%, Lente de Meio Ambiente 10%, NAE Veg 30%, DEC Veg 30%, FEC Veg 20%
  //   Priorização dos demais trechos: Lente de imagem 10%, Lente de Meio Ambiente 10%, NAE Veg 30%, DEC Veg 30%, FEC Veg 20%
//   (04/12/2026, pedido do dono: a Lente de Segurança saiu; os dois grupos usam a de Meio Ambiente. O peso "seg" guardado
//   no navegador antes disso passa para "ma" no grupo dos demais: pesosNavegador)
  // O trecho (ou a zona do ativo) T1 usa o grupo t1; os outros, o dem. Os pesos editados na tela "Configurações de faixa"
  // (priorizacao/pesos.html) ficam no navegador (localStorage 'argos-pesos-prior'); mudar avisa pelo evento 'argos-pesos'.
  const GRUPOS = Object.freeze({
    t1: Object.freeze({ img: 0.1, ma: 0.1, nae: 0.3, dec: 0.3, fec: 0.2 }),
    dem: Object.freeze({ img: 0.1, ma: 0.1, nae: 0.3, dec: 0.3, fec: 0.2 }),
  });
  const CHAVE_PESOS = 'argos-pesos-prior';
  const copiaG = (g) => ({ t1: Object.assign({}, g.t1), dem: Object.assign({}, g.dem) });
  // os pesos em uso neste navegador (os da planilha, se nada foi editado ou o guardado estiver estragado)
  function pesosNavegador() {
    const o = copiaG(GRUPOS);
    try {
      const j = typeof localStorage !== 'undefined' ? JSON.parse(localStorage.getItem(CHAVE_PESOS) || 'null') : null;
      if (j && typeof j === 'object') for (const g of ['t1', 'dem']) for (const k of Object.keys(o[g])) {
        // (04/12) a migração: o grupo dos demais guardado com a Lente de Segurança (seg) e sem a de Meio Ambiente (ma)
        const kk = g === 'dem' && k === 'ma' && j.dem && j.dem.ma === undefined && j.dem.seg !== undefined ? 'seg' : k;
        const v = j[g] && +j[g][kk]; if (Number.isFinite(v) && v >= 0 && v <= 10) o[g][k] = v;
      }
    } catch (e) { /* sem storage: o padrão */ }
    return o;
  }
  // grava (null = restaura o padrão) e avisa a página
  function gravaPesos(g) {
    const o = g ? copiaG(GRUPOS) : null;
    if (o) for (const x of ['t1', 'dem']) for (const k of Object.keys(o[x])) { const v = +(g[x] || {})[k]; if (Number.isFinite(v) && v >= 0 && v <= 10) o[x][k] = Math.round(v * 1e4) / 1e4; }
    const padrao = !o || JSON.stringify(o) === JSON.stringify(copiaG(GRUPOS));
    try { if (padrao) localStorage.removeItem(CHAVE_PESOS); else localStorage.setItem(CHAVE_PESOS, JSON.stringify(o)); } catch (e) { /* sem storage */ }
    const r = pesosNavegador();
    if (typeof document !== 'undefined') document.dispatchEvent(new CustomEvent('argos-pesos', { detail: r }));
    return r;
  }
  const editados = () => JSON.stringify(pesosNavegador()) !== JSON.stringify(copiaG(GRUPOS));
  // peso do critério k para o trecho t: com grupos (T.t1 e T.dem), o do grupo da classe; senão o plano (T[k]). Clientes
  // (opcional) fica fora dos grupos
  const pesoDe = (T, t, k) => (T.t1 && T.dem && k !== 'cli' ? ((t && t.c === 1 ? T.t1 : T.dem)[k] || 0) : T[k] || 0);

  // referência padrão: o último dia com ocorrência nos dados (D.oc_ate); a janela de 12 meses (U12M) conta dela
  function parametrosPadrao(D) {
    const dd = D || (typeof window !== 'undefined' && window.DADOS) || null;
    return {
      ref: (dd && dd.oc_ate) || '2026-11-09', janela: 12, cobEfetiva: 0.5, cobBloqueio: 0.8,
      carencia: { 1: 6, 2: 9, 3: 12 }, ciclo: { 1: 3, 2: 4, 3: 5 }, aVencer: 3,
      lim: { p1: 3, p2: 1.2, p3: 0.6 }, planoPolos: [], bonus: 0.3,
      t1Anos: 3,   // regra F5: T1 sem limpeza efetiva há mais que isso (ou sem registro) vai a P1 e ao topo
      t1KmMin: 0.5,   // regra F5: T1 mais curto que isso (km) fica fora dela (decisão de 16/11/2026)
      // regra F5: quanto soma na nota. A planilha de 03/12/2026 põe o T1 acima dos demais pela ordenação (topo), sem somar: 0
      t1Bonus: 0,
      usa: { cli: false, ga: false },   // critérios opcionais ligados na tela
    };
  }

  const nf0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const nfP = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
  const nfD = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
  const nf4 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 4 });
  const nf3 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });
  const fmtH = (x) => nf4.format(x);   // horas de DEC e interrupções de FEC de cada ocorrência (0,0012)
  const fmtN = (x) => nf0.format(x);
  const fmt1 = (x) => nf1.format(x);
  const fmtP = (x) => nfP.format(x);   // pesos e cortes: 0,25 · 1,5 · 3
  // nota e parcelas: 2 casas; abaixo de 0,01, até 4 (DEC de 0,0026 h × 0,3 = 0,0008)
  const fmtV = (x) => (x > 0 && x < 0.005 ? nf4.format(x) : nfP.format(x));
  const fmtD = (x) => nfD.format(x);
  const nf2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtKm = (x) => (x < 1 ? nf2.format(x) : nf1.format(x));
  const pct = (x) => nf0.format(Math.round(x * 100)) + '%';
  const qtd = (n, um, muitos) => fmtN(n) + ' ' + (n === 1 ? um : muitos);
  const meses = (n) => n + (n === 1 ? ' mês' : ' meses');

  function quantil(arr, q) {
    if (!arr.length) return 0;
    const a = Float64Array.from(arr).sort();
    const p = (a.length - 1) * q, lo = Math.floor(p), hi = Math.ceil(p);
    return a[lo] + (a[hi] - a[lo]) * (p - lo);
  }

  // valor cru do critério como aparece no extrato e na justificativa
  const valor = (k, x) => (k === 'nae' ? fmtN(x) : k === 'dec' ? fmtH(x) + ' h' : k === 'fec' ? fmtH(x) : k === 'img' || k === 'ma' || k === 'seg' ? 'nota ' + fmtN(x) : fmtD(x / 1000) + ' mil UCs');
  // desempate entre notas iguais: mais ocorrências, depois mais DEC, depois o trecho mais longo
  const cmpNota = (a, b) => b.score - a.score || b.f.n - a.f.n || b.f.dec - a.f.dec || b.t.km - a.t.km;

  function preparar(D) {
    const d0 = Date.parse(D.d0 + 'T00:00:00Z');
    const W = typeof window !== 'undefined' ? window : {};
    const ctx = { D, d0, alims: D.alims, muns: D.muns, ucs: (W.UCS_TRECHOS && W.UCS_TRECHOS.al) || (typeof UCS_TRECHOS !== 'undefined' && UCS_TRECHOS.al) || null,
      // fração urbana por trecho (dados/urbano-trechos.js); sem o arquivo, null
      urb: (W.URBANO_TRECHOS && W.URBANO_TRECHOS.al) || null,
      urbCorte: (W.URBANO_TRECHOS && W.URBANO_TRECHOS.corte) || 0.5,
      // DEC e FEC de cada ocorrência (dados/decfec-trechos.js) e as expurgadas como situação de emergência; sem o arquivo, null
      dfc: (W.DECFEC_TRECHOS && W.DECFEC_TRECHOS.al) || null,
      exp: (W.DECFEC_TRECHOS && W.DECFEC_TRECHOS.expurgo) || {},
      // Lente de imagem por alimentador (dados/lente-imagem.js) e solicitações por trecho (dados/solicitacoes-trechos.js)
      img: (W.LENTE_IMAGEM && W.LENTE_IMAGEM.al) || null,
      sol: (W.SOLICITACOES && W.SOLICITACOES.al) || null,
      // alimentadores divididos por exceção em 16/10/2026 (GIS sem as chaves fechadas), já pela segmentação de hoje (alerta Q5)
      excecao: new Set(D.excecao || []) };
    // solicitações por trecho do DADOS: a de um trecho criado depois da segmentação do DADOS (D.sobe: trecho de hoje → trecho
    // do DADOS que o contém) vai para esse trecho, com o nome pedido em `de`
    ctx.solT = null;
    if (ctx.sol) {
      const sobe = D.sobe || {};
      ctx.solT = {};
      for (const [al, tr] of Object.entries(ctx.sol)) {
        for (const [n, l] of Object.entries(tr)) {
          if (!Array.isArray(l)) continue;
          const p = (sobe[al] && sobe[al][n]) || n, dest = (ctx.solT[al] = ctx.solT[al] || {});
          dest[p] = (dest[p] || []).concat(p === n ? l : l.map((x) => Object.assign({}, x, { de: n })));
        }
      }
    }
    ctx.osInicio = Math.round((Date.parse(D.os_inicio + 'T00:00:00Z') - d0) / DIA);
    ctx.kmClasse = { 1: D.estat.km_T1, 2: D.estat.km_T2, 3: D.estat.km_T3 };
    // período que a Crítica cobre: do 1º dia do primeiro mês de D.saz até D.oc_ate (último dia com dado; nov/2026 vai até
    // 09/11) ou, sem ele, até o último dia do último mês de D.saz
    const ms = Object.keys(D.saz).sort(), [ua, um] = ms[ms.length - 1].split('-').map(Number);
    ctx.ocIni = Math.round((Date.parse(ms[0] + '-01T00:00:00Z') - d0) / DIA);
    ctx.ocFim = D.oc_ate ? Math.round((Date.parse(D.oc_ate + 'T00:00:00Z') - d0) / DIA) : Math.round((Date.UTC(ua, um, 0) - d0) / DIA);
    let desal = 0;
    ctx.trechos = D.trechos.map((t, i) => {
      const a = D.alims[t.a], al = a[0];
      // DEC/FEC: a lista do trecho tem de ter o tamanho de oc (mesma ordem); fora disso (arquivo de outra versão) fica sem dado
      let dfc = null;
      if (ctx.dfc) {
        const x = ctx.dfc[al] && ctx.dfc[al][t.n];
        dfc = x && x.length === t.oc.length ? x : (t.oc.length && desal++, []);
      }
      const ex = dfc && dfc.length && ctx.exp[al] && ctx.exp[al][t.n];
      const lente = ctx.img ? ctx.img[al] : undefined, sol = ctx.solT && ctx.solT[al] && ctx.solT[al][t.n];
      return Object.assign(t, {
        i, al, se: a[2], reg: a[3] || 'Sem regional', polo: a[4] || 'Sem polo', equipe: a[4] || '',
        cls: t.c === 1 ? 'T1' : t.c === 2 ? 'T2' : 'T3',   // T1 do DJ ao 1º religador 79; T2 depois de religador 79; T3 depois de chave com elo ou RD 40/41/42, e a rede monofásica (14/12/2026)
        urb: ctx.urb ? (ctx.urb[al] && ctx.urb[al][t.n]) || 0 : null,
        mun: t.mu >= 0 ? D.muns[t.mu] : '—', id: al + ' · ' + t.n,
        dfc, exp: ex ? new Set(ex) : null,
        lente: Number.isInteger(lente) && lente >= 1 && lente <= 4 ? lente : null,
        // solicitações do trecho, da mais recente para a mais antiga
        sol: Array.isArray(sol) && sol.length ? sol.slice().sort((p, q) => String(q.criado || '').localeCompare(String(p.criado || ''))) : null,
      });
    });
    ctx.dfcDesal = desal;   // trechos com DEC/FEC desalinhado de oc (deve ser 0)
    return ctx;
  }
  const diaDe = (ctx, iso) => Math.round((Date.parse(iso + 'T00:00:00Z') - ctx.d0) / DIA);
  const dataDe = (ctx, n) => {
    const s = new Date(ctx.d0 + n * DIA).toISOString();
    return s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4);
  };
  const mesDe = (ctx, n) => {
    const d = new Date(ctx.d0 + n * DIA);
    return d.getUTCFullYear() * 12 + d.getUTCMonth();
  };

  // período de ocorrências que a nota enxerga na referência: a janela de P.janela meses (U12M) cortada pelo que a Crítica tem.
  // lacuna: [primeiro, último dia] entre o fim da Crítica e a referência, que o histórico recente (F1 de 90 dias, NAE, DEC, FEC)
  // não vê; vazia quando a referência está dentro dos dados. cob: a cobertura em meses ("jan a nov/2026, até 09/11").
  // avisos: notas sobre meses da janela (set/2026: registros expurgados como situação de emergência na Crítica)
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const AVISOS = [
    { ini: '2026-09-01', fim: '2026-09-30', txt: 'set/2026: 3.363 registros da Crítica expurgados como situação de emergência; a NAE desse mês pode estar menor.' },
  ];
  function periodo(ctx, P) {
    const ref = diaDe(ctx, P.ref), ini = Math.max(ctx.ocIni, Math.ceil(ref - P.janela * 30.44)), fim = Math.min(ctx.ocFim, ref);
    const m0 = mesDe(ctx, ini), m1 = mesDe(ctx, fim), vazio = fim < ini;
    const txt = vazio ? 'nenhuma ocorrência na janela' : dataDe(ctx, ini).slice(0, 5) + ' a ' + dataDe(ctx, fim) + ' (' + meses(m1 - m0 + 1) + ')';
    let cob = 'nenhuma ocorrência na janela';
    if (!vazio) {
      const di = dataDe(ctx, ini), df = dataDe(ctx, fim), mi = MES[m0 % 12], mf = MES[m1 % 12], ai = Math.floor(m0 / 12), af = Math.floor(m1 / 12);
      const fimMes = mesDe(ctx, fim + 1) !== m1;   // fim é o último dia do mês
      cob = (m0 === m1 ? mf : mi + (ai !== af ? '/' + ai : '') + ' a ' + mf) + '/' + af +
        (di.slice(0, 2) !== '01' ? ', desde ' + di.slice(0, 5) : '') + (fimMes ? '' : ', até ' + df.slice(0, 5));
    }
    const avisos = vazio ? [] : AVISOS.filter((a) => diaDe(ctx, a.ini) <= fim && diaDe(ctx, a.fim) >= ini && diaDe(ctx, a.ini) <= ctx.ocFim).map((a) => a.txt);
    return { ini, fim, txt, cob, avisos, fimTxt: dataDe(ctx, ctx.ocFim), lacuna: ref > ctx.ocFim ? [dataDe(ctx, ctx.ocFim + 1), dataDe(ctx, ref)] : [] };
  }

  // abertura de disjuntor (T1) ou religador (T2) do trecho, ou abrangência do DJ: o defeito está em ponto não identificado da zona
  const deProtecao = (t, o) => o.rg === 2 || (o.rg === 0 && t.c <= 2);

  // (04/12/2026, pedido do dono: "recontar os indicadores a partir da última limpeza") a ÚLTIMA LIMPEZA EFETIVA medida pelos
  // vãos (trechos novos do mapa, dados/trechos/<AL>.js). lv = [[dia, metros], ...]: de cada vão já limpo, o dia da última OS de
  // faixa EXECUTADA nele e os metros do vão; total = metros do trecho (ou da zona). Devolve o dia D mais recente em que os vãos
  // limpos de D em diante cobrem, somados, pelo menos cob (P.cobEfetiva = 50%) do total; null se nunca chegou a isso. É a regra
  // de limpeza efetiva de sempre (uma OS cobrindo ≥ 50%) estendida à soma de OS parciais (como na F5), cada vão contado uma vez
  // (OS repetida no mesmo vão não soma duas vezes). Uma OS pequena e recente não "zera" o trecho: só conta quando, com as
  // outras depois de D, passa de 50%.
  function corteVaos(lv, total, cob) {
    if (!lv || !lv.length || !(total > 0)) return null;
    const a = lv.slice().sort((p, q) => q[0] - p[0]), alvo = (cob == null ? 0.5 : cob) * total - 1e-9;
    let s = 0;
    for (const [d, m] of a) { s += m; if (s >= alvo) return d; }
    return null;
  }
  // os cortes dos trechos novos de um alimentador: rows = [{ t (nome), z (trecho do ativo da zona), m (metros), lv }]. O corte de
  // cada trecho é o MAIS RECENTE entre a última limpeza efetiva dele e a da zona do ativo (a zona inteira: o trecho do ativo e as
  // derivações sem chave abaixo dele). Devolve { lf: [dia | null por trecho], zona: Map(trecho do ativo → dia | null) }
  function cortes(rows, cob) {
    const idx = new Map(rows.map((r, i) => [r.t, i])), zs = new Map();
    rows.forEach((r, i) => { const z = idx.has(r.z) ? r.z : r.t; if (!zs.has(z)) zs.set(z, []); zs.get(z).push(i); });
    const lf = rows.map((r) => corteVaos(r.lv, r.m, cob)), zona = new Map();
    for (const [z, is] of zs) {
      let tot = 0; const lv = [];
      for (const i of is) { tot += rows[i].m || 0; if (rows[i].lv) for (const x of rows[i].lv) lv.push(x); }
      const dz = corteVaos(lv, tot, cob);
      zona.set(z, dz);
      if (dz !== null) for (const i of is) if (lf[i] === null || dz > lf[i]) lf[i] = dz;
    }
    return { lf, zona };
  }
  // a janela do NAE, DEC e FEC de uma zona de ativo (para mostrar): R = avaliar().res, is = os trechos da zona, ih = o do ativo,
  // dz = o corte da zona (cortes().zona), JW = { d0 (ms), fim (dia da referência), jan (dias da janela) }.
  //   z = a última limpeza efetiva da ZONA (ISO), se caiu nos 12 meses; h = a do trecho do ativo (hn = o nome), se mais recente;
  //   t = os outros trechos da zona com limpeza efetiva própria mais recente (ult = a última delas). Nada disso: 12 meses.
  function janelaZona(R, is, ih, dz, JW) {
    const j = { z: null, h: null, hn: '', t: 0, ult: null };
    if (!R || !JW) return j;
    const iso = (n) => new Date(JW.d0 + n * DIA).toISOString().slice(0, 10);
    const zEf = dz != null && JW.fim - dz <= JW.jan ? dz : null;
    let h = null, ult = null;
    for (const i of is) {
      const q = R[i], cj = q && q.f.corteJan;
      if (cj == null || (zEf !== null && cj <= zEf)) continue;
      if (i === ih) h = cj; else { j.t++; if (ult === null || cj > ult) ult = cj; }
    }
    j.z = zEf === null ? null : iso(zEf); j.h = h === null ? null : iso(h); j.hn = ih != null && R[ih] ? R[ih].t.n : ''; j.ult = ult === null ? null : iso(ult);
    return j;
  }
  // "por trecho": a janela do trecho principal é a da zona dele; as outras zonas com limpeza efetiva contam como trechos à parte
  function somaJan(g, z) {
    const j = z.jan; if (!j) return;
    const mx = (d) => { if (d && (!g.ult || d > g.ult)) g.ult = d; };
    if (z.t === z.pr) { g.z = j.z; g.h = j.h; g.hn = j.hn; } else if (j.z || j.h) { g.t++; mx(j.z && j.h ? (j.h > j.z ? j.h : j.z) : j.z || j.h); }
    g.t += j.t; mx(j.ult);
  }
  // o texto: "desde a limpeza de 12/03/2026", "desde a limpeza de 30/04/2026 no T1; o resto da zona: 12 meses" ou "12 meses"
  function janelaTxt(j) {
    if (!j) return '12 meses';
    const br = (d) => d.split('-').reverse().join('/');
    const mais = j.t ? (j.t === 1 ? '1 trecho da zona desde a limpeza dele, em ' : j.t + ' trechos da zona desde a limpeza deles, a última em ') + br(j.ult) : '';
    if (j.z) return 'desde a limpeza de ' + br(j.z) + (mais ? '; ' + mais : '');
    if (j.h) return 'desde a limpeza de ' + br(j.h) + ' no ' + j.hn + (mais ? '; ' + mais : '') + '; o resto da zona: 12 meses';
    return '12 meses' + (mais ? ' (' + mais + ')' : '');
  }
  // curto, para a linha da tabela (ano com 2 dígitos, cabe ao lado do km): "limpeza 12/03/26", "limpeza parcial 30/04/26" ou ""
  function janelaCurta(j) {
    if (!j) return '';
    const br = (d) => d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(2, 4);
    if (j.z) return 'limpeza ' + br(j.z);
    const d = j.h || j.ult;
    return d ? 'limpeza parcial ' + br(j.h && j.ult ? (j.h > j.ult ? j.h : j.ult) : d) : '';
  }

  function avaliar(ctx, T, P, flags) {
    const ref = diaDe(ctx, P.ref), janela = P.janela * 30.44, per = periodo(ctx, P);
    const plano = new Set(P.planoPolos);
    const ga = flags.ga, noPlano = flags.plano;

    // 1. fatos por trecho na data de referência
    const F = ctx.trechos.map((t) => {
      let ult = null, bloq = null, cart = null, parcial = null, soma3 = 0, nSoma3 = 0;
      for (const [d, s, f, cod] of t.os) {
        if (d > ref) continue;
        if (s === 1) {
          if (f >= P.cobEfetiva && (ult === null || d > ult)) ult = d;
          if (f >= 0.01 && ref - d <= P.t1Anos * 365.25) { soma3 += f; nSoma3++; }   // regra F5: OS executadas no período, somadas
          if (f >= 0.01 && (!parcial || d > parcial.d)) parcial = { d, f };   // OS sem cobertura no trecho (0%) não é "parcial"
          if (f >= P.cobBloqueio && ref - d <= P.carencia[t.c] * 30.44 && (!bloq || d > bloq.d)) bloq = { d, cod, f };
        } else if (f >= 0.3 && (!cart || f > cart.f)) cart = { d, cod, f };
      }
      // NAE, DEC e FEC contam só as ocorrências da janela POSTERIORES à última limpeza efetiva (a do mesmo dia sai: a limpeza
      // costuma ser a resposta a ela): as de antes já foram tratadas. A última limpeza efetiva é a OS executada cobrindo ≥ 50%
      // do trecho (ult) ou, nos trechos novos do mapa, o corte pelos vãos (t.lf, de cortes(): soma de OS parciais e a zona do
      // ativo), o mais recente dos dois. Sem limpeza efetiva, a janela inteira (12 meses).
      // Clientes por evento, meses com evento e eventos nos últimos 90 dias (regras F1 e F4) usam a janela inteira.
      const corte = Number.isFinite(t.lf) && (ult === null || t.lf > ult) ? t.lf : ult;
      // DEC e FEC: a contribuição de cada ocorrência no DEC (horas) e no FEC (interrupções) do conjunto ANEEL, pela Crítica
      // (t.dfc, mesma ordem de t.oc). Expurgada como situação de emergência (t.exp): 0, como no indicador oficial (nExp).
      // null = ocorrência não achada na Crítica: conta 0 e entra em nSem ("sem dado")
      const dfc = t.dfc, exp = t.exp;
      let n = 0, dec = 0, fec = 0, nSem = 0, nExp = 0, nJan = 0, n90 = 0, posBloq = 0, cliMax = 0;
      const meses = new Set(), usadas = [];
      for (let ix = 0; ix < t.oc.length; ix++) {
        const [d, cons, dur, col, rg] = t.oc[ix];
        const age = ref - d;
        if (age < 0 || age > janela) continue;
        const pre = corte !== null && d <= corte;
        const ex = !!(exp && exp.has(ix)), x = dfc && !ex ? dfc[ix] || null : null;
        if (!pre) {
          n++;
          if (ex) nExp++;
          else if (x) { dec += x[0]; fec += x[1]; } else if (dfc) nSem++;
        }
        nJan++;
        if (age <= 90) n90++;
        if (bloq && d >= bloq.d) posBloq++;
        meses.add(mesDe(ctx, d));
        if (cons > cliMax) cliMax = cons;
        usadas.push({ d, cons, dur, col, rg, pre, ex, dh: ex ? 0 : x ? x[0] : null, fc: ex ? 0 : x ? x[1] : null });
      }
      // corteJan: o corte que mexe na janela (a limpeza efetiva caiu dentro dos 12 meses); null = a janela inteira
      const corteJan = corte !== null && ref - corte <= janela ? corte : null;
      return { ult, corte, corteJan, parcial, soma3, nSoma3, bloq, cart, n, dec, fec, nSem, nExp, nJan, n90, posBloq, meses: meses.size, cliMax, usadas };
    });
    // DEC e FEC sem dado: sem o arquivo por ocorrência, ou com todas as ocorrências que contam não achadas na Crítica
    const semDfc = (f, t) => !ctx.dfc || (f.n > 0 && f.nSem === f.n) || (t.oc.length > 0 && t.dfc && !t.dfc.length);

    // 2. referência da rodada, calculada sobre a rede toda (não muda com filtro): clientes típicos de cada classe, para trecho sem evento
    const med = { cli: {} };
    for (const c of [1, 2, 3]) {
      med.cli[c] = Math.round(quantil(F.filter((f, i) => ctx.trechos[i].c === c && f.cliMax > 0).map((f) => f.cliMax), 0.5));
    }
    // 3. nota, regras e faixa
    const res = ctx.trechos.map((t, i) => {
      const f = F[i], eGA = P.usa.ga && ga.has(t.i), ePlano = plano.has(t.reg) || noPlano.has(t.i);
      // UCs ligadas dos trafos do trecho e dos que saem dele (planilha UC por trafo); alimentador sem a planilha usa os clientes
      // por evento da Crítica. Trecho que não está na planilha do seu alimentador fica "sem dado" (vale 0), não "0 UCs"
      const ucAl = ctx.ucs && ctx.ucs[t.al], uc = ucAl ? ucAl[t.n] || null : null;
      // situação da limpeza de faixa: vence na última limpeza efetiva + ciclo da classe (T1 3, T2 4, T3 5 anos).
      // Sem limpeza efetiva registrada é "sem registro": não há data para vencer, então não se inventa vencimento
      const semReg = f.ult === null;
      const vence = semReg ? null : Math.round(f.ult + P.ciclo[t.c] * 365.25), faltam = semReg ? 0 : vence - ref;
      const vencida = !semReg && faltam < 0, aVencer = !semReg && !vencida && faltam <= P.aVencer * 30.44;
      const situacao = semReg ? 'sem registro' : vencida ? 'vencida' : aVencer ? 'vence em até ' + meses(P.aVencer) : 'em dia';
      const limpeza = { situacao, vence, vencida, aVencer, semReg };

      // valor cru de cada critério no trecho: x, st (real, est = estimado, falta = sem dado). O texto do extrato (dado e obs)
      // só é montado quando a ficha ou a justificativa pede (textos), para a abertura ser rápida
      const sem = semDfc(f, t);
      const v = {
        nae: { x: f.n, st: 'real' },
        dec: { x: f.dec, st: sem ? 'falta' : 'real' },
        fec: { x: f.fec, st: sem ? 'falta' : 'real' },
        img: t.lente ? { x: t.lente, st: 'real' } : { x: 0, st: 'falta' },
        ma: t.ma > 0 ? { x: t.ma, st: 'real' } : { x: 0, st: 'falta' },
        seg: t.seg > 0 ? { x: t.seg, st: 'real' } : { x: 0, st: 'falta' },
        cli: uc ? { x: uc[1], st: 'real', uc } : ucAl ? { x: 0, st: 'falta', fora: true }
          : f.cliMax > 0 ? { x: f.cliMax, st: 'real' } : { x: med.cli[t.c], st: 'est' },
      };

      // nota = soma de peso × valor (Clientes por mil UCs, só ligado); confiança = parte dos pesos que vem de dado real
      // (estimado conta metade, sem dado não conta)
      let score = 0, conf = 0, pesoTot = 0;
      const pts = {}, segs = { imp: 0, his: 0, man: 0 };
      for (const c of CRIT) {
        const liga = !c.opc || P.usa[c.k], w = liga ? pesoDe(T, t, c.k) : 0, x = v[c.k];
        const p = w * (c.mil ? x.x / 1000 : x.x);
        pts[c.k] = p; score += p; segs[c.b] += p;
        pesoTot += w; conf += w * (x.st === 'real' ? 1 : x.st === 'est' ? 0.5 : 0);
      }
      const regras = [];
      let piso = 4, fila = 'Preventiva', status = 'Elegível', bonus = 0, bonusT1 = 0;
      if (ePlano) {
        bonus = Math.max(0, P.bonus);
        score += bonus;
        regras.push({ id: 'A1', tipo: 'aumento', txt: 'Incluído no plano climático: +' + fmtP(bonus) + ' na nota' });
      }
      if (f.bloq) {
        if (f.posBloq > 0) regras.push({ id: 'L2', tipo: 'alerta', txt: 'Reincidência após a limpeza de ' + dataDe(ctx, f.bloq.d) + ' (' + qtd(f.posBloq, 'evento', 'eventos') + '): investigar a causa antes de repetir o serviço' });
        else {
          status = 'Executado recentemente';
          regras.push({ id: 'B1', tipo: 'bloqueio', txt: 'Limpeza executada em ' + dataDe(ctx, f.bloq.d) + ' cobrindo ' + pct(f.bloq.f) + ' do trecho (carência T' + t.c + ' = ' + meses(P.carencia[t.c]) + ')' });
        }
      }
      if (f.cart && status === 'Elegível') {
        status = 'Em carteira';
        regras.push({ id: 'B2', tipo: 'bloqueio', txt: 'OS aberta ' + f.cart.cod + ' já cobre ' + pct(f.cart.f) + ' do trecho' });
      }
      // F5 (Ranking de faixa, 16/11/2026): T1 sem limpeza nos últimos P.t1Anos anos da referência fica no mínimo P1 e vai ao topo
      // do ranking (entre si, pela nota). Conta como limpeza a OS executada cobrindo ≥ P.cobEfetiva do trecho ou as OS executadas
      // no período que, somadas (f.soma3), cubram ≥ P.cobEfetiva (decisão do dono, 16/11). T1 com menos de P.t1KmMin km fica fora.
      const anosTxt = fmtP(P.t1Anos) + (P.t1Anos === 1 ? ' ano' : ' anos');
      const limpo = (f.ult !== null && ref - f.ult <= P.t1Anos * 365.25) || f.soma3 >= P.cobEfetiva;
      const kmMin = P.t1KmMin ?? 0.5;   // validação gravada antes de 16/11 não tem t1KmMin
      const topo = t.c === 1 && !limpo && t.km >= kmMin;
      if (topo) {
        piso = 1;
        bonusT1 = Math.max(0, P.t1Bonus ?? 3);   // o "+3" da planilha (validação antiga não tem t1Bonus)
        score += bonusT1; segs.man += bonusT1;
        const somaTxt = f.nSoma3 ? '; ' + (f.nSoma3 === 1 ? 'a OS executada nos últimos ' + anosTxt + ' cobre ' : 'as ' + f.nSoma3 + ' OS executadas nos últimos ' + anosTxt + ' somam ') + pct(Math.min(1, f.soma3)) : '';
        regras.push({ id: 'F5', tipo: 'piso', txt: (f.ult === null ? 'T1 sem limpeza efetiva registrada (nenhuma OS executada cobrindo ≥ ' + pct(P.cobEfetiva) + ' do trecho' + (f.parcial && !f.nSoma3 ? '; a última parcial, em ' + dataDe(ctx, f.parcial.d) + ', cobriu ' + pct(f.parcial.f) : '') + somaTxt + ')' : 'T1 com a última limpeza efetiva em ' + dataDe(ctx, f.ult) + ', há mais de ' + anosTxt + (somaTxt ? ' (' + somaTxt.slice(2) + ')' : '')) + ': ' + (bonusT1 ? '+' + fmtP(bonusT1) + ' na nota (como na planilha), ' : '') + 'mínimo P1 e topo do ranking' });
      } else if (t.c === 1 && !limpo) {
        regras.push({ id: 'Q6', tipo: 'alerta', txt: 'T1 de ' + fmtN(t.km * 1000) + ' m sem limpeza nos últimos ' + anosTxt + ': fora da regra F5 (T1 com menos de ' + fmtP(kmMin) + ' km segue pela nota)' });
      }
      if (t.c === 1 && (f.meses >= 3 || f.n90 >= 2)) {
        piso = 1;
        regras.push({ id: 'F1', tipo: 'piso', txt: 'T1 com recorrência (' + meses(f.meses) + ' com evento, ' + f.n90 + ' nos últimos 90 dias' + (per.lacuna.length ? ', com a Crítica só até ' + per.fimTxt : '') + '): mínimo P1 e análise de causa' });
      } else if (f.meses >= 4) {
        piso = Math.min(piso, 2);
        regras.push({ id: 'F4', tipo: 'piso', txt: 'Recorrência em ' + f.meses + ' meses: mínimo P2' });
      }
      if (eGA) {
        piso = Math.min(piso, 2);
        regras.push({ id: 'F2', tipo: 'piso', txt: 'Clientes Grupo A no trecho: mínimo P2' });
      }
      const fScore = score >= P.lim.p1 ? 1 : score >= P.lim.p2 ? 2 : score >= P.lim.p3 ? 3 : 4;
      const faixa = Math.min(fScore, piso);
      score = Math.round(score * 1e6) / 1e6;
      const confR = pesoTot ? conf / pesoTot : 1;
      if (confR < 0.6 && faixa <= 2) regras.push({ id: 'Q1', tipo: 'alerta', txt: 'Confiança ' + fmt1(10 * confR) + ' de 10: confirmar em inspeção antes de programar' });
      if (t.km < 0.5 && f.nJan > 0) regras.push({ id: 'Q4', tipo: 'alerta', txt: 'Trecho curto (' + fmtN(t.km * 1000) + ' m) com ' + qtd(f.nJan, 'ocorrência', 'ocorrências') + ': confirmar o local da falha antes de programar' });
      if (t.cf === 'revisar') regras.push({ id: 'Q3', tipo: 'alerta', txt: 'Segmentação deste trecho está marcada para revisão no cadastro' });
      if (ctx.excecao.has(t.al)) regras.push({ id: 'Q5', tipo: 'alerta', txt: 'Alimentador dividido por exceção em 16/10/2026 (GIS sem as chaves fechadas): poucos trechos e longos, a NAE por trecho é pouco confiável; confirmar em campo' });
      return { t, f, v, pts, situacao, limpeza, score, segs, bonus, bonusT1, CH: segs.imp + segs.his, UA: segs.man + bonus, conf: confR, faixa, fScore, piso, fila, status, regras, topo };
    });
    const ordemStatus = { 'Elegível': 0, 'Em carteira': 1, 'Executado recentemente': 2 };
    // T1 da regra F5 antes de todos os demais (dentro da mesma situação), depois faixa e nota
    const ranked = res.slice().sort((a, b) => ordemStatus[a.status] - ordemStatus[b.status] || b.topo - a.topo || a.faixa - b.faixa || cmpNota(a, b));
    let k = 0;
    for (const r of ranked) r.pos = r.status === 'Elegível' ? ++k : null;
    return { res, ranked, med, ref, per };
  }

  // texto do extrato da ficha (dado e obs de cada critério) e da limpeza; montado sob demanda e guardado no próprio resultado
  const S_GA = (r) => r.regras.some((g) => g.id === 'F2');
  function textos(ctx, r, P) {
    if (r.txt) return r.txt;
    const t = r.t, f = r.f, v = r.v, L = r.limpeza;
    const antes = f.nJan - f.n, prot = f.usadas.filter((o) => !o.pre && deProtecao(t, o)).length;
    const origem = !L.semReg ? 'última limpeza em ' + dataDe(ctx, f.ult)
      : f.parcial ? 'nenhuma limpeza cobrindo ≥ ' + pct(P.cobEfetiva) + ' do trecho desde ' + dataDe(ctx, ctx.osInicio) + ' (última parcial em ' + dataDe(ctx, f.parcial.d) + ', ' + pct(f.parcial.f) + ')'
      : 'nenhuma OS de limpeza executada desde ' + dataDe(ctx, ctx.osInicio);
    const ciclo = 'ciclo T' + t.c + ' = ' + P.ciclo[t.c] + ' anos';
    // DEC e FEC: o que não conta (expurgada, sem dado) vai junto do extrato
    const notas = [f.nExp ? qtd(f.nExp, 'expurgada (situação de emergência): não conta', 'expurgadas (situação de emergência): não contam') + ' no DEC/FEC' : '',
      f.nSem ? qtd(f.nSem, 'ocorrência sem dado na Crítica conta 0', 'ocorrências sem dado na Crítica contam 0') : ''].filter(Boolean);
    const semD = v.dec.st === 'falta', obsDF = (ind) => (!ctx.dfc || !f.n ? '' : ['contribuição das ocorrências no ' + ind + ' do conjunto ANEEL, pela Crítica', ...notas].join(' · '));
    const cli = v.cli.uc ? qtd(v.cli.uc[1], 'UC ligada', 'UCs ligadas') + ' nos trafos do trecho e a jusante' + (v.cli.uc[1] !== v.cli.uc[0] ? ' (' + fmtN(v.cli.uc[0]) + ' nos do próprio trecho)' : '')
      : v.cli.fora ? 'sem dado: trecho fora da planilha UC por trafo'
      : v.cli.st === 'real' ? qtd(f.cliMax, 'cliente', 'clientes') + ' no maior evento'
      : (f.nJan > 1 ? 'eventos sem clientes registrados' : f.nJan ? 'evento sem clientes registrados' : 'sem evento') + ': típico de T' + t.c + ', ' + qtd(v.cli.x, 'cliente', 'clientes');
    const d = {
      nae: [f.n ? qtd(f.n, 'ocorrência', 'ocorrências') + ' em ' + nf2.format(t.km) + ' km' : 'nenhuma ocorrência',
        [prot ? fmtN(prot) + ' de ' + fmtN(f.n) + ' por disjuntor ou religador: defeito em ponto desconhecido da zona' : '',
          antes ? qtd(antes, 'ocorrência anterior', 'ocorrências anteriores') + ' à última limpeza não ' + (antes === 1 ? 'conta' : 'contam') : ''].filter(Boolean).join(' · ')],
      dec: [!ctx.dfc ? 'sem dado: DEC por ocorrência não carregado' : semD && f.n ? 'sem dado na Crítica' : f.dec > 0 ? fmtH(f.dec) + ' h de DEC do conjunto' : f.n ? 'nenhuma contribuição no DEC' : 'nenhuma ocorrência', obsDF('DEC')],
      fec: [!ctx.dfc ? 'sem dado: FEC por ocorrência não carregado' : semD && f.n ? 'sem dado na Crítica' : f.fec > 0 ? fmtH(f.fec) + ' interrupções de FEC do conjunto' : f.n ? 'nenhuma contribuição no FEC' : 'nenhuma ocorrência', obsDF('FEC')],
      img: [t.lente ? 'nota ' + t.lente + ' de 4 no ' + t.al : ctx.img ? 'sem dado: alimentador sem Lente de imagem na planilha' : 'sem dado: Lente de imagem não carregada',
        t.lente ? 'risco de imagem do alimentador (planilha RANKING_FAIXA_APP, aba Lente de imagem); 4 = maior' : ''],
      cli: [cli, ''],
      ma: [t.ma > 0 ? 'nota ' + t.ma : 'sem dado: Lente de Meio Ambiente por ativo só no mapa', ''],
      seg: [t.seg > 0 ? 'nota ' + t.seg : 'sem dado: Lente de Segurança por ativo só no mapa', ''],
      ga: [S_GA(r) ? 'tem (marcado neste teste): mínimo P2 (regra F2)' : 'sem dado na base (marque na ficha, em Testar exceções)', ''],
      limp: [L.semReg ? 'sem registro de limpeza efetiva' : (L.vencida ? 'vencida em ' : L.aVencer ? 'vence em ' : 'em dia, vence em ') + dataDe(ctx, L.vence), origem + (L.semReg ? '' : ' · ' + ciclo)],
    };
    r.txt = { d, origem, prot };
    return r.txt;
  }

  function justificar(ctx, r, P, T) {
    const t = r.t, f = r.f, partes = [];
    partes.push(t.id + ' (T' + t.c + ', ' + fmtKm(t.km) + ' km, ' + t.mun + ', regional ' + t.reg + ', polo ' + t.polo + ').');
    partes.push('Prioridade P' + r.faixa + ' com nota ' + fmtV(r.score) + '.');
    if (r.faixa < r.fScore) partes.push('A nota sozinha daria P' + r.fScore + '; a faixa subiu por regra.');
    const lin = CRIT.filter((c) => r.pts[c.k] > 0).map((c) => c.curto + ' ' + fmtV(r.pts[c.k]) + ' (' + fmtP(pesoDe(T, t, c.k)) + ' × ' + valor(c.k, r.v[c.k].x) + (r.v[c.k].st === 'est' && c.k === 'cli' ? ', típico de T' + t.c : '') + ')');
    if (r.bonusT1 > 0) lin.push('T1 da regra F5 +' + fmtP(r.bonusT1));
    if (r.bonus > 0) lin.push('plano climático +' + fmtP(r.bonus));
    partes.push(lin.length ? 'Nota: ' + lin.join('; ') + '.' : 'Nenhum critério somou na nota.');
    const per = periodo(ctx, P), X = textos(ctx, r, P);
    if (f.nJan) partes.push('Histórico: ' + qtd(f.nJan, 'ocorrência', 'ocorrências') + ' por vegetação de ' + per.txt + ', em ' + qtd(f.meses, 'mês', 'meses diferentes') + (X.prot ? '; ' + fmtN(X.prot) + ' por disjuntor ou religador' : '') + (f.nJan > f.n ? '; ' + qtd(f.nJan - f.n, 'anterior', 'anteriores') + ' à última limpeza, fora do NAE, DEC e FEC' : '') + '.');
    else partes.push('Histórico: nenhuma ocorrência por vegetação de ' + per.txt + '.');
    if (f.nExp) partes.push(qtd(f.nExp, 'ocorrência expurgada', 'ocorrências expurgadas') + ' como situação de emergência: ' + (f.nExp === 1 ? 'não conta no DEC/FEC (conta no NAE).' : 'não contam no DEC/FEC (contam no NAE).'));
    if (f.nSem) partes.push(qtd(f.nSem, 'ocorrência sem dado', 'ocorrências sem dado') + ' de DEC e FEC na Crítica (contam 0).');
    if (t.sol) {
      const s0 = t.sol[0];
      partes.push('Solicitações: ' + fmtN(t.sol.length) + (s0.criado ? ', a mais recente em ' + s0.criado.split('-').reverse().join('/') : '') + (s0.prio ? ' (' + s0.prio + ')' : '') + '.');
    }
    const uc = r.v.cli.uc;
    if (r.v.cli.fora) partes.push('Impacto: sem dado de UCs (trecho fora da planilha UC por trafo).');
    else if (uc) partes.push('Impacto: ' + qtd(uc[1], 'UC ligada', 'UCs ligadas') + ' nos trafos do trecho e a jusante' + (f.cliMax ? '; maior evento da Crítica: ' + qtd(f.cliMax, 'cliente', 'clientes') : '') + '.');
    else if (f.cliMax) partes.push('Impacto: até ' + qtd(f.cliMax, 'cliente desligado', 'clientes desligados') + ' por evento.');
    const L = r.limpeza;
    partes.push(L.semReg ? 'Limpeza de faixa sem registro (' + X.origem + ').' : 'Limpeza de faixa ' + L.situacao + ' (' + (L.vencida ? 'venceu' : 'vence') + ' em ' + dataDe(ctx, L.vence) + '; ' + X.origem + ').');
    for (const g of r.regras) partes.push('[' + g.id + '] ' + g.txt + '.');
    return partes.join(' ');
  }

  function hav(la1, lo1, la2, lo2) {
    const r = Math.PI / 180, dla = (la2 - la1) * r, dlo = (lo2 - lo1) * r;
    const h = Math.sin(dla / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin(dlo / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(h));
  }

  /* Criticidade primeiro: o líder de cada pacote é o próximo trecho elegível do ranking. Vizinhos entram por
     proximidade; os de faixa inferior (aproveitamento) ficam limitados a uma fração da capacidade do pacote. */
  function pacotes(ctx, ranked, o) {
    const pool = ranked.filter((r) => r.status === 'Elegível' && r.faixa <= 3 && (o.polo === 'todos' || r.t.reg === o.polo));
    const usado = new Set(), out = [];
    for (const lider of pool) {
      if (out.length >= o.max) break;
      if (usado.has(lider.t.i)) continue;
      usado.add(lider.t.i);
      const pk = { lider, membros: [{ r: lider, aprov: false, dist: 0 }], km: lider.t.km, kmAprov: 0 };
      const cands = [];
      for (const c of pool) {
        if (usado.has(c.t.i) || c.t.reg !== lider.t.reg || c.score < o.scoreMin) continue;
        const d = hav(lider.t.la, lider.t.lo, c.t.la, c.t.lo);
        if (d <= o.raio) cands.push({ c, d });
      }
      cands.sort((a, b) => a.c.faixa - b.c.faixa || a.d - b.d);
      for (const { c, d } of cands) {
        if (pk.km + c.t.km > o.cap) continue;
        const aprov = c.faixa > lider.faixa;
        if (aprov && pk.kmAprov + c.t.km > o.limAprov * o.cap) continue;
        pk.membros.push({ r: c, aprov, dist: d });
        pk.km += c.t.km;
        if (aprov) pk.kmAprov += c.t.km;
        usado.add(c.t.i);
      }
      const a = ctx.alims[lider.t.a], bla = a[5], blo = a[6];
      let ind = 0;
      for (const m of pk.membros) ind += 2 * hav(bla, blo, m.r.t.la, m.r.t.lo);
      const rest = pk.membros.slice();
      let cla = bla, clo = blo, rota = 0;
      while (rest.length) {
        let bi = 0, bd = Infinity;
        rest.forEach((m, j) => { const dd = hav(cla, clo, m.r.t.la, m.r.t.lo); if (dd < bd) { bd = dd; bi = j; } });
        rota += bd; cla = rest[bi].r.t.la; clo = rest[bi].r.t.lo; rest.splice(bi, 1);
      }
      rota += hav(cla, clo, bla, blo);
      Object.assign(pk, { deslInd: ind * o.fator, deslPac: rota * o.fator, base: a[2], equipe: a[4] });
      out.push(pk);
    }
    return { pacotes: out, elegiveis: pool.length };
  }

  /* Teste retroativo: ranking calculado só com o que se sabia na data de corte, comparado com as ocorrências
     que aconteceram depois dela. */
  function retroativo(ctx, T, P, corte, fim) {
    const Pc = Object.assign({}, P, { ref: corte, planoPolos: [] });
    const { res } = avaliar(ctx, T, Pc, { ga: new Set(), plano: new Set() });
    const c0 = diaDe(ctx, corte), c1 = diaDe(ctx, fim);
    const futO = res.map((r) => r.t.oc.filter((o) => o[0] > c0 && o[0] <= c1));
    const fut = futO.map((l) => l.length);
    const futH = futO.map((l) => l.reduce((s, o) => s + (o[1] * o[2]) / 60, 0));
    const total = fut.reduce((s, x) => s + x, 0), totalH = futH.reduce((s, x) => s + x, 0);
    const kmTot = res.reduce((s, r) => s + r.t.km, 0);
    const passado = res.map((r) => r.f.nJan);
    const capt = (ordem, frac) => {
      const n = Math.round(res.length * frac);
      let oc = 0, km = 0, h = 0;
      for (let j = 0; j < n; j++) { oc += fut[ordem[j]]; h += futH[ordem[j]]; km += res[ordem[j]].t.km; }
      return { oc: total ? oc / total : 0, chi: totalH ? h / totalH : 0, km: km / kmTot, n };
    };
    const idx = res.map((_, i) => i);
    const porScore = idx.slice().sort((a, b) => cmpNota(res[a], res[b]));
    const porNae = idx.slice().sort((a, b) => passado[b] - passado[a] || res[b].t.km - res[a].t.km);
    const porKm = idx.slice().sort((a, b) => res[b].t.km - res[a].t.km);
    const linhas = [0.01, 0.05, 0.1].map((q) => ({ q, score: capt(porScore, q), nae: capt(porNae, q), km: capt(porKm, q) }));
    return { total, totalH, linhas, n: res.length };
  }

  return { CRIT, BLOCOS, PESOS, GRUPOS, CHAVE_PESOS, pesosNavegador, gravaPesos, editados, pesoDe, VERSAO, parametrosPadrao, preparar, avaliar, corteVaos, cortes, janelaZona, somaJan, janelaTxt, janelaCurta, textos, periodo, deProtecao, justificar, pacotes, retroativo, valor, dataDe, diaDe, fmtN, fmt1, fmtP, fmtD, fmtH, fmtV, fmtKm, pct, qtd };
})();
if (typeof window !== 'undefined') window.VERA = VERA;
if (typeof module !== 'undefined') module.exports = VERA;
