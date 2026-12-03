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
// Fora do código antigo ficam: o relatório de manutenção (Ctrl+I) e abrir a rede de um vizinho de dentro do modo.
// Ligar: o mapa do alimentador passa para a vista Rede (T1, T2 e T3 nas cores de sempre, como na página antiga) e, ao sair,
// volta para a que estava. A instância é por alimentador: o escolhido fica guardado enquanto ele estiver aberto; trocar de
// alimentador ou fechar tira a instância (com Leve/Pesada marcado, salva a faixa antes).
// window.ARGOS_FAIXAMAPA = {cria(ctx)} → {liga(), sai(), ativo(), fecha(), confere(), teste()}
//   ctx: map, L, caixa (onde o painel e a pílula entram), MAC, atual() → {cod, D} | null, modo(), pedeModo(m), repinta(),
//   abreAl(cod), aviso(txt)
(function () {
  'use strict';
  if (window.ARGOS_FAIXAMAPA) return;
  const eu = document.currentScript;
  const RAIZ = new URL('../', eu.src).href, AST = RAIZ + 'assets/', VER = '20261202c';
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
.mt-mapa .fx-dash .fx-rel,.mt-mapa .fx-dash .fx-mn{display:none!important}
.mt-mapa .fx-pill{top:var(--st-lado-fim,122px);left:12px;transform:none;max-width:min(640px,calc(100% - 460px));z-index:2000}
.mt-mapa .fx-ajuda{top:calc(var(--st-lado-fim,122px) + 50px);left:12px;transform:none;z-index:2000}
.mt-mapa .fx-dash{left:12px;bottom:64px;z-index:2000}
.mt-mapa .fx-salvas{top:calc(var(--st-lado-fim,122px) + 50px);right:auto;left:12px;z-index:2002}
.mt-mapa .fx-outro,.mt-mapa .fx-dica{z-index:2001}
@media (max-width:700px){.mt-mapa .fx-pill{top:auto;bottom:12px;left:12px;right:12px;max-width:none}.mt-mapa .fx-dash{bottom:70px}.mt-mapa .fx-ajuda{top:auto;bottom:70px}}
`;

  function cria(ctx) {
    const map = ctx.map;
    let inst = null, ligando = null;                       // inst: { cod, D, faixa, antes, croqui, morrendo, salvos }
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
      window.__faixaEnv = {
        map, D: a.D, box: ctx.caixa, pasta,
        ligou: () => { if (inst && inst.faixa === window.__faixa) ctx.repinta(); },
        saiu: () => saiu(),
        carregaCroqui: () => carregaCroqui(),
        abreOutro: (cod, id) => abreOutro(cod, id),
        rc: ctx.rc || null,
      };
      try { await script(AST + 'modo-faixa-rascunho.js?v=' + VER); } catch (e) { /* abaixo */ }
      delete window.__faixaEnv;
      const f = window.__faixa;
      if (!f || typeof f.destroy !== 'function') { salvos.forEach(devolve); return false; }
      inst = { cod: a.cod, D: a.D, faixa: f, antes: null, croqui: false, morrendo: false, salvos };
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
    const fecha = () => { tira(true); };
    // o alimentador do painel mudou (outra aba, abriu outro, fechou): a instância é do que ela era
    const confere = () => {
      if (!inst || inst.morrendo || ligando) return;
      const a = ctx.atual();
      if (!a || a.cod !== inst.cod || a.D !== inst.D) tira(true);
    };

    // croqui: croqui-rascunho.js lê window.D e #det na carga (é o código da página antiga): carregado com o D deste
    // alimentador, uma vez por instância
    async function carregaCroqui() {
      const i = inst;
      if (!i || (i.croqui && window.__croqui)) return;
      if (!document.getElementById('det')) { const d = document.createElement('div'); d.id = 'det'; d.hidden = true; document.body.append(d); }
      const g = guarda('D');
      window.D = i.D;
      try { await script(AST + 'croqui-rascunho.js?v=' + VER); i.croqui = true; } finally { devolve(g); }
    }

    // outro alimentador (uma faixa salva dele, na lista): abre ele no mapa, liga o modo e abre a faixa
    async function abreOutro(cod, id) {
      if (!cod) return;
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
      dados: () => (inst ? inst.D : null), faixa: () => (inst ? inst.faixa : null),
      liga, sai, fecha, confere, ativo: () => !!(inst && inst.faixa.ativo()), cod: () => (inst ? inst.cod : null),
      teste: () => (inst ? { cod: inst.cod, ativo: inst.faixa.ativo(), sel: inst.faixa.sel(), totais: inst.faixa.totais(), ferr: inst.faixa.ferr(), antes: inst.antes, croqui: inst.croqui } : null),
    };
  }
  window.ARGOS_FAIXAMAPA = { cria };
})();
