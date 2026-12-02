// Alimentador aberto NO MESMO mapa do satélite (mapa-sat-to.js), sem quadro e sem um segundo mapa por cima (pedido do
// usuário: "integrar o alimentador no mesmo mapa Leaflet do principal, sem iframe e sem sobrepor dois mapas, aproveitando os
// melhores recursos de cada um"). Antes, abreAl() abria a página inteira do alimentador num iframe por cima do satélite.
// - Carga sob demanda: só quando um alimentador é aberto (clique na linha, busca, ARGOS_SATMAP.abreAl). Os dados são os da
//   página dele (site/alimentadores/<COD>/dados.js e limpeza.js), lidos por <script> um de cada vez (eles gravam
//   window.D e window.LIMPEZA: lidos e devolvidos como estavam) e guardados para os 2 últimos abertos.
// - Desenho: num canvas próprio (pane st-al, logo acima das linhas T1/T2 do satélite, sem mouse: o clique e a dica das
//   linhas de baixo continuam), poucas polilinhas (uma por classe e cor, cada uma com todos os pedaços dela), com o
//   contorno escuro por baixo. As outras redes ficam esmaecidas pelo CSS de mapa-sat-to.js (classe st-al-on).
//   Modos (os botões do painel, ligados às camadas do mapa principal: a legenda é a dele, sem duplicar):
//     rede  — T1 azul, T2 verde, T3 amarelo (as cores de COR do satélite);
//     faixa — cada vão na cor do ano da última limpeza (COR_ANO / corAno), o vão sem OS neutro; na vista Vencimento da
//             legenda, a cor da situação (em dia / vence em 12 meses / vencida / sem registro), a regra de limpeza.js;
//     nae   — cada trecho na cor da NAE dele (a rampa e as faixas da camada NAE do satélite).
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
// window.ARGOS_ALMAPA = {cria(ctx)} → {abre(cod, modo), fecha(), modo(m), clique(ll), escolhe(i | nome), solta(),
//   enquadra(), restiliza(), noTopo(), noLista(), aberto(), teste()}.
(function () {
  'use strict';
  if (window.ARGOS_ALMAPA) return;
  const Z_T3 = 12;                                          // rótulos dos T3 (com limpeza ou NAE) daqui para perto
  const MIN_ROT = 300;                                       // trecho com menos que isso (m) não ganha rótulo
  const ROT_MAX = [60, 20];                                  // rótulos na tela (computador, celular)
  const LISTA_N = 60, LISTA_MAIS = 200;                     // linhas da lista de trechos (e a cada "Ver mais")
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
  const SIT = { dia: ['Em dia', '#22c55e'], vence: ['Vence em até 12 meses', '#facc15'], vencida: ['Vencida', '#ef4444'], sem: ['Sem registro', '#d946ef'] };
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
    '.alm-ol{display:grid;gap:3px;margin:0;padding:0;list-style:none}' +
    '.alm-t{all:unset;box-sizing:border-box;display:grid;grid-template-columns:10px minmax(0,1fr) auto;gap:2px 8px;align-items:center;width:100%;padding:6px 8px;border-radius:8px;cursor:pointer;background:rgb(255 255 255 / .04)}' +
    '.alm-t:hover{background:rgb(255 255 255 / .1)}.alm-t[aria-current="true"]{background:rgb(255 255 255 / .14);box-shadow:inset 3px 0 0 #fff}' +
    '.alm-t>i{width:10px;height:10px;border-radius:3px;background:var(--c);box-shadow:0 0 0 1.5px #0b0f14}' +
    '.alm-t b{font:600 12.5px/1.25 var(--f-mono,monospace);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.alm-t b span{font:500 11.5px var(--f-mono,monospace);color:rgb(243 244 244 / .6);margin-left:6px}' +
    '.alm-t small{grid-column:2/4;font:500 11.5px/1.35 var(--f-body,sans-serif);color:rgb(243 244 244 / .72)}' +
    '.alm-s{font:700 10px/1 var(--f-body,sans-serif);letter-spacing:.05em;text-transform:uppercase;padding:3px 6px;border-radius:5px;white-space:nowrap;color:#fff;' +
    'background:color-mix(in srgb,var(--c) 38%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--c) 70%,transparent)}' +
    '.alm-s.nae{background:#b91c1c;box-shadow:none;font-family:var(--f-mono,monospace);text-transform:none}' +
    '.alm-det{margin:2px 0 4px;padding:8px 10px;border-radius:8px;background:rgb(255 255 255 / .06);font:500 12px/1.45 var(--f-body,sans-serif)}' +
    '.alm-det dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:3px 10px;margin:0}' +
    '.alm-det dt{font:600 10.5px/1.5 var(--f-body,sans-serif);letter-spacing:.06em;text-transform:uppercase;color:rgb(243 244 244 / .58)}.alm-det dd{margin:0;font-variant-numeric:tabular-nums}' +
    '.alm-det .alm-bar{display:flex;height:6px;margin:3px 0 1px;border-radius:3px;overflow:hidden;background:rgb(255 255 255 / .08)}.alm-det .alm-bar i{display:block;height:100%}' +
    '.alm-det ul{margin:4px 0 0;padding:0;list-style:none;display:grid;gap:2px}.alm-det li{display:flex;gap:6px;align-items:baseline}' +
    '.alm-det li i{flex:none;width:8px;height:8px;border-radius:2px;background:var(--c)}.alm-det li span{color:rgb(243 244 244 / .65)}' +
    '.alm-x{all:unset;cursor:pointer;margin-top:6px;font:600 12px var(--f-body,sans-serif);color:var(--accent,#f08a5d)}.alm-x:hover{text-decoration:underline}' +
    '.alm-vazio{font:500 12px var(--f-body,sans-serif);color:rgb(243 244 244 / .6);font-style:italic}';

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
    function carrega(cod) {
      if (cache.has(cod)) { const p = cache.get(cod); cache.delete(cod); cache.set(cod, p); return p; }
      const pasta = RAIZ + 'alimentadores/' + encodeURIComponent(cod) + '/';
      const p = leScript(pasta + 'dados.js', 'D').then(D => {
        if (!D || !Array.isArray(D.trechos) || !Array.isArray(D.vaos)) return null;
        return leScript(pasta + 'limpeza.js', 'LIMPEZA').then(LP => prepara(cod, D, LP));
      });
      p.then(a => { if (!a) cache.delete(cod); }, () => cache.delete(cod));
      cache.set(cod, p);
      while (cache.size > 2) cache.delete(cache.keys().next().value);
      return p;
    }

    // ---------- contas (as de limpeza.js: porVao, resumoTrecho, sitTrecho) ----------
    const HOJE = new Date(); HOJE.setHours(0, 0, 0, 0);
    const UM_ANO = new Date(HOJE); UM_ANO.setFullYear(UM_ANO.getFullYear() + 1);
    const SOMA = new Map();
    const somaAnos = (d, n) => { const k = n + '|' + d; let x = SOMA.get(k); if (!x) { x = new Date(d + 'T00:00:00'); x.setFullYear(x.getFullYear() + n); SOMA.set(k, x); } return x; };
    const iso = x => x.toISOString().slice(0, 10);
    function prepara(cod, D, LP) {
      const T = D.trechos, V = D.vaos, n = T.length;
      const CL = T.map(t => { const c = String(t.nome).split('-')[0]; return c === 'T1' || c === 'T2' ? c : 'T3'; });
      const REGRA = (LP && LP.regra_anos) || { T1: 3, T2: 4, T3: 5 };
      const situ = (d, c) => { if (!d) return 'sem'; const v = somaAnos(d, REGRA[c] || 5); return v < HOJE ? 'vencida' : v < UM_ANO ? 'vence' : 'dia'; };
      // vão com OS: a execução mais recente (ult) e as OS dele
      const ultV = new Map(), ksV = new Map();
      if (LP && LP.vaos && Array.isArray(LP.os)) for (const id in LP.vaos) {
        const ks = LP.vaos[id]; let u = null;
        for (const k of ks) { const d = LP.os[k] && LP.os[k].data; if (d && (!u || d > u)) u = d; }
        ksV.set(id, ks); if (u) ultV.set(id, u);
      }
      const vt = Array.from({ length: n }, () => []);
      let la0 = 90, la1 = -90, lo0 = 180, lo1 = -180;
      V.forEach((v, j) => {
        if (vt[v[4]]) vt[v[4]].push(j);
        la0 = Math.min(la0, v[0], v[2]); la1 = Math.max(la1, v[0], v[2]); lo0 = Math.min(lo0, v[1], v[3]); lo1 = Math.max(lo1, v[1], v[3]);
      });
      // NAE (Crítica, todos os meses, com as individuais: o padrão do mapa do alimentador) por nome de trecho
      const naeN = {};
      for (const o of [...((D.nae && D.nae.oc) || []), ...((D.nae && D.nae.ext) || [])]) if (o.trecho) naeN[o.trecho] = (naeN[o.trecho] || 0) + 1;
      const R = T.map((t, i) => {
        const m = { dia: 0, vence: 0, vencida: 0, sem: 0 }, ks = new Set();
        let ext = 0, limpo = 0, ult = null, ven = null, b0 = 90, b1 = -90, c0 = 180, c1 = -180;
        for (const j of vt[i]) {
          const v = V[j], id = String(v[5]), u = ultV.get(id);
          ext += v[8];
          m[situ(u, CL[i])] += v[8];
          if (u) { limpo += v[8]; if (!ult || u > ult) ult = u; const x = somaAnos(u, REGRA[CL[i]] || 5); if (!ven || x < ven) ven = x; }
          const kk = ksV.get(id); if (kk) for (const k of kk) ks.add(k);
          b0 = Math.min(b0, v[0], v[2]); b1 = Math.max(b1, v[0], v[2]); c0 = Math.min(c0, v[1], v[3]); c1 = Math.max(c1, v[1], v[3]);
        }
        // situação do trecho: a pior com extensão relevante (mais de 10% do trecho ou de 300 m)
        const rel = k => m[k] > 300 || m[k] > 0.1 * ext;
        const sit = PIOR.find(k => m[k] && rel(k)) || PIOR.find(k => m[k]) || 'sem';
        const meio = vt[i].length ? V[vt[i][vt[i].length >> 1]] : null;
        const pos = Array.isArray(t.rotulo) && isFinite(t.rotulo[0]) ? t.rotulo : meio ? [(meio[0] + meio[2]) / 2, (meio[1] + meio[3]) / 2] : null;
        return { ext: ext || (t.ext || 0), limpo, ult, ven, m, ks: [...ks], sit, nae: naeN[t.nome] || 0, pos, seq: Number.isFinite(+t.ordem) && t.ordem !== null && t.ordem !== '' ? +t.ordem : i,
          caixa: vt[i].length ? [[b0, c0], [b1, c1]] : null, nome: t.nome, cls: CL[i], busca: semAc([t.nome, t.inicio, t.inicio_poste].join(' ')) };
      });
      const kmCls = { T1: 0, T2: 0, T3: 0 };
      R.forEach(r => { kmCls[r.cls] += r.ext; });
      return { cod, D, LP, T, V, CL, R, vt, ultV, REGRA, situ, kmCls, ext: R.reduce((s, r) => s + r.ext, 0),
        caixa: la0 <= la1 ? [[la0, lo0], [la1, lo1]] : null, grupos: {}, grade: null };
    }
    // pedaços seguidos (vãos em sequência, a ponta de um no começo do outro) de cada chave: {chave: [[lat, lon], ...][]}
    function agrupa(A, chaveDe) {
      const out = new Map();
      for (let i = 0; i < A.T.length; i++) {
        let atual = null, ka = null, la = NaN, lo = NaN;
        for (const j of A.vt[i]) {
          const v = A.V[j], k = chaveDe(v, i);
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
    let A = null, pedido = 0, carregando = null, falhou = null;
    let modo = 'rede', sel = -1, listaN = LISTA_N, busca = '';
    let camadas = null, contornos = null, selG = null, rots = [], quadroRot = 0, tZoom = 0;
    const clsOn = c => { try { const o = ctx.cls(); return !o || o[c] !== false; } catch (e) { return true; } };
    const vistaSit = () => modo === 'faixa' && ctx.vistaFx && ctx.vistaFx() === 'sit';
    const anoOn = a => !ctx.anoLigado || ctx.anoLigado(a);
    const kZ = () => { const z = map.getZoom(); return z < 9 ? 0.5 : z < 11 ? 0.65 : z < 13 ? 0.82 : 1; };
    const PESO = { T1: 5, T2: 4, T3: 2.6 };
    const corCls = c => (ctx.COR && ctx.COR[c]) || { T1: '#3b82f6', T2: '#22c55e', T3: '#facc15' }[c];
    const corNae = n => { try { return n > 0 ? ctx.naeCor(n) : null; } catch (e) { return null; } };

    // a cor (e se é "dado" ou fundo) de cada vão no modo de agora: a chave dos grupos
    function chaveModo() {
      if (modo === 'faixa') {
        if (vistaSit()) return (v, i) => A.CL[i] + '|s|' + A.situ(A.ultV.get(String(v[5])), A.CL[i]);
        return (v, i) => { const u = A.ultV.get(String(v[5])); return A.CL[i] + '|a|' + (u ? +u.slice(0, 4) : 0); };
      }
      if (modo === 'nae') return (v, i) => A.CL[i] + '|n|' + A.R[i].nae;
      return (v, i) => A.CL[i] + '|r|';
    }
    function estiloDe(k) {                                   // k: "T2|a|2024", "T3|s|vencida", "T1|n|3", "T2|r|"
      const [c, t, x] = k.split('|'), w = PESO[c] * kZ(), vis = clsOn(c);
      let cor = corCls(c), dado = true;
      if (t === 'a') { const a = +x; if (!a || !anoOn(a)) { cor = FUNDOCOR; dado = false; } else cor = corAno(a); }
      else if (t === 's') { cor = SIT[x] ? SIT[x][1] : FUNDOCOR; dado = x !== 'sem'; }
      else if (t === 'n') { const cn = corNae(+x); cor = cn || FUNDOCOR; dado = !!cn; }
      const peso = t === 'r' ? w : dado ? Math.max(w, 2.2 * kZ() + 1.6) : Math.max(1.6, w * 0.6);
      return { color: cor, weight: peso, opacity: vis ? (dado ? 1 : 0.9) : 0, ord: (t === 'a' ? +x || 0 : t === 'n' ? +x : t === 's' ? 4 - PIOR.indexOf(x) : 0) };
    }
    function desenha() {
      tiraDesenho();
      if (!A) return;
      const k = modo + (vistaSit() ? 's' : '');
      if (!A.grupos[k]) A.grupos[k] = agrupa(A, chaveModo());
      const G = A.grupos[k];
      if (!A.grupos.cls) A.grupos.cls = agrupa(A, (v, i) => A.CL[i]);
      const op = { pane: 'st-al', renderer: rend, interactive: false, lineCap: 'round', lineJoin: 'round', smoothFactor: 1 };
      contornos = CLS.filter(c => A.grupos.cls.has(c)).map(c => { const pl = L.polyline(A.grupos.cls.get(c), Object.assign({}, op)); pl._almC = c; return pl; });
      const ks = [...G.keys()].map(x => [x, estiloDe(x)]).sort((p, q) => CLS.indexOf(p[0].split('|')[0]) - CLS.indexOf(q[0].split('|')[0]) || p[1].ord - q[1].ord);
      camadas = ks.map(([x]) => { const pl = L.polyline(G.get(x), Object.assign({}, op)); pl._almK = x; return pl; });
      estiliza(false);
      contornos.concat(camadas).forEach(pl => pl.addTo(map));
      projCh = chave();
      poeMascara();
    }
    function estiliza(pede = true) {
      if (!contornos) return;
      const k = kZ();
      for (const pl of contornos) {
        const w = PESO[pl._almC] * k;
        const st = { color: '#0b0f14', weight: (modo === 'rede' ? w : Math.max(w, 2.2 * k + 1.6)) + 3.5 * k + 1, opacity: clsOn(pl._almC) ? 0.7 : 0 };
        if (pede) pl.setStyle(st); else L.setOptions(pl, st);
      }
      for (const pl of camadas) { const st = estiloDe(pl._almK); delete st.ord; if (pede) pl.setStyle(st); else L.setOptions(pl, st); }
      poeSel(false);
    }
    function tiraDesenho() {
      (contornos || []).concat(camadas || []).forEach(pl => pl.remove());
      contornos = camadas = null;
    }

    // ---------- trecho escolhido ----------
    const linhasDe = i => { const out = []; let at = null, la = NaN, lo = NaN; for (const j of A.vt[i]) { const v = A.V[j]; if (at && v[0] === la && v[1] === lo) at.push([v[2], v[3]]); else { at = [[v[0], v[1]], [v[2], v[3]]]; out.push(at); } la = v[2]; lo = v[3]; } return out; };
    function poeSel(enquadra) {
      if (selG) { selG.remove(); selG = null; }
      if (!A || sel < 0 || !A.vt[sel].length) return;
      const ls = linhasDe(sel), c = A.CL[sel], w = Math.max(PESO[c] * kZ(), 3);
      const op = { pane: 'st-alsel', renderer: rendSel, interactive: false, lineCap: 'round', lineJoin: 'round' };
      const r = A.R[sel], cor = modo === 'faixa' ? (r.ult && !vistaSit() ? corAno(+r.ult.slice(0, 4)) : SIT[r.sit][1]) : modo === 'nae' ? (corNae(r.nae) || FUNDOCOR) : corCls(c);
      selG = L.layerGroup([L.polyline(ls, Object.assign({ color: '#0b0f14', weight: w + 10, opacity: 0.75 }, op)),
        L.polyline(ls, Object.assign({ color: '#ffffff', weight: w + 6, opacity: 1 }, op)),
        L.polyline(ls, Object.assign({ color: cor, weight: w + 1, opacity: 1 }, op))]).addTo(map);
      if (enquadra && r.caixa) vaiPara(L.latLngBounds(r.caixa), 17);
    }
    // enquadra com folga do painel (à direita no computador, embaixo no celular) e da coluna da esquerda
    function vaiPara(b, zMax) {
      const f = ctx.folga ? ctx.folga(b) : { esq: 24, dir: 24, baixo: 24, topo: 24 };
      const op = { paddingTopLeft: L.point(f.esq, f.topo), paddingBottomRight: L.point(f.dir, f.baixo), maxZoom: zMax };
      if (ctx.calmo && ctx.calmo()) map.fitBounds(b, Object.assign({ animate: false }, op)); else map.flyToBounds(b, Object.assign({ duration: 0.9 }, op));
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

    // ---------- clique no mapa: o vão mais perto (grade de ~1 km, montada no 1º clique) ----------
    const CEL = 0.01;
    function grade() {
      if (A.grade) return A.grade;
      const g = new Map();
      A.V.forEach((v, j) => {
        const x0 = Math.floor(Math.min(v[1], v[3]) / CEL), x1 = Math.floor(Math.max(v[1], v[3]) / CEL);
        const y0 = Math.floor(Math.min(v[0], v[2]) / CEL), y1 = Math.floor(Math.max(v[0], v[2]) / CEL);
        for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const k = x + ',' + y; let l = g.get(k); if (!l) g.set(k, l = []); l.push(j); }
      });
      return (A.grade = g);
    }
    function vaoEm(ll, px = 12) {
      if (!A) return -1;
      const g = grade(), P = map.latLngToLayerPoint(ll);
      const q = map.layerPointToLatLng(P.add([px, px])), tol = Math.max(Math.abs(q.lat - ll.lat), Math.abs(q.lng - ll.lng));
      const x0 = Math.floor((ll.lng - tol) / CEL), x1 = Math.floor((ll.lng + tol) / CEL), y0 = Math.floor((ll.lat - tol) / CEL), y1 = Math.floor((ll.lat + tol) / CEL);
      let best = -1, bd = px * px;
      const vistos = new Set();
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (const j of g.get(x + ',' + y) || []) {
        if (vistos.has(j)) continue;
        vistos.add(j);
        const v = A.V[j];
        if (!clsOn(A.CL[v[4]])) continue;
        const a = map.latLngToLayerPoint([v[0], v[1]]), b = map.latLngToLayerPoint([v[2], v[3]]);
        const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((P.x - a.x) * dx + (P.y - a.y) * dy) / l2)) : 0;
        const d = (P.x - a.x - t * dx) ** 2 + (P.y - a.y - t * dy) ** 2;
        if (d <= bd) { bd = d; best = j; }
      }
      return best;
    }
    function clique(ll, px) {                               // devolve o trecho escolhido (ou -1)
      const j = vaoEm(ll, px);
      if (j < 0) return -1;
      escolhe(A.V[j][4], { enquadra: false });
      return A.V[j][4];
    }

    // ---------- rótulos dos trechos ----------
    function rotulo(i) {
      const r = A.R[i], c = A.CL[i];
      let cor, corpo;
      if (modo === 'nae') {
        cor = corNae(r.nae) || FUNDOCOR;
        corpo = `${r.nae ? NF0.format(r.nae) + ' NAE' : 'sem NAE'}<small>${kmm(r.ext)}</small>`;
      } else {
        // (vista Vencimento: a situação do trecho, também o sem limpeza, que é pendência; Por ano: o ano da última, ou neutro)
        cor = modo === 'faixa' ? (vistaSit() ? SIT[r.sit][1] : r.ult ? corAno(+r.ult.slice(0, 4)) : FUNDOCOR) : corCls(c);
        corpo = r.ult ? `${br(r.ult)}<small>${deKm(r.limpo, r.ext)}</small>` : `sem limpeza<small>${kmm(r.ext)}</small>`;
      }
      return `<div class="st-alr${c === 'T3' ? ' t3' : ''}${i === sel ? ' sel' : ''}" style="--c:${cor};--t:${texto(cor)}" title="${esc(r.nome)}: ${esc(SIT[r.sit][0].toLowerCase())}"><em>${esc(r.nome)}</em>${corpo}</div>`;
    }
    const pedeRotulos = () => { if (!quadroRot) quadroRot = requestAnimationFrame(() => { quadroRot = 0; poeRotulos(); }); };
    function tiraRotulos() { rots.forEach(m => m.remove()); rots = []; }
    // quem ganha rótulo (pedido do usuário: "só nos trechos onde houve limpeza e nos T1/T2"): o escolhido sempre; trecho
    // com menos de MIN_ROT m, nunca; Rede: só T1 e T2; Faixa: T1, T2 e os T3 com limpeza (de perto, Z_T3); NAE: T1, T2 e os
    // T3 com NAE (de perto)
    function querRotulo(i, z) {
      if (i === sel) return true;
      const r = A.R[i];
      if (!clsOn(r.cls) || r.ext < MIN_ROT) return false;
      if (r.cls !== 'T3') return true;
      if (z < Z_T3) return false;
      return modo === 'faixa' ? !!r.ult : modo === 'nae' ? r.nae > 0 : false;
    }
    // pontos ao longo do trecho onde o rótulo pode ficar: o ponto do rótulo do mapa do alimentador (t.rotulo) e depois o
    // meio, os quartos e as pontas da maior linha dele (feito uma vez por trecho)
    function lugares(i) {
      const r = A.R[i];
      if (r.lugares) return r.lugares;
      const out = r.pos ? [r.pos] : [];
      let maior = null, lm = -1;
      for (const l of linhasDe(i)) {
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
      const g = grade(), dentro = (x, y) => x > q.left && x < q.right && y > q.top && y < q.bottom;
      let n = 0;
      for (const p of pontosAt()) {
        const c = px(p);
        if (c[0] > q.left - 4 && c[0] < q.right + 4 && c[1] > q.top - 4 && c[1] < q.bottom + 4 && ++n >= ate) return n;
      }
      const vistos = new Set();
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (const j of g.get(x + ',' + y) || []) {
        if (vistos.has(j)) continue;
        vistos.add(j);
        const v = A.V[j];
        if (!clsOn(A.CL[v[4]])) continue;
        const [ax, ay, bx, by] = px(j);
        if (dentro(ax, ay) || dentro(bx, by) || corta(ax, ay, bx, by, q)) { if (++n >= ate) return n; }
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
    // ativos do alimentador que o rótulo não cobre: as chaves de início (D.principais) e os fusíveis (D.fusiveis)
    const pontosAt = () => A.at || (A.at = [...(A.D.principais || []), ...(A.D.fusiveis || [])].filter(o => isFinite(o.lat) && isFinite(o.lon)).map(o => [o.lat, o.lon]));
    function poeRotulos() {
      tiraRotulos();
      if (!A || map._animatingZoom) return;
      const z = map.getZoom(), vb = map.getBounds(), t = map.getSize(), cel = t.x < 600, max = ROT_MAX[cel ? 1 : 0];
      const cands = [];
      for (let i = 0; i < A.T.length; i++) {
        if (!querRotulo(i, z)) continue;
        if (!lugares(i).some(ll => vb.contains(ll))) continue;
        cands.push(i);
      }
      // o escolhido primeiro; depois o tronco, os ramais e os T3 (os maiores antes)
      const pr = i => CLS.length - CLS.indexOf(A.CL[i]);   // T1 1, T2 2, T3 3
      cands.sort((a, b) => (b === sel) - (a === sel) || pr(a) - pr(b) || A.R[b].ext - A.R[a].ext);
      const usa = cands.slice(0, max * 2);                 // (medidos de uma vez: mais que isso não cabe na tela)
      if (!usa.length) return;
      // medidas reais (uma passada de layout só)
      const cx = map.getContainer(), med = document.createElement('div');
      med.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;pointer-events:none';
      med.innerHTML = usa.map(rotulo).join('');
      cx.append(med);
      const tam = [...med.children].map(e => [e.offsetWidth, e.offsetHeight]);
      med.remove();
      const obst = (ctx.ocupados ? ctx.ocupados() : []).slice(), feitos = [], F = 3;
      const livre = R => !(R.left < 2 || R.top < 2 || R.right > t.x - 2 || R.bottom > t.y - 2) &&
        !feitos.concat(obst).some(o => R.left < o.right + F && R.right + F > o.left && R.top < o.bottom + F && R.bottom + F > o.top);
      // px da tela de cada vão (e de cada ativo), uma conta por desenho dos rótulos
      const cache = new Map();
      const px = j => {
        let c = cache.get(j);
        if (!c) {
          if (Array.isArray(j)) { const p = map.latLngToContainerPoint(j); c = [p.x, p.y]; }
          else { const v = A.V[j], a = map.latLngToContainerPoint([v[0], v[1]]), b = map.latLngToContainerPoint([v[2], v[3]]); c = [a.x, a.y, b.x, b.y]; }
          cache.set(j, c);
        }
        return c;
      };
      let n = 0;
      usa.forEach((i, k) => {
        if (n >= max && i !== sel) return;
        const [w, h] = tam[k];
        // o lugar ao longo do trecho que cabe sem cobrir outro rótulo e sem linha nem ativo por baixo; senão, o que cobre
        // menos (o T3 que só caberia em cima de linhas fica sem rótulo; o T1 e o T2 ficam no de menos linhas)
        let melhor = null;
        for (const ll of lugares(i)) {
          if (!vb.contains(ll)) continue;
          const p = map.latLngToContainerPoint(ll);
          const q = { left: p.x - w / 2, right: p.x + w / 2, top: p.y - 1.4 * h, bottom: p.y - 1.4 * h + h + 8 };
          if (i !== sel && !livre(q)) continue;
          const corpo = { left: q.left + 2, right: q.right - 2, top: q.top + 2, bottom: q.top + h - 2 };
          const c = cobre(corpo, px, melhor ? melhor.c : 4);
          if (!melhor || c < melhor.c) melhor = { ll, q, c };
          if (!c) break;
        }
        if (!melhor || (melhor.c > 0 && A.CL[i] === 'T3' && i !== sel)) return;
        feitos.push(melhor.q); n++;
        const mk = L.marker(melhor.ll, { pane: 'st-alrot', keyboard: false, interactive: true, bubblingMouseEvents: false, zIndexOffset: i === sel ? 1000 : 0,
          icon: L.divIcon({ className: 'st-alr-mk', iconSize: null, html: rotulo(i) }) });
        mk.on('click', e => { L.DomEvent.stopPropagation(e); escolhe(i, { enquadra: true }); });
        mk.addTo(map);
        rots.push(mk);
      });
    }

    // ---------- painel: os modos e a lista de trechos ----------
    const topo = document.createElement('div');
    topo.className = 'alm-topo';
    const lista = document.createElement('section');
    lista.className = 'alm-tr';
    lista.setAttribute('aria-label', 'Trechos do alimentador');
    const MODOS = [['rede', 'Rede', 'T1, T2 e T3 nas cores das classes'], ['faixa', 'Faixa', 'Limpeza de faixa: cada vão na cor do ano da última limpeza (na vista Vencimento da legenda, pela situação)'],
      ['nae', 'NAE', 'NAE-Vegetação de cada trecho (Crítica, 12 meses)']];
    function pintaTopo() {
      const st = carregando ? `<div class="alm-st" role="status"><i aria-hidden="true"></i>Carregando os trechos de ${esc(carregando)}…</div>`
        : falhou ? `<div class="alm-st" role="status">${esc(falhou)}</div>`
        : A ? `<div class="alm-st">${NF0.format(A.T.length)} trechos · ${kmT(A.ext)} de rede${sel >= 0 ? ` · <b>${esc(A.R[sel].nome)}</b> escolhido` : ''}</div>` : '';
      topo.innerHTML = `<div class="alm-modos" role="group" aria-label="O que o mapa mostra do alimentador">${MODOS.map(([id, nome, dica]) =>
        `<button type="button" data-alm-modo="${id}" aria-pressed="${modo === id}" title="${esc(dica)}">${nome}</button>`).join('')}</div>${st}`;
    }
    topo.addEventListener('click', e => {
      const b = e.target.closest('[data-alm-modo]');
      if (!b) return;
      if (ctx.pedeModo) ctx.pedeModo(b.dataset.almModo); else poeModo(b.dataset.almModo);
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
      const ult = r.ult ? `${br(r.ult)} · ${deKm(r.limpo, r.ext)} limpos` : 'sem limpeza registrada';
      const selo = modo === 'nae' ? (r.nae ? `<span class="alm-s nae" title="NAE-Vegetação no trecho (Crítica, 12 meses)">${NF0.format(r.nae)} NAE</span>` : '<span class="alm-s" style="--c:#64748b">sem NAE</span>')
        : `<span class="alm-s" style="--c:${SIT[r.sit][1]}" title="Limpeza de faixa: ${esc(SIT[r.sit][0].toLowerCase())} (a pior com mais de 10% ou 300 m do trecho)">${CURTO[r.sit]}</span>`;
      const det = i === sel ? detalhe(i) : '';
      return `<li><button type="button" class="alm-t" data-t="${i}" aria-current="${i === sel}" aria-expanded="${i === sel}" title="Enquadrar e realçar ${esc(r.nome)}">` +
        `<i style="--c:${cor}" aria-label="${c}"></i><b>${esc(r.nome)}<span>${kmm(r.ext)}</span></b>${selo}<small>${esc(ult)}</small></button>${det}</li>`;
    }
    function detalhe(i) {
      const r = A.R[i], t = A.T[i], c = A.CL[i], LP = A.LP;
      const bar = `<div class="alm-bar">${PIOR.map(k => (r.m[k] ? `<i style="width:${(100 * r.m[k] / (r.ext || 1)).toFixed(1)}%;background:${SIT[k][1]}" title="${SIT[k][0]}: ${kmT(r.m[k])}"></i>` : '')).join('')}</div>`;
      const sitTxt = `<b>${SIT[r.sit][0]}</b>${bar}${PIOR.filter(k => r.m[k]).map(k => `${CURTO[k]} ${kmm(r.m[k])}`).join(' · ')}`;
      const prox = r.m.sem ? 'já (vãos sem registro)' : r.ven ? (r.ven < HOJE ? 'vencida desde ' : '') + br(iso(r.ven)) : '—';
      const oss = (LP && r.ks.length) ? r.ks.map(k => LP.os[k]).filter(Boolean).filter(o => !o.mae)
        .sort((a, b) => String(b.data || b.criada || '').localeCompare(String(a.data || a.criada || ''))) : [];
      const osH = oss.length ? `<ul>${oss.slice(0, 6).map(o => `<li><i style="--c:${o.data ? corAno(+o.data.slice(0, 4)) : '#9ca3af'}"></i>${esc(o.os)} <span>${o.data ? 'executada ' + br(o.data) : esc(String(o.sit || '').toLowerCase()) + (o.criada ? ' · criada ' + br(o.criada) : '')}</span></li>`).join('')}` +
        `${oss.length > 6 ? `<li><span>+${oss.length - 6} OS</span></li>` : ''}</ul>` : 'nenhuma OS de faixa neste trecho';
      return `<div class="alm-det" role="region" aria-label="Trecho ${esc(r.nome)}"><dl>` +
        `<dt>Classe</dt><dd>${c} · limpeza a cada ${A.REGRA[c] || 5} anos${t.fase ? ' · ' + esc(t.fase) : ''}</dd>` +
        (t.inicio ? `<dt>Início</dt><dd>${esc(t.inicio)}${t.inicio_poste ? ' · poste ' + esc(t.inicio_poste) : ''}${t.pai ? ' · sai do ' + esc(t.pai) : ''}</dd>` : '') +
        `<dt>Última</dt><dd>${r.ult ? `${br(r.ult)} · ${deKm(r.limpo, r.ext)} com OS` : 'nenhuma limpeza registrada'}</dd>` +
        `<dt>Situação</dt><dd>${sitTxt}</dd><dt>Próxima até</dt><dd>${prox}</dd>` +
        `<dt>NAE</dt><dd>${r.nae ? NF0.format(r.nae) + ' na Crítica (12 meses)' : 'sem NAE no período'}</dd>` +
        `<dt>OS de faixa</dt><dd>${osH}</dd></dl></div>`;
    }
    function pintaLista(rola) {
      pintaTopo();
      if (!A) { lista.innerHTML = ''; lista.hidden = true; return; }
      lista.hidden = false;
      const foco = document.activeElement, eraBusca = foco && foco.classList && foco.classList.contains('alm-q'), pos = eraBusca ? foco.selectionStart : 0;
      const ord = ordem(), n = Math.min(listaN, ord.length);
      const cab = `<header><b>Trechos</b><em>${busca ? `${NF0.format(ord.length)} de ` : ''}${NF0.format(A.T.length)}</em></header>`;
      lista.innerHTML = cab + `<div class="alm-fer"><input class="alm-q" type="search" placeholder="Buscar trecho, chave ou poste" aria-label="Buscar trecho, chave ou poste" value="${esc(busca)}">` +
        `<label class="alm-ord">Ordem <select aria-label="Ordem da lista de trechos">${ORDENS.map(([v, n]) => `<option value="${v}"${v === ordemL ? ' selected' : ''}>${n}</option>`).join('')}</select></label></div>` +
        (n ? `<ol class="alm-ol">${ord.slice(0, n).map(linha).join('')}</ol>` : '<p class="alm-vazio">Nenhum trecho com esse nome.</p>') +
        (ord.length > n ? `<button type="button" class="alm-x" data-alm="mais">Ver mais (${NF0.format(ord.length - n)})</button>` : '');
      if (eraBusca) { const q = lista.querySelector('.alm-q'); q.focus({ preventScroll: true }); try { q.setSelectionRange(pos, pos); } catch (e) { /* (tipo search) */ } }
      if (rola && sel >= 0) { const b = lista.querySelector(`.alm-t[data-t="${sel}"]`); if (b) b.scrollIntoView({ block: 'nearest' }); }
    }
    lista.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.alm === 'mais') { listaN += LISTA_MAIS; pintaLista(); return; }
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
    const aoMover = () => { confereProj(); pedeRotulos(); poeMascara(); };
    const aoCls = () => setTimeout(() => { if (A) { estiliza(true); pedeRotulos(); poeMascara(); } }, 0);
    const aoCliqueCls = e => { if (e.target && e.target.closest && e.target.closest('.st-cls')) aoCls(); };
    let ouvindo = false;
    function ouve(sim) {
      if (sim === ouvindo) return;
      ouvindo = sim;
      const f = sim ? 'on' : 'off';
      map[f]('zoomend', aoZoom); map[f]('moveend', aoMover);
      map[f]('zoomanim', tiraRotulos);
      document[sim ? 'addEventListener' : 'removeEventListener']('argos-cls', aoCls);
      document[sim ? 'addEventListener' : 'removeEventListener']('click', aoCliqueCls, true);
    }
    function abre(cod, m) {
      if (m) modo = m;
      if (A && A.cod === cod) { pintaLista(); return Promise.resolve(true); }
      fecha(true);
      const meu = ++pedido;
      carregando = cod; falhou = null;
      pintaTopo(); lista.hidden = true;
      ctx.mudou && ctx.mudou();
      return carrega(cod).then(a => {
        if (meu !== pedido) return false;
        carregando = null;
        if (!a) { falhou = `Sem a página de trechos de ${cod}: só a rede do satélite.`; pintaTopo(); ctx.mudou && ctx.mudou(); return false; }
        A = a; sel = -1; listaN = LISTA_N; busca = ''; ordCache = null;
        ouve(true);
        desenha();
        pintaLista();
        poeRotulos();
        ctx.mudou && ctx.mudou();
        return true;
      }, () => {
        if (meu !== pedido) return false;
        carregando = null; falhou = `Os trechos de ${cod} não carregaram.`;
        pintaTopo(); ctx.mudou && ctx.mudou();
        return false;
      });
    }
    function fecha(semAviso) {
      ++pedido;
      carregando = null; falhou = null;
      ouve(false);
      tiraDesenho(); tiraRotulos(); tiraMascara();
      if (selG) { selG.remove(); selG = null; }
      A = null; sel = -1; busca = ''; ordCache = null;
      if (!semAviso) { topo.innerHTML = ''; lista.innerHTML = ''; }
    }
    function poeModo(m) {
      if (!MODOS.some(x => x[0] === m)) return modo;
      if (m === modo && A) return modo;
      modo = m; ordCache = null;
      if (A) { desenha(); poeSel(false); pintaLista(); pedeRotulos(); } else pintaTopo();
      return modo;
    }
    function restiliza() {                                    // a vista da Faixa ou um ano mudou na legenda
      if (!A) return;
      if (modo === 'faixa') { desenha(); poeSel(false); } else estiliza(true);
      pedeRotulos();
    }
    function enquadra() { if (A && A.caixa) vaiPara(L.latLngBounds(A.caixa), 16); return !!(A && A.caixa); }

    return {
      abre, fecha: () => fecha(false), modo: m => (m ? poeModo(m) : modo), clique, escolhe, solta, enquadra, restiliza,
      noTopo: () => topo, noLista: () => lista, aberto: () => (A ? A.cod : null), carregando: () => carregando,
      caixa: () => (A && A.caixa ? A.caixa : null),
      // o resumo do alimentador para o cartão: km por classe, NAE (total e trechos com NAE), meses da Crítica e a faixa
      // (km de cada situação, vão a vão, e a última limpeza)
      resumo: () => {
        if (!A) return null;
        if (!A.resumo) {
          const m = { dia: 0, vence: 0, vencida: 0, sem: 0 };
          let ult = null, nae = 0, naeTr = 0;
          for (const r of A.R) { for (const k in m) m[k] += r.m[k]; if (r.ult && (!ult || r.ult > ult)) ult = r.ult; }
          const vistos = new Set();                          // (a NAE é por nome de trecho: cada nome uma vez)
          for (const r of A.R) if (r.nae && !vistos.has(r.nome)) { vistos.add(r.nome); nae += r.nae; naeTr++; }
          const ms = (A.D.nae && A.D.nae.meses) || [];
          // as contas do painel antigo (alimentador.js resumo / resumoNae, limpeza.js pinta): trechos e km por classe (a
          // extensão de cada trecho, o total do meta); a NAE do alimentador por tipo (rede MT, trafo, disjuntor/religador),
          // as sem trecho e as de outro alimentador em trechos daqui; as OS de faixa (as parciais não contam)
          const cl = { T1: [0, 0], T2: [0, 0], T3: [0, 0] };
          A.T.forEach((tr, i) => { const c = cl[A.CL[i]]; c[0]++; c[1] += +tr.ext || A.R[i].ext; });
          const mr = (A.D.meta && A.D.meta.resumo) || {}, total = Number.isFinite(+mr.extensao_m) ? +mr.extensao_m : cl.T1[1] + cl.T2[1] + cl.T3[1];
          const oc = (A.D.nae && A.D.nae.oc) || [], ex = (A.D.nae && A.D.nae.ext) || [];
          const tipo = o => (o.abr === 'DJ' || o.abr === 'RL' ? 'djrl' : o.abr === 'TR' || !o.col ? 'tr' : 'mt'), tipos = { mt: 0, tr: 0, djrl: 0 };
          oc.forEach(o => tipos[tipo(o)]++);
          const semTr = oc.filter(o => !o.trecho).length, deOutro = ex.filter(o => o.trecho).length;
          const os = A.LP && Array.isArray(A.LP.os) ? A.LP.os.filter(o => !o.mae) : [];
          const exec = os.filter(o => o.sit === 'EXECUTADA').length, cri = os.filter(o => o.sit === 'CRIADA').length;
          A.resumo = { km: A.kmCls, nae, naeTr, meses: ms.length ? [ms[0], ms[ms.length - 1]] : null, faixa: { m, ult },
            classes: cl, total, nT: A.T.length,
            naeAl: { total: oc.length, tipos, semTr, deOutro, soma: oc.length - semTr + deOutro, temNae: !!A.D.nae },
            os: { exec, cri, pend: os.length - exec - cri, kmLimpo: A.R.reduce((s, r) => s + r.limpo, 0), kmRede: A.ext, tem: !!A.LP } };
        }
        return A.resumo;
      },
      // (testes) um ponto da janela no meio de um vão de outro trecho, fora do painel e dos cartões
      ponto: () => {
        if (!A) return null;
        const r = map.getContainer().getBoundingClientRect(), t = map.getSize(), ob = (ctx.ocupados ? ctx.ocupados() : []);
        for (let j = 0; j < A.V.length; j++) {
          const v = A.V[j];
          if (v[4] === sel || v[8] < 25 || !clsOn(A.CL[v[4]])) continue;
          const p = map.latLngToContainerPoint([(v[0] + v[2]) / 2, (v[1] + v[3]) / 2]);
          if (p.x < 40 || p.y < 40 || p.x > t.x - 40 || p.y > t.y - 40 || ob.some(o => p.x > o.left - 20 && p.x < o.right + 20 && p.y > o.top - 20 && p.y < o.bottom + 20)) continue;
          if (rots.some(m => { const e = m.getElement(); if (!e || !e.firstElementChild) return false; const q = e.firstElementChild.getBoundingClientRect(); return p.x + r.left > q.left - 10 && p.x + r.left < q.right + 10 && p.y + r.top > q.top - 10 && p.y + r.top < q.bottom + 10; })) continue;
          return { x: r.left + p.x, y: r.top + p.y, nome: A.T[v[4]].nome };
        }
        return null;
      },
      // (testes) o que está na tela
      teste: () => ({ cod: A ? A.cod : null, carregando, falhou, modo, sel: A && sel >= 0 ? A.R[sel].nome : null, trechos: A ? A.T.length : 0,
        camadas: camadas ? camadas.length : 0, rotulos: rots.map(m => { const e = m.getElement(); return e ? e.textContent : ''; }),
        lista: lista.querySelectorAll('.alm-t').length }),
    };
  }
  window.ARGOS_ALMAPA = { cria };
})();
