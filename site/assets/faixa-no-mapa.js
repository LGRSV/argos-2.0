// Seleção de faixa (Ctrl+M, ⌘M no Mac) NO MESMO mapa do satélite, com o alimentador aberto (alimentador-no-mapa.js).
// (02/12, pedido do dono: "Ctrl+M pra selecionar os trechos parou de funcionar") Antes, o alimentador abria a página dele num
// quadro e nela o Ctrl+M escolhia os trechos da limpeza de faixa. No mapa unificado esse modo não existia. Em vez de
// reescrever, este arquivo só prepara o ambiente e carrega, sob demanda, o código da página antiga:
//   - modo-faixa-rascunho.js: clicar no trecho escolhe e tira; "Parte" (S) e "Do ativo" (A: do ativo ao fim do trecho, ou
//     de um ativo a outro pelo caminho mais curto com Leve/Pesada: ligar e clicar no início e no fim); Leve (L) e Pesada (P)
//     com os km somados; alças para encurtar e esticar; Ctrl+Z / Ctrl+Y; faixas salvas no navegador (salvar, abrir, apagar,
//     exportar e importar); e o painel compacto com tudo isso. Ele recebe o mapa Leaflet do satélite, os dados do
//     alimentador (D, os mesmos de alimentadores/<COD>/dados.js, já lidos por alimentador-no-mapa.js) e a caixa do mapa
//     por window.__faixaEnv (nada de quadro e de segundo mapa);
//   - croqui-rascunho.js (só quando "Baixar croqui" é tocado): o croqui de limpeza de faixa (Excel do modelo, KMZ) já com os
//     trechos escolhidos e os km de Leve (Expedita) e Pesada (Convencional);
//   - alimentadores/<COD>/chaves.js e ativos.js: as chaves e os transformadores para o "Do ativo".
// Fora do código antigo ficam: o modo manutenção (Ctrl+I) e abrir a rede de um vizinho de dentro do modo. (15/12) Os botões
// "Relatório de manutenção" e "Relatório de faixa" do painel voltaram: carregaRel() carrega relatorio-manutencao.js com o
// D e a pasta do alimentador aberto.
// (04/12, pedido do dono: o Ctrl+M nos trechos NOVOS) O alimentador aberto no mapa vem de dados/trechos/<COD>.js (a
// classificação de hoje, D.unificado), não do dados.js do ARGOS 1.0. O código antigo lia campos que só o dados.js antigo
// tinha (inicio_lat/inicio_lon, cor, fim/fim_pts, zona, dist_inicio, os municípios por trecho) e os postes em texto: sem
// eles o "Do ativo" partia do lugar errado, o croqui quebrava e os transformadores do ativos.js puxavam o trecho pelo nome
// antigo. paraAntigo(D) monta, a partir do arquivo novo, o formato que o código antigo espera — os MESMOS trechos, nomes,
// classes, km e vãos (na mesma ordem: a reclassificação da seleção usa os índices dos vãos do painel). A página antiga
// (alimentadores/<COD>/) continua com o dados.js dela.
// (04/12) Dois ou mais alimentadores abertos (chips): o Ctrl+M vale para o ATIVO (o do painel). Clicar numa linha de outro
// alimentador aberto (mais perto que a do ativo) troca o ativo para ele e já escolhe o trecho clicado; a seleção do
// anterior fica salva (Salvas) e volta sozinha quando ele for o ativo de novo. Trocar o ativo pelo chip com o Ctrl+M
// ligado faz o mesmo (o modo segue o ativo).
// Ligar: o mapa do alimentador passa para a vista Rede (T1, T2 e T3 nas cores de sempre, como na página antiga) e, ao sair,
// volta para a que estava. A instância é por alimentador: o escolhido fica guardado enquanto ele estiver aberto; trocar de
// alimentador ou fechar tira a instância (com Leve/Pesada marcado, salva a faixa antes).
// window.ARGOS_FAIXAMAPA = {cria(ctx)} → {liga(), sai(), ativo(), fecha(), confere(), teste()}
//   ctx: map, L, caixa (onde o painel e a pílula entram), MAC, atual() → {cod, D} | null, modo(), pedeModo(m), repinta(),
//   abreAl(cod), aviso(txt); (com chips) outroEm(ll, px) → {cod, j, nome, m, d} | null (o vão de outro alimentador aberto
//   perto do ponto), ativaAl(cod) (faz dele o ativo), temAl(cod)
(function () {
  'use strict';
  if (window.ARGOS_FAIXAMAPA) return;
  const eu = document.currentScript;
  const RAIZ = new URL('../', eu.src).href, AST = RAIZ + 'assets/', VER = '20261215a';
  const script = src => new Promise((ok, erro) => {
    const s = document.createElement('script');
    s.src = src; s.onload = () => { s.remove(); ok(); }; s.onerror = () => { s.remove(); erro(new Error(src)); };
    document.head.append(s);
  });
  const tem = nome => Object.prototype.hasOwnProperty.call(window, nome);
  const esp = ms => new Promise(r => setTimeout(r, ms));

  // o que o modo antigo posiciona e pinta pelas variáveis da página antiga, e onde o mapa unificado tem outra coisa
  const CSS = `
.sat-to .mt-mapa>.fx-pill,.sat-to .mt-mapa>.fx-ajuda,.sat-to .mt-mapa>.fx-dash,.sat-to .mt-mapa>.fx-salvas,.sat-to .mt-mapa>.fx-outro{opacity:1!important;pointer-events:auto!important}
.sat-to .mt-mapa>.fx-dica{opacity:1!important}
.mt-mapa .fx-entrada,.mt-mapa .fx-entrada2{display:none!important}
.mt-mapa.fx-modo .st-balao{display:none!important}
.mt-mapa :is(.fx-pill,.fx-dash,.fx-salvas,.fx-ajuda,.fx-outro) svg{min-height:0;max-height:none;margin:0;max-width:none}
.mt-mapa .fx-dash .fx-mn{display:none!important}
.mt-mapa .fx-pill{top:var(--st-lado-fim,122px);left:12px;transform:none;max-width:min(640px,calc(100% - 460px));z-index:2000}
.mt-mapa .fx-ajuda{top:calc(var(--st-lado-fim,122px) + 50px);left:12px;transform:none;z-index:2000}
.mt-mapa .fx-dash{left:12px;bottom:64px;z-index:2000}
.mt-mapa .fx-salvas{top:calc(var(--st-lado-fim,122px) + 50px);right:auto;left:12px;z-index:2002}
.mt-mapa .fx-outro,.mt-mapa .fx-dica{z-index:2001}
@media (max-width:700px){.mt-mapa .fx-pill{top:auto;bottom:12px;left:12px;right:12px;max-width:none}.mt-mapa .fx-dash{bottom:70px}.mt-mapa .fx-ajuda{top:auto;bottom:70px}}
`;

  // ---------- os trechos novos no formato do dados.js antigo (o que modo-faixa-rascunho.js e croqui-rascunho.js leem) ----------
  const COR_Z = { 1: '#3b82f6', 2: '#22c55e', 3: '#facc15' };   // as de alimentador.js (prepara)
  const TIPO_N = { RL: '79', FU: '03' };                          // os códigos de tipo do dados.js antigo
  const semAc = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const titulo = s => String(s || '').toLowerCase().replace(/(^|\s)(\S)/g, (x, a, b) => a + b.toUpperCase()).replace(/\b(Do|Da|De|Dos|Das)\b/g, x => x.toLowerCase());
  const adaptados = new WeakMap();
  function paraAntigo(D) {
    if (!D || !D.unificado || !Array.isArray(D.trechos) || !Array.isArray(D.vaos)) return D;   // o dados.js antigo: como está
    const ja = adaptados.get(D);
    if (ja) return ja;
    const T0 = D.trechos, n = T0.length;
    // vãos: os mesmos, na mesma ordem, com os postes em texto (o dados.js antigo e o inicio_poste dos trechos são texto)
    const V = D.vaos.map(v => { const w = v.slice(); w[6] = String(v[6]); w[7] = String(v[7]); return w; });
    const pos = new Map(), deT = Array.from({ length: n }, () => []), grau = Array.from({ length: n }, () => new Map());
    const viz = new Map(), liga = (a, b, m) => { let l = viz.get(a); if (!l) viz.set(a, l = []); l.push([b, m]); };
    V.forEach((v, j) => {
      pos.set(v[6], [v[0], v[1]]); pos.set(v[7], [v[2], v[3]]);
      const t = v[4];
      if (deT[t]) { deT[t].push(j); const g = grau[t]; g.set(v[6], (g.get(v[6]) || 0) + 1); g.set(v[7], (g.get(v[7]) || 0) + 1); }
      liga(v[6], v[7], v[8]); liga(v[7], v[6], v[8]);
    });
    // distância pela rede do disjuntor até cada poste (a árvore a partir do DJ; para ordenar os inícios no croqui)
    const dj = (D.principais || []).find(a => a.t === 'DJ'), raiz = String((dj && dj.poste) || (T0[0] && T0[0].inicio_poste) || '');
    const dist = new Map();
    if (viz.has(raiz)) {
      dist.set(raiz, 0);
      const pilha = [raiz];
      while (pilha.length) {
        const p = pilha.pop(), d = dist.get(p);
        for (const [q, m] of viz.get(p) || []) if (!dist.has(q)) { dist.set(q, d + m); pilha.push(q); }
      }
    }
    const filhos = new Map(), comecaEm = new Map();
    T0.forEach((t, i) => {
      if (t.pai != null) { let l = filhos.get(t.pai); if (!l) filhos.set(t.pai, l = []); l.push(t.nome); }
      const p = String(t.inicio_poste);
      if (!comecaEm.has(p)) comecaEm.set(p, []);
      comecaEm.get(p).push(i);
    });
    const d2 = (a, b) => (a[0] - b[0]) ** 2 + ((a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180)) ** 2;
    // municípios: o do trecho (loc, o nome) com o código do IBGE de window.MUN (o mapa dos municípios), como no dados.js antigo
    const munPor = new Map(((window.MUN && window.MUN.muns) || []).map(m => [semAc(m.busca || m.nome), m]));
    const munDe = loc => { if (!loc) return null; const m = munPor.get(semAc(loc)); return m ? { cod: String(m.cod), nome: m.nome } : { cod: String(loc), nome: titulo(loc) }; };
    const muns = new Map(), trechoMun = {}, munTrecho = {};
    const trechos = T0.map((t, i) => {
      const zona = /^T1/.test(t.nome) ? 1 : /^T2/.test(t.nome) ? 2 : 3, g = grau[i];
      let ini = String(t.inicio_poste);
      const llT = Array.isArray(t.ll) && isFinite(t.ll[0]) ? t.ll : null;
      if (!g.has(ini) && g.size) {                                 // início fora dos vãos dele: a ponta mais perto do ponto de início
        let m = Infinity;
        for (const p of g.keys()) { const x = llT ? d2(pos.get(p), llT) : (dist.has(p) ? dist.get(p) : Infinity); if (x < m) { m = x; ini = p; } }
      }
      const llIni = llT || pos.get(ini) || [NaN, NaN];
      // fins: as pontas do trecho (postes de um vão só) fora o início; o nome é o do ativo que abre o trecho seguinte ali
      // (religador, fusível) ou "fim de linha"; as mais longe do início primeiro (o croqui oferece nessa ordem)
      const fins = [];
      g.forEach((k, p) => {
        if (k !== 1 || p === ini) return;
        const ll = pos.get(p), outro = (comecaEm.get(p) || []).map(x => T0[x]).find(x => x !== t);
        const cod = outro ? (outro.inicio_tipo === 'classe' ? `início do ${outro.nome} · poste ${p}` : String(outro.inicio)) : `fim de linha · poste ${p}`;
        fins.push({ cod, ll, d: d2(ll, llIni) });
      });
      fins.sort((a, b) => b.d - a.d);
      const fim = fins.slice(0, 12);
      const ext = deT[i].reduce((s, j) => s + V[j][8], 0) || +t.ext || 0;
      const mu = munDe(t.loc);
      if (mu) {
        const x = muns.get(mu.cod) || { cod: mu.cod, nome: mu.nome, m: 0 };
        x.m += ext; muns.set(mu.cod, x);
        trechoMun[t.nome] = [mu.cod]; munTrecho[t.nome] = { [mu.cod]: ext };
      }
      return Object.assign({}, t, {
        zona, tipo: zona === 1 ? 'principal' : zona === 2 ? 'ramal' : 'derivação', cor: COR_Z[zona], tronco: zona === 1,
        inicio_poste: ini, inicio_tipo: TIPO_N[t.inicio_tipo] || t.inicio_tipo, inicio_lat: llIni[0], inicio_lon: llIni[1],
        dist_inicio: dist.has(ini) ? Math.round(dist.get(ini)) : (+t.ordem || 0), passa: [], pai: t.pai == null ? null : t.pai,
        ext: Math.round(ext * 10) / 10, qtd: deT[i].length, fim: fim.map(f => f.cod), fim_pts: fim.map(f => f.ll),
        derivacoes: filhos.get(t.nome) || [], fases: t.fases || {},
      });
    });
    const X = Object.assign({}, D, {
      trechos, vaos: V,
      principais: (D.principais || []).map(a => Object.assign({}, a, { t: TIPO_N[a.t] || a.t })),
      fusiveis: (D.fusiveis || []).map(a => Object.assign({}, a, { t: TIPO_N[a.t] || a.t })),
      meta: Object.assign({}, D.meta || {}, { municipios: [...muns.values()].sort((a, b) => b.m - a.m), trecho_mun: trechoMun }),
      munTrecho,                                                  // (croqui-rascunho.js: os municípios de cada trecho sem o JSON antigo)
    });
    adaptados.set(D, X);
    return X;
  }

  function cria(ctx) {
    const map = ctx.map;
    let inst = null, ligando = null, trocando = null;     // inst: { cod, D (o do painel), DA (o adaptado), faixa, antes, croqui, morrendo, salvos }
    const guardadas = new Map();                            // cod → id da faixa salva ao trocar de alimentador (volta ao voltar)
    if (!document.getElementById('fxm-css')) { const s = document.createElement('style'); s.id = 'fxm-css'; s.textContent = CSS; document.head.append(s); }

    // as variáveis globais que a página antiga lê (chaves.js grava window.CHAVES; ativos.js, window.ATIVOS): de cada alimentador,
    // lidas para a instância e devolvidas como estavam ao tirar ela
    const guarda = nome => ({ nome, tinha: tem(nome), antes: window[nome] });
    const devolve = g => { if (g.tinha) window[g.nome] = g.antes; else try { delete window[g.nome]; } catch (e) { window[g.nome] = undefined; } };

    async function nova(a) {
      const pasta = RAIZ + 'alimentadores/' + encodeURIComponent(a.cod) + '/';
      const salvos = [guarda('CHAVES'), guarda('ATIVOS'), guarda('__ativosCarga')];
      window.ATIVOS = undefined; window.__ativosCarga = undefined; window.CHAVES = undefined;
      try { await script(pasta + 'chaves.js'); } catch (e) { /* sem chaves: o "Do ativo" usa só o que a rede traz */ }
      if (!window.CHAVES) window.CHAVES = [];
      const DA = paraAntigo(a.D);
      // os avisos do modo são desta instância (a anterior, saindo depois de outra ter entrado, não mexe na nova)
      const minha = () => inst && inst.faixa === f && !inst.morrendo;
      let f = null;
      // a reclassificação usa os índices dos vãos do ativo do painel: só vale enquanto o ativo for este alimentador (no
      // meio de uma troca de chip o painel já é do outro)
      const doAtivo = () => { const x = ctx.atual(); return !!(minha() && x && x.cod === a.cod && x.D === a.D); };
      const rc = ctx.rc ? Object.assign({}, ctx.rc, {
        classes: js => (doAtivo() ? ctx.rc.classes(js) : null),
        reclassifica: (js, c, info) => (doAtivo() ? ctx.rc.reclassifica(js, c, info) : { ok: false, n: 0, km: 0, msg: 'Outro alimentador está ativo no painel.' }),
      }) : null;
      window.__faixaEnv = {
        map, D: DA, box: ctx.caixa, pasta,
        ligou: () => { if (minha()) ctx.repinta(); },
        saiu: () => { if (minha()) saiu(); },
        carregaCroqui: () => carregaCroqui(),
        carregaRel: () => carregaRel(),
        abreOutro: (cod, id) => abreOutro(cod, id),
        rc,
        // (08/12) a situação da faixa, a última limpeza, a classe e o NAE para a lista dos escolhidos (alimentador-no-mapa.js);
        // null quando o alimentador do painel não é o desta instância
        sit: () => { const x = doAtivo() ? ctx.atual() : null; return x && x.vaoSit ? { vao: x.vaoSit, trecho: x.trechoSit, vc: x.vc } : null; },
        // o vão de outro alimentador aberto perto do clique (e) e trocar para ele (chips)
        outro: (e, px) => (ctx.outroEm && minha() ? ctx.outroEm(map.mouseEventToLatLng(e), px) : null),
        trocaOutro: o => trocaPara(o.cod, o.j),
      };
      try { await script(AST + 'modo-faixa-rascunho.js?v=' + VER); } catch (e) { /* abaixo */ }
      delete window.__faixaEnv;
      f = window.__faixa;
      if (!f || typeof f.destroy !== 'function') { salvos.forEach(devolve); return false; }
      inst = { cod: a.cod, D: a.D, DA, faixa: f, antes: null, croqui: false, morrendo: false, salvos };
      return true;
    }

    // o modo antigo avisa que ligou e que saiu (Esc, o ✕, Ctrl+M): a vista volta como estava
    function saiu() {
      if (!inst || inst.morrendo) return;
      const antes = inst.antes; inst.antes = null;
      if (antes && antes !== 'rede' && antes !== ctx.modo()) ctx.pedeModo(antes);
      ctx.repinta();
    }

    async function liga() {
      if (inst && inst.faixa.ativo()) return true;
      if (ligando) return ligando;
      ligando = (async () => {
        const a = ctx.atual();
        if (!a) return false;
        if (inst && (inst.cod !== a.cod || inst.D !== a.D)) await tira(true);
        if (!inst && !(await nova(a))) { if (ctx.aviso) ctx.aviso('Não foi possível abrir a seleção de faixa'); return false; }
        // a visualização normal dos trechos (T1, T2 e T3 nas cores de sempre), como na página antiga
        inst.antes = ctx.modo();
        if (inst.antes !== 'rede') ctx.pedeModo('rede');
        inst.faixa.liga();
        return true;
      })().finally(() => { ligando = null; });
      return ligando;
    }
    const sai = () => { if (inst && inst.faixa.ativo()) { inst.faixa.desliga(); return true; } return false; };

    // tira a instância (trocou ou fechou o alimentador): com Leve/Pesada marcado salva a faixa antes
    async function tira(salva) {
      const i = inst;
      if (!i) return;
      inst = null; i.morrendo = true;
      const f = i.faixa;
      try {
        if (salva) { const t = f.totais(); if (t.leve + t.pesada > 0) await f.salvaFaixa(true); }
      } catch (e) { /* a faixa fica como está */ }
      try { f.destroy(); } catch (e) { /* já saiu */ }
      i.salvos.forEach(devolve);
      ctx.repinta();
    }
    const fecha = () => { guardadas.clear(); tira(true); };
    // o alimentador do painel mudou (outra aba, abriu outro, fechou): a instância é do que ela era. Com o modo ligado e o
    // outro ainda aberto (o chip), o modo vai junto para ele
    const confere = () => {
      if (!inst || inst.morrendo || ligando || trocando) return;
      const a = ctx.atual();
      if (a && a.cod === inst.cod && a.D === inst.D) return;
      if (a && a.cod !== inst.cod && inst.faixa.ativo()) { trocaPara(a.cod, -1); return; }
      tira(true);
    };

    // (04/12) outro alimentador aberto (chip) vira o do Ctrl+M: a seleção deste fica salva (Salvas, no mapa) e volta quando
    // ele for o ativo de novo; o ativo do painel passa a ser o outro, o modo liga nele e o vão j (índice de D.vaos dele, -1:
    // nenhum) já entra escolhido
    function trocaPara(cod, j) {
      if (trocando) return trocando;
      trocando = (async () => {
        const i = inst, antes = i ? i.antes : null;
        let salvou = null;
        if (i && i.cod !== cod) {
          try {
            if (i.faixa.sel().length) { const r = await i.faixa.salvaFaixa(true); if (r && r.id) { guardadas.set(i.cod, r.id); salvou = i.cod; } }
          } catch (e) { /* segue sem salvar */ }
          await tira(false);
        }
        if (ctx.ativaAl && !ctx.ativaAl(cod)) return false;
        for (let k = 0; k < 50 && !(ctx.atual() && ctx.atual().cod === cod); k++) await esp(100);
        if (!(await liga())) return false;
        if (antes) inst.antes = antes;                       // ao sair, a vista volta à de antes do 1º Ctrl+M
        const id = guardadas.get(cod);
        if (id && inst.faixa.restaura) { guardadas.delete(cod); try { inst.faixa.restaura(id, true); } catch (e) { /* a salva sumiu */ } }
        if (j >= 0 && inst.faixa.escolheVao) inst.faixa.escolheVao(j);
        if (ctx.aviso) ctx.aviso(`Ctrl+M agora em ${cod}` + (salvou ? ` · a seleção de ${salvou} ficou salva e volta ao clicar nele` : ''));
        return true;
      })().finally(() => { trocando = null; });
      return trocando;
    }

    // croqui: croqui-rascunho.js lê window.D e #det na carga (é o código da página antiga): carregado com o D deste
    // alimentador (o adaptado, nos trechos novos), uma vez por instância
    async function carregaCroqui() {
      const i = inst;
      if (!i || (i.croqui && window.__croqui)) return;
      if (!document.getElementById('det')) { const d = document.createElement('div'); d.id = 'det'; d.hidden = true; document.body.append(d); }
      const g = guarda('D');
      window.D = i.DA;
      try { await script(AST + 'croqui-rascunho.js?v=' + VER); i.croqui = true; } finally { devolve(g); }
    }

    // (15/12) relatórios de manutenção e de faixa: relatorio-manutencao.js lê window.D na carga e os arquivos do alimentador
    // (executadas.js, ocorrencias.js) pela pasta window.__relPasta; carregado de novo quando o alimentador muda
    async function carregaRel() {
      const i = inst;
      if (!i) return;
      if (window.__relManut && window.__relManutCod === i.cod) return;
      ['__relManut', 'EXECUTADAS', 'OCORRENCIAS'].forEach(k => { try { delete window[k]; } catch (e) { window[k] = undefined; } });
      const g = guarda('D');
      window.D = i.DA; window.__relPasta = RAIZ + 'alimentadores/' + encodeURIComponent(i.cod) + '/';
      try { await script(AST + 'relatorio-manutencao.js?v=' + VER); window.__relManutCod = i.cod; } finally { devolve(g); }
    }

    // outro alimentador (uma faixa salva dele, na lista): já aberto num chip, troca para ele; senão abre ele no mapa, liga
    // o modo e abre a faixa
    async function abreOutro(cod, id) {
      if (!cod) return;
      if (ctx.temAl && ctx.temAl(cod)) {
        if (!(await trocaPara(cod, -1))) return;
        if (id && inst && inst.faixa.restaura) inst.faixa.restaura(id);
        return;
      }
      if (inst && inst.faixa.ativo()) inst.faixa.desliga();
      if (!ctx.abreAl(cod)) return;
      for (let k = 0; k < 150; k++) {
        await esp(200);
        const a = ctx.atual();
        if (a && a.cod === cod) break;
      }
      if (!(await liga())) return;
      if (id && inst && inst.faixa.restaura) inst.faixa.restaura(id);
    }

    return {
      dados: () => (inst ? inst.DA : null), faixa: () => (inst ? inst.faixa : null),
      liga, sai, fecha, confere, trocaPara, ativo: () => !!(inst && inst.faixa.ativo()), cod: () => (inst ? inst.cod : null),
      teste: () => (inst ? { cod: inst.cod, ativo: inst.faixa.ativo(), sel: inst.faixa.sel(), totais: inst.faixa.totais(), ferr: inst.faixa.ferr(), antes: inst.antes, croqui: inst.croqui,
        novo: !!(inst.D && inst.D.unificado), trechos: inst.DA.trechos.length } : null),
    };
  }
  window.ARGOS_FAIXAMAPA = { cria };
})();
