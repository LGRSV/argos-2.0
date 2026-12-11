// Alimentador aberto NO MESMO mapa do satélite (mapa-sat-to.js), sem quadro e sem um segundo mapa por cima (pedido do
// usuário: "integrar o alimentador no mesmo mapa Leaflet do principal, sem iframe e sem sobrepor dois mapas, aproveitando os
// melhores recursos de cada um"). Antes, abreAl() abria a página inteira do alimentador num iframe por cima do satélite.
// - Carga sob demanda: só quando um alimentador é aberto (clique na linha, busca, ARGOS_SATMAP.abreAl). (03/12) Os dados
//   são os de dados/trechos/<COD>.js (gis/gera_trechos_al.py: a rede do GIS e os trechos na MESMA classificação das cores
//   do mapa, gis/classes_vao.json; T2 por religador, T3 por chave fusível; faixa, NAE, inspeção e manutenção religadas),
//   lido por <script> (grava window.ALREDE: lido e devolvido como estava). Sem ele (ou com window.__almAntigo), os da
//   página antiga (alimentadores/<COD>/dados.js e limpeza.js, a classificação do ARGOS 1.0), como antes.
// - Desenho: num canvas próprio (pane st-al, logo acima das linhas T1/T2 do satélite, sem mouse: o clique e a dica das
//   linhas de baixo continuam), poucas polilinhas (uma por classe e cor, cada uma com todos os pedaços dela), com o
//   contorno escuro por baixo. As outras redes ficam esmaecidas pelo CSS de mapa-sat-to.js (classe st-al-on).
//   Modos (os botões do painel, ligados às camadas do mapa principal: a legenda é a dele, sem duplicar):
//     rede  — T1 azul, T2 verde, T3 amarelo (as cores de COR do satélite);
//     faixa — cada vão na cor do ano da última limpeza (COR_ANO / corAno), o vão sem OS neutro; na vista Vencimento da
//             legenda, a cor da situação (em dia / vence em breve / vencida / sem registro), a regra de limpeza.js;
//     nae   — cada trecho na cor da NAE dele (a rampa e as faixas da camada NAE do satélite);
//     insp  — (04/12) cada vão inspecionado na cor do ano da inspeção mais recente (a camada Inspeção do satélite), o resto
//             neutro; a dica do mouse e o detalhe do trecho trazem as OS de inspeção (número, tipo, data, abertas). Na Faixa
//             com a Inspeção também ligada, a inspeção vira a borda larga por baixo (como no satélite).
// - Rótulos por trecho (nome · data da última limpeza · km limpos de km total, como as etiquetas do modo faixa do mapa do
//   alimentador; no modo NAE, a NAE): T1 e T2 sempre; T3 só com limpeza (Faixa) ou NAE (NAE), de perto (Z_T3), ou o
//   escolhido; nenhum trecho com menos de MIN_ROT m (querRotulo). Cada um num lugar ao longo do trecho que não cubra outro
//   rótulo, os cartões, o painel, as linhas e os ativos do alimentador (senão o que cobre menos; o T3 que só caberia em
//   cima de linha fica sem). Tocar num rótulo escolhe o trecho.
// - Painel: dois blocos que mapa-sat-to.js põe no cartão do alimentador (noTopo: os modos e o andamento da carga; noLista:
//   a lista de trechos com classe, km, última limpeza e situação, a busca, a ordem — Sequência T1 › T2 › T3 na ordem da
//   rede, Maior NAE, Maior extensão, Última limpeza — e o detalhe do escolhido) e o resumo do painel antigo (resumo():
//   classes, NAE por tipo, OS de faixa). Escolher um trecho (na lista, no rótulo ou no mapa) enquadra e realça ele.
// - BT e ativos dos outros alimentadores esmaecidos (poeMascara: máscara nos panes deles, opaca em volta da rede do aberto).
// - Fechar (fecha) tira tudo do mapa; quem volta a vista e as camadas de antes é mapa-sat-to.js.
// - Mais de um alimentador (03/12, pedido do dono: sem "+ Alimentador" e sem abas no painel): cada aberto é um chip
//   flutuante perto da busca, [olho CÓDIGO ×] (noChips; mapa-sat-to.js põe na coluna da esquerda, abaixo das camadas). Entra
//   outro clicando na linha dele (ou Ctrl+clique) ou pela busca. O olho mostra/esconde a rede dele, o nome faz dele o ativo
//   do painel (lista, detalhe, resumo e a legenda são do ativo), o × fecha só ele (o último fecha tudo). Até MAX_ALS.
// - (02/12) Prazo de vencimento por classe das Configurações (config-faixa.js, ARGOS_PRAZO, em meses): a situação de cada
//   vão e o "próxima até" seguem o prazo da classe; mudar o prazo (evento 'argos-prazo') refaz as contas na hora.
// - (02/12) Reclassificar: no detalhe do trecho, T1/T2/T3 para o trecho inteiro, ou "Marcar de um ponto a outro" (dois
//   cliques na rede: os vãos do caminho entre eles). Guardado em ARGOS_RECLASS (localStorage, só neste navegador, até
//   exportar o JSON para o gerador oficial) e aplicado na hora: a classe de cada vão (A.VC) pinta a rede, soma os km por
//   classe e dá o prazo da faixa; a classe do trecho (A.CL) é a da maior extensão dos vãos dele (rótulos, lista, ordem).
// - (02/12) No detalhe do trecho, a inspeção (km de vãos inspecionados, inspecao.js) e a manutenção gerada pela inspeção
//   (OS por situação, manutencao.js) do trecho, lidas da página do alimentador na 1ª vez que um trecho é aberto.
// window.ARGOS_ALMAPA = {cria(ctx)} → {abre(cod, modo), fecha(), modo(m), clique(ll), escolhe(i | nome), solta(),
//   enquadra(), restiliza(), noTopo(), noLista(), aberto(), teste(), adiciona(cod), tira(cod), tem(cod), lista(),
//   marcando(), esc()}.
(function () {
  'use strict';
  if (window.ARGOS_ALMAPA) return;
  const Z_T3 = 12;                                          // rótulos dos T3 (com limpeza ou NAE) daqui para perto
  const MIN_ROT = 300;                                       // trecho com menos que isso (m) não ganha rótulo
  const ROT_MAX = [60, 20];                                  // rótulos na tela (computador, celular)
  const LISTA_N = 60, LISTA_MAIS = 200;                     // linhas da lista de trechos (e a cada "Ver mais")
  const MAX_ALS = 10;                                        // alimentadores juntos (o aberto e os adicionados; a página antiga: 10 além do aberto)
  const NF1 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const NF0 = new Intl.NumberFormat('pt-BR');
  const km1 = m => NF1.format(m / 1000);
  const kmT = m => NF1.format(m / 1000) + ' km';
  const kmm = m => (m < 1000 ? Math.round(m) + ' m' : kmT(m));
  // "x de y km" do rótulo e da lista; o trecho curto (menos de 1 km) em metros: "120 de 340 m" (não vira "0,1 de 0,3 km")
  const deKm = (a, t) => (t < 1000 ? `${Math.round(a)} de ${Math.round(t)} m` : `${km1(a)} de ${kmT(t)}`);
  const br = d => (d ? d.slice(0, 10).split('-').reverse().join('/') : '');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const semAc = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  // situação da faixa: as cores e os nomes de limpeza.js e da camada Faixa do satélite
  const SIT = { dia: ['Em dia', '#22c55e'], vence: ['Vence em breve', '#facc15'], vencida: ['Vencida', '#ef4444'], sem: ['Sem registro', '#e5e7eb'] };
  const CURTO = { dia: 'em dia', vence: 'vence', vencida: 'vencida', sem: 'sem registro' };
  const PIOR = ['vencida', 'sem', 'vence', 'dia'];
  const FUNDOCOR = '#cbd5e1';
  const CLS = ['T3', 'T2', 'T1'];                            // ordem do desenho (o tronco por cima)
  // a cor do texto sobre o fundo do rótulo (escuro sobre cor clara, branco sobre cor escura)
  const texto = hex => {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return '#111';
    const n = parseInt(m[1], 16), c = [n >> 16, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] > 0.22 ? '#111' : '#fff';
  };

  const CSS =
    // os rótulos (o desenho das etiquetas das OS do satélite, .st-os, tocáveis)
    '.st-alr-mk{background:none;border:0}' +
    '.st-alr{position:relative;display:inline-flex;align-items:baseline;gap:6px;transform:translate(-50%,-140%);white-space:nowrap;cursor:pointer;' +
    'font:700 12px/1 var(--f-mono,"IBM Plex Mono",monospace);color:var(--t,#111);background:var(--c);padding:5px 8px;border-radius:6px;border:2px solid #0b0f14;box-shadow:0 2px 6px #0008}' +
    '.st-alr::after{content:"";position:absolute;left:50%;bottom:-8px;margin-left:-6px;border:6px solid transparent;border-top-color:#0b0f14;border-bottom:0}' +
    '.st-alr small{font:600 11px var(--f-body,sans-serif);opacity:.85}' +
    '.st-alr em{font:700 11px var(--f-body,sans-serif);font-style:normal;background:#0b0f14;color:#fff;padding:2px 5px;border-radius:4px;margin:-2px 0 -2px -4px}' +
    '.st-alr.t3{font-size:11px;padding:4px 7px}.st-alr.t3 small,.st-alr.t3 em{font-size:10px}' +
    '.st-alr.sel{box-shadow:0 0 0 2px #fff,0 2px 8px #000a}' +
    '@media (max-width:640px){.st-alr{font-size:11px;padding:4px 6px;gap:4px}.st-alr small,.st-alr em{font-size:10px}}' +
    // o painel (dentro do cartão do alimentador, .st-alc, de mapa-sat-to.js: o mesmo vidro escuro)
    '.alm-topo{display:grid;gap:6px}' +
    '.alm-modos{display:flex;gap:2px;padding:3px;border-radius:10px;background:rgb(255 255 255 / .07)}' +
    '.alm-modos button{flex:1;min-height:34px;padding:0 8px;border:0;border-radius:8px;background:none;color:rgb(243 244 244 / .78);font:600 12.5px/1 var(--f-body,sans-serif);cursor:pointer}' +
    '.alm-modos button:hover{background:rgb(255 255 255 / .08)}.alm-modos button[aria-pressed=true]{background:var(--accent,#f08a5d);color:var(--on-accent,#14181b)}' +
    '.alm-modos button:focus-visible,.alm-t:focus-visible,.alm-q:focus-visible,.alm-x:focus-visible{outline:2px solid var(--foco-mapa,#fde047);outline-offset:1px}' +
    '.alm-st{display:flex;align-items:center;gap:8px;min-height:18px;font:500 12px/1.35 var(--f-body,sans-serif);color:rgb(243 244 244 / .7)}' +
    '.alm-st i{flex:none;width:12px;height:12px;border-radius:50%;border:2px solid rgba(255,255,255,.25);border-top-color:var(--accent,#fde047);animation:st-gira .8s linear infinite}' +
    '@keyframes st-gira{to{transform:rotate(1turn)}}@media (prefers-reduced-motion:reduce){.alm-st i{animation:none}}' +
    '.alm-tr{border-top:1px solid var(--vidro-borda,rgba(255,255,255,.12));padding-top:8px;display:grid;gap:6px}' +
    '.alm-tr header{display:flex;align-items:center;gap:8px}.alm-tr header b{font:700 11px/1.2 var(--f-body,sans-serif);letter-spacing:.08em;text-transform:uppercase}' +
    '.alm-tr header em{margin-left:auto;font:500 11.5px var(--f-body,sans-serif);font-style:normal;color:rgb(243 244 244 / .62)}' +
    '.alm-fer{display:flex;gap:6px;align-items:center}.alm-fer .alm-q{flex:1;min-width:0}' +
    '.alm-ord{display:flex;align-items:center;gap:4px;font:600 10.5px var(--f-body,sans-serif);letter-spacing:.05em;text-transform:uppercase;color:rgb(243 244 244 / .6)}' +
    '.alm-ord select{min-height:34px;max-width:132px;border:1px solid var(--vidro-borda,rgba(255,255,255,.16));border-radius:8px;background:#1b2126;color:#f3f4f4;font:500 12.5px var(--f-body,sans-serif);text-transform:none;letter-spacing:0}' +
    '.alm-ord select:focus-visible{outline:2px solid var(--foco-mapa,#fde047);outline-offset:1px}' +
    '.alm-q{box-sizing:border-box;width:100%;min-height:34px;padding:0 10px;border:1px solid var(--vidro-borda,rgba(255,255,255,.16));border-radius:8px;background:rgb(0 0 0 / .25);color:inherit;font:500 13px var(--f-body,sans-serif)}' +
    // (03/12, pedido do dono: "tabelado, organizado, minimalista") a lista de trechos e o detalhe do trecho são tabelas
    '.alm-tb{width:100%;border-collapse:collapse;table-layout:fixed;font:500 12px/1.3 var(--f-body,sans-serif);font-variant-numeric:tabular-nums}' +
    '.alm-tb th{padding:3px 4px;text-align:left;font:600 10px/1.3 var(--f-body,sans-serif);letter-spacing:.06em;text-transform:uppercase;color:rgb(243 244 244 / .55);border-bottom:1px solid var(--vidro-borda,rgba(255,255,255,.16))}' +
    '.alm-tb td{padding:0 4px;height:28px;border-bottom:1px solid rgb(255 255 255 / .07);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.alm-tb .n{text-align:right}.alm-tb col.c-t{width:auto}.alm-tb col.c-c{width:40px}.alm-tb col.c-k{width:64px}.alm-tb col.c-f{width:96px}.alm-tb col.c-n{width:40px}' +
    '.alm-tb tr[data-t]{cursor:pointer}.alm-tb tr[data-t]:hover td{background:rgb(255 255 255 / .07)}.alm-tb tr[aria-current="true"] td{background:rgb(255 255 255 / .12)}.alm-tb tr[aria-current="true"] td:first-child{box-shadow:inset 3px 0 0 #fff}' +
    '.alm-t{all:unset;box-sizing:border-box;display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;font:600 12px/28px var(--f-mono,monospace);cursor:pointer}' +
    '.alm-tb td i{display:inline-block;width:8px;height:8px;margin-right:5px;border-radius:2px;background:var(--c);vertical-align:0}' +
    '.alm-tb .alm-dr td{height:auto;padding:0;white-space:normal;overflow:visible;border-bottom:1px solid rgb(255 255 255 / .12)}' +
    '.alm-ord select{min-height:30px}' +
    '.alm-rc{font:700 10px/1 var(--f-mono,monospace);padding:2px 4px;border-radius:4px;background:#fde047;color:#111;margin-left:6px}' +
    '.alm-det{margin:0;padding:4px 8px 8px;background:rgb(255 255 255 / .05);font:500 12px/1.35 var(--f-body,sans-serif)}' +
    '.alm-dt{width:100%;border-collapse:collapse;table-layout:auto}.alm-dt th{width:84px;padding:3px 8px 3px 0;text-align:left;vertical-align:top;font:600 10px/1.6 var(--f-body,sans-serif);letter-spacing:.06em;text-transform:uppercase;color:rgb(243 244 244 / .55);white-space:nowrap;border:0}' +
    '.alm-dt td{padding:3px 0;height:auto;vertical-align:top;white-space:normal;overflow:visible;border:0;border-top:1px solid rgb(255 255 255 / .06);font-variant-numeric:tabular-nums}.alm-dt tr:first-child td{border-top:0}' +
    '.alm-dt small{color:rgb(243 244 244 / .6)}.alm-dt .alm-bar{display:flex;height:4px;margin:3px 0 2px;border-radius:2px;overflow:hidden;background:rgb(255 255 255 / .08)}.alm-dt .alm-bar i{display:block;height:100%;margin:0;border-radius:0}' +
    '.alm-dt ul{margin:0;padding:0;list-style:none;display:grid;gap:1px}.alm-dt li{display:flex;gap:6px;align-items:baseline}.alm-dt li i{flex:none;width:7px;height:7px;border-radius:2px;background:var(--c)}.alm-dt li span{color:rgb(243 244 244 / .6)}' +
    '.alm-x{all:unset;cursor:pointer;margin-top:6px;font:600 12px var(--f-body,sans-serif);color:var(--accent,#f08a5d)}.alm-x:hover{text-decoration:underline}' +
    '.alm-vazio{font:500 12px var(--f-body,sans-serif);color:rgb(243 244 244 / .6);font-style:italic}' +
    // (02/12) as abas dos alimentadores, o "+ Alimentador", a reclassificação e a marcação
    '.alm-als{display:flex;flex-wrap:wrap;gap:4px;align-items:center}' +
    '.alm-chip{display:inline-flex;align-items:center;border-radius:8px;background:rgb(255 255 255 / .07);box-shadow:inset 0 0 0 1px rgb(255 255 255 / .12)}' +
    '.alm-chip[aria-current="true"]{background:rgb(255 255 255 / .18);box-shadow:inset 0 0 0 1px #fff}' +
    '.alm-chip button,.alm-mais{all:unset;box-sizing:border-box;cursor:pointer;min-height:30px;padding:0 8px;font:600 12px/30px var(--f-mono,monospace);color:#f3f4f4}' +
    '.alm-chip button+button{padding:0 8px 0 2px;font:400 15px/30px var(--f-body,sans-serif);color:rgb(243 244 244 / .7)}.alm-chip button+button:hover{color:#fff}' +
    '.alm-fx{all:unset;box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;margin-top:0;min-height:32px;padding:0 10px;border-radius:8px;border:1px solid rgb(255 255 255 / .22);cursor:pointer;font:600 12.5px/1 var(--f-body,sans-serif);color:#f3f4f4}' +
    '.alm-fx:hover{background:rgb(255 255 255 / .08)}.alm-fx[aria-pressed=true]{background:var(--accent,#f08a5d);border-color:transparent;color:var(--on-accent,#14181b)}.alm-fx:focus-visible{outline:2px solid var(--foco-mapa,#fde047);outline-offset:1px}' +
    '.alm-fx:not([aria-pressed=true]){min-height:32px;font-size:12px;font-weight:700;border:1px solid var(--accent,#f08a5d);background:rgb(240 138 93 / .12)}' +
    '.alm-fx kbd{font:600 11px var(--f-mono,monospace);opacity:.75}' +
    '.alm-mais{border-radius:8px;border:1px dashed rgb(255 255 255 / .35);font-family:var(--f-body,sans-serif)}.alm-mais:hover{background:rgb(255 255 255 / .08)}' +
    '.alm-chip button:focus-visible,.alm-mais:focus-visible,.alm-add button:focus-visible,.alm-add input:focus-visible,.alm-rcb button:focus-visible,.alm-lk:focus-visible{outline:2px solid var(--foco-mapa,#fde047);outline-offset:1px}' +
    '.alm-add{display:flex;gap:6px}.alm-add[hidden]{display:none}.alm-add input{flex:1;min-width:0;min-height:32px;padding:0 8px;border:1px solid rgb(255 255 255 / .18);border-radius:8px;background:rgb(0 0 0 / .3);color:inherit;font:600 12.5px var(--f-mono,monospace)}' +
    '.alm-add button{min-height:32px;padding:0 10px;border:0;border-radius:8px;background:var(--accent,#f08a5d);color:var(--on-accent,#14181b);font:600 12px var(--f-body,sans-serif);cursor:pointer}' +
    '.alm-rcb{display:inline-flex;gap:3px;margin-right:6px}.alm-rcb button{min-width:38px;min-height:30px;border:0;border-radius:7px;background:rgb(255 255 255 / .08);color:#f3f4f4;font:700 12px var(--f-mono,monospace);cursor:pointer;box-shadow:inset 0 -3px 0 var(--c)}' +
    '.alm-rcb button:hover{background:rgb(255 255 255 / .16)}.alm-rcb button[aria-pressed="true"]{background:var(--c);color:#111}' +
    '.alm-lk{all:unset;cursor:pointer;color:var(--accent,#f08a5d);font:600 12px var(--f-body,sans-serif)}.alm-lk:hover{text-decoration:underline}' +
    '.alm-rc{font:700 10px/1 var(--f-mono,monospace);padding:2px 4px;border-radius:4px;background:#fde047;color:#111;margin-left:6px}' +
    '.alm-loc{margin:0;padding:6px 8px;border-radius:8px;background:rgb(253 224 71 / .12);box-shadow:inset 0 0 0 1px rgb(253 224 71 / .35);font:500 11.5px/1.4 var(--f-body,sans-serif)}' +
    // (03/12) painel enxuto (o HTML do cabeçalho, municípios, classes e resumo é de mapa-sat-to.js; aqui só o visual): cabeçalho numa linha,
    // municípios numa linha só logo abaixo, tabelas com a fonte pequena, rótulo à esquerda e número à direita
    '.st-alc.alc-int{font-size:12px}.st-alc.alc-int .alc-h{align-items:center;padding:8px 8px 4px 12px;border-bottom:0}' +
    '.st-alc.alc-int .alc-h>div{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 10px}.st-alc.alc-int .alc-h small{display:none}' +
    '.st-alc.alc-int .alc-h h3{margin:0;font-size:16px}.st-alc.alc-int .alc-h p{margin:0;font-size:12px;color:rgb(243 244 244 / .7)}' +
    '.st-alc.alc-int .alc-x{margin:0}' +
    '.st-alc.alc-int .alc-c{gap:6px;padding:0 12px 4px}' +
    '.st-alc.alc-int .alc-mun{order:-2;display:block;margin:0;min-height:16px;line-height:16px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:11.5px;color:rgb(243 244 244 / .6)}' +
    '.st-alc.alc-int .alc-mun span{display:inline;padding:0;background:none;border-radius:0;font-size:inherit}.st-alc.alc-int .alc-mun span+span::before{content:" · "}' +
    '.st-alc.alc-int .alc-c>.alm-topo{order:-1}' +
    '.st-alc.alc-int .alc-tab{font-size:12px}.st-alc.alc-int .alc-tab th,.st-alc.alc-int .alc-tab td{padding:3px 4px}' +
    '.st-alc.alc-int .alc-tab th{font-size:10px;letter-spacing:.06em}.st-alc.alc-int .alc-tab tr:last-child th{font-size:12px;font-weight:700}' +
    '.st-alc.alc-int .alc-l{gap:0}.st-alc.alc-int .alc-r{grid-template-columns:72px minmax(0,1fr);gap:8px;align-items:start;padding:3px 0;border-top:1px solid rgb(255 255 255 / .07)}' +
    '.st-alc.alc-int .alc-r>span{font-size:10px;letter-spacing:.06em}.st-alc.alc-int .alc-r>div{text-align:right;font-size:12px;line-height:1.35}' +
    '.st-alc.alc-int .alc-r small,.st-alc.alc-int .alc-r br{display:none}.st-alc.alc-int .alc-r>div>b:has(+br){display:block}.st-alc.alc-int .alc-r em{font-size:11px}.st-alc.alc-int .alc-bar{height:4px;margin:3px 0 1px}.st-alc.alc-int .alc-bar i{height:100%}' +
    '.st-alc.alc-int .alc-sel{font-size:11px;padding:0 5px}' +
    '.st-alc.alc-int .alc-antiga{justify-self:end;font-size:11px}.st-alc.alc-int .alc-b{padding:8px 12px 10px}.st-alc.alc-int .alc-b button{min-height:32px;font-size:12px}' +
    // (03/12) os chips flutuantes dos alimentadores abertos ([olho CÓDIGO ×]) e a dica das cores no painel
    '.alm-chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center;pointer-events:none}.alm-chips[hidden]{display:none}' +
    '.alm-c2{pointer-events:auto;display:inline-flex;align-items:center;height:36px;border-radius:999px;background:var(--vidro,rgba(15,20,23,.86));-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);' +
    'border:1px solid var(--vidro-borda,rgba(255,255,255,.14));box-shadow:0 2px 8px rgb(0 0 0 / .35),inset 0 -3px 0 var(--c,transparent);color:#f3f4f4}' +
    '.alm-c2.at{border-color:#fff;box-shadow:0 2px 8px rgb(0 0 0 / .35),0 0 0 1px #fff,inset 0 -3px 0 var(--c,transparent)}' +
    '.alm-c2 button{all:unset;box-sizing:border-box;cursor:pointer;display:grid;place-items:center;height:36px;color:inherit}' +
    '.alm-c2 button:disabled{cursor:progress;opacity:.7}' +
    '.alm-c2 .alm-c2o{width:36px;padding-left:4px;border-radius:999px 0 0 999px}.alm-c2o svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}' +
    '#mapa-to .alm-c2o svg{width:18px;height:18px;min-height:0;max-height:none;max-width:none;margin:0}' +
    '.alm-c2 .alm-c2n{padding:0 6px;font:600 13px/36px var(--f-mono,"IBM Plex Mono",monospace);letter-spacing:.01em}' +
    '.alm-c2 .alm-c2x{width:32px;padding-right:4px;border-radius:0 999px 999px 0;font:400 18px/1 var(--f-body,sans-serif);color:rgb(243 244 244 / .75)}' +
    '.alm-c2 button:hover{background:rgb(255 255 255 / .1)}.alm-c2 .alm-c2x:hover{color:#fff}' +
    '.alm-c2 button:focus-visible{outline:2px solid var(--foco-mapa,#fde047);outline-offset:-2px}' +
    '.alm-c2.off .alm-c2n{opacity:.55;text-decoration:line-through}.alm-c2.off .alm-c2o{color:rgb(243 244 244 / .6)}' +
    '@media (max-width:640px){.alm-c2,.alm-c2 button{height:40px}.alm-c2 .alm-c2n{line-height:40px}}' +
    '.alm-dica{margin:0;font:500 11.5px/1.45 var(--f-body,sans-serif);color:rgb(243 244 244 / .72)}' +
    '.alm-dica i{display:inline-block;width:14px;height:4px;margin:0 3px 2px 1px;border-radius:2px;background:var(--c);vertical-align:middle}' +
    '.alm-marca{display:grid;gap:6px;padding:8px;border-radius:8px;background:rgb(253 224 71 / .12);box-shadow:inset 0 0 0 1px rgb(253 224 71 / .5);font:500 12px/1.4 var(--f-body,sans-serif)}';

  function cria(ctx) {
    const map = ctx.map, L = ctx.L, RAIZ = ctx.RAIZ;
    const corAno = ctx.corAno;
    if (!document.getElementById('alm-css')) { const s = document.createElement('style'); s.id = 'alm-css'; s.textContent = CSS; document.head.append(s); }
    // panes: o desenho logo acima das linhas do satélite (400), o realce do escolhido acima dele, os rótulos acima dos
    // ícones (600) e abaixo dos pontos da busca (gis-perto 640) e do pino (680)
    const pane = (nome, z, mouse) => { const p = map.getPane(nome) || map.createPane(nome); p.style.zIndex = z; if (!mouse) p.style.pointerEvents = 'none'; return p; };
    pane('st-al', 405); pane('st-alsel', 406); pane('st-alrot', 630, true);
    const rend = L.canvas({ pane: 'st-al', padding: 0.3 }), rendSel = L.canvas({ pane: 'st-alsel', padding: 0.3 });

    // ---------- dados (dados.js e limpeza.js da página do alimentador) ----------
    let fila = Promise.resolve();
    function leScript(src, nome) {                          // um <script> por vez: cada um grava a mesma variável global
      const p = fila.then(() => new Promise(ok => {
        const tinha = Object.prototype.hasOwnProperty.call(window, nome), antes = window[nome];
        window[nome] = undefined;
        const s = document.createElement('script');
        const fim = carregou => {
          s.remove();
          const v = carregou ? window[nome] : null;
          if (tinha) window[nome] = antes; else try { delete window[nome]; } catch (e) { window[nome] = undefined; }
          ok(v || null);
        };
        s.onload = () => fim(true); s.onerror = () => fim(false);
        s.src = src;
        document.head.append(s);
      }));
      fila = p.catch(() => null);
      return p;
    }
    const cache = new Map();                                  // cod → promessa do alimentador preparado (os 2 últimos)
    // (03/12, pedido do dono: "unificar a visão dos alimentadores com a página inicial do mapa") a rede e os trechos vêm de
    // dados/trechos/<COD>.js (gis/gera_trechos_al.py: o grafo do GIS e a MESMA classificação das cores do mapa,
    // gis/classes_vao.json; a faixa, a NAE, a inspeção e a manutenção já religadas aos trechos novos). Sem ele, o dados.js
    // e o limpeza.js da página antiga (a classificação do ARGOS 1.0), como antes
    const decPl = (s, prec) => {
      const out = []; let la = 0, lo = 0, i = 0;
      while (i < s.length) {
        let v = 0, sh = 0, b;
        do { b = s.charCodeAt(i++) - 63; v |= (b & 31) << sh; sh += 5; } while (b >= 32);
        la += v & 1 ? ~(v >> 1) : v >> 1; v = 0; sh = 0;
        do { b = s.charCodeAt(i++) - 63; v |= (b & 31) << sh; sh += 5; } while (b >= 32);
        lo += v & 1 ? ~(v >> 1) : v >> 1;
        out.push([la / prec, lo / prec]);
      }
      return out;
    };
    function decodifica(X) {
      if (!X || !Array.isArray(X.trechos) || !Array.isArray(X.va) || typeof X.nos !== 'string') return null;
      const P = decPl(X.nos, X.prec || 1e5), ps = X.postes || [], n = X.va.length, V = new Array(n);
      const po = i => ps[i] || 'n' + i;
      // (v2, gis/gera_trechos_al.py) vb em delta, va = vb anterior − va, vt em corridas [trecho, quantos], vid em delta
      const vt = [], vf = [];
      for (let k = 0; k < X.vt.length; k += 2) for (let q = 0; q < X.vt[k + 1]; q++) vt.push(X.vt[k]);
      // (08/12) a fase de cada vão (gera_trechos_al.py: vf em corridas; 3 tri, 2 bi, 1 mono, 0 sem dado)
      if (Array.isArray(X.vf)) for (let k = 0; k < X.vf.length; k += 2) for (let q = 0; q < X.vf[k + 1]; q++) vf.push(X.vf[k]);
      let b = 0, id = 0;
      for (let j = 0; j < n; j++) {
        const bj = j ? b + X.vb[j] : X.vb[0], aj = j ? b - X.va[j] : X.va[0];
        b = bj; id = j ? id + X.vid[j] : X.vid[0];
        const pa = P[aj], pb = P[bj];
        V[j] = [pa[0], pa[1], pb[0], pb[1], vt[j], id, po(aj), po(bj), X.vm[j] / 10, vf[j] || 0];
      }
      const fus = (X.fusiveis || []).map(f => (Array.isArray(f) ? { lat: f[0], lon: f[1], nome: f[2], trecho: f[3], t: 'FU', fase: f[4] || '' } : f));
      const D = { trechos: X.trechos, vaos: V, principais: X.principais || [], fusiveis: fus, nae: X.nae || null,
        meta: X.meta || {}, unificado: { gerado: X.gerado, classes: X.classes, fonte: X.fonte } };
      return { D, LP: X.limpeza || null, IN: X.inspecao || false, MN: X.manutencao || false };
    }
    function carrega(cod) {
      if (cache.has(cod)) { const p = cache.get(cod); cache.delete(cod); cache.set(cod, p); return p; }
      const pasta = RAIZ + 'alimentadores/' + encodeURIComponent(cod) + '/';
      const antigo = () => leScript(pasta + 'dados.js', 'D').then(D => {
        if (!D || !Array.isArray(D.trechos) || !Array.isArray(D.vaos)) return null;
        return leScript(pasta + 'limpeza.js', 'LIMPEZA').then(LP => prepara(cod, D, LP));
      });
      const p = (window.__almAntigo ? Promise.resolve(null) : leScript(RAIZ + 'dados/trechos/' + encodeURIComponent(cod) + '.js', 'ALREDE')).then(X => {
        const u = X && decodifica(X);
        if (!u) return antigo();
        const B = prepara(cod, u.D, u.LP);
        B.IN = u.IN; B.MN = u.MN; B.ex = Promise.resolve();
        return B;
      });
      p.then(a => { if (!a) cache.delete(cod); }, () => cache.delete(cod));
      cache.set(cod, p);
      while (cache.size > MAX_ALS + 1) cache.delete(cache.keys().next().value);
      return p;
    }
    // inspeção e manutenção da página do alimentador (o detalhe do trecho), lidas na 1ª vez que um trecho dele é aberto
    function extras(B) {
      if (B.ex) return B.ex;
      const pasta = RAIZ + 'alimentadores/' + encodeURIComponent(B.cod) + '/';
      B.ex = leScript(pasta + 'inspecao.js', 'INSPECAO').then(I => { B.IN = I || false; return leScript(pasta + 'manutencao.js', 'MANUTENCAO'); })
        .then(Mn => { B.MN = Mn || false; }).catch(() => { B.IN = B.IN || false; B.MN = false; });
      return B.ex;
    }

    // ---------- contas (as de limpeza.js: porVao, resumoTrecho, sitTrecho), com o prazo das Configurações ----------
    const PZ = () => window.ARGOS_PRAZO || null;
    const RC = () => window.ARGOS_RECLASS || null;
    const ANOS0 = { T1: 3, T2: 4, T3: 5 };                    // (só sem config-faixa.js)
    const HOJE = PZ() ? PZ().hoje() : new Date().toISOString().slice(0, 10);
    const vence = (d, c) => (!d ? '' : PZ() ? PZ().vence(d, c) : `${+d.slice(0, 4) + (ANOS0[c] || 5)}${d.slice(4, 10)}`);
    const situ = (d, c) => { if (!d) return 'sem'; if (PZ()) return PZ().situacao(d, c, HOJE); const v = vence(d, c); return v < HOJE ? 'vencida' : v <= `${+HOJE.slice(0, 4) + 1}${HOJE.slice(4)}` ? 'vence' : 'dia'; };
    const prazoTxt = c => (PZ() ? PZ().texto(c) : (ANOS0[c] || 5) + ' anos');
    function prepara(cod, D, LP) {
      const T = D.trechos, V = D.vaos, n = T.length;
      const CL0 = T.map(t => { const c = String(t.nome).split('-')[0]; return c === 'T1' || c === 'T2' ? c : 'T3'; });
      // vão com OS: a execução mais recente (ult) e as OS dele
      const ultV = new Map(), ksV = new Map();
      if (LP && LP.vaos && Array.isArray(LP.os)) for (const id in LP.vaos) {
        const ks = LP.vaos[id]; let u = null;
        for (const k of ks) { const d = LP.os[k] && LP.os[k].data; if (d && (!u || d > u)) u = d; }
        ksV.set(id, ks); if (u) ultV.set(id, u);
      }
      const vt = Array.from({ length: n }, () => []), idJ = new Map();
      let la0 = 90, la1 = -90, lo0 = 180, lo1 = -180;
      V.forEach((v, j) => {
        if (vt[v[4]]) vt[v[4]].push(j);
        idJ.set(String(v[5]), j);
        la0 = Math.min(la0, v[0], v[2]); la1 = Math.max(la1, v[0], v[2]); lo0 = Math.min(lo0, v[1], v[3]); lo1 = Math.max(lo1, v[1], v[3]);
      });
      // NAE (Crítica, todos os meses, com as individuais: o padrão do mapa do alimentador) por nome de trecho
      const naeN = {};
      for (const o of [...((D.nae && D.nae.oc) || []), ...((D.nae && D.nae.ext) || [])]) if (o.trecho) naeN[o.trecho] = (naeN[o.trecho] || 0) + 1;
      const B = { cod, D, LP, T, V, CL0, CL: CL0.slice(), VC: null, vt, idJ, ultV, ksV, naeN,
        caixa: la0 <= la1 ? [[la0, lo0], [la1, lo1]] : null, grupos: {}, grade: null };
      calcula(B);
      return B;
    }
    // as contas que dependem do prazo e das reclassificações (refeitas quando mudam): a classe de cada vão (VC: a do
    // trecho no dados.js ou a reclassificada aqui), por trecho a situação vão a vão (o prazo da classe do vão), a próxima
    // limpeza, os km por classe e a classe do trecho (a da maior extensão dos vãos dele)
    function calcula(B) {
      const { T, V, vt, CL0, ultV, ksV, naeN } = B;
      const VC = new Array(V.length);
      for (let j = 0; j < V.length; j++) VC[j] = CL0[V[j][4]] || 'T3';
      let nRc = 0;
      for (const it of RC() ? RC().doAl(B.cod) : []) {
        if (!/^T[123]$/.test(it.classe)) continue;
        for (const v of it.vaos || []) { const j = B.idJ.get(String(v[0])); if (j !== undefined) VC[j] = it.classe; }
      }
      for (let j = 0; j < V.length; j++) if (VC[j] !== (CL0[V[j][4]] || 'T3')) nRc++;
      B.VC = VC; B.nRc = nRc;
      B.R = T.map((t, i) => {
        const m = { dia: 0, vence: 0, vencida: 0, sem: 0 }, ks = new Set(), porC = { T1: 0, T2: 0, T3: 0 };
        let ext = 0, limpo = 0, ult = null, ven = '', b0 = 90, b1 = -90, c0 = 180, c1 = -180, rc = false;
        for (const j of vt[i]) {
          const v = V[j], id = String(v[5]), u = ultV.get(id), c = VC[j];
          ext += v[8]; porC[c] += v[8];
          if (c !== CL0[i]) rc = true;
          m[situ(u, c)] += v[8];
          if (u) { limpo += v[8]; if (!ult || u > ult) ult = u; const x = vence(u, c); if (!ven || x < ven) ven = x; }
          const kk = ksV.get(id); if (kk) for (const k of kk) ks.add(k);
          b0 = Math.min(b0, v[0], v[2]); b1 = Math.max(b1, v[0], v[2]); c0 = Math.min(c0, v[1], v[3]); c1 = Math.max(c1, v[1], v[3]);
        }
        // situação do trecho: a pior com extensão relevante (mais de 10% do trecho ou de 300 m)
        const rel = k => m[k] > 300 || m[k] > 0.1 * ext;
        const sit = PIOR.find(k => m[k] && rel(k)) || PIOR.find(k => m[k]) || 'sem';
        let cls = CL0[i];
        if (rc) for (const c of ['T1', 'T2', 'T3']) if (porC[c] > porC[cls]) cls = c;
        const meio = vt[i].length ? V[vt[i][vt[i].length >> 1]] : null;
        const pos = Array.isArray(t.rotulo) && isFinite(t.rotulo[0]) ? t.rotulo : meio ? [(meio[0] + meio[2]) / 2, (meio[1] + meio[3]) / 2] : null;
        return { ext: ext || (t.ext || 0), limpo, ult, ven, m, ks: [...ks], sit, nae: naeN[t.nome] || 0, pos, seq: Number.isFinite(+t.ordem) && t.ordem !== null && t.ordem !== '' ? +t.ordem : i,
          caixa: vt[i].length ? [[b0, c0], [b1, c1]] : null, nome: t.nome, cls, clsBase: CL0[i], rc, porC, busca: semAc([t.nome, t.inicio, t.inicio_poste].join(' ')) };
      });
      B.CL = B.R.map(r => r.cls);
      const kmCls = { T1: 0, T2: 0, T3: 0 };
      if (nRc) for (let j = 0; j < V.length; j++) kmCls[VC[j]] += V[j][8];
      else B.R.forEach(r => { kmCls[r.cls] += r.ext; });
      B.kmCls = kmCls;
      B.ext = B.R.reduce((s, r) => s + r.ext, 0);
      B.grupos = {}; B.resumo = null;
    }
    // pedaços seguidos (vãos em sequência, a ponta de um no começo do outro) de cada chave: {chave: [[lat, lon], ...][]}
    function agrupa(A, chaveDe) {
      const out = new Map();
      for (let i = 0; i < A.T.length; i++) {
        let atual = null, ka = null, la = NaN, lo = NaN;
        for (const j of A.vt[i]) {
          const v = A.V[j], k = chaveDe(v, i, j);
          if (atual && k === ka && v[0] === la && v[1] === lo) atual.push([v[2], v[3]]);
          else {
            atual = [[v[0], v[1]], [v[2], v[3]]];
            if (!out.has(k)) out.set(k, []);
            out.get(k).push(atual);
          }
          ka = k; la = v[2]; lo = v[3];
        }
      }
      return out;
    }

    // ---------- estado ----------
    // AS: os alimentadores na tela (o 1º é o aberto, o do cartão); A: a aba escolhida (a lista, o trecho escolhido)
    let A = null, AS = [], pedido = 0, carregando = null, falhou = null;
    const somando = new Set();                                // códigos sendo adicionados (dados.js baixando)
    let addAberto = false, aviso = '', marca = null, marcaG = null;
    let modo = 'rede', sel = -1, listaN = LISTA_N, busca = '';
    let camadas = null, contornos = null, selG = null, rots = [], quadroRot = 0, tZoom = 0;
    const clsOn = c => { try { const o = ctx.cls(); return !o || o[c] !== false; } catch (e) { return true; } };
    const vistaSit = () => modo === 'faixa' && ctx.vistaFx && ctx.vistaFx() === 'sit';
    const bordaInsp = () => modo === 'faixa' && !!(ctx.inspBorda && ctx.inspBorda());
    const anoOn = a => !ctx.anoLigado || ctx.anoLigado(a);
    const sitOn = x => !ctx.sitLigada || ctx.sitLigada(x);        // (situação ligada na legenda da vista Vencimento)
    const nexeOn = x => !!(ctx.nexeLigada && ctx.nexeLigada(x));  // (Criadas 'c' e Pendentes 'p' ligadas na legenda da vista Por ano)
    const kZ = () => { const z = map.getZoom(); return z < 9 ? 0.5 : z < 11 ? 0.65 : z < 13 ? 0.82 : 1; };
    const PESO = { T1: 5, T2: 4, T3: 2.6 };
    const corCls = c => (ctx.COR && ctx.COR[c]) || { T1: '#3b82f6', T2: '#22c55e', T3: '#facc15' }[c];
    const corNae = n => { try { return n > 0 ? ctx.naeCor(n) : null; } catch (e) { return null; } };
    // (04/12, pedido do dono: "a OS de inspeção foi retirada do mapa e das visões") modo Inspeção: cada vão inspecionado na
    // cor do ano da inspeção mais recente (as cores da camada Inspeção do satélite, ctx.inCorAno), o resto neutro. Os vãos
    // e as OS vêm do dados/trechos/<COD>.js ("inspecao": a BASE INSPEÇÃO levada aos vãos do GIS por gera_trechos_al.py);
    // o tipo e a situação de cada OS (e as abertas e as que não estão na base) de dados/inspos/<COD>.json (gera_insp_os.py,
    // do OS_STATUS), por ctx.inspOs
    const inspOn = a => !ctx.inspLigado || ctx.inspLigado(a);
    const corInsp = a => (ctx.inCorAno ? ctx.inCorAno(a) : ({ 2021: '#a78bfa', 2022: '#6d28d9', 2023: '#22d3ee', 2024: '#4ade80', 2025: '#facc15', 2026: '#fb923c', 2027: '#f87171', 2028: '#f472b6' }[a] || '#bef264'));
    // id do vão → {ano, ult (AAAA-MM-DD), ks (índices em B.IN.os)}; feito uma vez por alimentador
    function inspV(B) {
      if (B.inspV) return B.inspV;
      if (B.IN === undefined) {                             // (a página antiga: o inspecao.js dela ainda não lido)
        extras(B).then(() => { B.inspV = null; B.grupos = {}; B.R.forEach(r => { r.insp = null; }); if (AS.includes(B)) { desenha(); pedeRotulos(); ctx.mudou && ctx.mudou(); } });
        return new Map();
      }
      const m = new Map(), I = B.IN;
      if (I && I.vaos && Array.isArray(I.os)) for (const id in I.vaos) {
        let u = '';
        for (const k of I.vaos[id]) { const d = I.os[k] && I.os[k].data; if (d && d > u) u = d; }
        if (u) m.set(String(id), { ano: +u.slice(0, 4), ult: u, ks: I.vaos[id] });
      }
      return (B.inspV = m);
    }
    // as OS de inspeção do OS_STATUS do alimentador (dados/inspos): número normalizado → [número, tipo, criada, executada, sit, elemento]
    const normOs = s => String(s || '').trim().replace(/\s+/g, ' ');
    function inspOs(B) {
      if (B.ios !== undefined) return Promise.resolve(B.ios);
      if (B.iosP) return B.iosP;
      B.iosP = (ctx.inspOs ? ctx.inspOs(B.cod) : Promise.resolve(null)).then(j => {
        B.ios = j && Array.isArray(j.os) ? { tipos: j.tipos || [], os: j.os, por: new Map(j.os.map(o => [normOs(o[0]), o])), gerado: j.gerado } : null;
        return B.ios;
      }, () => (B.ios = null));
      return B.iosP;
    }
    const SIT_OS = { e: 'executada', c: 'criada', p: 'programada', d: 'despachada', r: 'a reprogramar' };
    // as OS de inspeção de um trecho: as da BASE INSPEÇÃO nos vãos dele (com o tipo e a situação do OS_STATUS, se houver) e as
    // do OS_STATUS cujo ELEMENTO é o ativo que abre o trecho (as abertas e as que não estão na base). [{n, tipo, data, sit, m}]
    function osDoTrecho(B, i) {
      const I = B.IN, X = B.ios, out = new Map();
      if (I && I.vaos && Array.isArray(I.os)) {
        const m = new Map();
        for (const j of B.vt[i]) { const ks = I.vaos[String(B.V[j][5])]; if (ks) for (const k of ks) m.set(k, (m.get(k) || 0) + B.V[j][8]); }
        for (const [k, mm] of m) {
          const o = I.os[k]; if (!o) continue;
          const n = normOs(o.os_completa || o.os), x = X && X.por.get(n);
          out.set(n, { n, tipo: x ? X.tipos[x[1]] || '' : (o.crit || 'INSPEÇÃO'), data: x ? x[3] || x[2] : o.data, sit: x ? x[4] : 'e', m: mm });
        }
      }
      if (X) {
        const t = B.T[i], el = String(t.inicio_tipo === 'DJ' ? '' : t.inicio || '').replace(/\s+/g, '');
        if (el && /^\w+$/.test(el)) for (const x of X.os) if (x[5] === el && !out.has(normOs(x[0]))) out.set(normOs(x[0]), { n: normOs(x[0]), tipo: X.tipos[x[1]] || '', data: x[3] || x[2], sit: x[4], m: 0, el: true });
      }
      return [...out.values()].sort((a, b) => String(b.data).localeCompare(String(a.data)) || a.n.localeCompare(b.n));
    }
    const osLinha = o => `${esc(o.n)} <span>${esc(o.tipo)}${o.data ? ' · ' + (o.sit === 'e' ? '' : 'criada ') + br(o.data) : ''}${o.sit !== 'e' ? ' · <b style="color:#fbbf24">' + (SIT_OS[o.sit] || 'aberta') + '</b>' : ''}${o.el ? ' · no ativo do trecho' : ''}</span>`;

    // (04/12, pedido do dono: "as criadas de limpeza de faixa não estão aparecendo no T3") as marcas de OS de cada vão, como no
    // faixa.txt do estado: OS sem data de execução, CRIADA = 'c' (criada), outra situação (reprogramada...) = 'p' (pendente); a
    // OS parcial (mae) não conta. Vale para as três classes (T1, T2 e T3)
    function marcasV(B) {
      if (B.mkV) return B.mkV;
      const m = new Map();
      if (B.LP && Array.isArray(B.LP.os)) for (const [id, ks] of B.ksV) {
        let s = '';
        for (const k of ks) { const o = B.LP.os[k]; if (!o || o.mae || o.data) continue; const x = o.sit === 'CRIADA' ? 'c' : 'p'; if (!s.includes(x)) s += x; }
        if (s) m.set(id, s);
      }
      return (B.mkV = m);
    }
    // o traço das criadas (tracejado branco) e das pendentes (pontilhado com contorno escuro): o mesmo do satélite (estiloAno);
    // k = "c|T3" (criadas da classe), "p|T3" (pendentes) ou "pb|T3" (o contorno das pendentes); só na Faixa por ano, com o botão
    // ligado na legenda e a classe ligada
    function estiloX(k) {
      const [t, c] = k.split('|'), z = kZ(), lig = modo === 'faixa' && !vistaSit() && nexeOn(t === 'c' ? 'c' : 'p') && clsOn(c), d = (t === 'c' ? [6 * z, 7 * z] : [1, 11 * z]).join(' ');
      return t === 'pb' ? { color: '#0b0f14', weight: 9 * z, opacity: lig ? 0.8 : 0, dashArray: d } : { color: '#fff', weight: (t === 'c' ? 4 : 6) * z, opacity: lig ? 1 : 0, dashArray: d };
    }
    // a cor (e se é "dado" ou fundo) de cada vão no modo de agora: a chave dos grupos
    // (a classe é a de cada vão, B.VC: o vão reclassificado sai na cor e no prazo da classe nova)
    function chaveModo(B) {
      if (modo === 'insp') { const IV = inspV(B); return (v, i, j) => { const x = IV.get(String(v[5])); return B.VC[j] + '|i|' + (x ? x.ano : 0); }; }
      if (modo === 'faixa') {
        if (vistaSit()) return (v, i, j) => B.VC[j] + '|s|' + situ(B.ultV.get(String(v[5])), B.VC[j]);
        return (v, i, j) => { const u = B.ultV.get(String(v[5])); return B.VC[j] + '|a|' + (u ? +u.slice(0, 4) : 0); };
      }
      if (modo === 'nae') return (v, i, j) => B.VC[j] + '|n|' + B.R[i].nae;
      return (v, i, j) => B.VC[j] + '|r|';
    }
    function estiloDe(k) {                                   // k: "T2|a|2024", "T3|s|vencida", "T1|n|3", "T2|r|"
      const [c, t, x] = k.split('|'), w = PESO[c] * kZ(), vis = clsOn(c);
      let cor = corCls(c), dado = true;
      if (t === 'a') { const a = +x; if (!a || !anoOn(a)) { cor = FUNDOCOR; dado = false; } else cor = corAno(a); }
      else if (t === 's') { if (!sitOn(x)) { cor = '#4b5563'; dado = false; } else { cor = SIT[x] ? SIT[x][1] : FUNDOCOR; dado = x !== 'sem'; } }
      else if (t === 'n') { const cn = corNae(+x); cor = cn || FUNDOCOR; dado = !!cn; }
      else if (t === 'i') { const a = +x; if (!a || !inspOn(a)) { cor = FUNDOCOR; dado = false; } else cor = corInsp(a); }
      const peso = t === 'r' ? w : dado ? Math.max(w, 2.2 * kZ() + 1.6) : Math.max(1.6, w * 0.6);
      return { color: cor, weight: peso, opacity: vis ? (dado ? 1 : 0.9) : 0, ord: (t === 'a' || t === 'i' ? +x || 0 : t === 'n' ? +x : t === 's' ? 4 - PIOR.indexOf(x) : 0) };
    }
    function desenha() {
      tiraDesenho();
      if (!AS.length) return;
      const k = modo + (vistaSit() ? 's' : '');
      const op = { pane: 'st-al', renderer: rend, interactive: false, lineCap: 'round', lineJoin: 'round', smoothFactor: 1.5 };   // (1,5 px: menos pontos de longe)
      contornos = [];
      const todas = [];
      for (const B of AS) {                                  // (todos os alimentadores na tela: os contornos por baixo de tudo)
        if (B.oculto) continue;                              // (o olho do chip: escondido)
        if (!B.grupos[k]) B.grupos[k] = agrupa(B, chaveModo(B));
        if (!B.grupos.cls) B.grupos.cls = agrupa(B, (v, i, j) => B.VC[j]);
        for (const c of CLS) if (B.grupos.cls.has(c)) { const pl = L.polyline(B.grupos.cls.get(c), Object.assign({}, op)); pl._almC = c; contornos.push(pl); }
        // (04/12) Faixa com a Inspeção junto: a inspeção vira a borda larga na cor do ano por baixo da faixa (como no satélite
        // e na página antiga do alimentador)
        if (bordaInsp()) {
          if (!B.grupos.ib) { const IV = inspV(B); B.grupos.ib = agrupa(B, (v, i, j) => { const x = IV.get(String(v[5])); return x ? B.VC[j] + '|' + x.ano : ''; }); }
          B.grupos.ib.forEach((ls, x) => { if (!x) return; const pl = L.polyline(ls, Object.assign({}, op)); pl._almB = x; contornos.push(pl); });
        }
        B.grupos[k].forEach((ls, x) => todas.push([x, ls, estiloDe(x)]));
      }
      todas.sort((p, q) => CLS.indexOf(p[0].split('|')[0]) - CLS.indexOf(q[0].split('|')[0]) || p[2].ord - q[2].ord);
      camadas = todas.map(([x, ls]) => { const pl = L.polyline(ls, Object.assign({}, op)); pl._almK = x; return pl; });
      if (modo === 'faixa' && !vistaSit()) {                  // (criadas e pendentes por cima dos anos, pendentes por último)
        for (const x of ['c', 'p']) {
          const por = new Map();
          for (const B of AS) {
            if (B.oculto) continue;
            const g = B.grupos['x' + x] || (B.grupos['x' + x] = agrupa(B, (v, i, j) => ((marcasV(B).get(String(v[5])) || '').includes(x) ? B.VC[j] : '')));
            g.forEach((ls, c) => { if (c) por.set(c, (por.get(c) || []).concat(ls)); });
          }
          for (const [c, ls] of por) {
            if (x === 'p') { const bd = L.polyline(ls, Object.assign({}, op)); bd._almX = 'pb|' + c; camadas.push(bd); }
            const pl = L.polyline(ls, Object.assign({}, op)); pl._almX = x + '|' + c; camadas.push(pl);
          }
        }
      }
      estiliza(false);
      contornos.concat(camadas).forEach(pl => pl.addTo(map));
      projCh = chave();
      poeMascara();
    }
    function estiliza(pede = true) {
      if (!contornos) return;
      const k = kZ();
      for (const pl of contornos) {
        if (pl._almB) {                                     // (a borda da Inspeção por baixo da Faixa)
          const [c, a] = pl._almB.split('|'), w0 = Math.max(PESO[c] * k, 2.2 * k + 1.6);
          const st = { color: corInsp(+a), weight: w0 + 9 * k + 2, opacity: clsOn(c) && inspOn(+a) ? 0.95 : 0 };
          if (pede) pl.setStyle(st); else L.setOptions(pl, st);
          continue;
        }
        const w = PESO[pl._almC] * k;
        const st = { color: '#0b0f14', weight: (modo === 'rede' ? w : Math.max(w, 2.2 * k + 1.6)) + 3.5 * k + 1, opacity: clsOn(pl._almC) ? 0.7 : 0 };
        if (pede) pl.setStyle(st); else L.setOptions(pl, st);
      }
      for (const pl of camadas) { const st = pl._almX ? estiloX(pl._almX) : estiloDe(pl._almK); delete st.ord; if (pede) pl.setStyle(st); else L.setOptions(pl, st); }
      poeSel(false);
    }
    function tiraDesenho() {
      (contornos || []).concat(camadas || []).forEach(pl => pl.remove());
      contornos = camadas = null;
    }

    // ---------- trecho escolhido ----------
    const linhasJ = (B, js) => { const out = []; let at = null, la = NaN, lo = NaN; for (const j of js) { const v = B.V[j]; if (at && v[0] === la && v[1] === lo) at.push([v[2], v[3]]); else { at = [[v[0], v[1]], [v[2], v[3]]]; out.push(at); } la = v[2]; lo = v[3]; } return out; };
    const linhasDe = (i, B = A) => linhasJ(B, B.vt[i]);
    // a inspeção de um trecho: metros de vãos inspecionados e a data da mais recente (guardado no R do trecho)
    function inspTr(B, i) {
      const r = B.R[i];
      if (r.insp) return r.insp;
      const IV = inspV(B);
      let m = 0, ult = '';
      for (const j of B.vt[i]) { const x = IV.get(String(B.V[j][5])); if (x) { m += B.V[j][8]; if (x.ult > ult) ult = x.ult; } }
      return (r.insp = { m, ult });
    }
    function poeSel(enquadra) {
      if (selG) { selG.remove(); selG = null; }
      poeMarca();
      if (!A || A.oculto || sel < 0 || !A.vt[sel].length) return;
      const ls = linhasDe(sel), c = A.CL[sel], w = Math.max(PESO[c] * kZ(), 3);
      const op = { pane: 'st-alsel', renderer: rendSel, interactive: false, lineCap: 'round', lineJoin: 'round' };
      const r = A.R[sel], it = modo === 'insp' ? inspTr(A, sel) : null;
      // (08/12, bug do João: "aparece o trecho todo com faixa selecionada, mesmo que só uma parte tenha sido executada") na
      // Faixa o destaque vai só nos vãos do trecho com limpeza executada, cada um na cor do ano (ou da situação) dele; o resto
      // do trecho fica como está no mapa. Sem nenhum vão limpo, o trecho inteiro como antes (a cor "sem registro")
      if (modo === 'faixa' && A.ultV) {
        const ch = chaveModo(A), gr = new Map();
        for (const j of A.vt[sel]) {
          const v = A.V[j];
          if (!A.ultV.get(String(v[5]))) continue;
          const k = ch(v, sel, j);
          if (!gr.has(k)) gr.set(k, []);
          gr.get(k).push(j);
        }
        if (gr.size) {
          const g = [...gr].map(([k, js]) => [estiloDe(k).color, linhasJ(A, js)]), L2 = [];
          g.forEach(([, l]) => L2.push(L.polyline(l, Object.assign({ color: '#0b0f14', weight: w + 10, opacity: 0.75 }, op))));
          g.forEach(([, l]) => L2.push(L.polyline(l, Object.assign({ color: '#ffffff', weight: w + 6, opacity: 1 }, op))));
          g.forEach(([cr, l]) => L2.push(L.polyline(l, Object.assign({ color: cr, weight: w + 1, opacity: 1 }, op))));
          selG = L.layerGroup(L2).addTo(map);
          if (enquadra && r.caixa) vaiPara(L.latLngBounds(r.caixa), 17);
          return;
        }
        // nenhum vão limpo: não pinta o trecho como feito; só um contorno fino, neutro e tracejado marca a seleção
        selG = L.layerGroup([L.polyline(ls, Object.assign({ color: '#0b0f14', weight: 4, opacity: 0.6 }, op)),
          L.polyline(ls, Object.assign({ color: '#e5e7eb', weight: 2, opacity: 1, dashArray: '6 6' }, op))]).addTo(map);
        if (enquadra && r.caixa) vaiPara(L.latLngBounds(r.caixa), 17);
        return;
      }
      const cor = modo === 'faixa' ? (r.ult && !vistaSit() ? corAno(+r.ult.slice(0, 4)) : SIT[r.sit][1]) : modo === 'nae' ? (corNae(r.nae) || FUNDOCOR) : it ? (it.ult ? corInsp(+it.ult.slice(0, 4)) : FUNDOCOR) : corCls(c);
      selG = L.layerGroup([L.polyline(ls, Object.assign({ color: '#0b0f14', weight: w + 10, opacity: 0.75 }, op)),
        L.polyline(ls, Object.assign({ color: '#ffffff', weight: w + 6, opacity: 1 }, op)),
        L.polyline(ls, Object.assign({ color: cor, weight: w + 1, opacity: 1 }, op))]).addTo(map);
      if (enquadra && r.caixa) vaiPara(L.latLngBounds(r.caixa), 17);
    }
    // enquadra com folga do painel (à direita no computador, embaixo no celular) e da coluna da esquerda
    function vaiPara(b, zMax) {
      const f = ctx.folga ? ctx.folga(b) : { esq: 24, dir: 24, baixo: 24, topo: 24 };
      const op = { paddingTopLeft: L.point(f.esq, f.topo), paddingBottomRight: L.point(f.dir, f.baixo), maxZoom: zMax };
      // (02/12, pedido do dono: sem animação ao entrar e ao sair do alimentador, nem ao enquadrar um trecho) direto
      map.fitBounds(b, Object.assign({ animate: false }, op));
    }
    function escolhe(i, op = {}) {
      if (!A) return false;
      if (typeof i === 'string') { const nome = i; i = A.T.findIndex(t => t.nome === nome); }
      if (!(i >= 0 && i < A.T.length)) return false;
      sel = i;
      // a linha dele na lista: entra na parte mostrada, se estava abaixo
      const ord = ordem(), pos = ord.indexOf(i);
      if (pos >= listaN) listaN = Math.min(ord.length, pos + 10);
      if (pos < 0 && busca) busca = '';
      poeSel(op.enquadra !== false);
      pintaLista(true);
      pedeRotulos();
      const B = A;
      if (B.IN === undefined || B.MN === undefined) extras(B).then(() => { if (A === B && sel === i) pintaLista(); });
      return true;
    }
    function solta() {
      if (sel < 0) return false;
      sel = -1;
      poeSel(false);
      pintaLista();
      pedeRotulos();
      return true;
    }
    // a aba (o alimentador da lista e do detalhe) passa a ser B
    function ativa(B) {
      if (!B || B === A) return;
      A = B; sel = -1; listaN = LISTA_N; busca = ''; ordCache = null;
      if (marca) cancelaMarca(true);
      poeSel(false); pintaLista(); pedeRotulos();
      ctx.mudou && ctx.mudou();
    }

    // ---------- clique no mapa: o vão mais perto (grade de ~1 km, montada no 1º clique) ----------
    const CEL = 0.01;
    function grade(B = A) {
      if (B.grade) return B.grade;
      const g = new Map();
      B.V.forEach((v, j) => {
        const x0 = Math.floor(Math.min(v[1], v[3]) / CEL), x1 = Math.floor(Math.max(v[1], v[3]) / CEL);
        const y0 = Math.floor(Math.min(v[0], v[2]) / CEL), y1 = Math.floor(Math.max(v[0], v[2]) / CEL);
        for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const k = x + ',' + y; let l = g.get(k); if (!l) g.set(k, l = []); l.push(j); }
      });
      return (B.grade = g);
    }
    // o vão mais perto do ponto (a até px pixels) entre os alimentadores na tela (ou só em so): {B, j} ou null
    function vaoEm(ll, px = 12, so) {
      if (!AS.length) return null;
      const P = map.latLngToLayerPoint(ll);
      const q = map.layerPointToLatLng(P.add([px, px])), tol = Math.max(Math.abs(q.lat - ll.lat), Math.abs(q.lng - ll.lng));
      const x0 = Math.floor((ll.lng - tol) / CEL), x1 = Math.floor((ll.lng + tol) / CEL), y0 = Math.floor((ll.lat - tol) / CEL), y1 = Math.floor((ll.lat + tol) / CEL);
      let best = null, bd = px * px;
      for (const B of so ? [so] : AS) {
        if (B.oculto) continue;
        const g = grade(B), vistos = new Set();
        for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (const j of g.get(x + ',' + y) || []) {
          if (vistos.has(j)) continue;
          vistos.add(j);
          const v = B.V[j];
          if (!clsOn(B.VC[j])) continue;
          const a = map.latLngToLayerPoint([v[0], v[1]]), b = map.latLngToLayerPoint([v[2], v[3]]);
          const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((P.x - a.x) * dx + (P.y - a.y) * dy) / l2)) : 0;
          const d = (P.x - a.x - t * dx) ** 2 + (P.y - a.y - t * dy) ** 2;
          if (d <= bd) { bd = d; best = { B, j, d }; }
        }
      }
      return best;
    }
    function clique(ll, px) {                               // devolve o trecho escolhido (ou -1)
      if (marca) {                                          // marcando de um ponto a outro: o vão do ponto, só da aba
        const h = vaoEm(ll, px, A);
        if (!h) return -1;
        marcaPonto(h.j);
        return A.V[h.j][4];
      }
      const h = vaoEm(ll, px);
      if (!h) return -1;
      if (h.B !== A) ativa(h.B);
      escolhe(h.B.V[h.j][4], { enquadra: false });
      return h.B.V[h.j][4];
    }

    // ---------- reclassificar (02/12, pedido do dono) ----------
    // o trecho inteiro (os vãos dele) ou de um ponto a outro (marca: dois cliques na rede; o caminho pelos postes do
    // dados.js entre os dois vãos). Grava em ARGOS_RECLASS (config-faixa.js); o evento 'argos-reclass' refaz as contas
    const kmJs = (B, js) => js.reduce((s, j) => s + B.V[j][8], 0);
    function reclassifica(B, js, classe, info) {
      if (!RC() || !js.length || !/^T[123]$/.test(classe)) return false;
      const muda = js.filter(j => B.VC[j] !== classe);
      if (!muda.length) { aviso = `Esses vãos já são ${classe}.`; pintaTopo(); return false; }
      const km = kmJs(B, muda);
      aviso = `${NF0.format(muda.length)} vão${muda.length === 1 ? '' : 's'} (${kmm(km)}) agora ${classe}: só neste navegador até exportar.`;
      const it = RC().poe(Object.assign({ al: B.cod, classe, km: Math.round(km),
        vaos: muda.map(j => [String(B.V[j][5]), String(B.V[j][6]), String(B.V[j][7]), B.VC[j]]) }, info));
      if (!it) { aviso = 'Não deu para guardar neste navegador (armazenamento cheio ou bloqueado).'; pintaTopo(); return false; }
      return true;
    }
    // o grafo dos postes do alimentador (feito no 1º uso): poste → [[vão, outro poste], ...]
    function adj(B) {
      if (B.adj) return B.adj;
      const g = new Map(), poe = (p, j, q) => { let l = g.get(p); if (!l) g.set(p, l = []); l.push([j, q]); };
      B.V.forEach((v, j) => { const p = String(v[6]), q = String(v[7]); poe(p, j, q); poe(q, j, p); });
      return (B.adj = g);
    }
    // os vãos do caminho entre o vão j1 e o vão j2 (os dois inclusos; busca em largura pelos postes)
    function caminho(B, j1, j2) {
      if (j1 === j2) return [j1];
      const g = adj(B), alvo = new Set([String(B.V[j2][6]), String(B.V[j2][7])]), de = new Map(), fila = [];
      for (const p of [String(B.V[j1][6]), String(B.V[j1][7])]) { de.set(p, null); fila.push(p); }
      let fim = null;
      for (let k = 0; k < fila.length; k++) {
        const p = fila[k];
        if (alvo.has(p)) { fim = p; break; }
        for (const [j, q] of g.get(p) || []) if (!de.has(q) && j !== j1) { de.set(q, [p, j]); fila.push(q); }
      }
      if (!fim) return null;
      const meio = [];
      for (let p = fim; de.get(p); p = de.get(p)[0]) meio.push(de.get(p)[1]);
      return [j1].concat(meio.reverse().filter(j => j !== j1 && j !== j2), [j2]);
    }
    function comecaMarca() {
      if (!A) return;
      marca = { B: A, js: [], cam: null };
      aviso = '';
      pintaTopo(); poeMarca();
    }
    function cancelaMarca(quieto) {
      if (!marca) return false;
      marca = null;
      poeMarca();
      if (!quieto) pintaTopo();
      return true;
    }
    function marcaPonto(j) {
      if (!marca || marca.B !== A) return;
      if (marca.js.length >= 2) marca.js = [];
      marca.js.push(j);
      aviso = '';
      marca.cam = marca.js.length === 2 ? caminho(A, marca.js[0], marca.js[1]) : null;
      if (marca.js.length === 2 && !marca.cam) aviso = 'Os dois pontos não se ligam pela rede deste alimentador: marque de novo.';
      poeMarca(); pintaTopo();
    }
    function poeMarca() {
      if (marcaG) { marcaG.remove(); marcaG = null; }
      if (!marca || marca.B !== A || !marca.js.length) return;
      const op = { pane: 'st-alsel', renderer: rendSel, interactive: false, lineCap: 'round', lineJoin: 'round' };
      const ls = linhasJ(A, marca.cam || marca.js), w = 4;
      const cam = [L.polyline(ls, Object.assign({ color: '#0b0f14', weight: w + 8, opacity: 0.8 }, op)), L.polyline(ls, Object.assign({ color: '#fde047', weight: w + 2, opacity: 1 }, op))];
      for (const j of marca.js) { const v = A.V[j]; cam.push(L.circleMarker([(v[0] + v[2]) / 2, (v[1] + v[3]) / 2], Object.assign({ radius: 7, color: '#0b0f14', weight: 3, fillColor: '#fde047', fillOpacity: 1 }, op))); }
      marcaG = L.layerGroup(cam).addTo(map);
    }

    // ---------- rótulos dos trechos ----------
    // (02/12, pedido do dono) na visão Rede só a rede: o nome e a extensão do trecho (a data e o "sem limpeza" são da Faixa)
    function rotulo(B, i) {
      const r = B.R[i], c = B.CL[i], escolhido = B === A && i === sel;
      let cor, corpo;
      if (modo === 'nae') {
        cor = corNae(r.nae) || FUNDOCOR;
        corpo = `${r.nae ? NF0.format(r.nae) + ' NAE' : 'sem NAE'}<small>${kmm(r.ext)}</small>`;
      } else if (modo === 'insp') {
        const it = inspTr(B, i);
        cor = it.ult && inspOn(+it.ult.slice(0, 4)) ? corInsp(+it.ult.slice(0, 4)) : FUNDOCOR;
        corpo = it.ult ? `insp. ${br(it.ult)}<small>${deKm(it.m, r.ext)}</small>` : `sem inspeção<small>${kmm(r.ext)}</small>`;
      } else if (modo === 'faixa') {
        // (vista Vencimento: a situação do trecho, também o sem limpeza, que é pendência; Por ano: o ano da última, ou neutro)
        cor = vistaSit() ? SIT[r.sit][1] : r.ult ? corAno(+r.ult.slice(0, 4)) : FUNDOCOR;
        corpo = r.ult ? `${br(r.ult)}<small>${deKm(r.limpo, r.ext)}</small>` : `sem limpeza<small>${kmm(r.ext)}</small>`;
      } else {
        cor = corCls(c);
        corpo = `<small>${kmm(r.ext)}</small>`;
      }
      return `<div class="st-alr${c === 'T3' ? ' t3' : ''}${escolhido ? ' sel' : ''}" style="--c:${cor};--t:${texto(cor)}" title="${esc(r.nome)}${AS.length > 1 ? ' · ' + esc(B.cod) : ''}${r.rc ? ' · reclassificado aqui (era ' + r.clsBase + ')' : ''}${modo === 'faixa' ? ': ' + esc(SIT[r.sit][0].toLowerCase()) : ''}"><em>${esc(r.nome)}${r.rc ? ' ↻' : ''}</em>${corpo}</div>`;
    }
    const pedeRotulos = () => { if (!quadroRot) quadroRot = requestAnimationFrame(() => { quadroRot = 0; poeRotulos(); }); };
    function tiraRotulos() { rots.forEach(m => m.remove()); rots = []; }
    // quem ganha rótulo (pedido do usuário: "só nos trechos onde houve limpeza e nos T1/T2"): o escolhido sempre; trecho
    // com menos de MIN_ROT m, nunca; Rede: só T1 e T2; Faixa: T1, T2 e os T3 com limpeza (de perto, Z_T3); NAE: T1, T2 e os
    // T3 com NAE (de perto)
    function querRotulo(B, i, z) {
      if (B === A && i === sel) return true;
      const r = B.R[i];
      if (!clsOn(r.cls) || r.ext < MIN_ROT) return false;
      if (r.cls !== 'T3') return true;
      if (z < Z_T3) return false;
      return modo === 'faixa' ? !!r.ult : modo === 'nae' ? r.nae > 0 : modo === 'insp' ? inspTr(B, i).m > 0 : false;
    }
    // pontos ao longo do trecho onde o rótulo pode ficar: o ponto do rótulo do mapa do alimentador (t.rotulo) e depois o
    // meio, os quartos e as pontas da maior linha dele (feito uma vez por trecho)
    function lugares(B, i) {
      const r = B.R[i];
      if (r.lugares) return r.lugares;
      const out = r.pos ? [r.pos] : [];
      let maior = null, lm = -1;
      for (const l of linhasDe(i, B)) {
        let s = 0;
        for (let k = 1; k < l.length; k++) s += Math.hypot(l[k][0] - l[k - 1][0], l[k][1] - l[k - 1][1]);
        if (s > lm) { lm = s; maior = l; }
      }
      if (maior) for (const fr of [0.5, 0.3, 0.7, 0.15, 0.85, 0.05, 0.95]) {
        let a = lm * fr;
        for (let k = 1; k < maior.length; k++) {
          const d = Math.hypot(maior[k][0] - maior[k - 1][0], maior[k][1] - maior[k - 1][1]);
          if (a <= d) { const f = d ? a / d : 0; out.push([maior[k - 1][0] + f * (maior[k][0] - maior[k - 1][0]), maior[k - 1][1] + f * (maior[k][1] - maior[k - 1][1])]); break; }
          a -= d;
        }
      }
      return (r.lugares = out);
    }
    // quantas linhas da rede (vãos das classes ligadas) e ativos (chaves, religadores, fusíveis) passam por baixo do
    // retângulo q (px da tela); para na conta 'ate' (só interessa saber se é zero ou pouco)
    function cobre(q, px, ate) {
      const a = map.containerPointToLatLng([q.left, q.bottom]), b = map.containerPointToLatLng([q.right, q.top]);
      const x0 = Math.floor(a.lng / CEL), x1 = Math.floor(b.lng / CEL), y0 = Math.floor(a.lat / CEL), y1 = Math.floor(b.lat / CEL);
      if ((x1 - x0 + 1) * (y1 - y0 + 1) > 600) return 0;   // (de muito longe: não confere, as linhas já são finas)
      const dentro = (x, y) => x > q.left && x < q.right && y > q.top && y < q.bottom;
      let n = 0;
      for (const p of pontosAt()) {
        const c = px(p);
        if (c[0] > q.left - 4 && c[0] < q.right + 4 && c[1] > q.top - 4 && c[1] < q.bottom + 4 && ++n >= ate) return n;
      }
      for (let ib = 0; ib < AS.length; ib++) {
        if (AS[ib].oculto) continue;
        const B = AS[ib], g = grade(B), vistos = new Set();
        for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (const j of g.get(x + ',' + y) || []) {
          if (vistos.has(j)) continue;
          vistos.add(j);
          if (!clsOn(B.VC[j])) continue;
          const [ax, ay, bx, by] = px(j, ib);
          if (dentro(ax, ay) || dentro(bx, by) || corta(ax, ay, bx, by, q)) { if (++n >= ate) return n; }
        }
      }
      return n;
    }
    // o segmento corta uma das bordas do retângulo
    function corta(ax, ay, bx, by, q) {
      const seg = (cx, cy, dx, dy) => {
        const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
        if (!d) return false;
        const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d, u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d;
        return t >= 0 && t <= 1 && u >= 0 && u <= 1;
      };
      return seg(q.left, q.top, q.right, q.top) || seg(q.left, q.bottom, q.right, q.bottom) || seg(q.left, q.top, q.left, q.bottom) || seg(q.right, q.top, q.right, q.bottom);
    }
    // ativos dos alimentadores que o rótulo não cobre: as chaves de início (D.principais) e os fusíveis (D.fusiveis)
    const pontosAt = () => AS.filter(B => !B.oculto).flatMap(B => B.at || (B.at = [...(B.D.principais || []), ...(B.D.fusiveis || [])].filter(o => isFinite(o.lat) && isFinite(o.lon)).map(o => [o.lat, o.lon])));
    let rotMs = 0, rotN = 0;                                  // (medida: o tempo do último desenho dos rótulos)
    function poeRotulos() {
      tiraRotulos();
      if (!AS.length || map._animatingZoom) return;
      const t0 = performance.now();
      const z = map.getZoom(), vb = map.getBounds(), t = map.getSize(), cel = t.x < 600, max = ROT_MAX[cel ? 1 : 0];
      const cands = [];
      for (const B of AS) for (let i = 0; i < B.T.length; i++) {
        if (B.oculto) break;
        if (!querRotulo(B, i, z)) continue;
        if (B.R[i].caixa && !vb.intersects(B.R[i].caixa)) continue;   // (fora da vista: nem calcula os lugares)
        if (!lugares(B, i).some(ll => vb.contains(ll))) continue;
        cands.push([B, i]);
      }
      // o escolhido primeiro; depois o tronco, os ramais e os T3 (os maiores antes); a aba antes dos outros alimentadores
      const pr = ([B, i]) => CLS.length - CLS.indexOf(B.CL[i]);   // T1 1, T2 2, T3 3
      const eSel = ([B, i]) => B === A && i === sel;
      cands.sort((a, b) => eSel(b) - eSel(a) || pr(a) - pr(b) || (b[0] === A) - (a[0] === A) || b[0].R[b[1]].ext - a[0].R[a[1]].ext);
      const usa = cands.slice(0, max * 2);                 // (medidos de uma vez: mais que isso não cabe na tela)
      if (!usa.length) return;
      // medidas reais (uma passada de layout só)
      const cx = map.getContainer(), med = document.createElement('div');
      med.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;pointer-events:none';
      med.innerHTML = usa.map(([B, i]) => rotulo(B, i)).join('');
      cx.append(med);
      const tam = [...med.children].map(e => [e.offsetWidth, e.offsetHeight]);
      med.remove();
      const obst = (ctx.ocupados ? ctx.ocupados() : []).slice(), feitos = [], F = 3;
      const livre = R => !(R.left < 2 || R.top < 2 || R.right > t.x - 2 || R.bottom > t.y - 2) &&
        !feitos.concat(obst).some(o => R.left < o.right + F && R.right + F > o.left && R.top < o.bottom + F && R.bottom + F > o.top);
      // px da tela de cada vão (e de cada ativo), uma conta por desenho dos rótulos
      const cache = new Map();
      const px = (j, ib) => {
        const k = Array.isArray(j) ? j : ib * 1e7 + j;
        let c = cache.get(k);
        if (!c) {
          if (Array.isArray(j)) { const p = map.latLngToContainerPoint(j); c = [p.x, p.y]; }
          else { const v = AS[ib].V[j], a = map.latLngToContainerPoint([v[0], v[1]]), b = map.latLngToContainerPoint([v[2], v[3]]); c = [a.x, a.y, b.x, b.y]; }
          cache.set(k, c);
        }
        return c;
      };
      let n = 0;
      usa.forEach(([B, i], k) => {
        const escolhido = B === A && i === sel;
        if (n >= max && !escolhido) return;
        const [w, h] = tam[k];
        // o lugar ao longo do trecho que cabe sem cobrir outro rótulo e sem linha nem ativo por baixo; senão, o que cobre
        // menos (o T3 que só caberia em cima de linhas fica sem rótulo; o T1 e o T2 ficam no de menos linhas)
        let melhor = null;
        for (const ll of lugares(B, i)) {
          if (!vb.contains(ll)) continue;
          const p = map.latLngToContainerPoint(ll);
          const q = { left: p.x - w / 2, right: p.x + w / 2, top: p.y - 1.4 * h, bottom: p.y - 1.4 * h + h + 8 };
          if (!escolhido && !livre(q)) continue;
          const corpo = { left: q.left + 2, right: q.right - 2, top: q.top + 2, bottom: q.top + h - 2 };
          const c = cobre(corpo, px, melhor ? melhor.c : 4);
          if (!melhor || c < melhor.c) melhor = { ll, q, c };
          if (!c) break;
        }
        if (!melhor || (melhor.c > 0 && B.CL[i] === 'T3' && !escolhido)) return;
        feitos.push(melhor.q); n++;
        const mk = L.marker(melhor.ll, { pane: 'st-alrot', keyboard: false, interactive: true, bubblingMouseEvents: false, zIndexOffset: escolhido ? 1000 : 0,
          icon: L.divIcon({ className: 'st-alr-mk', iconSize: null, html: rotulo(B, i) }) });
        mk.on('click', e => { L.DomEvent.stopPropagation(e); if (B !== A) ativa(B); escolhe(i, { enquadra: true }); });
        mk.addTo(map);
        rots.push(mk);
      });
      rotMs = performance.now() - t0; rotN = rots.length;
    }

    // ---------- painel: os modos e a lista de trechos ----------
    const topo = document.createElement('div');
    topo.className = 'alm-topo';
    const lista = document.createElement('section');
    lista.className = 'alm-tr';
    lista.setAttribute('aria-label', 'Trechos do alimentador');
    const MODOS = [['rede', 'Rede', 'T1, T2 e T3 nas cores das classes'], ['faixa', 'Faixa', 'Limpeza de faixa: cada vão na cor do ano da última limpeza (na vista Vencimento da legenda, pela situação)'],
      ['nae', 'NAE', 'NAE-Vegetação de cada trecho (Crítica, 12 meses)'], ['insp', 'Inspeção', 'Vãos inspecionados, pela cor do ano da inspeção mais recente']];
    function pintaTopo() {
      const ae = document.activeElement, focoAdd = ae && ae.classList && ae.classList.contains('alm-add-q') && topo.contains(ae) ? ae.value : null;
      const st = carregando ? `<div class="alm-st" role="status"><i aria-hidden="true"></i>Carregando ${esc(carregando)}…</div>`
        : falhou ? `<div class="alm-st" role="status">${esc(falhou)}</div>` : '';
      // (03/12, pedido do dono) os alimentadores abertos não ficam mais em abas no painel nem com o "+ Alimentador": cada um
      // é um chip flutuante perto da busca (pintaChips: olho, nome, ×); entra outro clicando na linha dele ou pela busca
      pintaChips();
      const abas = '';
      // marcando de um ponto a outro na rede (reclassificar)
      let mk = '';
      if (marca && A) {
        const n = marca.js.length, js = marca.cam;
        mk = `<div class="alm-marca" role="status">${n < 2 ? `<span>Reclassificar de um ponto a outro: clique no <b>${n ? '2º ponto (o fim)' : '1º ponto (o início)'}</b> da rede de ${esc(A.cod)}.</span>`
          : js ? `<span>${NF0.format(js.length)} vãos · ${kmm(kmJs(A, js))} entre os postes ${esc(A.V[marca.js[0]][6])} e ${esc(A.V[marca.js[1]][7])}. Reclassificar como:</span>` +
            `<span><span class="alm-rcb">${['T1', 'T2', 'T3'].map(c => `<button type="button" data-alm-rcm="${c}" style="--c:${corCls(c)}">${c}</button>`).join('')}</span></span>`
          : '<span>Os dois pontos não se ligam pela rede: clique de novo no 1º ponto.</span>'}` +
          '<span><button type="button" class="alm-lk" data-alm="marca-x">Cancelar a marcação (Esc)</button></span></div>';
      }
      const av = aviso ? `<p class="alm-loc" role="status">${esc(aviso)}</p>` : '';
      // (03/12) sem a dica das cores nem a linha "N trechos · km": a tabela de classes embaixo já traz as cores, os trechos e os km
      const dica = '';
      topo.innerHTML = `${abas}${st}${dica}${mk}${av}${A && !carregando && ctx.faixa ? `<button type="button" class="alm-fx" data-alm-fx="1" aria-pressed="${ctx.faixaAtiva ? ctx.faixaAtiva() : false}" title="Escolher trechos da faixa no mapa: clique nos trechos, de um ativo a outro, Leve e Pesada, croqui (${ctx.mac ? '⌘M' : 'Ctrl+M'})">Escolher trechos da faixa <kbd>${ctx.mac ? '⌘M' : 'Ctrl+M'}</kbd></button>` : ''}`;
      if (addAberto) {
        let dl = document.getElementById('alm-dl');
        if (!dl) { dl = document.createElement('datalist'); dl.id = 'alm-dl'; dl.innerHTML = (ctx.codigos ? ctx.codigos() : []).map(c => `<option value="${esc(c)}">`).join(''); document.body.append(dl); }
        const q = topo.querySelector('.alm-add-q');
        if (q) { if (focoAdd !== null) q.value = focoAdd; q.focus({ preventScroll: true }); }
      }
    }
    // ---------- chips flutuantes (03/12, pedido do dono: "[olho LD02022033 ×]", empilhando conforme abre) ----------
    // um chip por alimentador aberto, perto da busca (quem põe na tela é mapa-sat-to.js: noChips()); o olho mostra/esconde a
    // rede daquele no mapa, o nome faz dele o ativo do painel, o × fecha só ele (o último fecha tudo)
    const chipsEl = document.createElement('div');
    chipsEl.className = 'alm-chips';
    chipsEl.setAttribute('role', 'group');
    chipsEl.setAttribute('aria-label', 'Alimentadores abertos no mapa');
    chipsEl.hidden = true;
    const OLHO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
    const OLHO_X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.7 8.4 2 12 2 12s3.6 7 10 7a9.8 9.8 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
    function pintaChips() {
      const ae = document.activeElement, foco = ae && chipsEl.contains(ae) ? [ae.dataset.almChip, ae.dataset.c] : null;
      chipsEl.hidden = !AS.length && !somando.size && !carregando;
      const chip = (cod, B) => {
        const vis = !B || !B.oculto, at = B && B === A;
        return `<div class="alm-c2${at ? ' at' : ''}${vis ? '' : ' off'}" style="--c:${B ? corAl(B) : '#94a3b8'}">` +
          `<button type="button" class="alm-c2o" data-alm-chip="olho" data-c="${esc(cod)}" aria-pressed="${vis}" aria-label="${vis ? 'Esconder' : 'Mostrar'} ${esc(cod)} no mapa" title="${vis ? 'Esconder' : 'Mostrar'} ${esc(cod)} no mapa"${B ? '' : ' disabled'}>${vis ? OLHO : OLHO_X}</button>` +
          `<button type="button" class="alm-c2n" data-alm-chip="ativa" data-c="${esc(cod)}" aria-current="${at}" title="${at ? esc(cod) + ': é o do painel' : 'Ver ' + esc(cod) + ' no painel'}"${B ? '' : ' disabled'}>${esc(cod)}${B ? '' : '…'}</button>` +
          `<button type="button" class="alm-c2x" data-alm-chip="tira" data-c="${esc(cod)}" aria-label="Fechar ${esc(cod)}" title="Fechar ${esc(cod)}${AS.length === 1 && B ? ' (fecha o alimentador)' : ''}"${B ? '' : ' disabled'}>×</button></div>`;
      };
      chipsEl.innerHTML = AS.map(B => chip(B.cod, B)).join('') + [...somando, ...(carregando && !AS.length ? [carregando] : [])].map(c => chip(c, null)).join('');
      if (foco) { const f = chipsEl.querySelector(`[data-alm-chip="${foco[0]}"][data-c="${String(foco[1] || '').replace(/[^A-Za-z0-9_-]/g, '')}"]`); if (f) f.focus({ preventScroll: true }); }
      if (ctx.chipsMudou) ctx.chipsMudou();
    }
    // a cor do chip: um filete com a cor de cada alimentador quando há mais de um (o 1º sem, o desenho é o das classes)
    const corAl = B => (AS.length > 1 ? ['#f08a5d', '#a78bfa', '#22d3ee', '#f472b6', '#facc15', '#4ade80', '#fb7185', '#60a5fa', '#e879f9', '#fbbf24'][AS.indexOf(B) % 10] : 'transparent');
    chipsEl.addEventListener('click', e => {
      const b = e.target.closest('button[data-alm-chip]');
      if (!b || b.disabled) return;
      e.stopPropagation();
      const B = AS.find(x => x.cod === b.dataset.c);
      if (!B) return;
      const q = b.dataset.almChip;
      if (q === 'tira') { tira(B.cod); return; }
      if (q === 'olho') { mostra(B, !!B.oculto); return; }
      if (q === 'ativa') {
        if (B.oculto) mostra(B, true);
        if (B !== A) ativa(B); else pintaChips();
        // (fora da vista: vai até ele; na vista, o mapa fica onde está)
        if (B.caixa && !map.getBounds().intersects(L.latLngBounds(B.caixa))) vaiPara(L.latLngBounds(B.caixa), 16);
      }
    });
    ['pointerdown', 'dblclick', 'wheel'].forEach(ev => chipsEl.addEventListener(ev, e => e.stopPropagation()));
    // mostra / esconde a rede de um alimentador (o olho do chip): o desenho, os rótulos, a NAE e o clique deixam de vê-lo
    function mostra(B, sim) {
      B.oculto = !sim;
      if (!sim && B === A && sel >= 0) solta();
      desenha(); poeNae(); pedeRotulos(); poeSel(false);
      pintaChips();
    }

    topo.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.almModo) { if (ctx.pedeModo) ctx.pedeModo(b.dataset.almModo); else poeModo(b.dataset.almModo); return; }
      if (b.dataset.almAba) { const B = AS.find(x => x.cod === b.dataset.almAba); if (B && B !== A) ativa(B); else if (B) { solta(); } return; }
      if (b.dataset.almTira) { tira(b.dataset.almTira); return; }
      if (b.dataset.almMais) { addAberto = !addAberto; pintaTopo(); return; }
      if (b.dataset.almFx) { if (ctx.faixa) ctx.faixa(); return; }
      if (b.dataset.almRcm && marca && marca.cam) {
        const js = marca.cam, de = String(A.V[marca.js[0]][6]), ate = String(A.V[marca.js[1]][7]);
        const nomes = [...new Set(js.map(j => A.T[A.V[j][4]].nome))];
        reclassifica(A, js, b.dataset.almRcm, { de, ate, trecho: nomes.slice(0, 6).join(', ') + (nomes.length > 6 ? '…' : '') });
        cancelaMarca();
        return;
      }
      if (b.dataset.alm === 'marca-x') cancelaMarca();
    });
    topo.addEventListener('submit', e => {
      e.preventDefault();
      const q = topo.querySelector('.alm-add-q'), cod = q ? q.value.trim().toUpperCase().replace(/\s+/g, '') : '';
      if (!cod) return;
      const cods = ctx.codigos ? ctx.codigos() : null;
      if (cods && cods.length && !cods.includes(cod)) { aviso = `${cod}: não é um alimentador do mapa.`; pintaTopo(); return; }
      addAberto = false;
      adiciona(cod);
    });
    // ordem da lista (pedido do usuário: a classificação do alimentador, em sequência, sem misturar com a do mapa geral):
    // Sequência = T1, depois os T2, depois os T3, na ordem da rede (o campo ordem do trecho, se o dados.js trouxer; senão a
    // ordem do próprio dados.js, a mesma da lista "T1 › T2 › T3" da página antiga); ou a maior NAE, a maior extensão, a
    // limpeza mais recente. A escolha fica guardada no navegador. O modo do mapa não muda a ordem
    const ORDENS = [['seq', 'Sequência'], ['nae', 'Maior NAE'], ['ext', 'Maior extensão'], ['ult', 'Última limpeza']];
    let ordemL = (() => { try { const v = localStorage.getItem('alm-ordem'); return ORDENS.some(o => o[0] === v) ? v : 'seq'; } catch (e) { return 'seq'; } })();
    let ordCache = null;
    function ordem() {
      if (!A) return [];
      const k = ordemL + '|' + busca;
      if (ordCache && ordCache.k === k && ordCache.A === A) return ordCache.l;
      const q = semAc(busca.trim());
      const idx = A.R.map((r, i) => i).filter(i => !q || A.R[i].busca.includes(q));
      const ci = i => ['T1', 'T2', 'T3'].indexOf(A.CL[i]);
      const seq = (a, b) => ci(a) - ci(b) || A.R[a].seq - A.R[b].seq;
      if (ordemL === 'nae') idx.sort((a, b) => A.R[b].nae - A.R[a].nae || seq(a, b));
      else if (ordemL === 'ext') idx.sort((a, b) => A.R[b].ext - A.R[a].ext || seq(a, b));
      else if (ordemL === 'ult') idx.sort((a, b) => String(A.R[b].ult || '').localeCompare(String(A.R[a].ult || '')) || seq(a, b));
      else idx.sort(seq);
      ordCache = { k, A, l: idx };
      return idx;
    }
    function linha(i) {
      const r = A.R[i], c = A.CL[i], cor = corCls(c);
      const rc = r.rc ? `<span class="alm-rc" title="Reclassificado neste navegador (era ${r.clsBase}); vale só aqui até exportar">${r.clsBase}→${c}</span>` : '';
      const nae = r.nae ? `<b style="color:#fca5a5">${NF0.format(r.nae)}</b>` : '<span style="opacity:.4">—</span>';
      const det = i === sel ? `<tr class="alm-dr"><td colspan="5">${detalhe(i)}</td></tr>` : '';
      return `<tr data-t="${i}" aria-current="${i === sel}"><td><button type="button" class="alm-t" data-t="${i}" aria-current="${i === sel}" aria-expanded="${i === sel}" title="Enquadrar e realçar ${esc(r.nome)}">${esc(r.nome)}${rc}</button></td>` +
        `<td><i style="--c:${cor}" aria-hidden="true"></i>${c}</td><td class="n">${kmm(r.ext)}</td>` +
        `<td title="Limpeza de faixa: ${esc(SIT[r.sit][0].toLowerCase())} (a pior com mais de 10% ou 300 m do trecho)"><i style="--c:${SIT[r.sit][1]}" aria-hidden="true"></i>${CURTO[r.sit]}</td>` +
        `<td class="n" title="NAE-Vegetação no trecho (Crítica, 12 meses)">${nae}</td></tr>${det}`;
    }
    // inspeção (inspecao.js: os vãos inspecionados) e manutenção da inspeção (manutencao.js: as OS do trecho ARGOS) do trecho
    function inspTrecho(i) {
      if (A.IN === undefined) return '<em>carregando…</em>';
      const I = A.IN;
      if (!I || !I.vaos) return 'sem o arquivo de inspeção deste alimentador';
      if (A.ios === undefined) { const B = A; inspOs(B).then(() => { if (A === B && sel === i) pintaLista(); }); }
      const it = inspTr(A, i), os = osDoTrecho(A, i);
      // (04/12, pedido do dono) o número de cada OS de inspeção do trecho (tipo, data, aberta)
      const lista = os.length ? `<ul>${os.slice(0, 8).map(o => `<li><i style="--c:${o.sit === 'e' && o.data ? corInsp(+o.data.slice(0, 4)) : '#fbbf24'}"></i>${osLinha(o)}</li>`).join('')}` +
        `${os.length > 8 ? `<li><span>+${os.length - 8} OS</span></li>` : ''}</ul>` : '';
      return (it.m ? `${deKm(it.m, A.R[i].ext)} inspecionados${it.ult ? ' · última ' + br(it.ult) : ''}` : 'nenhum vão inspecionado neste trecho') + lista;
    }
    function manutTrecho(i) {
      if (A.MN === undefined) return '<em>carregando…</em>';
      const M = A.MN;
      if (!M || !Array.isArray(M.os)) return 'sem o arquivo de manutenção deste alimentador';
      const nome = A.T[i].nome, os = M.os.filter(o => o.tr_argos === nome);
      if (!os.length) return 'nenhuma OS gerada pela inspeção neste trecho';
      const ex = os.filter(o => o.sit === 'EXECUTADA').length, ab = os.length - ex, venc = os.filter(o => o.sit !== 'EXECUTADA' && o.limite && o.limite < HOJE).length;
      return `${NF0.format(os.length)} OS da inspeção · ${NF0.format(ex)} executada${ex === 1 ? '' : 's'}${ab ? ` · ${NF0.format(ab)} aberta${ab === 1 ? '' : 's'}` : ''}${venc ? ` (<b style="color:#fca5a5">${NF0.format(venc)} vencida${venc === 1 ? '' : 's'}</b>)` : ''}`;
    }
    function detalhe(i) {
      const r = A.R[i], t = A.T[i], c = A.CL[i], LP = A.LP;
      const bar = `<div class="alm-bar">${PIOR.map(k => (r.m[k] ? `<i style="width:${(100 * r.m[k] / (r.ext || 1)).toFixed(1)}%;background:${SIT[k][1]}" title="${SIT[k][0]}: ${kmT(r.m[k])}"></i>` : '')).join('')}</div>`;
      const sitTxt = `<b>${SIT[r.sit][0]}</b>${bar}${PIOR.filter(k => r.m[k]).map(k => `${CURTO[k]} ${kmm(r.m[k])}`).join(' · ')}`;
      const prox = r.m.sem ? 'já (vãos sem registro)' : r.ven ? (r.ven < HOJE ? 'vencida desde ' : '') + br(r.ven) : '—';
      const oss = (LP && r.ks.length) ? r.ks.map(k => LP.os[k]).filter(Boolean).filter(o => !o.mae)
        .sort((a, b) => String(b.data || b.criada || '').localeCompare(String(a.data || a.criada || ''))) : [];
      const osH = oss.length ? `<ul>${oss.slice(0, 6).map(o => `<li><i style="--c:${o.data ? corAno(+o.data.slice(0, 4)) : '#9ca3af'}"></i>${esc(o.os)} <span>${o.data ? 'executada ' + br(o.data) : esc(String(o.sit || '').toLowerCase()) + (o.criada ? ' · criada ' + br(o.criada) : '')}</span></li>`).join('')}` +
        `${oss.length > 6 ? `<li><span>+${oss.length - 6} OS</span></li>` : ''}</ul>` : '—';
      // a classe (com o prazo dela) e, misturado, os km de cada classe dos vãos; reclassificar o trecho inteiro ou de um
      // ponto a outro (só neste navegador até exportar)
      const mist = ['T1', 'T2', 'T3'].filter(k => r.porC[k] > 0);
      const clsTxt = `${c} · a cada ${esc(prazoTxt(c))}${r.rc ? ` · <b>reclassificado</b> (era ${r.clsBase})` : ''}${mist.length > 1 ? `<br><small>${mist.map(k => `${k} ${kmm(r.porC[k])}`).join(' · ')}</small>` : ''}`;
      // (08/12, pedido do dono) as fases do trecho (metros de cada uma, do GIS) e a da chave que abre o trecho
      const fs = t.fases && Object.keys(t.fases).length ? Object.entries(t.fases) : null;
      const fasesTxt = fs ? (fs.length === 1 ? `<b>${esc(fs[0][0])}</b> (todo o trecho)` : fs.map(([f, m], k) => `${k ? '' : '<b>'}${esc(f)} ${kmm(m)}${k ? '' : '</b>'}`).join(' · ')) : (t.fase ? esc(t.fase) : '—');
      const ch = t.inicio ? [...(A.D.principais || []), ...(A.D.fusiveis || [])].find(o => o.nome === t.inicio) : null;
      const faseCh = ch && ch.fase ? ` · <b>${esc(ch.fase.replace(/o$/, 'a'))}</b>` : '';
      const rcH = RC() ? `<span class="alm-rcb" role="group" aria-label="Reclassificar o trecho inteiro">${['T1', 'T2', 'T3'].map(k =>
        `<button type="button" data-alm-rc="${k}" aria-pressed="${mist.length === 1 && c === k}" style="--c:${corCls(k)}" title="O trecho ${esc(r.nome)} inteiro como ${k}">${k}</button>`).join('')}</span>` +
        '<button type="button" class="alm-lk" data-alm="marca" title="Reclassificar de um ponto a outro na rede (só neste navegador até exportar)">de um ponto a outro…</button>' : '<em>indisponível (config-faixa.js)</em>';
      const L = (k, v) => `<tr><th>${k}</th><td>${v}</td></tr>`;
      return `<div class="alm-det" role="region" aria-label="Trecho ${esc(r.nome)}"><table class="alm-dt">` +
        L('Classe', clsTxt) + L('Fases', fasesTxt) +
        (t.inicio ? L('Início', `${esc(t.inicio)}${faseCh}${t.inicio_poste ? ' · poste ' + esc(t.inicio_poste) : ''}${t.pai ? ' · sai do ' + esc(t.pai) : ''}`) : '') +
        L('Última', r.ult ? `${br(r.ult)} · ${deKm(r.limpo, r.ext)}` : '—') +
        L('Situação', sitTxt) + L('Próxima até', prox) +
        L('NAE', r.nae ? NF0.format(r.nae) : '—') +
        L('Inspeção', inspTrecho(i)) + L('Manutenção', manutTrecho(i)) +
        L('OS de faixa', osH) + L('Reclassificar', rcH) + '</table></div>';
    }
    function pintaLista(rola) {
      pintaTopo();
      if (!A) { lista.innerHTML = ''; lista.hidden = true; return; }
      lista.hidden = false;
      const foco = document.activeElement, eraBusca = foco && foco.classList && foco.classList.contains('alm-q'), pos = eraBusca ? foco.selectionStart : 0;
      const ord = ordem(), n = Math.min(listaN, ord.length);
      const cab = `<header><b>Trechos${AS.length > 1 ? ' · ' + esc(A.cod) : ''}</b><em>${busca ? `${NF0.format(ord.length)} de ` : ''}${NF0.format(A.T.length)}</em></header>`;
      // as reclassificações deste alimentador: locais até exportar (o aviso fica à vista enquanto houver)
      const rcs = RC() ? RC().doAl(A.cod) : [];
      const rcH = rcs.length ? `<p class="alm-loc">↻ ${NF0.format(rcs.length)} reclassificaç${rcs.length === 1 ? 'ão' : 'ões'} (${NF0.format(A.nRc)} vãos) <b>só neste navegador</b> até exportar · ` +
        '<button type="button" class="alm-lk" data-alm="rc-exp">Exportar reclassificações</button> · <button type="button" class="alm-lk" data-alm="rc-desf">Desfazer a última</button></p>' : '';
      lista.innerHTML = cab + rcH + `<div class="alm-fer"><input class="alm-q" type="search" placeholder="Buscar trecho, chave ou poste" aria-label="Buscar trecho, chave ou poste" value="${esc(busca)}">` +
        `<label class="alm-ord"><span class="alm-ordt">Ordem</span> <select aria-label="Ordem da lista de trechos">${ORDENS.map(([v, n]) => `<option value="${v}"${v === ordemL ? ' selected' : ''}>${n}</option>`).join('')}</select></label></div>` +
        (n ? `<table class="alm-tb"><colgroup><col class="c-t"><col class="c-c"><col class="c-k"><col class="c-f"><col class="c-n"></colgroup>` +
          '<thead><tr><th>Trecho</th><th>Cl.</th><th class="n">Ext.</th><th>Faixa</th><th class="n">NAE</th></tr></thead>' +
          `<tbody>${ord.slice(0, n).map(linha).join('')}</tbody></table>` : '<p class="alm-vazio">Nenhum trecho com esse nome.</p>') +
        (ord.length > n ? `<button type="button" class="alm-x" data-alm="mais">Ver mais (${NF0.format(ord.length - n)})</button>` : '');
      if (eraBusca) { const q = lista.querySelector('.alm-q'); q.focus({ preventScroll: true }); try { q.setSelectionRange(pos, pos); } catch (e) { /* (tipo search) */ } }
      if (rola && sel >= 0) { const b = lista.querySelector(`.alm-t[data-t="${sel}"]`); if (b) b.scrollIntoView({ block: 'nearest' }); }
    }
    lista.addEventListener('click', e => {
      const b = e.target.closest('button') || e.target.closest('tr[data-t]');      // (a linha inteira é clicável)
      if (!b) return;
      if (b.dataset.alm === 'mais') { listaN += LISTA_MAIS; pintaLista(); return; }
      if (b.dataset.alm === 'rc-exp') { if (RC()) RC().baixa(); return; }
      if (b.dataset.alm === 'rc-desf') { const l = RC() ? RC().doAl(A.cod) : []; if (l.length) { aviso = 'Desfeita a última reclassificação de ' + A.cod + '.'; RC().tira(l[l.length - 1].id); } return; }
      if (b.dataset.alm === 'marca') { comecaMarca(); return; }
      if (b.dataset.almRc && sel >= 0) { const r = A.R[sel]; reclassifica(A, A.vt[sel], b.dataset.almRc, { trecho: r.nome }); return; }
      if (b.dataset.t !== undefined) {
        const i = +b.dataset.t;
        if (i === sel) solta(); else escolhe(i, { enquadra: true });
        const nb = lista.querySelector(`.alm-t[data-t="${i}"]`);   // (a lista foi refeita: o foco volta à mesma linha)
        if (nb) nb.focus({ preventScroll: true });
      }
    });
    lista.addEventListener('change', e => {
      if (!e.target.closest('.alm-ord')) return;
      ordemL = e.target.value; ordCache = null; listaN = LISTA_N;
      try { localStorage.setItem('alm-ordem', ordemL); } catch (x) { /* sem armazenamento */ }
      pintaLista();
      const s = lista.querySelector('.alm-ord select'); if (s) s.focus({ preventScroll: true });
    });
    let tBusca = 0;
    lista.addEventListener('input', e => {
      if (!e.target.classList.contains('alm-q')) return;
      clearTimeout(tBusca);
      const v = e.target.value;
      tBusca = setTimeout(() => { busca = v; listaN = LISTA_N; pintaLista(); }, 140);
    });
    lista.addEventListener('keydown', e => {
      if (e.key === 'Enter' && e.target.classList.contains('alm-q')) { const o = ordem(); if (o.length) { e.preventDefault(); escolhe(o[0], { enquadra: true }); } }
    });

    // ---------- abrir, fechar, modos ----------
    function aoZoom() { projCh = chave(); clearTimeout(tZoom); tZoom = setTimeout(() => { if (A) { estiliza(true); pedeRotulos(); } }, window.__argosGirando && window.__argosGirando() ? 260 : 0); }
    // as linhas projetadas para a origem de pixels de agora: o Leaflet só reprojeta no zoomend e no viewreset, e um voo
    // começado dentro do moveend de outro (abrir: o zoom na rede e, com os trechos lidos, o enquadramento) deixava o desenho
    // deslocado (visto no LD03046026: a rede uns 300 px ao lado dos rótulos). No fim de cada movimento, se a origem mudou
    // sem reprojetar, reprojeta (o desenho todo, uma vez)
    let projCh = '';
    const chave = () => { const po = map.getPixelOrigin(); return map.getZoom() + '|' + po.x + '|' + po.y; };
    function confereProj() {
      const ch = chave();
      if (ch === projCh || !contornos) { projCh = ch; return; }
      projCh = ch;
      contornos.concat(camadas || []).forEach(pl => pl._project());
      if (rend._map) rend._update();
      if (selG) { selG.eachLayer(pl => pl._project()); if (rendSel._map) rendSel._update(); }
    }
    // a BT e os ativos (pontos) dos outros alimentadores esmaecidos, os do aberto normais (pedido do usuário). Os dois são
    // imagens do estado inteiro (rede-raster.js: rr-bt, rr-ativos; busca-gis.js: gis-perto), sem como separar por
    // alimentador: uma máscara (CSS mask) nos panes deles, refeita no fim de cada movimento, com MASC_OP no mapa todo e opaca
    // num corredor em volta da rede do aberto (MASC_M metros de cada lado: a BT sai dos trafos dele, ao lado da MT). A
    // imagem da máscara é pequena (1/4 da tela, com meia tela de folga em volta) e as linhas são as já projetadas. No
    // zoom e no arrasto além da folga ela fica para trás até o fim do movimento
    const MASC_PANES = ['rr-bt', 'rr-ativos', 'gis-perto'], MASC_OP = 0.3, MASC_M = 150, MASC_K = 4;
    let mascCv = null, mascUrl = '';
    const mascObs = new Map();                                // pane → MutationObserver (o filho novo também desloca)
    let mascA = null;                                         // o canto da máscara (px do mapa, layer point)
    // (o pane do Leaflet não tem tamanho, e o navegador não aplica máscara em caixa vazia nem nos quadros com transform
    // dela fora da caixa: o pane ganha a caixa da máscara, no canto mascA, e cada filho dele volta o mesmo tanto com
    // left/top; o Leaflet posiciona os filhos por transform, que soma com isso)
    const desloca = (el, a) => { if (el.nodeType !== 1) return; el.style.left = a ? -a.x + 'px' : ''; el.style.top = a ? -a.y + 'px' : ''; };
    function poeMascara() {
      if (!A || !contornos) { tiraMascara(); return; }
      const t = map.getSize(), a = map.containerPointToLayerPoint(t.multiplyBy(-0.5)).round(), w = t.x * 2, h = t.y * 2;
      if (!mascCv) mascCv = document.createElement('canvas');
      const W = Math.ceil(w / MASC_K), H = Math.ceil(h / MASC_K);
      mascCv.width = W; mascCv.height = H;
      const x = mascCv.getContext('2d');
      x.clearRect(0, 0, W, H);
      x.fillStyle = `rgba(0,0,0,${MASC_OP})`; x.fillRect(0, 0, W, H);
      const c = map.getCenter(), mpp = 40075016.7 * Math.cos(c.lat * Math.PI / 180) / Math.pow(2, map.getZoom() + 8);
      x.lineWidth = Math.max(20, Math.min(400, 2 * MASC_M / mpp)) / MASC_K;
      x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#000';
      x.beginPath();
      for (const pl of contornos) {
        if (!clsOn(pl._almC)) continue;
        for (const r of pl._rings || []) for (let k = 0; k < r.length; k++) {
          const px = (r[k].x - a.x) / MASC_K, py = (r[k].y - a.y) / MASC_K;
          if (k) x.lineTo(px, py); else x.moveTo(px, py);
        }
      }
      x.stroke();
      mascUrl = mascCv.toDataURL('image/png');
      mascA = a;
      for (const nome of MASC_PANES) {
        const p = map.getPane(nome);
        if (!p) continue;
        const st = p.style;
        st.left = a.x + 'px'; st.top = a.y + 'px'; st.width = w + 'px'; st.height = h + 'px';
        for (const k of p.children) desloca(k, a);
        if (!mascObs.has(p)) {
          const o = new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) desloca(n, mascA); });
          o.observe(p, { childList: true });
          mascObs.set(p, o);
        }
        for (const pre of ['', 'webkit']) {
          const k = n => (pre ? pre + n : n.charAt(0).toLowerCase() + n.slice(1));
          st[k('MaskImage')] = `url(${mascUrl})`;
          st[k('MaskRepeat')] = 'no-repeat';
          st[k('MaskPosition')] = '0 0';
          st[k('MaskSize')] = '100% 100%';
        }
      }
    }
    function tiraMascara() {
      if (!mascUrl) return;
      mascUrl = ''; mascA = null;
      mascObs.forEach(o => o.disconnect());
      mascObs.clear();
      for (const nome of MASC_PANES) {
        const p = map.getPane(nome);
        if (!p) continue;
        const st = p.style;
        st.left = st.top = st.width = st.height = '';
        for (const k of p.children) desloca(k, null);
        for (const k of ['maskImage', 'webkitMaskImage', 'maskRepeat', 'webkitMaskRepeat', 'maskPosition', 'webkitMaskPosition', 'maskSize', 'webkitMaskSize']) st[k] = '';
      }
    }
    // ---------- NAE no mapa (02/12, pedido do dono: "os pontos onde houve NAE", como na página antiga) ----------
    // no modo NAE, um selo vermelho com o número em cada ativo com NAE (D.nae.oc e .ext com lonlat: as ocorrências da
    // Crítica, juntas por ativo e trecho, o desenho .nae-at de alimentador.js), num canvas (pane st-alnae), de todos os
    // alimentadores na tela; o mouse ou o toque num selo mostra o ativo, a NAE e o trecho
    const NAE_CSS = '.alm-nae-d{font:600 12px/1.35 var(--f-body,sans-serif)}';
    let naeL = null, naeR = null;   // (08/12) a tela da NAE é sempre a mesma: antes cada poeNae criava outra e a velha ficava no mapa (~11 MB cada)
    // o selo: o círculo do Leaflet e, de perto (zoom 12), o número por cima, no mesmo canvas
    const SeloNae = L.CircleMarker.extend({
      _updatePath() {
        L.CircleMarker.prototype._updatePath.call(this);
        const t = this.options.n, R = this._renderer, x = R && R._ctx;
        if (!t || !x || !R._drawing || !this._map || this._map.getZoom() < 12 || this._empty()) return;
        x.save(); x.globalAlpha = 1; x.font = '700 10px ui-monospace,Menlo,Consolas,monospace'; x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText(t, this._point.x, this._point.y + 0.5); x.restore();
      },
    });
    const naePts = B => {
      if (B.naePts) return B.naePts;
      const g = new Map(), N = B.D.nae || {};
      for (const o of [...(N.oc || []), ...(N.ext || [])]) {
        if (!o || !Array.isArray(o.lonlat) || !isFinite(o.lonlat[0])) continue;
        const k = o.ativo + '|' + o.trecho;
        let p = g.get(k);
        if (!p) g.set(k, p = { ll: [o.lonlat[1], o.lonlat[0]], n: 0, at: o.ativo, abr: o.abr, tr: o.trecho || '', de: new Set(), cls: o.trecho ? (String(o.trecho).split('-')[0] === 'T1' ? 'T1' : String(o.trecho).split('-')[0] === 'T2' ? 'T2' : 'T3') : 'T3' });
        p.n++;
        if (o.de) p.de.add(o.de);
      }
      return (B.naePts = [...g.values()]);
    };
    function poeNae() {
      if (naeL) { naeL.remove(); naeL = null; }
      if (modo !== 'nae' || !AS.length) return;
      if (!document.getElementById('alm-nae-css')) { const s = document.createElement('style'); s.id = 'alm-nae-css'; s.textContent = NAE_CSS; document.head.append(s); }
      if (!map.getPane('st-alnae')) { const p = map.createPane('st-alnae'); p.style.zIndex = 628; }
      const rn = naeR || (naeR = L.canvas({ pane: 'st-alnae', padding: 0.2 })), ms = [];
      for (const B of AS) if (!B.oculto) for (const p of naePts(B)) {
        if (!clsOn(p.cls)) continue;
        const r = Math.min(11, 5 + 1.5 * Math.sqrt(p.n));
        const mk = new SeloNae(p.ll, { renderer: rn, pane: 'st-alnae', radius: r, color: '#fff', weight: 2, fillColor: '#b91c1c', fillOpacity: 1, bubblingMouseEvents: false, n: p.n > 1 ? String(p.n) : '' });
        mk.bindTooltip(`<div class="alm-nae-d"><b>${NF0.format(p.n)} NAE</b> · ${esc(p.abr || '')} ${esc(p.at || '')}<br>${p.tr ? 'trecho ' + esc(p.tr) + ' · ' : ''}${esc(B.cod)}${p.de.size ? '<br>registrada no ' + esc([...p.de].join(', ')) : ''}</div>`, { direction: 'top', sticky: false });
        mk.on('click', e => { L.DomEvent.stopPropagation(e); const i = p.tr ? B.T.findIndex(t => t.nome === p.tr) : -1; if (i >= 0) { if (B !== A) ativa(B); escolhe(i, { enquadra: false }); } });
        ms.push(mk);
      }
      naeL = L.layerGroup(ms).addTo(map);
    }

    // ---------- desempenho (02/12, pedido do dono: "o mapa tá muito pesado") ----------
    // medido no Playwright (swiftshader, 1366×768, LD01056046): a máscara da BT e dos ativos (CSS mask nos panes rr-bt,
    // rr-ativos e gis-perto, refeita com toDataURL a cada fim de movimento) custava a passada da tela em todo quadro do
    // arrasto e do zoom (as camadas mascaradas são recompostas a cada quadro). Agora fica desligada (MASCARA); ligar:
    // window.__almMascara = true antes de abrir. Os rótulos e a reprojeção continuam só no fim do movimento (moveend), e os
    // rótulos só dos trechos com a caixa na vista. Medidas: ARGOS_ALMAPA … teste().medidas
    const MASCARA = () => window.__almMascara === true;
    const med = { mascMs: 0, mascN: 0, moveN: 0 };
    const aoMover = () => { med.moveN++; confereProj(); pedeRotulos(); if (MASCARA()) { const t0 = performance.now(); poeMascara(); med.mascMs = performance.now() - t0; med.mascN++; } else tiraMascara(); };
    const aoCls = () => setTimeout(() => { if (AS.length) { estiliza(true); pedeRotulos(); if (MASCARA()) poeMascara(); if (modo === 'nae') poeNae(); } }, 0);
    const aoCliqueCls = e => { if (e.target && e.target.closest && e.target.closest('.st-cls')) aoCls(); };
    // o prazo (Configurações) ou as reclassificações mudaram: as contas de todos refeitas, o desenho, a lista e o cartão
    const refaz = () => {
      if (!AS.length) return;
      for (const B of AS) calcula(B);
      ordCache = null;
      desenha(); poeSel(false); pintaLista(); pedeRotulos();
      ctx.mudou && ctx.mudou();
    };
    let ouvindo = false;
    function ouve(sim) {
      if (sim === ouvindo) return;
      ouvindo = sim;
      const f = sim ? 'on' : 'off', d = sim ? 'addEventListener' : 'removeEventListener';
      map[f]('zoomend', aoZoom); map[f]('moveend', aoMover);
      map[f]('zoomanim', tiraRotulos);
      document[d]('argos-cls', aoCls);
      document[d]('click', aoCliqueCls, true);
      document[d]('argos-prazo', refaz);
      document[d]('argos-reclass', refaz);
    }
    function abre(cod, m) {
      if (m) modo = m;
      if (AS.length && AS[0].cod === cod) { if (A !== AS[0]) ativa(AS[0]); pintaLista(); return Promise.resolve(true); }
      fecha(true);
      const meu = ++pedido;
      carregando = cod; falhou = null;
      pintaTopo(); lista.hidden = true;
      ctx.mudou && ctx.mudou();
      return carrega(cod).then(a => {
        if (meu !== pedido) return false;
        carregando = null;
        if (!a) { falhou = `Sem a página de trechos de ${cod}: só a rede do satélite.`; pintaTopo(); ctx.mudou && ctx.mudou(); return false; }
        if (a.pz !== JSON.stringify(PZ() ? PZ().get() : 0) || a.rcv !== rcVersao()) calcula(a);
        a.pz = JSON.stringify(PZ() ? PZ().get() : 0); a.rcv = rcVersao();
        a.oculto = false;
        AS = [a]; A = a; sel = -1; listaN = LISTA_N; busca = ''; ordCache = null; aviso = '';
        ouve(true);
        desenha();
        pintaLista();
        poeRotulos();
        poeNae();
        ctx.mudou && ctx.mudou();
        return true;
      }, () => {
        if (meu !== pedido) return false;
        carregando = null; falhou = `Os trechos de ${cod} não carregaram.`;
        pintaTopo(); ctx.mudou && ctx.mudou();
        return false;
      });
    }
    const rcVersao = () => { try { return localStorage.getItem('argos-reclass') || ''; } catch (e) { return ''; } };
    // (02/12) mais um alimentador no mapa (o "Alimentadores +" da página antiga): entra desenhado, com rótulos, e vira a aba
    function adiciona(cod, op = {}) {
      cod = String(cod || '').trim().toUpperCase();
      if (!cod || !AS.length) return false;
      const ja = AS.find(B => B.cod === cod);
      if (ja) { if (ja.oculto) mostra(ja, true); ativa(ja); if (op.enquadra && ja.caixa) vaiPara(L.latLngBounds(ja.caixa), 16); return true; }
      if (somando.has(cod)) return true;
      if (AS.length + somando.size >= MAX_ALS) { aviso = `No máximo ${MAX_ALS} alimentadores juntos: tire um antes.`; pintaTopo(); return false; }
      somando.add(cod); aviso = '';
      pintaTopo();
      const meu = pedido;
      carrega(cod).then(B => {
        somando.delete(cod);
        if (meu !== pedido || !AS.length) return;
        if (!B) { aviso = `${cod}: sem a página de trechos (dados.js); não entrou.`; pintaTopo(); return; }
        if (AS.includes(B)) { ativa(B); return; }
        calcula(B);
        B.oculto = false;
        AS.push(B);
        A = null; ativa(B);
        desenha(); poeNae(); pedeRotulos();
        if (op.enquadra && B.caixa) vaiPara(L.latLngBounds(B.caixa), 16);
        if (MASCARA()) poeMascara();
      }, () => { somando.delete(cod); aviso = `${cod} não carregou.`; pintaTopo(); });
      return true;
    }
    // tira um alimentador (o × da aba); o último fecha tudo (quem fecha é mapa-sat-to.js, que volta a vista e as camadas)
    function tira(cod) {
      const B = AS.find(x => x.cod === cod);
      if (!B) return false;
      if (AS.length === 1) { if (ctx.fechaTudo) ctx.fechaTudo(); else fecha(false); return true; }
      AS = AS.filter(x => x !== B);
      if (marca && marca.B === B) cancelaMarca(true);
      if (A === B) { A = null; ativa(AS[0]); } else { pintaTopo(); ctx.mudou && ctx.mudou(); }
      desenha(); poeNae(); pedeRotulos();
      return true;
    }
    function fecha(semAviso) {
      ++pedido;
      carregando = null; falhou = null;
      ouve(false);
      tiraDesenho(); tiraRotulos(); tiraMascara();
      if (selG) { selG.remove(); selG = null; }
      if (naeL) { naeL.remove(); naeL = null; }
      marca = null; poeMarca();
      A = null; AS = []; somando.clear(); sel = -1; busca = ''; ordCache = null; aviso = ''; addAberto = false;
      if (!semAviso) { topo.innerHTML = ''; lista.innerHTML = ''; }
      chipsEl.innerHTML = ''; chipsEl.hidden = true;
      if (ctx.chipsMudou) ctx.chipsMudou();
    }
    function poeModo(m) {
      if (!MODOS.some(x => x[0] === m)) return modo;
      if (m === modo && A) return modo;
      modo = m; ordCache = null;
      if (A) { desenha(); poeSel(false); pintaLista(); pedeRotulos(); poeNae(); } else pintaTopo();
      return modo;
    }
    function restiliza() {                                    // a vista da Faixa ou um ano mudou na legenda
      if (!A) return;
      if (modo === 'faixa') { desenha(); poeSel(false); } else estiliza(true);
      if (modo === 'nae') poeNae();
      pedeRotulos();
    }
    // (02/12, pedido do dono) sem voo: a vista vai direto (vaiPara é fitBounds sem animação)
    function enquadra() {
      const cx = AS.length ? AS.reduce((b, B) => (B.caixa && !B.oculto ? (b ? b.extend(L.latLngBounds(B.caixa)) : L.latLngBounds(B.caixa)) : b), null) : null;
      if (cx) vaiPara(cx, 16);
      return !!cx;
    }
    // o resumo de um alimentador para o cartão: km por classe, NAE (total e trechos com NAE), meses da Crítica e a faixa
    // (km de cada situação, vão a vão, e a última limpeza)
    function resumoDe(B) {
      if (B.resumo) return B.resumo;
      const m = { dia: 0, vence: 0, vencida: 0, sem: 0 };
      let ult = null, nae = 0, naeTr = 0;
      for (const r of B.R) { for (const k in m) m[k] += r.m[k]; if (r.ult && (!ult || r.ult > ult)) ult = r.ult; }
      const vistos = new Set();                              // (a NAE é por nome de trecho: cada nome uma vez)
      for (const r of B.R) if (r.nae && !vistos.has(r.nome)) { vistos.add(r.nome); nae += r.nae; naeTr++; }
      const ms = (B.D.nae && B.D.nae.meses) || [];
      // as contas do painel antigo (alimentador.js resumo / resumoNae, limpeza.js pinta): trechos e km por classe (a
      // extensão de cada trecho, o total do meta; com reclassificação, os km pela classe de cada vão); a NAE do alimentador
      // por tipo (rede MT, trafo, disjuntor/religador), as sem trecho e as de outro alimentador em trechos daqui; as OS de
      // faixa (as parciais não contam)
      const cl = { T1: [0, 0], T2: [0, 0], T3: [0, 0] };
      B.T.forEach((tr, i) => { const c = cl[B.CL[i]]; c[0]++; if (!B.nRc) c[1] += +tr.ext || B.R[i].ext; });
      if (B.nRc) for (const c of ['T1', 'T2', 'T3']) cl[c][1] = B.kmCls[c];
      const mr = (B.D.meta && B.D.meta.resumo) || {}, total = Number.isFinite(+mr.extensao_m) && !B.nRc ? +mr.extensao_m : cl.T1[1] + cl.T2[1] + cl.T3[1];
      const oc = (B.D.nae && B.D.nae.oc) || [], ex = (B.D.nae && B.D.nae.ext) || [];
      const tipo = o => (o.abr === 'DJ' || o.abr === 'RL' ? 'djrl' : o.abr === 'TR' || !o.col ? 'tr' : 'mt'), tipos = { mt: 0, tr: 0, djrl: 0 };
      oc.forEach(o => tipos[tipo(o)]++);
      const semTr = oc.filter(o => !o.trecho).length, deOutro = ex.filter(o => o.trecho).length;
      const os = B.LP && Array.isArray(B.LP.os) ? B.LP.os.filter(o => !o.mae) : [];
      const exec = os.filter(o => o.sit === 'EXECUTADA').length, cri = os.filter(o => o.sit === 'CRIADA').length;
      return (B.resumo = { km: B.kmCls, nae, naeTr, meses: ms.length ? [ms[0], ms[ms.length - 1]] : null, faixa: { m, ult },
        classes: cl, total, nT: B.T.length, n: 1, cods: [B.cod],
        naeAl: { total: oc.length, tipos, semTr, deOutro, soma: oc.length - semTr + deOutro, temNae: !!B.D.nae },
        os: { exec, cri, pend: os.length - exec - cri, kmLimpo: B.R.reduce((s, r) => s + r.limpo, 0), kmRede: B.ext, tem: !!B.LP } });
    }
    // (03/12) a legenda da página inicial com o alimentador aberto: os km do ativo (só as classes ligadas) por ano da última
    // limpeza, sem registro e por situação (o prazo da classe de cada vão), para as fichas da Faixa
    // (07/12, "tá travando demais") a legenda é pedida por ~26 lugares do mapa (legenda() do mapa-sat-to.js), às vezes várias
    // vezes no mesmo gesto, e cada conta passa por todos os vãos: guardada enquanto nada que ela usa mudar (classes ligadas,
    // prazo, dados de faixa, inspeção e OS do alimentador)
    let legGuardada = null;
    function legDe(B) {
      if (!B) return null;
      const chave = [clsOn('T1'), clsOn('T2'), clsOn('T3'), PZ() ? ['T1', 'T2', 'T3'].map(prazoTxt).join() : '', !!B.oculto].join('|');
      const g = legGuardada;
      if (g && g.B === B && g.chave === chave && g.ultV === B.ultV && g.inspV === B.inspV && g.mkV === B.mkV && g.ios === B.ios && g.IN === B.IN && g.nae === B.D.nae && g.VC === B.VC && g.V === B.V)
        return g.r;
      const r = legConta(B);
      legGuardada = { B, chave, r, ultV: B.ultV, inspV: B.inspV, mkV: B.mkV, ios: B.ios, IN: B.IN, nae: B.D.nae, VC: B.VC, V: B.V };
      return r;
    }
    function legConta(B) {
      const ids = B.idS || (B.idS = B.V.map(v => ids[j]));   // (o id de cada vão em texto, uma vez: as chaves dos Maps)
      const ano = {}, sit = { dia: 0, vence: 0, vencida: 0, sem: 0 }, km = { T1: 0, T2: 0, T3: 0 };
      // (04/12, legenda em tabela) os mesmos números por classe (as colunas T1, T2 e T3): ano da última limpeza, sem registro, situação
      const anoC = { T1: {}, T2: {}, T3: {} }, semC = { T1: 0, T2: 0, T3: 0 }, sitC = { T1: { dia: 0, vence: 0, vencida: 0, sem: 0 }, T2: { dia: 0, vence: 0, vencida: 0, sem: 0 }, T3: { dia: 0, vence: 0, vencida: 0, sem: 0 } };
      let sem = 0;
      // (04/12) a inspeção por classe (ano da mais recente de cada vão, sem inspeção) e a NAE de cada trecho (classe, NAE, m)
      const IV = inspV(B), inspC = { T1: {}, T2: {}, T3: {} }, semIC = { T1: 0, T2: 0, T3: 0 };
      const mk = marcasV(B), cpC = { T1: { c: 0, p: 0 }, T2: { c: 0, p: 0 }, T3: { c: 0, p: 0 } };   // (km de OS criadas e pendentes por classe)
      for (let j = 0; j < B.V.length; j++) {
        const v = B.V[j], c = B.VC[j], m = v[8];
        km[c] += m;
        if (!clsOn(c)) continue;
        const mx = mk.get(ids[j]);
        if (mx) for (const x of mx) cpC[c][x] += m;
        const u = B.ultV.get(ids[j]);
        if (u) { const a = +u.slice(0, 4); ano[a] = (ano[a] || 0) + m; anoC[c][a] = (anoC[c][a] || 0) + m; } else { sem += m; semC[c] += m; }
        const x = situ(u, c);
        sit[x] += m; sitC[c][x] += m;
        const xi = IV.get(ids[j]);
        if (xi) inspC[c][xi.ano] = (inspC[c][xi.ano] || 0) + m; else semIC[c] += m;
      }
      const naeTr = B.R.map(r => [r.cls, r.nae, r.ext]);
      const iosN = B.ios ? { n: B.ios.os.length, ab: B.ios.os.filter(o => o[4] !== 'e').length } : null;
      return { cod: B.cod, km, ano, sem, sit, anoC, semC, sitC, cpC, inspC, semIC, naeTr, temInsp: !!(B.IN && B.IN.vaos), iosN,
        naeTot: (B.D.nae && B.D.nae.oc ? B.D.nae.oc.length : 0), meses: (B.D.nae && B.D.nae.meses) || [],
        nT: B.T.length, unificado: !!B.D.unificado, oculto: !!B.oculto };
    }
    // com mais de um: a soma de todos (os meses da Crítica: do mais antigo ao mais novo entre eles)
    // (03/12, pedido do dono: chips) o painel é do alimentador ativo (o chip escolhido), não a soma de todos
    function resumo() {
      if (!AS.length) return null;
      if (A) return resumoDe(A);
      if (AS.length === 1) return resumoDe(AS[0]);
      const rs = AS.map(resumoDe), soma = (f) => rs.reduce((s, r) => s + f(r), 0);
      const cl = { T1: [0, 0], T2: [0, 0], T3: [0, 0] }, km = { T1: 0, T2: 0, T3: 0 }, m = { dia: 0, vence: 0, vencida: 0, sem: 0 }, tipos = { mt: 0, tr: 0, djrl: 0 };
      let ult = null, m0 = null, m1 = null;
      for (const r of rs) {
        for (const c in cl) { cl[c][0] += r.classes[c][0]; cl[c][1] += r.classes[c][1]; km[c] += r.km[c]; }
        for (const k in m) m[k] += r.faixa.m[k];
        for (const k in tipos) tipos[k] += r.naeAl.tipos[k];
        if (r.faixa.ult && (!ult || r.faixa.ult > ult)) ult = r.faixa.ult;
        if (r.meses) { if (!m0 || r.meses[0] < m0) m0 = r.meses[0]; if (!m1 || r.meses[1] > m1) m1 = r.meses[1]; }
      }
      return { km, nae: soma(r => r.nae), naeTr: soma(r => r.naeTr), meses: m0 ? [m0, m1] : null, faixa: { m, ult }, classes: cl, total: soma(r => r.total), nT: soma(r => r.nT),
        n: AS.length, cods: AS.map(B => B.cod),
        naeAl: { total: soma(r => r.naeAl.total), tipos, semTr: soma(r => r.naeAl.semTr), deOutro: soma(r => r.naeAl.deOutro), soma: soma(r => r.naeAl.soma), temNae: rs.some(r => r.naeAl.temNae) },
        os: { exec: soma(r => r.os.exec), cri: soma(r => r.os.cri), pend: soma(r => r.os.pend), kmLimpo: soma(r => r.os.kmLimpo), kmRede: soma(r => r.os.kmRede), tem: rs.some(r => r.os.tem) } };
    }

    // (03/12) para o ranking de trechos do Priorizador: os trechos novos de um alimentador (dados/trechos/<COD>.js) com a
    // mesma conta do painel (classe, km, NAE por nome de trecho, situação pelo prazo das Configurações e reclassificações),
    // sem guardar a rede. Baixa por fetch (vários ao mesmo tempo); em file:// cai no <script> da fila de leScript
    function linhasAl(cod) {
      const url = RAIZ + 'dados/trechos/' + encodeURIComponent(cod) + '.js';
      const le = location.protocol === 'file:' ? leScript(url, 'ALREDE')
        : fetch(url).then(r => (r.ok ? r.text() : null)).then(t => { if (!t) return null; const w = {}; new Function('window', t)(w); return w.ALREDE || null; }).catch(() => null);
      return le.then(X => {
        const u = X && decodifica(X);
        if (!u) return null;
        const B = prepara(cod, u.D, u.LP), N = X.nota || {}, d0 = Date.parse(((N.decfec && N.decfec.d0) || '2026-01-01') + 'T00:00:00Z');
        // (03/12) para a nota do Priorizador (priorizacao-motor.js): de cada trecho as ocorrências [d, cons, dur, col, 0, df, xp]
        // (d = dias desde d0; df = [DEC h, FEC] da Crítica ou null; xp = expurgada) e as OS de faixa [d, executada, fração do
        // trecho coberta, número] (a fração pelos metros dos vãos dele que a OS cobre); z = o trecho do ativo de proteção da
        // zona (a derivação sem chave, "classe", sobe pelo pai até o trecho de um DJ, religador ou chave)
        const dia = iso => Math.round((Date.parse(iso + 'T00:00:00Z') - d0) / 864e5);
        const ocT = {};
        for (const o of [...((u.D.nae && u.D.nae.oc) || []), ...((u.D.nae && u.D.nae.ext) || [])]) {
          if (!o.trecho || !o.mes || !o.dia) continue;
          (ocT[o.trecho] = ocT[o.trecho] || []).push([dia(o.mes.slice(0, 4) + '-' + o.dia.slice(3, 5) + '-' + o.dia.slice(0, 2)), o.cons || 0, o.dur || 0, o.col ? 1 : 0, 0, o.df || null, o.xp ? 1 : 0]);
        }
        const LPo = (u.LP && u.LP.os) || [], porNome = new Map(u.D.trechos.map(t => [t.nome, t]));
        const zona = t => { let x = t, k = 0; while (x && x.inicio_tipo !== 'DJ' && x.inicio_tipo !== 'RL' && x.inicio_tipo !== 'FU' && x.pai && k++ < 200) x = porNome.get(x.pai); return x && /^(DJ|RL|FU)$/.test(x.inicio_tipo) ? x.nome : t.nome; };
        const osDe = i => {
          const cov = new Map(), ext = B.R[i].ext || 1;
          for (const j of B.vt[i]) { const kk = B.ksV.get(String(B.V[j][5])); if (kk) for (const k of kk) cov.set(k, (cov.get(k) || 0) + B.V[j][8]); }
          const out = [];
          for (const [k, m] of cov) { const o = LPo[k]; if (!o) continue; const ex = o.sit === 'EXECUTADA', d = ex ? o.data : o.criada; if (d) out.push([dia(d), ex ? 1 : 0, Math.min(1, m / ext), o.os_completa || o.os]); }
          return out;
        };
        // (04/12, pedido do dono) o corte da nota: de cada vão já limpo, o dia da última OS EXECUTADA nele e os metros
        // ([dia, metros] por trecho, somados por dia); VERA.cortes acha a última limpeza efetiva do trecho e da zona do ativo
        const exV = new Map();
        for (const [id, ks] of B.ksV) { let mx = null; for (const k of ks) { const o = LPo[k]; if (o && o.sit === 'EXECUTADA' && o.data && (!mx || o.data > mx)) mx = o.data; } if (mx) exV.set(id, mx); }
        const lvDe = i => { const lv = new Map(); for (const j of B.vt[i]) { const d = exV.get(String(B.V[j][5])); if (d) { const n = dia(d); lv.set(n, (lv.get(n) || 0) + B.V[j][8]); } } return [...lv]; };
        const meta = u.D.meta || {};
        return { cod, se: meta.se || '', chave: JSON.stringify(PZ() ? PZ().get() : 0) + '|' + rcVersao(),
          lente: Number.isInteger(meta.lente) ? meta.lente : null, ocAte: (N.decfec && N.decfec.oc_ate) || null, d0: (N.decfec && N.decfec.d0) || '2026-01-01', temDf: !!N.decfec,
          rows: B.R.map((r, i) => { const t = u.D.trechos[i];   // (todos, também os de 0 m: o do ativo da zona tem de estar)
            return { t: r.nome, cls: r.cls, m: r.ext, nae: r.nae, dia: r.m.dia, vence: r.m.vence, vencida: r.m.vencida, sem: r.m.sem,
              ini: t.inicio, tipo: t.inicio_tipo, sub: t.sub || '', elo: t.elo || '', loc: t.loc || '', ll: t.ll || null, z: zona(t), oc: ocT[r.nome] || [], os: osDe(i),
              // (03/12) lentes do ativo [imagem, Meio Ambiente, Segurança, origem], solicitações do app 2025-26 e o trecho de cima
              li: t.li || null, sol: t.sol || null, pai: t.pai || null, lv: lvDe(i) }; }) };
      });
    }

    // (04/12, pedido do dono) a dica do mouse no modo Inspeção: o trecho embaixo do mouse, os km inspecionados e as OS de
    // inspeção dele (número, tipo, data; as abertas marcadas). HTML no formato do balão de mapa-sat-to.js, ou null
    function dica(ll) {
      if (modo !== 'insp' || !AS.length || marca || !ll) return null;
      const h = vaoEm(ll, 9);
      if (!h) return null;
      const B = h.B, i = B.V[h.j][4], r = B.R[i], it = inspTr(B, i), x = inspV(B).get(String(B.V[h.j][5]));
      if (B.ios === undefined) inspOs(B);
      const os = osDoTrecho(B, i);
      const cab = `<span class="h"><b>${esc(r.nome)}</b><i>${AS.length > 1 ? esc(B.cod) + ' · ' : ''}${it.m ? deKm(it.m, r.ext) + ' insp.' : 'sem inspeção'}</i></span>`;
      const vao = x ? `<small class="st-fx-t"><i style="background:${corInsp(x.ano)}"></i>este vão: inspecionado em ${br(x.ult)}</small>` : '<small>este vão: sem inspeção registrada</small>';
      const ls = os.length ? os.slice(0, 6).map(o => `<small>${osLinha(o)}</small>`).join('') + (os.length > 6 ? `<small>+${os.length - 6} OS · clique para ver todas no painel</small>` : '<small class="c">Clique para ver no painel</small>')
        : '<small>nenhuma OS de inspeção neste trecho</small>';
      return cab + vao + ls;
    }

    return {
      dica,
      linhasAl, linhas: linhasAl,
      abre, fecha: () => fecha(false), modo: m => (m ? poeModo(m) : modo), clique, escolhe, solta, enquadra, restiliza,
      noTopo: () => topo, noLista: () => lista, noChips: () => chipsEl, aberto: () => (A ? A.cod : AS.length ? AS[0].cod : null), carregando: () => carregando,
      // (03/12) o cartão de cada alimentador aberto (para a legenda: km da faixa por ano e por situação do ativo)
      legenda: () => legDe(A),
      caixa: () => { const b = AS.reduce((x, B) => (B.caixa ? (x ? x.extend(L.latLngBounds(B.caixa)) : L.latLngBounds(B.caixa)) : x), null); return b ? [[b.getSouth(), b.getWest()], [b.getNorth(), b.getEast()]] : null; },
      adiciona, tira, tem: cod => AS.some(B => B.cod === cod) || somando.has(cod), lista: () => AS.map(B => B.cod),
      marcando: () => !!marca, esc: () => cancelaMarca() || (addAberto ? ((addAberto = false), pintaTopo(), true) : false),
      resumo, repinta: () => { if (A) pintaTopo(); },
      // (02/12) o alimentador da aba escolhida (com os dados da página dele), para o modo Ctrl+M de faixa-no-mapa.js
      // (08/12, pedido do dono: a lista dos escolhidos do Ctrl+M) vaoSit(j): situação da faixa do vão j (a mesma do painel: situ,
      // com a classe reclassificada), a última limpeza e a classe; trechoSit(i): classe e quantidade de NAE do trecho i
      atual: () => {
        if (!A) return null;
        const B = A, sm = new Map();                           // sm: a situação de cada (data, classe), uma conta só por pedido
        // vc: a tabela das classes por vão (refeita quando o prazo ou a classe mudam): o Ctrl+M refaz o resumo quando ela troca
        return { cod: B.cod, D: B.D, vc: B.VC,
          vaoSit: j => { const u = B.ultV.get(String(B.V[j][5])) || '', c = B.VC ? B.VC[j] : B.CL[B.V[j][4]], k = u + '|' + c; let s = sm.get(k); if (s === undefined) sm.set(k, s = situ(u, c)); return { s, ult: u, c }; },
          trechoSit: i => ({ cls: B.CL[i], nae: B.R[i] ? B.R[i].nae : 0 }) };
      },
      // (04/12) o Ctrl+M com dois ou mais alimentadores abertos (chips): o vão de OUTRO aberto (à vista, classe ligada) perto
      // do ponto, {cod, j (índice em D.vaos dele), nome do trecho, m (extensão), d (px², a mesma conta do modo)}; e fazer de
      // um aberto o ativo (o do painel)
      vaoAqui: (ll, px = 12) => { const h = A ? vaoEm(ll, px, A) : null; return h ? h.j : -1; },   // (11/12) o vão do aberto no ponto (índice em D.vaos)
      outroEm: (ll, px = 12) => {
        let b = null;
        for (const B of AS) { if (B === A || B.oculto) continue; const h = vaoEm(ll, px, B); if (h && (!b || h.d < b.d)) b = h; }
        if (!b) return null;
        const i = b.B.V[b.j][4];
        return { cod: b.B.cod, j: b.j, nome: b.B.T[i].nome, m: b.B.R[i].ext, d: b.d };
      },
      ativaCod: cod => { const B = AS.find(x => x.cod === cod); if (!B) return false; if (B.oculto) mostra(B, true); ativa(B); return true; },
      // (02/12) reclassificar a seleção do modo Ctrl+M (faixa-no-mapa.js): os mesmos vãos, a mesma chave (ARGOS_RECLASS) e o
      // mesmo formato de exportação do detalhe do trecho. js: índices dos vãos (D.vaos) do alimentador aberto
      // reclassVaos → {ok, n, km, msg}; kmClasses → {T1, T2, T3: metros, n}; rcStatus → {n itens, vaos, cod}; rcExporta; rcDesfaz
      reclassVaos: (js, classe, info) => {
        if (!A || !RC() || !js || !js.length) return { ok: false, n: 0, km: 0, msg: 'Nada para reclassificar.' };
        const muda = js.filter(j => A.VC[j] !== classe), km = kmJs(A, muda);
        const ok = reclassifica(A, js, classe, info || {});
        return { ok, n: muda.length, km, msg: aviso };
      },
      kmClasses: js => {
        const r = { T1: 0, T2: 0, T3: 0, n: 0 };
        if (A) for (const j of js || []) { r[A.VC[j]] += A.V[j][8]; r.n++; }
        return r;
      },
      rcStatus: () => { const l = A && RC() ? RC().doAl(A.cod) : []; return { n: l.length, vaos: A ? A.nRc : 0, cod: A ? A.cod : null }; },
      rcExporta: () => (RC() ? RC().baixa() : null),
      rcDesfaz: () => { const l = A && RC() ? RC().doAl(A.cod) : []; if (!l.length) return false; RC().tira(l[l.length - 1].id); return true; },
      // (testes) um ponto da janela no meio de um vão de outro trecho, fora do painel e dos cartões
      ponto: (outro, soInsp) => {
        if (!A) return null;
        const IV = soInsp ? inspV(A) : null;
        const r = map.getContainer().getBoundingClientRect(), t = map.getSize(), ob = (ctx.ocupados ? ctx.ocupados() : []);
        for (let j = 0; j < A.V.length; j++) {
          const v = A.V[j];
          if ((outro !== false && v[4] === sel) || v[8] < 25 || !clsOn(A.VC[j]) || (IV && !IV.has(String(v[5])))) continue;
          const p = map.latLngToContainerPoint([(v[0] + v[2]) / 2, (v[1] + v[3]) / 2]);
          if (p.x < 40 || p.y < 40 || p.x > t.x - 40 || p.y > t.y - 40 || ob.some(o => p.x > o.left - 20 && p.x < o.right + 20 && p.y > o.top - 20 && p.y < o.bottom + 20)) continue;
          if (rots.some(m => { const e = m.getElement(); if (!e || !e.firstElementChild) return false; const q = e.firstElementChild.getBoundingClientRect(); return p.x + r.left > q.left - 10 && p.x + r.left < q.right + 10 && p.y + r.top > q.top - 10 && p.y + r.top < q.bottom + 10; })) continue;
          return { x: r.left + p.x, y: r.top + p.y, nome: A.T[v[4]].nome, j, id: String(v[5]) };
        }
        return null;
      },
      // (testes) o que está na tela
      teste: () => ({ cod: A ? A.cod : null, als: AS.map(B => B.cod), carregando, falhou, modo, sel: A && sel >= 0 ? A.R[sel].nome : null, trechos: A ? A.T.length : 0,
        camadas: camadas ? camadas.length : 0, contornos: contornos ? contornos.length : 0, rotulos: rots.map(m => { const e = m.getElement(); return e ? e.textContent : ''; }),
        lista: lista.querySelectorAll('.alm-t').length, nae: naeL ? naeL.getLayers().length : 0, marca: marca ? { n: marca.js.length, cam: marca.cam ? marca.cam.length : 0 } : null,
        nRc: A ? A.nRc : 0, kmCls: A ? A.kmCls : null,
        medidas: { rotMs: +rotMs.toFixed(1), rotN, mascMs: +med.mascMs.toFixed(1), mascN: med.mascN, moveN: med.moveN, mascara: MASCARA() } }),
      // (testes) marcar de um ponto a outro pelos índices dos vãos
      marcaVaos: (j1, j2) => { comecaMarca(); marcaPonto(j1); marcaPonto(j2); return marca && marca.cam ? marca.cam.length : 0; },
    };
  }
  window.ARGOS_ALMAPA = { cria };
})();
