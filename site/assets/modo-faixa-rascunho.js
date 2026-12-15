// RASCUNHO: modo "Limpeza de faixa" do painel do alimentador. Passo a passo (pedido do usuário):
//   1) o mapa fica na visualização normal dos trechos (T1 T2 T3 nas cores de sempre): as camadas ligadas (Faixa,
//      Inspeção…) são desligadas enquanto o modo está ligado e voltam ao sair;
//   2) Ctrl+M liga o modo: clicar nos trechos escolhe (contorno branco); clicar de novo tira;
//   3) com trecho escolhido aparece um painel mínimo: Leve / Pesada (ligar um e clicar no início e depois no fim,
//      nos trechos escolhidos: marca o caminho mais curto entre os dois, mesmo passando de um trecho escolhido para
//      outro; o km de cada um aparece no botão) e, embaixo, "Baixar croqui" (o croqui de limpeza de faixa do painel,
//      croqui.js, já com os trechos escolhidos e os km marcados).
// O clique cai no poste mais perto (ponta de vão) ou, longe dos postes, no pontinho da linha mais perto (pedido do usuário:
// "caso eu queira só uma parte" e "ainda mais pontinhos"): os pontinhos ficam entre os postes, de 5 em 5 m de perto e mais
// espaçados de longe, para não embolarem. O caminho marcado cobre a outra cor; Apagar tira a marca. Cada pedaço marcado
// tem uma alça (bolinha) em cada ponta: arrastar pela linha encurta (para dentro) ou estica (para fora), parando em
// qualquer ponto, também no meio do vão. Com a ferramenta ligada aparecem os postes (pontinhos), o anel no poste sob o
// mouse e, depois do inicial, a prévia tracejada do caminho com o km. Cada caminho marcado é uma alteração: o Ctrl+Z
// desfaz a última (ou o último trecho escolhido/tirado; com um início à espera, tira ele); Ctrl+Shift+Z, Ctrl+Y ou o botão refaz.
// Arrastar move o mapa normalmente (o clique que vem depois de arrastar não conta).
// Atalhos: Ctrl+M liga/desliga · L leve · P pesada · B apagar · S parte do trecho · Ctrl+Z desfaz · Esc tira o poste inicial (de novo: solta a
// ferramenta; de novo: sai). Abre em tela cheia (PC e celular) e só existe nela: sair da tela cheia sai do modo (o
// escolhido e o marcado ficam guardados). Celular: tocar no poste inicial e no final; 2 dedos dão zoom.
// Faixa a partir do ativo (pedido do usuário): a ferramenta "Do ativo" (A) marca do ativo até o fim do trecho dele — a rede a
// jusante, no mesmo trecho (com as derivações dele), parando nos religadores e fusíveis que abrem outros trechos. Clicar
// no ativo (DJ, religador, fusível, chave, transformador) ou num ponto da linha, ou digitar o código ou o poste no campo ao
// lado; com Leve ou Pesada escolhido marca na hora, sem, a faixa fica tracejada (pendente) esperando L ou P. A busca do
// olho (lupa-painel.js) abre o modo assim pelo "Faixa a partir daqui"; ?modo=faixa&de=<código> também.
// Parte do trecho (pedido do usuário: "selecionar qualquer parte do trecho"): a ferramenta "Parte" (S; na pílula e no painel)
// escolhe só um pedaço da rede, com os mesmos cliques do Leve/Pesada (início e fim, poste ou pontinho de 5 em 5 m, em
// qualquer trecho, escolhido ou não, passando de um trecho para outro). O contorno branco fica só na parte; os km do
// painel, o Leve/Pesada (que só marca dentro da escolha) e o croqui passam a valer só para ela. Num trecho inteiro já
// escolhido, a parte o reduz a ela; num trecho já em parte, soma. Com a "Parte" ligada as alças brancas nas pontas da
// parte encurtam ou esticam. Clicar (sem ferramenta) num trecho em parte tira ele todo. Ctrl+Z desfaz cada parte.
// Do ponto ao ponto (08/12, pedido do usuário: "selecionar entre os vãos e não pegando o trecho todo"): Shift+clique no início
// e Shift+clique no fim marcam só o pedaço entre os dois (o mesmo da "Parte", sem trocar de modo; vale uma vez e solta a
// ferramenta); no celular, o botão "Do ponto ao ponto" da pílula (a mesma "Parte"). O 1º ponto fica marcado no mapa, a dica
// diz o passo seguinte e a prévia tracejada aparece ao passar o mouse. As alças brancas da parte aparecem sempre (sem ligar
// a "Parte"): arrastar encurta ou estica. Clique simples continua escolhendo o trecho inteiro.
// Faixas salvas (pedido do usuário: "salvar aquela faixa… ver outras faixas que ele já fez no dia"): o escolhido e o
// marcado (Leve/Pesada) ficam guardados no navegador (localStorage, sem servidor: só neste aparelho; Exportar/Importar leva
// para outro). No modo, as salvas aparecem no mapa (as de qualquer alimentador, com nome e data) e numa lista (hoje e
// anteriores): Abrir volta a escolha e o marcado para editar (a de outro alimentador abre a página dele já no modo,
// ?modo=faixa&faixa=<id>); Apagar tira. Salvar uma faixa aberta atualiza a mesma.
// Outro alimentador (pedido do usuário: "não consigo selecionar mais de um alimentador"): no modo, tocar na rede de um
// vizinho oferece abrir o Ctrl+M dele; a faixa daqui é salva antes e as duas aparecem no mapa.
// Modo manutenção (Ctrl+I; no celular, o botão da chave inglesa; ?modo=manut): o mesmo escolher (trechos, Parte, Do ativo),
// sem Leve/Pesada, croqui e faixas salvas; no painel, o relatório de manutenção embutido (relatorio-manutencao.js,
// painel(): período, números, Excel e PDF) e, no mapa, as manutenções e ocorrências do escolhido. Ctrl+M e Ctrl+I trocam
// de um modo para o outro sem perder a escolha.
// Relatório de manutenção (pedido do usuário): o botão embaixo do croqui baixa relatorio-manutencao.js (só quando tocado)
// e abre a janela dele com o escolhido no mapa (escolhaGeo: os trechos e, dos que estão em parte, só a parte) e o período.
// Roda depois de alimentador.js (window.__map, window.D). Os km são a soma dos vãos (D.vaos[i][8], metros).
(function () {
  // pasta dos assets (o relatório vem dela, com a versão para o cache do navegador)
  const BASE_JS = ((document.currentScript && document.currentScript.src) || '').replace(/[^/?#]*([?#].*)?$/, ''), V_REL = '20261215b';
  // (02/12) Embutido no mapa do satélite (faixa-no-mapa.js): window.__faixaEnv = {map, D, box, pasta, abreOutro, carregaCroqui}
  // diz qual é o mapa Leaflet, o alimentador (D) e a caixa do mapa; sem ele, é a página do alimentador, como sempre.
  const ENV = window.__faixaEnv || null;
  const map = ENV ? ENV.map : window.__map, D = ENV ? ENV.D : window.D, L = window.L, box = ENV ? ENV.box : document.querySelector('.mapbox');
  if (!map || !L || !D || !Array.isArray(D.vaos) || !box) return;
  const mc = map.getContainer(), V = D.vaos, T = D.trechos;
  // tudo o que é ligado na janela e no mapa fica registrado: destroy() desliga (o mapa unificado troca de alimentador)
  const _fim = [];
  const naJanela = (t, ev, fn, op) => { t.addEventListener(ev, fn, op); _fim.push(() => t.removeEventListener(ev, fn, op)); };
  const noMapa = (ev, fn) => { map.on(ev, fn); _fim.push(() => map.off(ev, fn)); };
  const painel = (n, z) => { const p = map.getPane(n) || map.createPane(n); p.style.zIndex = z; return p; };
  // (08/12, pedido do dono: "trava") um formatador só: o toLocaleString monta um a cada chamada e era o 2º maior custo do painel
  const fmtKm = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const km = m => fmtKm.format(m / 1000);
  // cores que não se confundem com as dos trechos (T1 azul, T2 verde, T3 amarelo)
  const COR = { 1: '#22d3ee', 2: '#f43f5e' }, ALVO = { leve: 1, pesada: 2, apagar: 0 };

  // ---------- dados ----------
  const vaosDe = T.map(() => []); V.forEach((v, i) => vaosDe[v[4]].push(i));
  const extDe = vaosDe.map(l => l.reduce((s, i) => s + V[i][8], 0));
  let ativo = false, ferr = null, rapido = false, entrouTC = false, gavAberta = false, camadasDesligadas = [];
  // pedaços: o vão i tem np[i] pedaços iguais (de até PASSO m), guardados a partir de off[i] em marca (0 sem, 1 leve, 2 pesada)
  const PASSO = 5;
  const np = new Int32Array(V.length), off = new Int32Array(V.length + 1);
  V.forEach((v, i) => { np[i] = Math.max(1, Math.ceil(v[8] / PASSO)); off[i + 1] = off[i] + np[i]; });
  const sel = new Set(), marca = new Uint8Array(off[V.length]), undo = [], redo = [];
  // parte do trecho: excl[q] = 1 é o pedaço q fora da escolha, num trecho escolhido só em parte (nEx: quantos por trecho)
  const excl = new Uint8Array(off[V.length]), nEx = new Int32Array(T.length);
  const pedT = vaosDe.map(l => l.reduce((s, i) => s + np[i], 0));   // pedaços de cada trecho
  const mk = q => excl[q] ? 0 : marca[q];                        // a marca que vale (fora da parte não conta)
  // pedaço → vão: ~460 mil pedaços num alimentador grande, montado na 1ª vez que o modo pede (não na carga da página)
  let vaoDeT = null;
  const vaoDe = q => { if (!vaoDeT) { vaoDeT = new Int32Array(off[V.length]); V.forEach((_, i) => vaoDeT.fill(i, off[i], off[i + 1])); } return vaoDeT[q]; };
  // pontos da linha: um poste ou um ponto de um vão, de 5 em 5 m: {i: vão, q: 0..np[i]} (q = 0 e q = np[i] são os postes)
  const mpp = i => V[i][8] / np[i];                                // metros por pedaço do vão i
  const llPt = p => { const v = V[p.i], t = p.q / np[p.i]; return [v[0] + (v[2] - v[0]) * t, v[1] + (v[3] - v[1]) * t]; };
  const posteDe = p => p.q === 0 ? V[p.i][6] : p.q === np[p.i] ? V[p.i][7] : null;
  const chavePt = p => { const s = posteDe(p); return s !== null ? 'p' + s : `v${p.i}.${p.q}`; };
  const igual = (a, b) => !!a && !!b && chavePt(a) === chavePt(b);
  // pedaços do vão i entre os pontos q0 e q1, na ordem de q0 para q1
  const pedacos = (i, q0, q1) => { const r = []; if (q1 >= q0) for (let q = q0; q < q1; q++) r.push(off[i] + q); else for (let q = q0 - 1; q >= q1; q--) r.push(off[i] + q); return r; };
  const metrosDe = qs => qs.reduce((t, q) => t + mpp(vaoDe(q)), 0);
  // pontinhos entre os postes (pedido do usuário: "ainda mais pontinhos"): de quantos em quantos pedaços de ~5 m, para
  // ficarem a pelo menos PX_PT px um do outro no zoom atual (de perto, um a cada 5 m). O clique e as alças param neles.
  const PX_PT = () => matchMedia('(pointer:coarse)').matches ? 24 : 16;
  const pxVao = (i, s) => Math.hypot(mx(V[i][3], s) - mx(V[i][1], s), my(V[i][2], s) - my(V[i][0], s));
  const passo = i => { const s = 256 * Math.pow(2, map.getZoom()); return Math.max(1, Math.ceil(PX_PT() / Math.max(1e-9, pxVao(i, s) / np[i]))); };
  const naGrade = (i, t) => { const n = np[i], st = passo(i); let q = Math.round(t * n / st) * st; if (n - q < st / 2) q = n; return Math.min(n, Math.max(0, q)); };
  function segsDe(qs) {                                           // pedaços → segmentos para desenhar (um por vão)
    const r = [];
    for (let k = 0; k < qs.length;) {
      const i = vaoDe(qs[k]); let lo = qs[k], hi = qs[k], j = k + 1;
      while (j < qs.length && vaoDe(qs[j]) === i) { lo = Math.min(lo, qs[j]); hi = Math.max(hi, qs[j]); j++; }
      r.push([llPt({ i, q: lo - off[i] }), llPt({ i, q: hi - off[i] + 1 })]); k = j;
    }
    return r;
  }
  let selV = [];
  // postes: as pontas dos vãos (D.vaos[i][6] e [7], com as coordenadas de cada ponta); G = postes dos vãos escolhidos e seus
  // vizinhos; ini = início ({i: vão, q: 0..np[i]}, poste ou ponto do vão) à espera do fim; arv = caminhos mais curtos a
  // partir de ini; sob = ponto sob o mouse
  let posT = null;                                              // montado na 1ª vez que os postes são desenhados (não na carga da página)
  const pos = () => { if (!posT) { posT = new Map(); V.forEach(v => { posT.set(v[6], [v[0], v[1]]); posT.set(v[7], [v[2], v[3]]); }); } return posT; };
  let G = null, ini = null, arv = null, sob = null;
  const toque = e => (e && e.pointerType) ? e.pointerType !== 'mouse' : matchMedia('(pointer:coarse)').matches;

  // ---------- projeção: pixels absolutos no zoom atual (não mudam ao arrastar o mapa) ----------
  const mx = (lon, s) => (lon + 180) / 360 * s;
  const my = (lat, s) => (0.5 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / (2 * Math.PI)) * s;
  let todosP = null, selP = null;
  const projeta = lista => {
    const s = 256 * Math.pow(2, map.getZoom()), a = new Float64Array(lista.length * 4);
    for (let k = 0; k < lista.length; k++) { const v = V[lista[k]]; a[k * 4] = mx(v[1], s); a[k * 4 + 1] = my(v[0], s); a[k * 4 + 2] = mx(v[3], s); a[k * 4 + 3] = my(v[2], s); }
    return a;
  };
  let TODOS = null;                                              // todos os vãos (0, 1, 2…): montado no 1º toque no mapa com o modo ligado
  const abs = e => { const lp = map.containerPointToLayerPoint(map.mouseEventToContainerPoint(e)), o = map.getPixelOrigin(); return [lp.x + o.x, lp.y + o.y]; };
  const d2 = (px, py, a, k) => {
    const x1 = a[k * 4], y1 = a[k * 4 + 1], dx = a[k * 4 + 2] - x1, dy = a[k * 4 + 3] - y1, l = dx * dx + dy * dy;
    let t = l ? ((px - x1) * dx + (py - y1) * dy) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const cx = x1 + t * dx - px, cy = y1 + t * dy - py; return cx * cx + cy * cy;
  };
  const fora = (a, k, px, py, R) => {
    const x1 = a[k * 4], x2 = a[k * 4 + 2]; if ((x1 < px - R && x2 < px - R) || (x1 > px + R && x2 > px + R)) return true;
    const y1 = a[k * 4 + 1], y2 = a[k * 4 + 3]; return (y1 < py - R && y2 < py - R) || (y1 > py + R && y2 > py + R);
  };
  let dPerto = Infinity;                                          // (px²) a distância do último vaoPerto achado
  const vaoPerto = (px, py, tol) => {
    const a = todosP || (todosP = projeta(TODOS || (TODOS = V.map((_, i) => i)))); let m = tol * tol, r = -1;
    for (let k = 0; k < V.length; k++) { if (fora(a, k, px, py, tol)) continue; const d = d2(px, py, a, k); if (d <= m) { m = d; r = k; } }
    dPerto = r < 0 ? Infinity : m;
    return r;
  };
  // (04/12, mapa unificado com dois ou mais alimentadores abertos) o vão de OUTRO alimentador aberto mais perto do clique
  // que o deste (faixa-no-mapa.js: ENV.outro → {cod, j, nome, m, d}); clicar nele troca o Ctrl+M para aquele alimentador
  const outroPerto = (e, tol) => { if (!ENV || !ENV.outro) return null; const o = ENV.outro(e, tol); return o && o.d < dPerto ? o : null; };
  noMapa('zoomend', () => { todosP = null; selP = null; if (ativo && sel.size) ui(); });
  noMapa('moveend', () => { if (ativo && sel.size && !arrasto) alcas(); });

  // ---------- desenho: por cima da rede, num canvas próprio ----------
  painel('faixa', 450);
  map.getPane('faixa').style.pointerEvents = 'none';
  const rend = L.canvas({ pane: 'faixa' });
  const base = { renderer: rend, pane: 'faixa', interactive: false, lineCap: 'round', lineJoin: 'round' };
  const lHover = L.polyline([], Object.assign({}, base, { color: '#fde047', weight: 14, opacity: .6 }));
  const lCas = L.polyline([], Object.assign({}, base, { color: '#ffffff', weight: 11, opacity: .95 }));
  const lSem = L.layerGroup();                                    // vãos sem marca: na cor do próprio trecho
  const lLeve = L.polyline([], Object.assign({}, base, { color: COR[1], weight: 6.5, opacity: 1 }));
  const lPes = L.polyline([], Object.assign({}, base, { color: COR[2], weight: 6.5, opacity: 1 }));
  // por cima das linhas: os pontinhos dos postes (canvas próprio, só com a ferramenta ligada) e, mais acima, a prévia do
  // caminho, o poste inicial e o anel do poste sob o mouse
  ['faixa-pt', 'faixa-p'].forEach((n, k) => { painel(n, 451 + k).style.zIndex = 451 + k; map.getPane(n).style.pointerEvents = 'none'; });
  const Postes = L.Layer.extend({
    onAdd(m) { this.c = L.DomUtil.create('canvas', 'leaflet-zoom-hide', m.getPane('faixa-pt')); m.on('moveend zoomend resize viewreset', this.desenha, this); this.desenha(); },
    onRemove(m) { m.off('moveend zoomend resize viewreset', this.desenha, this); L.DomUtil.remove(this.c); },
    desenha() {
      const m = this._map; if (!m) return;
      const c = this.c, t = m.getSize(), F = 100, w = t.x + 2 * F, h = t.y + 2 * F, r = window.devicePixelRatio || 1;
      L.DomUtil.setPosition(c, m.containerPointToLayerPoint([-F, -F]));
      c.width = w * r; c.height = h * r; c.style.width = w + 'px'; c.style.height = h + 'px';
      const z = m.getZoom();
      const tudo = ferr === 'parte' || (arrasto && arrasto.parte);   // "Parte": os pontos de toda a rede (escolhida ou não)
      if (!ativo || (ferr === null && !doAt && !arrasto) || (!sel.size && !tudo) || z < 13) return;   // longe demais: os postes viram uma linha só
      const g = c.getContext('2d'), s = 256 * Math.pow(2, z), o = m.getPixelBounds().min, R = z >= 18 ? 6 : z >= 17 ? 5 : z >= 15 ? 4 : 3, Q = 2 * R + 4, usado = new Set();
      g.setTransform(r, 0, 0, r, 0, 0);
      // pontinhos no meio dos vãos (menores e mais claros que os postes), nos pontos onde o clique e as alças param
      const r2 = R - 0.9, pts = new Set();
      g.beginPath();
      for (const i of tudo ? TODOS || (TODOS = V.map((_, j) => j)) : selV) {
        const v = V[i], x1 = mx(v[1], s) - o.x + F, y1 = my(v[0], s) - o.y + F, x2 = mx(v[3], s) - o.x + F, y2 = my(v[2], s) - o.y + F;
        if (Math.max(x1, x2) < -R || Math.min(x1, x2) > w + R || Math.max(y1, y2) < -R || Math.min(y1, y2) > h + R) continue;
        const n = np[i], st = Math.max(1, Math.ceil(PX_PT() / Math.max(1e-9, Math.hypot(x2 - x1, y2 - y1) / n)));
        for (let q = st; n - q >= st / 2; q += st) {
          const x = x1 + (x2 - x1) * q / n, y = y1 + (y2 - y1) * q / n;
          if (x < -R || y < -R || x > w + R || y > h + R) continue;
          const k = Math.floor(x / 4) * 65536 + Math.floor(y / 4); if (pts.has(k)) continue; pts.add(k);
          g.moveTo(x + r2, y); g.arc(x, y, r2, 0, 2 * Math.PI);
        }
      }
      g.fillStyle = '#e2e8f0'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = '#0b1220'; g.stroke();
      g.beginPath();
      for (const p of (tudo ? grafoT() : grafo()).keys()) {                          // um ponto por célula de Q px: não empilha onde há muitos
        const [la, lo] = pos().get(p), x = mx(lo, s) - o.x + F, y = my(la, s) - o.y + F;
        if (x < -R || y < -R || x > w + R || y > h + R) continue;
        const k = Math.floor(x / Q) * 65536 + Math.floor(y / Q); if (usado.has(k)) continue; usado.add(k);
        g.moveTo(x + R, y); g.arc(x, y, R, 0, 2 * Math.PI);
      }
      g.fillStyle = '#0b1220'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.stroke();   // escuros: não confundem com as chaves/postes do mapa
    }
  });
  const lPostes = new Postes();
  const rend2 = L.canvas({ pane: 'faixa-p' }), cima = Object.assign({}, base, { renderer: rend2, pane: 'faixa-p' });
  const lPrevF = L.polyline([], Object.assign({}, cima, { color: '#0b1220', weight: 10, opacity: .8 }));
  const lPrev = L.polyline([], Object.assign({}, cima, { weight: 5, opacity: 1, dashArray: '9 7', lineCap: 'butt' }));
  const mIni = L.circleMarker([0, 0], Object.assign({}, cima, { radius: 8, color: '#fff', weight: 3, opacity: 0, fillOpacity: 0 }));
  const mSob = L.circleMarker([0, 0], Object.assign({}, cima, { radius: 10, color: '#fff', weight: 2.5, opacity: 0, fillOpacity: 0 }));
  const tIni = L.tooltip({ permanent: true, direction: 'top', offset: [0, -11], className: 'fx-ini-tt', interactive: false }).setContent('Início');
  const tFim = L.tooltip({ permanent: true, direction: 'top', offset: [0, -13], className: 'fx-ini-tt', interactive: false }).setContent('Fim');
  const AZUL = '#2f80ff';   // (11/12) início e fim do ponto a ponto em azul
  // a faixa de um ativo à espera de Leve ou Pesada: tracejada em branco, com o começo e o km
  const lPendF = L.polyline([], Object.assign({}, cima, { color: '#0b1220', weight: 10, opacity: .8 }));
  const lPend = L.polyline([], Object.assign({}, cima, { color: '#fff', weight: 5, opacity: 1, dashArray: '9 7', lineCap: 'butt' }));
  const mPend = L.circleMarker([0, 0], Object.assign({}, cima, { radius: 8, color: '#0b1220', weight: 3, fillColor: '#fff', opacity: 0, fillOpacity: 0 }));
  const tPend = L.tooltip({ permanent: true, direction: 'top', offset: [0, -11], className: 'fx-ini-tt', interactive: false });
  function desenhaPend() {
    const on = ativo && !!pend;
    lPendF.setLatLngs(on ? pend.segs : []); lPend.setLatLngs(on ? pend.segs : []);
    if (!on) { mPend.setStyle({ opacity: 0, fillOpacity: 0 }); tPend.remove(); return; }
    const ll = llPt(pend.P);
    mPend.setLatLng(ll).setStyle({ opacity: 1, fillOpacity: 1 });
    tPend.setLatLng(ll).setContent(`${pend.cod || 'Ponto'} · ${metros(pend.m)}`); if (!map.hasLayer(tPend)) tPend.addTo(map);
  }
  // alças nas pontas dos pedaços marcados (arrastar encurta ou estica): marcadores de verdade, que recebem o ponteiro
  painel('faixa-a', 660);                 // acima dos ícones de chave/DJ (600) e dos rótulos (650)
  const lAlcas = L.layerGroup();
  const camadas = [lHover, lCas, lSem, lLeve, lPes, lPostes, lPendF, lPend, lPrevF, lPrev, mPend, mIni, mSob, lAlcas];
  const corF = () => ferr === 'apagar' ? '#94a3b8' : COR[ALVO[ferr]] || '#fff';
  let quadro = 0;
  const agenda = () => { if (!quadro) quadro = requestAnimationFrame(() => { quadro = 0; desenha(); ui(); }); };
  function desenha() {
    const todos = [], le = [], pe = [], porCor = new Map();
    const sem = c => { if (!porCor.has(c)) porCor.set(c, []); return porCor.get(c); };
    for (const i of selV) {
      const v = V[i], n = np[i], o = off[i], ponto = t => [v[0] + (v[2] - v[0]) * t, v[1] + (v[3] - v[1]) * t];
      if (!nEx[v[4]]) todos.push([[v[0], v[1]], [v[2], v[3]]]);
      for (let j = 0; j < n;) {                                   // corridas de pedaços com a mesma marca (fora da parte: nada)
        const x = excl[o + j], m = mk(o + j); let k = j + 1; while (k < n && excl[o + k] === x && mk(o + k) === m) k++;
        const seg = [ponto(j / n), ponto(k / n)];
        if (!x) { (m === 1 ? le : m === 2 ? pe : sem(T[v[4]].cor)).push(seg); if (nEx[v[4]]) todos.push(seg); }
        j = k;
      }
    }
    lCas.setLatLngs(todos); lLeve.setLatLngs(le); lPes.setLatLngs(pe);
    lSem.clearLayers(); porCor.forEach((ss, c) => lSem.addLayer(L.polyline(ss, Object.assign({}, base, { color: c, weight: 5.5, opacity: 1 }))));
    lPostes.desenha(); alcas();
  }
  // pontas dos pedaços marcados: dentro de um vão, onde a marca muda; num poste, a ponta marcada de um vão quando nenhum
  // outro vão escolhido que chega nele continua com a mesma marca
  // parte: as pontas da parte escolhida (m = 3: alça branca), só nos trechos escolhidos em parte
  function pontas(parte) {
    const r = [], val = parte ? q => excl[q] ? 0 : 3 : mk;
    for (const i of selV) {
      if (parte && !nEx[V[i][4]]) continue;
      const n = np[i], o = off[i];
      for (let j = 1; j < n; j++) { const a = val(o + j - 1), b = val(o + j); if (a !== b) { if (a) r.push({ i, q: j, m: a }); if (b) r.push({ i, q: j, m: b }); } }
    }
    for (const [p, lista] of grafo()) {
      // a ponta de cada vão que chega no poste p: no começo do vão (q = 0, 1º pedaço) ou no fim (q = np, último pedaço)
      const es = lista.map(([, i]) => { const noIni = V[i][6] === p; return { i, q: noIni ? 0 : np[i], m: val(noIni ? off[i] : off[i + 1] - 1) }; });
      for (const x of es) if (x.m && (!parte || nEx[V[x.i][4]]) && !es.some(y => y !== x && y.m === x.m)) r.push(x);
    }
    return r;
  }
  function alcas() {
    if (arrasto) return;                                           // a alça que está sendo arrastada não some
    lAlcas.clearLayers();
    if (!ativo || !sel.size) return;
    const b = map.getBounds().pad(0.1), tq = matchMedia('(pointer:coarse)').matches;
    let n = 0;
    const pa = ferr === 'parte';                                   // com a "Parte" ligada, as alças da parte (brancas)
    // (08/12) sem ferramenta, as alças brancas das partes também aparecem (a Shift+clique solta a "Parte" ao terminar)
    // (08/12, revisão) onde a ponta da parte é também a ponta do Leve/Pesada, fica só a colorida (as duas no mesmo lugar: a
    // branca, por cima, escondia a do marcado e não dava mais para encurtar o Leve/Pesada)
    const cor = pa ? [] : pontas(false), naCor = new Set(cor.map(chavePt));
    const lista = [...(pa || !ferr ? pontas(true).filter(x => pa || !naCor.has(chavePt(x))).map(x => [x, true]) : []), ...cor.map(x => [x, false])];
    for (const [pt, ehP] of lista) {
      const ll = llPt(pt); if (!b.contains(ll) || ++n > 400) continue;
      const mkr = L.marker(ll, { pane: 'faixa-a', keyboard: false, bubblingMouseEvents: false, zIndexOffset: pt.m * 10,
        icon: L.divIcon({ className: 'fx-alca' + (ehP ? ' fx-alca-p' : ''), iconSize: tq ? [36, 36] : [26, 26], html: `<i style="--c:${ehP ? '#fff' : COR[pt.m]}"></i>` }) }).addTo(lAlcas);
      const el = mkr.getElement(); el.title = ehP ? 'Arraste pela linha para encurtar ou esticar a parte' : 'Arraste pela linha para encurtar ou esticar';
      el.addEventListener('pointerdown', e => comecaArrasto(e, pt, el));
    }
  }

  // ---------- escolha dos trechos ----------
  // nome dos trechos escolhidos no mapa: com o NAE desligado (sem os rótulos dos trechos) alimentador.js mostra o rótulo
  // deles (window.__rotuloFixo), como o do trecho escolhido do jeito normal; com o NAE ligado nada muda
  const idxDe = new Map(T.map((t, i) => [t.nome, i]));
  window.__rotuloFixo = n => ativo && sel.has(idxDe.get(n));
  const rotulosSel = () => { if (mc.classList.contains('sem-nae') && window.__refazRotulos) window.__refazRotulos(); };
  // os vãos escolhidos: os dos trechos inteiros e, dos trechos em parte, os que têm algum pedaço dentro dela
  const temDentro = i => { for (let q = off[i]; q < off[i + 1]; q++) if (!excl[q]) return true; return false; };
  const refazSelV = () => { selV = []; [...sel].sort((a, b) => a - b).forEach(t => vaosDe[t].forEach(i => { if (!nEx[t] || temDentro(i)) selV.push(i); })); selP = null; };
  function muda() {
    refazSelV(); revSel++;
    G = null; arv = null; if (ini !== null && ferr !== 'parte' && !sel.has(V[ini.i][4])) ini = null;   // o início saiu da escolha (desfazer)
    if (pend && !sel.has(pend.t)) { pend = null; desenhaPend(); }
    if (!sel.size && !doAt && ferr !== 'parte') ferr = null; 
    window.dispatchEvent(new Event('faixa-sel'));                   // o botão "Croqui da faixa" do Downloads acompanha                          // com o "Do ativo" o Leve/Pesada escolhido fica (o trecho entra sozinho)
    aplicaFerr(); agenda(); rotulosSel();
  }

  // ---------- caminho entre dois postes, só pelos vãos escolhidos ----------
  const grafo = () => {
    if (G) return G;
    G = new Map(); const ad = (a, b, i) => { let l = G.get(a); if (!l) G.set(a, l = []); l.push([b, i]); };
    for (const i of selV) { ad(V[i][6], V[i][7], i); ad(V[i][7], V[i][6], i); }
    return G;
  };
  let GT = null;                                                  // a rede toda (a "Parte" escolhe em qualquer trecho)
  const grafoT = () => {
    if (GT) return GT;
    GT = new Map(); const ad = (a, b, i) => { let l = GT.get(a); if (!l) GT.set(a, l = []); l.push([b, i]); };
    V.forEach((v, i) => { ad(v[6], v[7], i); ad(v[7], v[6], i); });
    return GT;
  };
  // Dijkstra a partir de um ou mais postes com distância inicial (peso = metros do vão): distância e de onde veio (poste,
  // vão) cada poste alcançado. Um ponto no meio do vão sai pelas duas pontas do vão, cada uma com o pedaço até ela.
  // gg: outro grafo (o de um trecho só, na faixa a partir do ativo); sem ele, o dos trechos escolhidos
  function arvoreDe(fontes, o, gg) {
    const g = gg || grafo(), dist = new Map(), prev = new Map(), h = [];
    const pop = () => {
      const top = h[0], fim = h.pop();
      if (h.length) { h[0] = fim; for (let i = 0; ;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < h.length && h[l][0] < h[m][0]) m = l; if (r < h.length && h[r][0] < h[m][0]) m = r; if (m === i) break; [h[i], h[m]] = [h[m], h[i]]; i = m; } }
      return top;
    };
    const push = (d, p) => { h.push([d, p]); for (let i = h.length - 1; i;) { const j = (i - 1) >> 1; if (h[j][0] <= h[i][0]) break; [h[i], h[j]] = [h[j], h[i]]; i = j; } };
    for (const [p, d] of fontes) if (!(d >= dist.get(p))) { dist.set(p, d); push(d, p); }
    while (h.length) {
      const [d, u] = pop(); if (d > dist.get(u)) continue;
      for (const [w, i] of g.get(u) || []) { const nd = d + V[i][8]; if (!(nd >= dist.get(w))) { dist.set(w, nd); prev.set(w, [u, i]); push(nd, w); } }
    }
    return { o, dist, prev };
  }
  // pedaços do caminho mais curto de A até B (na ordem, de A para B) e o comprimento (m); null se não há caminho pelos
  // trechos escolhidos
  // todo: pela rede toda (a "Parte"); sem ele, só pelos escolhidos e só os pedaços dentro da escolha (fora da parte não)
  let arvTd = null;
  function entre(A, B, todo) {
    const k = entre0(A, B, todo);
    if (!k || todo || !k.qs.some(q => excl[q])) return k;
    const qs = k.qs.filter(q => !excl[q]); return { qs, m: metrosDe(qs) };
  }
  function entre0(A, B, todo) {
    if (A.i === B.i) return { qs: pedacos(A.i, A.q, B.q), m: Math.abs(B.q - A.q) * mpp(A.i) };   // no mesmo vão: direto
    const pa = posteDe(A), pb = posteDe(B), vA = V[A.i], vB = V[B.i];
    const saidas = pa !== null ? [[pa, 0, []]] : [[vA[6], A.q * mpp(A.i), pedacos(A.i, A.q, 0)], [vA[7], (np[A.i] - A.q) * mpp(A.i), pedacos(A.i, A.q, np[A.i])]];
    const chegadas = pb !== null ? [[pb, 0, []]] : [[vB[6], B.q * mpp(B.i), pedacos(B.i, 0, B.q)], [vB[7], (np[B.i] - B.q) * mpp(B.i), pedacos(B.i, np[B.i], B.q)]];
    const o = chavePt(A);
    let arv0 = todo ? arvTd : arv;
    if (!arv0 || arv0.o !== o) { arv0 = arvoreDe(saidas, o, todo ? grafoT() : null); if (todo) arvTd = arv0; else arv = arv0; }
    const arv1 = arv0; let melhor = null;
    for (const [p, d, qs] of chegadas) if (arv1.dist.has(p) && (!melhor || arv1.dist.get(p) + d < melhor.m)) melhor = { p, m: arv1.dist.get(p) + d, fim: qs };
    if (!melhor) return null;
    const vaos = []; let u = melhor.p;
    while (arv1.prev.has(u)) { const [w, i] = arv1.prev.get(u); vaos.push([i, w]); u = w; }   // o vão e o poste de onde veio
    const qs = [...((saidas.find(([p]) => p === u) || [0, 0, []])[2])];
    for (let k = vaos.length - 1; k >= 0; k--) { const [i, de] = vaos[k]; qs.push(...(V[i][6] === de ? pedacos(i, 0, np[i]) : pedacos(i, np[i], 0))); }
    qs.push(...melhor.fim);
    return { qs, m: melhor.m };
  }
  // marca os pedaços com a ferramenta (cobre a outra cor; so: só os que têm essa marca): uma alteração só para o desfazer
  function marcaPedacos(qs, alvo, so) {
    const rec = new Map();
    for (const q of qs) if (!excl[q] && marca[q] !== alvo && (so === undefined || marca[q] === so)) { rec.set(q, marca[q]); marca[q] = alvo; }
    if (rec.size) { guarda({ m: rec }); agenda(); }
    return rec.size;
  }
  // desfazer: cada alteração é um item — um caminho marcado ({m: pedaço → marca de antes}), um trecho escolhido/tirado ({t})
  // ou a faixa de um ativo com o trecho dela, que entrou na escolha junto ({m, t})
  const guarda = a => { undo.push(a); if (undo.length > 500) undo.shift(); redo.length = 0; };
  // parte do trecho: inc entra na escolha, exc sai; estreita: o trecho inteiro já escolhido em que a parte entra fica só
  // com ela. Trecho novo entra só com a parte; trecho que fica sem nada sai. Uma alteração só para o desfazer:
  // {x: pedaço → excl de antes, s: trechos que entraram ou saíram da escolha}. Devolve os metros que mudaram
  const trDe = q => V[vaoDe(q)][4];
  function mudaParte(inc, exc, estreita) {
    const x = new Map(), s = [], toc = new Set();
    const ex = (q, v) => { if (excl[q] !== v) { if (!x.has(q)) x.set(q, excl[q]); excl[q] = v; nEx[trDe(q)] += v ? 1 : -1; } };
    const tudoFora = t => { for (const i of vaosDe[t]) for (let q = off[i]; q < off[i + 1]; q++) ex(q, 1); };
    let mud = 0;
    for (const q of inc) if (!(sel.has(trDe(q)) && !excl[q])) mud += mpp(vaoDe(q));   // o que entra de novo
    for (const q of inc) {
      const t = trDe(q);
      if (!toc.has(t)) { toc.add(t); if (!sel.has(t)) { sel.add(t); s.push(t); tudoFora(t); } else if (estreita && !nEx[t]) tudoFora(t); }
    }
    for (const q of inc) ex(q, 0);
    for (const q of exc) { const t = trDe(q); if (sel.has(t) && !excl[q]) { ex(q, 1); mud += mpp(vaoDe(q)); toc.add(t); } }
    for (const t of toc) if (sel.has(t) && nEx[t] >= pedT[t]) { for (const i of vaosDe[t]) for (let q = off[i]; q < off[i + 1]; q++) ex(q, 0); sel.delete(t); s.push(t); }
    if (x.size || s.length) { guarda({ x, s }); muda(); }
    return { mud: x.size || s.length, m: mud };
  }
  // tira da escolha um trecho escolhido em parte (o clique sem ferramenta): ele todo, com a parte, numa alteração só
  function tiraParcial(t) {
    const x = new Map();
    for (const i of vaosDe[t]) for (let q = off[i]; q < off[i + 1]; q++) if (excl[q]) { x.set(q, 1); excl[q] = 0; }
    nEx[t] = 0; sel.delete(t); guarda({ x, s: [t] }); muda();
  }
  function troca(de, para) {
    const a = de.pop(); if (!a) return false;
    const b = {};
    if (a.m) { const volta = new Map(); a.m.forEach((antes, q) => { volta.set(q, marca[q]); marca[q] = antes; }); b.m = volta; }
    if (a.t !== undefined) { sel.has(a.t) ? sel.delete(a.t) : sel.add(a.t); b.t = a.t; }   // escolher/tirar desfaz a si mesmo
    if (a.x) { const volta = new Map(); a.x.forEach((antes, q) => { volta.set(q, excl[q]); if (excl[q] !== antes) { nEx[trDe(q)] += antes ? 1 : -1; excl[q] = antes; } }); b.x = volta; }
    if (a.s) { a.s.forEach(t => sel.has(t) ? sel.delete(t) : sel.add(t)); b.s = a.s.slice().reverse(); }
    para.push(b);
    if (b.t !== undefined || b.x || b.s) muda(); else agenda();
    return true;
  }
  // faixa pendente ou poste inicial à espera: desfazer tira só ele
  const desfaz = () => pend ? (tiraPend(), true) : ini !== null ? (tiraIni(), true) : troca(undo, redo), refaz = () => { tiraPend(); return troca(redo, undo); };
  function totais() {
    let le = 0, pe = 0, s = 0;
    for (const i of selV) {
      const n = np[i], o = off[i], ml = V[i][8] / n;
      for (let j = 0; j < n; j++) { if (excl[o + j]) continue; const m = marca[o + j]; if (m === 1) le += ml; else if (m === 2) pe += ml; else s += ml; }
    }
    return { leve: le, pesada: pe, falta: s };
  }

  // ---------- faixa a partir do ativo (ferramenta "Do ativo", A) ----------
  // Do ativo até o fim do trecho dele: os vãos a jusante (longe do início do trecho, inicio_poste) dentro do mesmo trecho,
  // pela árvore do trecho; os trechos filhos (que começam nos religadores e fusíveis do caminho) não entram. Ativo que abre
  // um trecho (DJ, religador, fusível, chave 02, trip saver) vale o trecho que começa nele (o trecho todo); chave,
  // transformador ou poste no meio: do poste dele para jusante; um ponto no meio do vão: dele, com o resto do vão.
  // doAt: a ferramenta ligada (Leve, Pesada ou nenhum escolhido); pend: a faixa à espera de Leve ou Pesada; sobA: o ativo
  // (ou ponto) sob o mouse. Um ativo achado é {P: ponto da linha onde a faixa começa, t: trecho, cod, nome}
  let doAt = false, pend = null, sobA = null;
  const norm = s => String(s ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '');
  const TIPO = { DJ: 'Disjuntor', '79': 'Religador', '03': 'Fusível', '33': 'Fusível', SEC: 'Fusível', FTR: 'Fusível', '02': 'Chave',
    '40': 'Trip saver', '41': 'Trip saver', '88': 'Chave', '80': 'Chave faca', Capacitor: 'Banco de capacitor', Regulador: 'Regulador' };
  const nomeDe = (tipo, cod) => /^DJ\b/.test(cod) ? cod : `${tipo} ${cod}`;
  // árvore de cada trecho a partir do início dele (montada na 1ª vez que se pede): distância (m) e vão de chegada de cada
  // poste, filhos de cada poste e os vãos fora da árvore (laço; não acontece nos dados de hoje)
  const arvT = new Map();
  function arvTrecho(t) {
    let a = arvT.get(t); if (a) return a;
    const g = new Map(), ad = (x, y, i) => { let l = g.get(x); if (!l) g.set(x, l = []); l.push([y, i]); };
    for (const i of vaosDe[t]) { ad(V[i][6], V[i][7], i); ad(V[i][7], V[i][6], i); }
    a = { dist: new Map(), prev: new Map(), filhos: new Map(), raiz: null, fora: [] };
    // a raiz é o poste do início; sem ele nos vãos (ou num pedaço solto do trecho), a ponta mais perto do ponto de início
    const longe = p => { const ll = pos().get(p); return (ll[0] - T[t].inicio_lat) ** 2 + (ll[1] - T[t].inicio_lon) ** 2; };
    let r = g.has(T[t].inicio_poste) ? T[t].inicio_poste : null;
    while (a.dist.size < g.size) {
      if (r === null) { let m = Infinity; for (const p of g.keys()) if (!a.dist.has(p)) { const d = longe(p); if (r === null || d < m) { m = d; r = p; } } }
      const b = arvoreDe([[r, 0]], null, g);
      b.dist.forEach((d, p) => a.dist.set(p, d)); b.prev.forEach((x, p) => a.prev.set(p, x));
      if (a.raiz === null) a.raiz = r;
      r = null;
    }
    a.prev.forEach(([u, i], w) => { let l = a.filhos.get(u); if (!l) a.filhos.set(u, l = []); l.push([w, i]); });
    const naArv = i => (a.prev.get(V[i][6]) || [])[1] === i || (a.prev.get(V[i][7]) || [])[1] === i;
    a.fora = vaosDe[t].filter(i => !naArv(i));
    arvT.set(t, a); return a;
  }
  // a faixa de P ({i, q}) até o fim do trecho do vão i: pedaços (de P para longe), metros e segmentos para desenhar
  function jusante(P) {
    const t = V[P.i][4], a = arvTrecho(t), qs = [], segs = [];
    let m = 0, raiz = posteDe(P);
    const vao = (i, q0, q1) => {                                   // os pedaços do vão i de q0 a q1
      if (q0 === q1) return;
      qs.push(...pedacos(i, q0, q1));
      m += Math.abs(q1 - q0) === np[i] ? V[i][8] : Math.abs(q1 - q0) * mpp(i);
      segs.push([llPt({ i, q: q0 }), llPt({ i, q: q1 })]);
    };
    if (raiz === null) {                                            // no meio do vão: o resto dele, até a ponta de baixo
      const v = V[P.i], p7 = a.prev.get(v[7]), p6 = a.prev.get(v[6]);
      const desce7 = p7 && p7[1] === P.i ? true : p6 && p6[1] === P.i ? false : !(a.dist.get(v[7]) < a.dist.get(v[6]));
      vao(P.i, P.q, desce7 ? np[P.i] : 0); raiz = desce7 ? v[7] : v[6];
    }
    const dentro = new Set([raiz]), pilha = [raiz];               // a árvore do trecho abaixo da raiz
    while (pilha.length) {
      const u = pilha.pop();
      for (const [w, i] of a.filhos.get(u) || []) { const ida = V[i][6] === u; vao(i, ida ? 0 : np[i], ida ? np[i] : 0); dentro.add(w); pilha.push(w); }
    }
    for (const i of a.fora) if (i !== P.i && dentro.has(V[i][6]) && dentro.has(V[i][7])) vao(i, 0, np[i]);
    return { qs, m, segs };
  }
  let cacheF = null;                                              // a última faixa calculada (o mouse parado no mesmo ponto)
  const faixaDe = A => { const k = chavePt(A.P); if (!cacheF || cacheF.k !== k) cacheF = { k, f: jusante(A.P) }; return cacheF.f; };
  // pontos da linha: o poste p num vão (do trecho t, se dado); o início do trecho t (o trecho todo)
  let vaoDoPoste = null;
  function ptDoPoste(p, t) {
    if (!vaoDoPoste) { vaoDoPoste = new Map(); V.forEach((v, i) => [v[6], v[7]].forEach(s => { const k = String(s); let l = vaoDoPoste.get(k); if (!l) vaoDoPoste.set(k, l = []); l.push(i); })); }
    const l = vaoDoPoste.get(String(p)); if (!l) return null;
    const i = t === undefined ? l[0] : l.find(j => V[j][4] === t);
    return i === undefined ? null : { i, q: String(V[i][6]) === String(p) ? 0 : np[i] };
  }
  const inicioDe = t => vaosDe[t].length ? ptDoPoste(arvTrecho(t).raiz, t) : null;
  const iniPoste = new Map(); T.forEach((t, i) => { const k = String(t.inicio_poste); if (vaosDe[i].length && !iniPoste.has(k)) iniPoste.set(k, i); });
  // num poste onde começa um trecho (a fronteira: o religador ou fusível que fica nele), vale o trecho que começa ali
  const noPoste = P => { const p = posteDe(P), t = p === null ? undefined : iniPoste.get(String(p)); return t !== undefined && t !== V[P.i][4] ? inicioDe(t) || P : P; };
  const poste = P => { const p = posteDe(P); return { P, t: V[P.i][4], cod: p === null ? '' : String(p), nome: p === null ? 'Ponto da linha' : 'Poste ' + p }; };
  // o poste mais perto de ll (o ativo fica num poste): a ponta mais perto do vão mais perto, nos vãos do trecho t (ou em
  // todos); d: distância até a linha (m)
  function perto(ll, t) {
    const k = Math.cos(ll[0] * Math.PI / 180), x = ll[1] * k, y = ll[0];
    let b = -1, m = Infinity;
    const testa = i => {
      const v = V[i], ax = v[1] * k, ay = v[0], dx = v[3] * k - ax, dy = v[2] - ay, l = dx * dx + dy * dy;
      let s = l ? ((x - ax) * dx + (y - ay) * dy) / l : 0; s = s < 0 ? 0 : s > 1 ? 1 : s;
      const d = (ax + s * dx - x) ** 2 + (ay + s * dy - y) ** 2; if (d < m) { m = d; b = i; }
    };
    if (t >= 0) vaosDe[t].forEach(testa); else for (let i = 0; i < V.length; i++) testa(i);
    if (b < 0) return null;
    const v = V[b], d0 = (v[0] - y) ** 2 + ((v[1] - ll[1]) * k) ** 2, d1 = (v[2] - y) ** 2 + ((v[3] - ll[1]) * k) ** 2;
    return { P: { i: b, q: d0 <= d1 ? 0 : np[b] }, d: Math.sqrt(m) * 111320 };
  }
  // ativos que o clique e o campo acham: DJ e religadores, fusíveis, chaves (chaves.js) e, com o ativos.js, transformadores
  // e equipamentos. z: zoom em que o mapa mostra o ativo (o clique só pega os que estão à vista); t: trecho dele (-1: o do
  // vão mais perto)
  let ATV = null, atvComA = false, ATVz = null;
  function ativosLista() {
    if (ATV && (atvComA || !window.ATIVOS)) return ATV;
    const tDe = n => n != null && idxDe.has(n) ? idxDe.get(n) : -1, A = window.ATIVOS, l = [];
    // (04/12) com os trechos novos (D.unificado) o trecho do ativos.js é o do ARGOS 1.0 (outro nome, outro pedaço): o
    // transformador vale o vão mais perto dele (-1), não o trecho antigo de mesmo nome
    const tA = n => D.unificado ? -1 : tDe(n);
    const poe = (cod, tipo, lat, lon, t, z, p) => { if (cod != null && isFinite(lat) && isFinite(lon)) l.push({ cod: String(cod), k: norm(cod), tipo, ll: [+lat, +lon], t, z, p }); };
    (D.principais || []).forEach(a => poe(a.nome, TIPO[a.t] || 'Religador', a.lat, a.lon, -1, 0, a.poste));
    (D.fusiveis || []).forEach(a => poe(a.nome, TIPO[a.t] || 'Fusível', a.lat, a.lon, tDe(a.trecho), 0));
    (window.CHAVES || []).forEach(c => poe(c[0], TIPO[c[1]] || 'Chave', c[2], c[3], -1, 15.5));
    if (A) {
      (A.tr || []).forEach(a => poe(a[0], 'Transformador', a[1], a[2], tA(a[3]), 16));
      (A.eq || []).forEach(a => poe(a[0], TIPO[a[1]] || 'Equipamento', a[2], a[3], tA(a[4]), 16));
    }
    ATV = l; atvComA = !!A; ATVz = null;
    return ATV;
  }
  // o ativos.js do alimentador (transformadores): o mesmo pedido da busca e do ativos-zoom.js (window.__ativosCarga)
  const cargaAtivos = () => window.ATIVOS ? Promise.resolve(window.ATIVOS) : (window.__ativosCarga || (window.__ativosCarga = new Promise(res => {
    const s = document.createElement('script');
    s.src = ((ENV && ENV.pasta) || '') + 'ativos.js';
    s.onload = () => res(window.ATIVOS || { tr: [], eq: [] });
    s.onerror = () => res({ tr: [], eq: [] });
    document.head.append(s);
  })));
  const doInicio = (t, cod, nome) => { const P = inicioDe(t); return P && { P, t, cod, nome }; };
  function alvoDe(x) {                                           // ativo da lista → ponto da linha, uma vez só
    if (x.A !== undefined) return x.A;
    const ti = iniDe().get(x.k);
    let P = null;
    if (ti !== undefined && T[ti].inicio !== undefined && norm(T[ti].inicio) === x.k) P = inicioDe(ti);   // abre um trecho
    else if (x.p != null) P = ptDoPoste(x.p) && noPoste(ptDoPoste(x.p));
    else {
      const r = perto(x.ll, x.t);
      if (r && (x.t >= 0 || r.d <= 150)) {
        P = r.P;
        // chave sem trecho no poste onde começa outro trecho (a chave é da linha de cima): o vão do trecho pai, se houver
        const p = posteDe(P), t = V[P.i][4], pai = T[t].pai != null ? idxDe.get(T[t].pai) : undefined;
        if (x.t < 0 && p !== null && iniPoste.get(String(p)) === t && pai !== undefined) P = ptDoPoste(p, pai) || P;
      }
    }
    return (x.A = P ? { P, t: V[P.i][4], cod: x.cod, nome: nomeDe(x.tipo, x.cod) } : null);
  }
  // código (ou nome) do início de cada trecho e nome do trecho → trecho
  let iniDeT = null;
  const iniDe = () => {
    if (!iniDeT) { iniDeT = new Map(); T.forEach((t, i) => { if (vaosDe[i].length) [t.inicio, t.nome].forEach(c => { const k = norm(c); if (k && !iniDeT.has(k)) iniDeT.set(k, i); }); }); }
    return iniDeT;
  };
  let postesN = null;
  // código digitado, da busca ou do link (x: código ou {cod, ll, tr}) → ativo achado na rede, ou null
  function acha(x) {
    if (x == null) return null;
    if (typeof x !== 'object') x = { cod: x };
    const c = norm(x.cod);
    if (c) {
      for (const a of ativosLista()) if (a.k === c) { const A = alvoDe(a); if (A) return A; }
      const ti = iniDe().get(c);
      if (ti !== undefined) return norm(T[ti].nome) === c ? doInicio(ti, T[ti].nome, 'Início do ' + T[ti].nome) : doInicio(ti, String(T[ti].inicio), nomeDe(TIPO[T[ti].inicio_tipo] || 'Ativo', String(T[ti].inicio)));
      if (!postesN) { postesN = new Map(); for (const p of pos().keys()) { const k = norm(p); if (k && !postesN.has(k)) postesN.set(k, p); } }
      const p = postesN.get(c), P = p !== undefined && ptDoPoste(p);
      if (P) return poste(noPoste(P));
    }
    const ll = Array.isArray(x.ll) ? x.ll.map(Number) : null;
    if (ll && isFinite(ll[0]) && isFinite(ll[1])) {               // código desconhecido: o ponto dele (da busca), no trecho dado
      const t = x.tr != null && idxDe.has(x.tr) ? idxDe.get(x.tr) : -1, r = perto(ll, t);
      if (r && (t >= 0 || r.d <= 150)) return { P: r.P, t: V[r.P.i][4], cod: x.cod ? String(x.cod) : '', nome: x.cod ? 'Ativo ' + x.cod : 'Ponto da linha' };
    }
    return null;
  }
  // o ativo (ou ponto da linha) sob o ponteiro: o ícone do DJ/religador ou da chave; senão o ativo à vista mais perto (até
  // R px); senão o ponto da linha (poste ou pontinho), em qualquer trecho
  function alvoEm(e) {
    const el = e.target && e.target.closest ? e.target.closest('.at, .ch-m') : null;
    if (el) { const s = el.querySelector(el.classList.contains('at') ? 'span' : 'b'), A = s && acha(s.textContent); if (A) return A; }
    const [x, y] = abs(e), R = toque(e) ? 18 : 10, z = map.getZoom(), lst = ativosLista();
    if (!ATVz || ATVz.z !== z) {
      const s = 256 * Math.pow(2, z), a = new Float64Array(lst.length * 2);
      lst.forEach((o, k) => { a[2 * k] = mx(o.ll[1], s); a[2 * k + 1] = my(o.ll[0], s); });
      ATVz = { z, a };
    }
    let b = null, m = R * R;
    for (let k = 0; k < lst.length; k++) {
      if (lst[k].z > z) continue;
      const dx = ATVz.a[2 * k] - x, dy = ATVz.a[2 * k + 1] - y, d = dx * dx + dy * dy;
      if (d <= m) { const A = alvoDe(lst[k]); if (A) { m = d; b = A; } }
    }
    if (b) return b;
    const P = pontoEm(x, y, TOL(e), IMA(e), true);
    return P && poste(noPoste(P));
  }
  // marca a faixa com alvo (1 leve, 2 pesada); novo: o trecho entra na escolha junto (uma alteração só para o desfazer)
  function marcaFaixa(A, F, alvo, novo) {
    const rec = new Map();
    for (const q of F.qs) if (!excl[q] && marca[q] !== alvo) { rec.set(q, marca[q]); marca[q] = alvo; }
    if (novo) sel.add(A.t);
    if (rec.size || novo) guarda(novo ? { m: rec, t: A.t } : { m: rec });
    if (novo) muda(); else agenda();
    aviso(rec.size ? `${alvo === 1 ? 'Leve' : 'Pesada'}: ${metros(F.m)}, de ${A.nome} até o fim do ${T[A.t].nome}.` : 'Essa faixa já estava assim.', 'var(--fg)');
  }
  // faixa pendente: o trecho dela entra na escolha (contorno branco) enquanto espera; cancelada, ele sai de novo
  function poePend(A, F) {
    const novo = pend && pend.t === A.t ? pend.novo : !sel.has(A.t);
    if (pend && pend.t !== A.t) tiraPend();
    pend = Object.assign({}, A, F, { novo });
    if (novo && !sel.has(A.t)) { sel.add(A.t); muda(); }
    desenhaPend(); calaAviso(); ui();
  }
  function tiraPend() {
    if (!pend) return;
    const p = pend; pend = null;
    if (p.novo && sel.has(p.t)) { sel.delete(p.t); muda(); }
    desenhaPend(); ui();
  }
  // usa o ativo: com Leve ou Pesada escolhido (e sem pendente: pede), marca; senão a faixa fica pendente
  function usaAtivo(A, pendente) {
    const F = faixaDe(A), alvo = pendente ? 0 : ALVO[ferr] || 0;
    if (!F.qs.length) { aviso(`Nada a jusante: ${A.nome} fica no fim do ${T[A.t].nome}.`); return false; }
    if (manut) {                                                  // modo manutenção: a faixa do ativo vira a escolha (uma parte do trecho)
      tiraPend();
      const r = mudaParte(F.qs, [], true);
      aviso(r.mud ? `Escolhido: ${A.nome} até o fim do ${T[A.t].nome} (${metros(F.m)}).` : 'Esse pedaço já estava escolhido.', 'var(--fg)');
      return true;
    }
    if (alvo) {
      const mesmo = pend && pend.t === A.t, novo = mesmo ? pend.novo : !sel.has(A.t);
      if (mesmo) pend.novo = false;                               // o trecho fica: entra na alteração da marca
      tiraPend(); marcaFaixa(A, F, alvo, novo);
    }
    else poePend(A, F);
    return true;
  }
  function setAt(on) {
    if (on === doAt) return;
    doAt = on;
    // desligado sem trecho escolhido, o Leve/Pesada também sai (a regra do muda): senão o clique não escolhe trecho nenhum
    if (on) { ini = null; if (ferr === 'apagar' || ferr === 'parte') ferr = null; cargaAtivos(); } else { tiraPend(); if (!sel.size) ferr = null; }
    aplicaFerr();
  }

  // ---------- interface: aviso no alto (escolher trechos) e o painel mínimo (depois de escolher) ----------
  const css = document.createElement('style');
  css.textContent = `
.fx-pill{position:absolute;top:12px;left:50%;transform:translateX(-50%);z-index:1002;display:none;align-items:center;gap:10px;max-width:calc(100% - 110px);padding:6px 6px 6px 14px;border-radius:999px;background:var(--paper);color:var(--fg);border:1px solid var(--line);box-shadow:var(--sh2);font:600 13px var(--f-body);white-space:nowrap}
.fx-pill span{overflow:hidden;text-overflow:ellipsis}
.fx-pill [hidden]{display:none!important}
.fx-pill button,.fx-dash button{font:inherit;color:inherit;cursor:pointer}
.fx-pill .fx-pat{flex:none;display:flex;align-items:center;gap:5px;min-height:32px;padding:0 10px;border:1.5px solid var(--line);border-radius:999px;background:none;font-weight:700}
.fx-pat:hover{background:var(--hover)}.fx-pat:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.fx-pat svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
.fx-pat small{font:600 11px var(--f-mono);color:var(--muted)}
@media (pointer:coarse){.fx-pill .fx-pat{min-height:36px}}
@media (max-width:700px){.fx-pill{left:68px;right:12px;transform:none;max-width:none}.fx-pill>span{flex:1;white-space:normal;line-height:1.25}}
@media (max-width:480px){.fx-pill{flex-wrap:wrap;row-gap:6px;border-radius:18px;padding:6px 6px 6px 12px}.fx-pill>span{flex:1 1 100%}.fx-pill .fx-x{margin-left:auto}}
.fx-modo:not(.fx-tem) .fx-pill{display:flex}
.fx-ajuda{position:absolute;top:62px;left:50%;transform:translateX(-50%);z-index:1002;width:min(380px,calc(100% - 32px));padding:10px 14px 10px;border-radius:14px;background:var(--paper);color:var(--fg);border:1px solid var(--line);box-shadow:var(--sh2);font:500 13px/1.45 var(--f-body)}
.fx-ajuda b{font-weight:700}.fx-ajuda ol{margin:4px 0 8px;padding-left:18px}.fx-ajuda li{margin:2px 0}.fx-ajuda kbd{font:700 11px var(--f-mono);padding:1px 5px;border:1px solid var(--line);border-radius:4px}
.fx-ajuda .fx-aj-b{display:flex;gap:8px;justify-content:flex-end}.fx-ajuda button{font:inherit;font-weight:700;cursor:pointer;min-height:30px;padding:0 12px;border-radius:999px;border:1.5px solid var(--line);background:none;color:inherit}.fx-ajuda .fx-aj-ok{background:var(--accent);border-color:var(--accent);color:#fff}
.fx-ajuda[hidden],.fx-modo.fx-tem .fx-ajuda,.fx-manut .fx-ajuda{display:none!important}
.fx-modo:has(>.barra-busca:not(.lp-fechada)) .fx-pill{display:none}
.fx-dash{position:absolute;left:12px;bottom:28px;z-index:1002;width:min(344px,calc(100% - 24px));max-height:calc(100% - 190px);overflow-y:auto;overscroll-behavior:contain;display:none;gap:8px;padding:8px 10px 10px;border-radius:16px;background:var(--paper);color:var(--fg);border:1px solid var(--line);box-shadow:var(--sh2);font:500 13px/1.3 var(--f-body)}
.fx-modo.fx-tem .fx-dash{display:grid}
.fx-modo .ctl-lgs,.fx-modo .tc-canto,.fx-modo .limp-chip{display:none!important}
.fx-cab{display:flex;align-items:center;gap:2px;min-width:0}
.fx-cab .fx-info{flex:1 1 auto;min-width:0;padding-left:2px;font-size:12px;line-height:1.35;color:var(--muted)}.fx-cab .fx-info b{color:var(--fg);font-weight:700}
.fx-rec svg{transition:transform .15s}.fx-dash.fx-recol .fx-rec svg{transform:rotate(180deg)}
.fx-dash.fx-recol .fx-sec{display:none!important}
.fx-sec[hidden]{display:none!important}
.fx-fe{display:flex;flex-wrap:wrap;gap:6px}.fx-dash .fx-fe .fx-atb,.fx-dash .fx-mb .fx-atb{min-height:34px;padding:0 10px;font-size:12.5px}
.fx-at[hidden]{display:none}
.fx-dash .fx-atb.fx-atb-i{padding:0;width:38px;justify-content:center}
.fx-tot{display:grid;gap:3px;font-size:12px}
.fx-tr{display:grid;grid-template-columns:40px 1fr;align-items:baseline;gap:6px}
.fx-tr>small{font:600 10px var(--f-mono);letter-spacing:.05em;text-transform:uppercase;color:var(--muted)}
.fx-chs{display:flex;flex-wrap:wrap;gap:2px 10px}
.fx-ch{display:inline-flex;align-items:center;gap:4px;white-space:nowrap;font-variant-numeric:tabular-nums}.fx-ch i{flex:none;width:8px;height:8px;border-radius:50%;background:var(--c)}.fx-ch b{font:700 12px var(--f-mono)}
.fx-lh{display:flex;justify-content:space-between;align-items:baseline;margin:0 0 3px;font:600 10px var(--f-mono);letter-spacing:.05em;text-transform:uppercase;color:var(--muted)}
.fx-ul{margin:0;padding:0;list-style:none;max-height:176px;overflow:auto;overscroll-behavior:contain;border:1px solid var(--line);border-radius:10px}
.fx-li{display:grid;grid-template-columns:auto minmax(0,1fr) auto auto;align-items:center;column-gap:7px;padding:5px 3px 5px 8px;border-bottom:1px solid var(--line);cursor:pointer}
.fx-li:last-child{border-bottom:0}.fx-li:hover,.fx-li:focus-visible{background:var(--hover);outline:0}
.fx-li .fx-cl{font:700 10px var(--f-mono);padding:1px 5px;border-radius:5px;background:var(--c);color:#0b1220}
.fx-li .fx-ln{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700;font-size:12.5px}
.fx-li .fx-lk{font:600 12px var(--f-mono);font-variant-numeric:tabular-nums}
.fx-li .fx-lx{width:28px;height:28px;padding:0;border:0;border-radius:8px;background:none;font-size:16px;line-height:1;color:var(--muted)}.fx-li .fx-lx:hover{background:var(--hover);color:var(--fg)}
.fx-li .fx-ls{grid-column:2/-1;margin-top:-1px;font-size:11px;line-height:1.35;color:var(--muted)}.fx-ls i{display:inline-block;width:7px;height:7px;margin-right:3px;border-radius:50%;background:var(--c)}.fx-ls em{font-style:normal;color:var(--fg)}
.fx-mais>summary{cursor:pointer;min-height:30px;display:flex;align-items:center;font-weight:700;font-size:12.5px;list-style:none}.fx-mais>summary::-webkit-details-marker{display:none}
.fx-mais>summary::after{content:'▾';margin-left:6px;color:var(--muted);transition:transform .15s}.fx-mais[open]>summary::after{transform:rotate(180deg)}
.fx-mais[open]{display:grid;gap:8px}
.fx-mb{display:flex;flex-wrap:wrap;gap:6px}
@media (max-width:700px){.fx-dash{left:12px;right:12px;width:auto;max-height:52%}.fx-ul{max-height:128px}}
@media (pointer:coarse){.fx-li .fx-lx{width:36px;height:36px}.fx-dash .fx-fe .fx-atb,.fx-dash .fx-mb .fx-atb{min-height:38px}}
.fx-ic{flex:none;display:grid;place-items:center;width:32px;height:32px;padding:0;border:0;border-radius:8px;background:none}
.fx-ic:hover{background:var(--hover)}.fx-ic:disabled{opacity:.35;cursor:default}.fx-ic[aria-pressed=true]{background:var(--hover);color:var(--accent);box-shadow:inset 0 0 0 1.5px var(--accent)}
.fx-ic svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.fx-x{font-size:17px}
.fx-tools{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.fx-t{display:grid;grid-template-columns:auto 1fr;align-items:center;column-gap:8px;padding:9px 10px;border:1.5px solid var(--line);border-radius:12px;background:none;text-align:left}
.fx-t:hover{background:var(--hover)}
.fx-t i{grid-row:1/3;width:14px;height:14px;border-radius:50%;background:var(--c)}
.fx-t span{font-weight:700;font-size:13px}.fx-t b{font:700 16px var(--f-mono);font-variant-numeric:tabular-nums}.fx-t b small{font:500 11px var(--f-body);color:var(--muted)}
.fx-t[aria-pressed=true]{border-color:var(--c);background:color-mix(in srgb,var(--c) 14%,transparent)}
.fx-barra{display:flex;height:6px;border-radius:3px;overflow:hidden;background:var(--hover)}.fx-barra span{display:block;height:100%}
.fx-dica-p{margin:0;font-size:11.5px;color:var(--muted);min-height:1.3em}
.fx-rc{display:grid;gap:6px;padding:8px 10px;border:1.5px solid var(--line);border-radius:12px}
.fx-rc[hidden]{display:none}
.fx-rc-h{display:flex;justify-content:space-between;align-items:baseline;gap:8px}.fx-rc-h b{font-size:13px}.fx-rc-h small{color:var(--muted);font-size:11px;text-align:right}
.fx-rc-b{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.fx-rc-b button{min-height:36px;border:1.5px solid var(--c);border-radius:10px;background:color-mix(in srgb,var(--c) 12%,transparent);font:700 13px var(--f-mono)}
.fx-rc-b button:hover:not(:disabled){background:color-mix(in srgb,var(--c) 28%,transparent)}.fx-rc-b button:disabled{opacity:.45;cursor:default}
.fx-rc-msg{margin:0;font-size:11.5px;color:var(--muted)}
.fx-rc-loc{margin:0;font-size:11.5px;line-height:1.5}.fx-rc-loc[hidden]{display:none}
.fx-rc-loc button{border:0;background:none;padding:0;color:var(--accent);text-decoration:underline;font-weight:700;cursor:pointer}
.fx-manut .fx-rc{display:none!important}
.fx-croqui{display:flex;align-items:center;justify-content:center;gap:8px;min-height:42px;border:0;border-radius:12px;background:var(--accent);color:var(--on-accent)!important;font-weight:700!important}
.fx-croqui:disabled{opacity:.6;cursor:default}
.fx-croqui svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
.fx-at{display:flex;gap:8px;min-width:0}
.fx-dash .fx-atb{flex:none;display:flex;align-items:center;gap:6px;min-height:38px;padding:0 12px;border:1.5px solid var(--line);border-radius:12px;background:none;font-weight:700}
.fx-atb:hover{background:var(--hover)}.fx-atb[aria-pressed=true]{border-color:var(--accent);color:var(--accent);background:color-mix(in srgb,var(--accent) 12%,transparent)}
.fx-atb svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
.fx-at input{flex:1;min-width:0;min-height:38px;box-sizing:border-box;padding:0 10px;border:1.5px solid var(--line);border-radius:12px;background:none;color:var(--fg);font:500 13px var(--f-mono)}
.fx-at input::placeholder{color:var(--muted);font-family:var(--f-body)}.fx-at input:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
@media (pointer:coarse){.fx-at input{font-size:16px}}
.fx-tools.fx-pede .fx-t{border-color:var(--c)}
@media (prefers-reduced-motion:no-preference){.fx-tools.fx-pede .fx-t{animation:fx-pede 1.4s ease-in-out infinite}}
@keyframes fx-pede{50%{box-shadow:0 0 0 3px color-mix(in srgb,var(--c) 40%,transparent)}}
.fx-ferr .leaflet-tooltip:not(.fx-ini-tt){display:none!important}
.fx-ferr .leaflet-interactive{cursor:inherit!important}
.leaflet-tooltip.fx-ini-tt{padding:1px 7px;border:0;border-radius:6px;background:var(--c,#fff);color:#0b1220;font:700 11px var(--f-body);box-shadow:0 1px 4px #0009}
.leaflet-tooltip.fx-ini-tt:before{border-top-color:var(--c,#fff)}
.fx-dica{position:absolute;z-index:1001;pointer-events:none;display:none;padding:4px 8px;border-radius:6px;background:#000d;color:#fff;font:600 12px var(--f-body);white-space:nowrap}
.fx-entrada{position:absolute;top:118px;left:12px;z-index:900;display:none;place-items:center;width:48px;height:44px;border:1px solid var(--vidro-borda);border-radius:999px;background:var(--vidro);color:var(--vidro-fg);box-shadow:var(--sh-vidro)}
.fx-entrada svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
@media (pointer:coarse){.fx-entrada{display:grid}}.fx-modo .fx-entrada{display:none!important}
.fx-rel{display:flex;align-items:center;justify-content:center;gap:8px;min-height:40px;border:1.5px solid var(--line);border-radius:12px;background:none;font-weight:700!important}
.fx-rel:hover{background:var(--hover)}.fx-rel:disabled{opacity:.6;cursor:progress}
.fx-rel svg{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.fx-salvas{position:absolute;top:64px;right:12px;z-index:1003;width:min(340px,calc(100% - 24px));max-height:calc(100% - 140px);display:none;flex-direction:column;border-radius:16px;background:var(--paper);color:var(--fg);border:1px solid var(--line);box-shadow:var(--sh2);font:500 13px/1.35 var(--f-body)}
.fx-salvas.aberta{display:flex}
.fx-salvas header{display:flex;align-items:center;gap:6px;padding:10px 6px 8px 14px;border-bottom:1px solid var(--line)}
.fx-salvas header h3{flex:1;margin:0;font:700 14px/1.2 var(--f-body)}
.fx-salvas .fs-op{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;padding:8px 14px;border-bottom:1px solid var(--line);font-size:12px;color:var(--muted)}
.fx-salvas .fs-op label{display:flex;align-items:center;gap:6px;cursor:pointer;min-height:32px}
.fx-salvas .fs-lista{overflow:auto;padding:4px 8px 8px}
.fx-salvas h4{margin:10px 6px 4px;font:600 11px/1 var(--f-mono);letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
.fx-salvas .fs-it{display:grid;gap:3px;padding:8px;border-radius:10px}
.fx-salvas .fs-it:hover{background:var(--hover)}.fx-salvas .fs-it.atual{box-shadow:inset 0 0 0 1.5px var(--accent)}
.fx-salvas .fs-it b{font-weight:700}.fx-salvas .fs-it small{color:var(--muted);font-size:11.5px}
.fx-salvas .fs-km{display:flex;gap:10px;font:600 12px var(--f-mono)}.fx-salvas .fs-km i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:4px;background:var(--c)}
.fx-salvas .fs-ac{display:flex;gap:6px;margin-top:2px}
.fx-salvas button,.fx-nome button{font:600 12.5px var(--f-body);min-height:32px;padding:0 10px;border:1.5px solid var(--line);border-radius:9px;background:none;color:var(--fg);cursor:pointer}
.fx-salvas button:hover,.fx-nome button:hover{background:var(--hover)}.fx-salvas button.perigo{color:#ef4444}.fx-salvas button.confirma{background:#ef4444;border-color:#ef4444;color:#fff}
.fx-salvas .fs-pe{display:flex;gap:6px;padding:8px 14px 10px;border-top:1px solid var(--line)}
.fx-salvas .fs-vazio{padding:14px 6px;color:var(--muted)}
@media (pointer:coarse){.fx-salvas button{min-height:40px}}
@media (max-width:700px){.fx-salvas{top:auto;bottom:12px;left:12px;right:12px;width:auto;max-height:55%}}
.fx-modo:not(.fx-tem) .fx-pill [data-n]::after{content:attr(data-n);margin-left:2px;font:700 11px var(--f-mono);color:var(--accent)}
dialog.fx-nome{border:1px solid var(--line);border-radius:14px;padding:18px;width:min(420px,calc(100vw - 24px));background:var(--paper);color:var(--fg);box-shadow:var(--sh2)}
dialog.fx-nome::backdrop{background:rgb(10 14 17 / .5)}
.fx-nome form{display:grid;gap:12px}.fx-nome h3{margin:0;font:700 16px var(--f-body)}.fx-nome p{margin:0;font-size:12.5px;color:var(--muted)}
.fx-nome input{font:15px var(--f-body);color:var(--fg);background:var(--paper);border:1px solid var(--line);border-radius:10px;padding:0 12px;min-height:42px}
.fx-nome .ac{display:flex;justify-content:flex-end;gap:8px}.fx-nome button[value=ok]{background:var(--accent);border-color:var(--accent);color:var(--on-accent)}
.fx-outro{position:absolute;z-index:1004;display:none;max-width:260px;padding:10px;border-radius:12px;background:var(--paper);color:var(--fg);border:1px solid var(--line);box-shadow:var(--sh2);font:500 12.5px/1.35 var(--f-body)}
.fx-outro b{display:block;font-size:14px}.fx-outro small{display:block;color:var(--muted);margin:2px 0 8px}
.fx-outro button{font:700 13px var(--f-body);min-height:38px;padding:0 12px;border:0;border-radius:10px;background:var(--accent);color:var(--on-accent);cursor:pointer}
.leaflet-tooltip.fs-rot{padding:1px 6px;border:0;border-radius:6px;background:rgba(11,18,32,.82);color:#fff;font:600 11px var(--f-body);box-shadow:none}
.leaflet-tooltip.fs-rot:before{display:none}
.fx-mn{display:none}.fx-manut .fx-mn{display:grid}
.fx-manut .fx-mais,.fx-manut .fx-tools,.fx-manut #fx-apagar,.fx-manut #fx-salva,.fx-manut #fx-lista,.fx-manut .fx-barra,.fx-manut #fx-croqui,.fx-manut #fx-rel,.fx-manut #fx-lista2,.fx-manut .fx-salvas{display:none!important}
.fx-entrada2{position:absolute;top:170px;left:12px;z-index:900;display:none;place-items:center;width:48px;height:44px;border:1px solid var(--vidro-borda);border-radius:999px;background:var(--vidro);color:var(--vidro-fg);box-shadow:var(--sh-vidro)}
.fx-entrada2 svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
@media (pointer:coarse){.fx-entrada2{display:grid}}.fx-modo .fx-entrada2{display:none!important}
.fx-croqui-km{margin:0 0 8px;padding:8px 10px;border-radius:8px;background:var(--hover);font-size:13px}.fx-croqui-km b{font-family:var(--f-mono)}
.fx-alca{display:grid;place-items:center;cursor:grab;touch-action:none}
.fx-alca i{display:block;width:13px;height:13px;border-radius:50%;background:var(--c);border:2.5px solid #fff;box-shadow:0 0 0 1.5px #0b1220,0 2px 6px #0009;transition:transform .12s}
.fx-alca-p i{border-color:#0b1220;box-shadow:0 0 0 1.5px #fff,0 2px 6px #0009}
.fx-alca:hover i,.fx-alca.fx-pega i{transform:scale(1.3)}.fx-alca.fx-pega{cursor:grabbing}
@media (pointer:coarse){.fx-alca i{width:17px;height:17px}}
`;
  document.head.append(css);

  const SVG = {
    desfaz: '<svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/></svg>',
    refaz: '<svg viewBox="0 0 24 24"><path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/></svg>',
    apagar: '<svg viewBox="0 0 24 24"><path d="M4 16l9-10 7 6-6 7H8zM10 19h10"/></svg>',
    baixa: '<svg viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
    ativo: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="3"/><path d="M9 12h11M16 8l4 4-4 4"/></svg>',
    parte: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h3M18 12h3" stroke-dasharray="2 2.5"/><path d="M8 12h8"/><path d="M8 8v8M16 8v8"/></svg>',
    rel: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 17v-3M12 17v-6M15 17v-4"/></svg>',
    salva: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h11l3 3v15H5z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/></svg>',
    cima: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>',
    lista: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/></svg>'
  };
  const pill = document.createElement('div');
  pill.className = 'fx-pill'; pill.setAttribute('role', 'status');
  // "Do ativo" também aqui: sem trecho escolhido o painel (com o botão dele) não aparece, e no celular não há a tecla A
  const grosso = matchMedia('(pointer:coarse)').matches;
  pill.innerHTML = `<span>${grosso ? 'Toque nos trechos' : 'Clique nos trechos'}</span>` +
    `<button type="button" class="fx-pat" id="fx-ativo2" aria-pressed="false" title="Do ativo (A): ${grosso ? 'toque' : 'clique'} num ativo ou num ponto da linha; a faixa vai dali até o fim do trecho">` +
    `${SVG.ativo}Do ativo${grosso ? '' : ' <small>A</small>'}</button>` +
    `<button type="button" class="fx-pat" id="fx-parte2" aria-pressed="false" title="Do ponto ao ponto (S): ${grosso ? 'toque' : 'clique'} no início e no fim de um pedaço da rede; só ele fica escolhido">` +
    `${SVG.parte}Do ponto ao ponto${grosso ? '' : ' <small>S</small>'}</button>` +
    `<button type="button" class="fx-pat" id="fx-lista2" aria-expanded="false" title="Faixas salvas: as de hoje e as anteriores">${SVG.lista}Salvas</button>` +
    `<button type="button" class="fx-ic" id="fx-refaz2" title="Refazer (Ctrl+Y)" aria-label="Refazer" hidden>${SVG.refaz}</button>` +
    `<button type="button" class="fx-ic fx-x" title="Sair (Esc)" aria-label="Sair do modo limpeza de faixa">✕</button>`;
  const dash = document.createElement('div');
  dash.className = 'fx-dash'; dash.setAttribute('role', 'region'); dash.setAttribute('aria-label', 'Limpeza de faixa');
  // (08/12, pedido do dono: "deixa na visualização somente o necessário", com a lista dos escolhidos e os totais) o painel:
  // no alto o resumo e o recolher; Leve/Pesada; as ferramentas de escolha; os totais (classe, fase, situação da faixa); a lista
  // dos escolhidos (um × tira, tocar enquadra no mapa); "Mais opções" com salvar, salvas, reclassificar e relatório; e o croqui
  dash.innerHTML = `<div class="fx-cab"><button type="button" class="fx-ic fx-rec" id="fx-rec" aria-expanded="true" title="Recolher o painel" aria-label="Recolher o painel">${SVG.cima}</button><span class="fx-info" id="fx-info"></span>
  <button type="button" class="fx-ic" id="fx-desfaz" title="Desfazer (Ctrl+Z)" aria-label="Desfazer">${SVG.desfaz}</button>
  <button type="button" class="fx-ic" id="fx-refaz" title="Refazer (Ctrl+Y)" aria-label="Refazer">${SVG.refaz}</button>
  <button type="button" class="fx-ic fx-x" title="Sair (Esc)" aria-label="Sair do modo limpeza de faixa">✕</button></div>
<div class="fx-tools">
  <button type="button" class="fx-t" data-f="leve" aria-pressed="false" style="--c:${COR[1]}" title="Leve (L): ligue e clique no início e no fim (poste ou qualquer ponto da linha)"><i></i><span>Leve</span><b id="fx-L">0,00 <small>km</small></b></button>
  <button type="button" class="fx-t" data-f="pesada" aria-pressed="false" style="--c:${COR[2]}" title="Pesada (P): ligue e clique no início e no fim (poste ou qualquer ponto da linha)"><i></i><span>Pesada</span><b id="fx-P">0,00 <small>km</small></b></button>
</div>
<div class="fx-barra" id="fx-barra" aria-hidden="true"></div>
<p class="fx-dica-p" id="fx-dica-p"></p>
<div class="fx-fe fx-sec">
  <button type="button" class="fx-atb" id="fx-ativo" aria-pressed="false" title="Do ativo (A): clique num ativo ou num ponto da linha; a faixa vai dali até o fim do trecho">${SVG.ativo}<span>Do ativo</span></button>
  <button type="button" class="fx-atb" id="fx-parte" aria-pressed="false" title="Do ponto ao ponto (S): só um pedaço entre dois pontos (início e fim)">${SVG.parte}<span>Do ponto ao ponto</span></button>
  <button type="button" class="fx-atb fx-atb-i" id="fx-apagar" aria-pressed="false" title="Apagar marca (B)" aria-label="Apagar marca">${SVG.apagar}</button>
</div>
<div class="fx-at fx-sec" id="fx-at" hidden>
  <input id="fx-cod" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" placeholder="Código ou poste do ativo" aria-label="Código do ativo ou número do poste (Enter: a faixa dali até o fim do trecho)">
</div>
<div class="fx-tot fx-sec" id="fx-tot" aria-label="Totais da seleção"></div>
<div class="fx-sec" id="fx-lst"><div class="fx-lh"><span>Escolhidos</span><span id="fx-lcont"></span></div><ul class="fx-ul" id="fx-ul" aria-label="Trechos escolhidos"></ul></div>
<div class="fx-mn" id="fx-mn" aria-label="Relatório de manutenção"></div>
<details class="fx-mais fx-sec" id="fx-mais"><summary>Mais opções</summary>
  <div class="fx-mb">
    <button type="button" class="fx-atb" id="fx-salva" title="Salvar a faixa (fica no navegador e aparece no mapa)">${SVG.salva}<span>Salvar faixa</span></button>
    <button type="button" class="fx-atb" id="fx-lista" aria-expanded="false" title="Faixas salvas: as de hoje e as anteriores">${SVG.lista}<span>Faixas salvas</span></button>
  </div>
${ENV && ENV.rc ? `<div class="fx-rc" id="fx-rc" role="group" aria-label="Reclassificar a seleção">
  <div class="fx-rc-h"><b>Reclassificar seleção</b><small id="fx-rc-km"></small></div>
  <div class="fx-rc-b"><button type="button" data-rc="T1" style="--c:#3b82f6" title="Os trechos e pedaços escolhidos passam a T1">T1</button><button type="button" data-rc="T2" style="--c:#22c55e" title="Os trechos e pedaços escolhidos passam a T2">T2</button><button type="button" data-rc="T3" style="--c:#facc15" title="Os trechos e pedaços escolhidos passam a T3">T3</button></div>
  <p class="fx-rc-msg" id="fx-rc-msg" role="status"></p>
  <p class="fx-rc-loc" id="fx-rc-loc" hidden></p></div>` : ''}
  <button type="button" class="fx-rel" id="fx-rel" title="Manutenções executadas e ocorrências no que foi escolhido, num período (Excel e PDF)">${SVG.rel}Relatório de manutenção</button>
  <button type="button" class="fx-rel" id="fx-relfx" title="OS de limpeza de faixa executadas no que foi escolhido: número, equipe, data, ativo inicial e final e a classe do trecho (Excel e PDF)">${SVG.rel}Relatório de faixa</button>
</details>
<button type="button" class="fx-croqui fx-sec" id="fx-croqui">${SVG.baixa}Baixar croqui</button>`;
  // sem teclado (celular) não há Ctrl+M: um botão pequeno, embaixo do olho, só em tela de toque
  const entrada = document.createElement('button');
  entrada.type = 'button'; entrada.className = 'fx-entrada';
  entrada.title = 'Limpeza de faixa'; entrada.setAttribute('aria-label', 'Limpeza de faixa: escolher trechos e marcar leve e pesada');
  entrada.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l3-1 11-11-2-2L5 17zM14 6l2 2"/></svg>';
  // modo manutenção no celular (sem teclado: sem Ctrl+I): a chave inglesa, embaixo do lápis
  const entrada2 = document.createElement('button');
  entrada2.type = 'button'; entrada2.className = 'fx-entrada2';
  entrada2.title = 'Modo manutenção'; entrada2.setAttribute('aria-label', 'Modo manutenção: escolher trechos e ver manutenções e ocorrências');
  entrada2.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8 6.2 21l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/></svg>';
  // (30/11, pedido do usuário: "no começo tem que deixar um pop up em cima explicando") como usar, ao entrar no modo;
  // some no Entendi, ao escolher algo (fx-tem) ou ao clicar no mapa; "Não mostrar mais" guarda no navegador
  const ajuda = document.createElement('div');
  ajuda.className = 'fx-ajuda'; ajuda.hidden = true; ajuda.setAttribute('role', 'dialog'); ajuda.setAttribute('aria-label', 'Como usar a limpeza de faixa');
  const tq = grosso ? 'Toque' : 'Clique';
  // (08/12, pedido do dono: só o necessário) três linhas; o que a pílula já mostra (Do ativo, Salvas) não se repete aqui
  ajuda.innerHTML = `<b>Como escolher a faixa</b><ol>` +
    `<li>${tq} nos <b>trechos</b> para escolher; de novo tira.</li>` +
    `<li>Só um pedaço: ${grosso ? '<b>Do ponto ao ponto</b>' : '<kbd>Shift</kbd>+clique no início e no fim'}.</li>` +
    `<li>Marque <b>Leve</b>${grosso ? '' : ' (L)'} ou <b>Pesada</b>${grosso ? '' : ' (P)'}.${grosso ? '' : ' <kbd>Ctrl+Z</kbd> desfaz.'}</li></ol>` +
    `<div class="fx-aj-b"><button type="button" class="fx-aj-nao">Não mostrar mais</button><button type="button" class="fx-aj-ok">Entendi</button></div>`;
  const tiraAjuda = () => { ajuda.hidden = true; };
  const poeAjuda = () => { let n = null; try { n = localStorage.getItem('fx-ajuda'); } catch (e) { /* sem storage */ } ajuda.hidden = n === '0'; };
  ajuda.addEventListener('click', e => {
    if (e.target.closest('.fx-aj-nao')) { try { localStorage.setItem('fx-ajuda', '0'); } catch (er) { /* sem storage */ } tiraAjuda(); }
    else if (e.target.closest('.fx-aj-ok')) tiraAjuda();
  });
  ['pointerdown', 'wheel', 'dblclick'].forEach(t => ajuda.addEventListener(t, e => e.stopPropagation()));
  noMapa('click', tiraAjuda);
  pill.addEventListener('click', tiraAjuda);
  box.append(pill, dash, entrada, entrada2, ajuda);
  const $ = id => dash.querySelector('#' + id);
  const bDica = L.DomUtil.create('div', 'fx-dica', box);

  // ---------- o resumo da escolha: totais e lista (08/12) ----------
  // por trecho escolhido (ou só o pedaço, nos em parte): metros, fase, situação da faixa (do alimentador-no-mapa.js, por vão:
  // ENV.sit() → {vao(j) → {s, ult, c}, trecho(i) → {cls, nae}}; na página antiga não há, e a situação não aparece) e a
  // última limpeza. Refeito só quando a escolha muda (revSel) ou a classe/prazo mudam
  const SITN = { vencida: ['Vencida', '#ef4444'], vence: ['Vence em breve', '#facc15'], dia: ['Em dia', '#22c55e'], sem: ['Sem registro', '#94a3b8'] };
  const SITO = ['vencida', 'vence', 'dia', 'sem'];
  const FASEN = { 3: ['trifásico', '#6366f1'], 2: ['bifásico', '#14b8a6'], 1: ['monofásico', '#f97316'], 0: ['sem fase', '#94a3b8'] };
  const COR_CL = { T1: '#3b82f6', T2: '#22c55e', T3: '#facc15' };
  const brD = d => (d ? d.slice(0, 10).split('-').reverse().join('/') : '');
  const escH = x => String(x == null ? '' : x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fm = m => m < 100 ? `${Math.round(m)} m` : `${km(m)} km`;
  const faseDe = s => /trif/i.test(s) ? 3 : /bif/i.test(s) ? 2 : /monof/i.test(s) ? 1 : null;
  const fasesT = new Map();
  // a fase de cada vão: o código dele (V[i][9]: 3 tri, 2 bi, 1 mono, 0 sem); sem o código (dados.js antigo), a do trecho (as
  // fases dele repartidas pelos metros)
  const partesFase = t => {
    let r = fasesT.get(t); if (r) return r;
    const f = T[t].fases, ks = f ? Object.keys(f) : [];
    let tot = 0; r = [];
    for (const k of ks) { const c = faseDe(k) ?? Math.min(3, k.replace(/[^ABC]/gi, '').length), m = +f[k] || 0; r.push([c, m]); tot += m; }
    r = tot > 0 ? r.map(([c, m]) => [c, m / tot]) : [[faseDe(T[t].fase) ?? 0, 1]];
    fasesT.set(t, r); return r;
  };
  const faseVao = (i, m, o) => {
    const c = V[i].length > 9 ? V[i][9] : null;
    if (c === 0 || c === 1 || c === 2 || c === 3) o[c] = (o[c] || 0) + m;
    else for (const [k, p] of partesFase(V[i][4])) o[k] = (o[k] || 0) + m * p;
  };
  // (08/12, pedido do dono: "trava") o resumo de cada trecho inteiro fica guardado (itemDe: t → item) até a classe mudar
  // (revCl, reclassificar); só os trechos em parte são refeitos a cada mudança. O total junta os itens
  let revSel = 0, revCl = 0, cacheR = null;
  const itemDe = new Map(), soma = (o, k, m) => { o[k] = (o[k] || 0) + m; };
  function itemTrecho(t, S) {
    const k = revCl + '|' + (S ? 1 : 0);
    if (!nEx[t]) { const x = itemDe.get(t); if (x && x.k === k) return x; }
    const it = { k, t, nome: T[t].nome, m: 0, fase: {}, sit: {}, cl: {}, ult: '', mUlt: 0, parte: !!nEx[t], todo: extDe[t], h: '' };
    const st = S ? S.trecho(t) : null;
    it.cls = (st && st.cls) || ('T' + (T[t].zona || (/^T([123])/.exec(T[t].nome) || [0, 3])[1]));
    it.nae = st ? st.nae : 0;
    for (const i of vaosDe[t]) {
      let c = np[i];
      if (nEx[t]) { c = 0; for (let q = off[i]; q < off[i + 1]; q++) if (!excl[q]) c++; }
      if (!c) continue;
      const m = c * mpp(i), v = S ? S.vao(i) : null;
      it.m += m; faseVao(i, m, it.fase);
      if (v) { soma(it.sit, v.s, m); soma(it.cl, v.c, m); if (v.ult) { it.mUlt += m; if (v.ult > it.ult) it.ult = v.ult; } } else soma(it.cl, it.cls, m);
    }
    // a situação do trecho: a pior com extensão relevante (mais de 10% ou de 300 m), como no painel do alimentador
    it.s = S ? SITO.find(k => it.sit[k] && (it.sit[k] > 300 || it.sit[k] > 0.1 * it.m)) || SITO.find(k => it.sit[k]) || 'sem' : '';
    if (nEx[t]) itemDe.delete(t); else itemDe.set(t, it);
    return it;
  }
  let vcVisto = null;
  function resumoSel() {
    const S = ENV && ENV.sit ? ENV.sit() : null;
    if (S && S.vc && S.vc !== vcVisto) { if (vcVisto) revCl++; vcVisto = S.vc; }   // o prazo ou a classe mudaram no painel
    const chave = revSel + '|' + revCl + '|' + (S ? 1 : 0);
    if (cacheR && cacheR.chave === chave) return cacheR;
    const R = { chave, itens: [], cl: {}, fase: {}, sit: {}, tem: !!S, m: 0 };
    for (const t of [...sel].sort((a, b) => a - b)) {
      const it = itemTrecho(t, S);
      for (const k in it.fase) soma(R.fase, k, it.fase[k]);
      for (const k in it.sit) soma(R.sit, k, it.sit[k]);
      for (const k in it.cl) soma(R.cl, k, it.cl[k]);
      R.m += it.m;
      R.itens.push(it);
    }
    return (cacheR = R);
  }
  const chip = (cor, nome, m) => `<span class="fx-ch" style="--c:${cor}"><i></i>${nome} <b>${fm(m)}</b></span>`;
  let feitoR = null;                                              // o resumo que está na tela (não redesenha à toa)
  function desenhaTot(R) {
    const lin = (nome, html) => html ? `<div class="fx-tr"><small>${nome}</small><div class="fx-chs">${html}</div></div>` : '';
    const ordem = (o, ks) => ks.filter(k => o[k] > 0.5);
    const h = lin('Classe', ordem(R.cl, ['T1', 'T2', 'T3']).map(k => chip(COR_CL[k], k, R.cl[k])).join('')) +
      lin('Fase', ordem(R.fase, [3, 2, 1, 0]).map(k => chip(FASEN[k][1], FASEN[k][0], R.fase[k])).join('')) +
      (R.tem ? lin('Faixa', ordem(R.sit, SITO).map(k => chip(SITN[k][1], SITN[k][0].toLowerCase(), R.sit[k])).join('')) : '');
    const el = $('fx-tot'); el.innerHTML = h;
    el.hidden = !h;
  }
  const lstSegs = t => vaosDe[t].filter(i => !nEx[t] || temDentro(i)).map(i => [[V[i][0], V[i][1]], [V[i][2], V[i][3]]]);
  const htmlItem = it => {
    if (it.h) return it.h;
    const fs = Object.keys(it.fase).filter(k => it.fase[k] > 0.5).sort((a, b) => b - a), mista = fs.length > 1;
    const fase = fs.map(k => FASEN[k][0] + (mista ? ` ${fm(it.fase[k])}` : '')).join(' · ');
    // (08/12, revisão) "Sem registro" com data: a limpeza foi só num pedaço pequeno; diz quanto (senão parece contradição)
    const sit = it.s ? `<i style="--c:${SITN[it.s][1]}"></i><em>${SITN[it.s][0]}</em>` + (it.ult ? ` · últ. ${brD(it.ult)}` + (it.s === 'sem' ? ` em ${fm(it.mUlt)}` : '') : '') : '';
    const ls = [it.parte ? `parte de ${fm(it.todo)}` : '', fase, sit, it.nae ? `NAE ${it.nae}` : ''].filter(Boolean).join(' · ');
    return (it.h = `<li class="fx-li" data-t="${it.t}" tabindex="0" title="Enquadrar ${escH(it.nome)} no mapa"><i class="fx-cl" style="--c:${COR_CL[it.cls] || '#94a3b8'}">${escH(it.cls)}</i>` +
      `<span class="fx-ln">${escH(it.nome)}</span><span class="fx-lk">${fm(it.m)}</span>` +
      `<button type="button" class="fx-lx" data-x="${it.t}" aria-label="Tirar ${escH(it.nome)} da escolha" title="Tirar da escolha">×</button>` +
      `<span class="fx-ls">${ls}</span></li>`);
  };
  // as linhas: cada uma é refeita só quando o texto dela muda (com 150 trechos, refazer a lista toda a cada clique travava)
  let linhas = new Map();                                         // t → {h, li}
  const molde = document.createElement('template');
  function desenhaLista(R) {
    const ul = $('fx-ul'), n = R.itens.length;
    $('fx-lst').hidden = !n;
    $('fx-lcont').textContent = n ? `${n} linha${n > 1 ? 's' : ''} · ${fm(R.m)}` : '';
    const novas = new Map(), nos = [];
    for (const it of R.itens) {
      const h = htmlItem(it); let x = linhas.get(it.t);
      if (!x || x.h !== h) { molde.innerHTML = h; x = { h, li: molde.content.firstElementChild }; }
      novas.set(it.t, x); nos.push(x.li);
    }
    linhas = novas;
    // só mexe no que mudou (sem ler o scrollTop: a leitura forçava o navegador a refazer o layout da página a cada clique)
    const foco = ul.contains(document.activeElement);
    let ref = ul.firstChild;
    for (const li of nos) { if (li === ref) ref = ref.nextSibling; else ul.insertBefore(li, ref); }
    while (ref) { const p = ref.nextSibling; ref.remove(); ref = p; }
    if (foco && !ul.contains(document.activeElement)) mc.focus({ preventScroll: true });
  }
  // o painel aberto: totais e lista só quando a escolha (ou a classe) mudou
  function desenhaResumo() {
    const R = resumoSel(); if (R === feitoR) return;
    feitoR = R; desenhaTot(R); desenhaLista(R);
  }
  // tocar na linha enquadra o trecho; o × tira da escolha (um passo no desfazer, como o clique no trecho)
  $('fx-ul').addEventListener('click', e => {
    const x = e.target.closest('[data-x]'), li = e.target.closest('[data-t]');
    if (!li) return;
    const t = +(x ? x.dataset.x : li.dataset.t);
    if (x) {
      if (!sel.has(t)) return;
      const nome = T[t].nome;
      if (nEx[t]) tiraParcial(t); else { sel.delete(t); guarda({ t }); muda(); }
      aviso(`${nome} saiu da escolha.`, 'var(--fg)');
    } else enquadra(lstSegs(t));
  });
  $('fx-ul').addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.fx-li')) { e.preventDefault(); e.stopPropagation(); enquadra(lstSegs(+e.target.dataset.t)); }
  });
  let liSob = -1;                                                  // a linha sob o mouse (o mouseover vem de cada filho dela)
  $('fx-ul').addEventListener('mouseover', e => { const li = e.target.closest('.fx-li'), t = li ? +li.dataset.t : -1; if (t === liSob || !ativo) return; liSob = t; lHover.setLatLngs(t < 0 ? [] : lstSegs(t)); });
  $('fx-ul').addEventListener('mouseleave', () => { liSob = -1; lHover.setLatLngs([]); });
  // recolher o painel (fica o resumo, Leve/Pesada e a dica); no celular começa recolhido; a escolha fica guardada no navegador
  let recol = false, recolAuto = false;
  try { const g = localStorage.getItem('fx-rec'); recol = g === null ? matchMedia('(max-width:700px)').matches : g === '1'; } catch (e) { /* sem storage */ }
  const poeRecol = () => {
    dash.classList.toggle('fx-recol', recol);
    const b = $('fx-rec'); b.setAttribute('aria-expanded', String(!recol)); const tx = recol ? 'Expandir o painel' : 'Recolher o painel'; b.title = tx; b.setAttribute('aria-label', tx);
  };
  poeRecol();
  $('fx-rec').addEventListener('click', () => { recol = !recol; recolAuto = false; try { localStorage.setItem('fx-rec', recol ? '1' : '0'); } catch (e) { /* sem storage */ } poeRecol(); ui(); });

  let tAviso = 0;
  // (08/12, pedido do dono: "trava") um clique chamava o ui() duas ou três vezes seguidas (muda, aplicaFerr, o aviso), cada
  // uma somando todos os pedaços da escolha: agora as chamadas da mesma ação viram uma só, no fim dela (antes de pintar)
  let uiPede = false;
  function ui() { if (uiPede) return; uiPede = true; queueMicrotask(() => { uiPede = false; ui0(); }); }
  function ui0() {
    // (08/12, revisão) desligado não mexe na caixa: ela é a mesma do mapa para todas as instâncias (chips), e o ui() que
    // sobrava da instância que saiu tirava o fx-tem da que entrou (o painel sumia com o trecho escolhido)
    if (!ativo) return;
    const t = totais(), tot = t.leve + t.pesada + t.falta, n = sel.size;
    const pa = ferr === 'parte', nP = [...sel].filter(i => nEx[i]).length;
    box.classList.toggle('fx-tem', ativo && (n > 0 || doAt || pa));  // "Do ativo" ou "Parte" ligado: o painel fica, mesmo sem trecho
    pill.querySelector('#fx-refaz2').hidden = !redo.length;          // desfez até tirar o último trecho: refazer pela pílula
    pill.querySelector('#fx-parte2').setAttribute('aria-pressed', String(pa));
    $('fx-parte').setAttribute('aria-pressed', String(pa));
    if (!n && !doAt && !pa) return;
    if (maisAberto()) rcUi();                                       // a reclassificação fica em "Mais opções": só aberta
    $('fx-info').innerHTML = n ? `<b>${manut ? 'Manutenção · ' : ''}${n} trecho${n > 1 ? 's' : ''}</b>${nP ? ` (${nP === n ? (n > 1 ? 'em parte' : 'parte') : nP + ' em parte'})` : ''} · ${km(tot)} km` + (manut ? '' : `<br>falta marcar ${km(t.falta)} km`) :
      pa ? '<b>Nenhum trecho</b><br>a parte escolhida entra sozinha' : '<b>Nenhum trecho</b><br>o do ativo entra sozinho';
    $('fx-L').innerHTML = `${km(t.leve)} <small>km</small>`; $('fx-P').innerHTML = `${km(t.pesada)} <small>km</small>`;
    $('fx-barra').innerHTML = tot ? `<span style="width:${t.leve / tot * 100}%;background:${COR[1]}"></span><span style="width:${t.pesada / tot * 100}%;background:${COR[2]}"></span>` : '';
    $('fx-desfaz').disabled = !undo.length && ini === null && !pend; $('fx-refaz').disabled = !redo.length;
    dash.querySelectorAll('.fx-t').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === ferr)));
    $('fx-apagar').setAttribute('aria-pressed', String(ferr === 'apagar')); $('fx-apagar').disabled = !n;   // sem trecho (só o "Do ativo"): nada a apagar
    $('fx-ativo').setAttribute('aria-pressed', String(doAt));
    $('fx-at').hidden = !doAt;                                      // o campo do código só com o "Do ativo" ligado
    if (!recol) desenhaResumo();
    dash.querySelector('.fx-tools').classList.toggle('fx-pede', !!pend);   // faixa pendente: Leve e Pesada pedem a escolha
    if (tAviso) return;
    const cq = toque() ? 'Toque' : 'Clique';
    const temMarca = t.leve + t.pesada > 0;
    $('fx-dica-p').textContent = doAt ? (pend ? `${pend.nome} até o fim do ${T[pend.t].nome}: ${metros(pend.m)}. ${toque() ? 'Toque em Leve ou Pesada.' : 'Leve (L) ou Pesada (P)?'}` :
      `${cq} num ativo ou num ponto da linha: a faixa vai dali até o fim do trecho` + (ferr ? ` (${nomeF()}).` : ', depois Leve ou Pesada.')) :
      pa ? (ini === null ? `Do ponto ao ponto: ${cq.toLowerCase()} no início (poste ou pontinho, em qualquer trecho) e depois no fim.` + (nP ? ' Arraste as bolinhas brancas para ajustar.' : '') :
      `Início marcado. Agora ${cq.toLowerCase()} no fim do pedaço${toque() ? ' (no início de novo cancela).' : '. Esc cancela o início.'}`) + (map.getZoom() < 15 ? ' Aproxime para acertar o ponto.' : '') :
      ferr ? (ini === null ? `${cq} no início (num poste ou num pontinho da linha) e depois no fim.` :
      `Agora ${cq.toLowerCase()} no fim${toque() ? ' (no início de novo cancela).' : '. Esc cancela o início.'}`) +
      (map.getZoom() < 15 ? ' Aproxime para acertar o ponto.' : '') :
      (manut ? `${cq} em outro trecho para somar, ${toque() ? 'Do ponto ao ponto' : 'Shift+clique'} para só um pedaço ou A para do ativo até o fim do trecho.` :
      `${cq} em outro trecho para somar${toque() ? ', "Do ponto ao ponto" para só um pedaço' : ', Shift+clique no início e no fim para só um pedaço'}, ou ligue Leve ou Pesada.` + (temMarca ? ' Arraste as bolinhas nas pontas para ajustar.' : ''));
  }
  // ---------- reclassificar a seleção (02/12): T1/T2/T3 nos trechos e pedaços escolhidos (os vãos que têm algum pedaço dentro da
  // escolha, inclusive "Parte" e "Do ativo"); alimentador-no-mapa.js guarda na mesma chave (ARGOS_RECLASS) do detalhe do trecho
  let rcTxt = '';
  const rcMsg = t => { rcTxt = t || ''; const m = $('fx-rc-msg'); if (m) m.textContent = rcTxt; };
  // os vãos da reclassificação: de cada trecho escolhido, os vãos com algum pedaço dentro da escolha ("Parte" tira os pedaços de
  // fora); no trecho com Leve/Pesada marcado (o "Do ativo", as marcas à mão), só os vãos que têm marca. O dado guarda a classe
  // por vão (D.vaos), então o vão que a escolha só toca por um pedaço muda inteiro
  function rcVaos() {
    const r = []; let soMarcado = false;
    const ok = i => { for (let q = off[i]; q < off[i + 1]; q++) if (!excl[q]) return true; return false; };
    const marc = i => { for (let q = off[i]; q < off[i + 1]; q++) if (!excl[q] && marca[q]) return true; return false; };
    for (const t of [...sel].sort((a, b) => a - b)) {
      const tem = vaosDe[t].some(marc);
      if (tem) soMarcado = true;
      for (const i of vaosDe[t]) if (tem ? marc(i) : ok(i)) r.push(i);
    }
    return { js: r, soMarcado };
  }
  const maisAberto = () => { const d = $('fx-mais'); return !!d && d.open && !recol; };
  $('fx-mais').addEventListener('toggle', () => { if (maisAberto() && ativo) rcUi(); });
  function rcUi() {
    const bx = $('fx-rc'); if (!bx || !ENV || !ENV.rc) return;
    const { js, soMarcado } = rcVaos(), cl = ENV.rc.classes(js), st = ENV.rc.status(), parte = [...sel].some(t => nEx[t]);
    bx.querySelectorAll('button[data-rc]').forEach(b => { b.disabled = !js.length; });
    $('fx-rc-km').textContent = js.length ? `${js.length} vão${js.length > 1 ? 's' : ''} · ` + ['T1', 'T2', 'T3'].filter(k => cl && cl[k] > 0).map(k => `${k} ${km(cl[k])} km`).join(' · ') : 'escolha trechos';
    const m = $('fx-rc-msg');
    if (m) m.textContent = rcTxt || (!js.length ? '' : soMarcado ? 'Com Leve/Pesada marcado, vale só para o marcado.' : parte ? 'A classe vale para o vão inteiro (a rede guarda por vão).' : 'Vale para os trechos e pedaços escolhidos.');
    const lo = $('fx-rc-loc');
    lo.hidden = !st.n;
    if (st.n) lo.innerHTML = `↻ ${st.n} reclassificaç${st.n === 1 ? 'ão' : 'ões'} (${st.vaos} vãos) <b>só neste navegador</b> até exportar · <button type="button" id="fx-rc-exp">Exportar reclassificações</button> · <button type="button" id="fx-rc-desf">Desfazer a última</button>`;
  }
  function reclassSel(c) {
    if (!ENV || !ENV.rc) return;
    const { js } = rcVaos(); if (!js.length) return;
    const nomes = [...sel].sort((a, b) => a - b).map(i => T[i].nome);
    const r = ENV.rc.reclassifica(js, c, { trecho: nomes.slice(0, 6).join(', ') + (nomes.length > 6 ? '…' : ''), de: 'seleção (Ctrl+M)' });
    rcMsg(r.ok ? `${r.n} vão${r.n === 1 ? '' : 's'} (${km(r.km)} km) agora ${c}: só neste navegador até exportar.` : (r.msg || 'Nada mudou.'));
    rcUi();
  }
  naJanela(document, 'argos-reclass', () => { revCl++; if (ativo) { rcUi(); ui(); } });
  function aviso(t, cor) {
    const p = $('fx-dica-p'); p.textContent = t; p.style.color = cor || '#f59e0b';
    clearTimeout(tAviso); tAviso = setTimeout(() => { tAviso = 0; p.style.color = ''; ui(); }, 2800);
  }
  const calaAviso = () => { if (tAviso) { clearTimeout(tAviso); tAviso = 0; $('fx-dica-p').style.color = ''; } };   // o aviso velho sai na ação seguinte

  // ---------- ferramentas ----------
  function aplicaFerr() {
    if (!ferr || doAt) ini = null;                                 // soltar a ferramenta tira o poste inicial
    if (ferr !== 'parte') rapido = false;
    calaAviso();
    box.classList.toggle('fx-ferr', ativo && (!!ferr || doAt));
    // celular: com uma ferramenta de dois toques ligada o painel recolhe (senão cobre o mapa onde se toca); não grava a escolha
    // (08/12, revisão) e, soltando a ferramenta, volta a abrir se foi ele que recolheu
    if (ativo && (ferr || doAt) && !recol && matchMedia('(max-width:700px)').matches) { recol = true; recolAuto = true; poeRecol(); }
    else if (recolAuto && !(ferr || doAt)) { recolAuto = false; recol = false; poeRecol(); }
    mc.style.cursor = ativo && !ferr && !doAt ? 'pointer' : '';
    sob = null; sobA = null; bDica.style.display = 'none'; lHover.setLatLngs([]);
    ponta(); ui(); agenda();
  }
  // tocar de novo solta: volta a escolher trechos. Com a faixa de um ativo pendente, Leve ou Pesada marca ela (e fica
  // escolhido para os próximos ativos); Apagar solta o "Do ativo"
  const setFerr = f => {
    if (pend && ALVO[f]) { const p = pend; pend = null; ferr = f; aplicaFerr(); desenhaPend(); marcaFaixa(p, p, ALVO[f], p.novo); return; }
    if ((f === 'apagar' || f === 'parte') && doAt) { doAt = false; tiraPend(); }
    if (ferr === 'parte' || f === 'parte') ini = null;              // o início da parte não vale para o Leve/Pesada (e vice-versa)
    rapido = false; ferr = ferr === f ? null : f; aplicaFerr(); alcas();
  };
  // Shift+clique (sem ferramenta): liga a "Parte" só até terminar o pedaço (ou cancelar o início) e solta
  const fimRapido = () => { if (!rapido) return false; rapido = false; ferr = null; aplicaFerr(); alcas(); return true; };

  // com Leve/Pesada/Apagar ligado: o clique cai numa linha escolhida (até TOL px dela): no poste, se está perto dele (ÍMÃ
  // px), senão no ponto da linha, de 5 em 5 m; o 1º é o início, o 2º o fim (marca o caminho entre os dois); clicar de novo
  // no início o tira. Arrastar move o mapa.
  const TOL = e => toque(e) ? 24 : 14, IMA = e => toque(e) ? 18 : 12;
  // tudo: em qualquer vão (a ferramenta "Do ativo"), não só nos dos trechos escolhidos
  function pontoEm(px, py, tol, ima, tudo) {
    const lst = tudo ? TODOS || (TODOS = V.map((_, i) => i)) : selV;
    const a = tudo ? todosP || (todosP = projeta(lst)) : selP || (selP = projeta(selV)), t2 = tol * tol; let b = null, m = Infinity, pp = null, mp = Infinity;
    for (let k = 0; k < lst.length; k++) {
      if (fora(a, k, px, py, tol)) continue;
      const x1 = a[k * 4], y1 = a[k * 4 + 1], x2 = a[k * 4 + 2], y2 = a[k * 4 + 3], dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy;
      let t = l ? ((px - x1) * dx + (py - y1) * dy) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const d = (x1 + t * dx - px) ** 2 + (y1 + t * dy - py) ** 2;
      if (d > t2) continue;
      if (d < m) { m = d; b = { k, t }; }
      const d0 = (x1 - px) ** 2 + (y1 - py) ** 2, d1 = (x2 - px) ** 2 + (y2 - py) ** 2;   // os postes das pontas deste vão
      if (d0 < mp) { mp = d0; pp = { i: lst[k], q: 0 }; }
      if (d1 < mp) { mp = d1; pp = { i: lst[k], q: np[lst[k]] }; }
    }
    if (!b) return null;
    if (pp && mp <= ima * ima) return pp;                           // perto de um poste: o poste mais perto
    return { i: lst[b.k], q: naGrade(lst[b.k], b.t) };              // senão o pontinho mais perto
  }
  const metros = m => m < 1000 ? `${Math.round(m)} m` : `${km(m)} km`;
  const nomeF = () => ({ leve: 'Leve', pesada: 'Pesada' })[ferr];
  // desenha o início, o anel no ponto sob o mouse e a prévia do caminho entre eles; devolve esse caminho
  function ponta() {
    const on = ativo && ferr !== null, c = corF(), some = { opacity: 0, fillOpacity: 0 };
    if (ativo && doAt) {                                           // "Do ativo": o anel no começo da faixa sob o mouse e a prévia dela
      mIni.setStyle(some); tIni.remove(); tFim.remove();
      const F = sobA ? faixaDe(sobA) : null;
      if (sobA) mSob.setLatLng(llPt(sobA.P)).setStyle({ opacity: 1, fillOpacity: .5, fillColor: c }); else mSob.setStyle(some);
      lPrevF.setLatLngs(F ? F.segs : []); lPrev.setStyle({ color: c }).setLatLngs(F ? F.segs : []);
      return F;
    }
    if (on && ini !== null) {
      mIni.setLatLng(llPt(ini)).setStyle({ opacity: 1, fillOpacity: 1, fillColor: AZUL, radius: 9 });
      tIni.setLatLng(llPt(ini)); if (!map.hasLayer(tIni)) tIni.addTo(map);
      tIni.getElement().style.setProperty('--c', AZUL);
    } else { mIni.setStyle(some); tIni.remove(); }
    if (!on) tFim.remove();
    const s = on ? sob : null, k = s !== null && ini !== null && !igual(s, ini) ? entre(ini, s, ferr === 'parte') : null;
    const fim = s !== null && ini !== null && !igual(s, ini);
    if (s !== null) mSob.setLatLng(llPt(s)).setStyle({ opacity: 1, fillOpacity: fim ? .9 : .5, fillColor: fim ? AZUL : c }); else mSob.setStyle(some);
    if (fim) { tFim.setLatLng(llPt(s)); if (!map.hasLayer(tFim)) tFim.addTo(map); tFim.getElement().style.setProperty('--c', AZUL); } else tFim.remove();
    const segs = k ? segsDe(k.qs) : [];
    lPrevF.setLatLngs(segs); lPrev.setStyle({ color: c }).setLatLngs(segs);
    return k;
  }
  function tiraIni() { ini = null; calaAviso(); if (!fimRapido()) { ponta(); ui(); } }
  function clicaPoste(e) {
    const [x, y] = abs(e), p = pontoEm(x, y, TOL(e), IMA(e), ferr === 'parte');
    if (p === null) {                                             // fora das linhas escolhidas: nada (num trecho não escolhido, avisa)
      calaAviso();
      if (vaoPerto(x, y, TOL(e)) >= 0) aviso(`Trecho não escolhido. Solte a ferramenta (${toque(e) ? 'toque nela de novo' : 'Esc'}) para escolher mais trechos.`);
      return;
    }
    clicaPonto(p, e);
  }
  function comecaRapido(e) {
    const [x, y] = abs(e), p = pontoEm(x, y, TOL(e), IMA(e), true);
    if (p === null) { aviso('Shift+clique num poste ou na linha da rede.'); return; }
    rapido = true; ferr = 'parte'; aplicaFerr(); alcas();
    clicaPonto(p, e);
  }
  function clicaPonto(p, e) {
    calaAviso();
    if (ini === null) ini = p;
    else if (igual(p, ini)) { ini = null; if (fimRapido()) return; }
    else if (ferr === 'parte') {
      const k = entre(ini, p, true);
      if (!k) { aviso('Não há caminho entre esses pontos na rede.'); return; }
      const r = mudaParte(k.qs, [], true); ini = null; fimRapido();
      aviso(r.mud ? `Parte escolhida: ${metros(k.m)}.` : 'Essa parte já estava escolhida.', 'var(--fg)');
    }
    else {
      const k = entre(ini, p);
      if (!k) { aviso('Não há caminho entre esses pontos pelos trechos escolhidos.'); return; }
      const n = marcaPedacos(k.qs, ALVO[ferr]); ini = null;
      aviso(!n ? 'Esse caminho já estava assim.' : nomeF() ? `${nomeF()}: ${metros(k.m)} marcados.` : `Apagado: ${metros(k.m)}.`, 'var(--fg)');
    }
    ponta(); ui(); if (e && !toque(e)) paira(e);
  }
  // mouse com a ferramenta ligada: o anel no poste onde o clique vai cair; com o inicial marcado, a prévia até ele e o km
  function paira(e) {
    if (!ativo || !ferr) return;
    if (arrasto) return;
    const pa = ferr === 'parte', [x, y] = abs(e); sob = pontoEm(x, y, 14, 12, pa);
    const k = ponta(), f = nomeF(); mc.style.cursor = sob === null ? '' : 'pointer';
    if (sob === null) { bDica.style.display = 'none'; return; }
    const r = box.getBoundingClientRect();
    bDica.textContent = ini === null ? `${posteDe(sob) !== null ? 'Poste' : 'Ponto'} de início · ${pa ? 'Do ponto ao ponto' : f || 'Apagar'}` : igual(sob, ini) ? 'Clique de novo para tirar o início' :
      k ? `${metros(k.m)} · clique para ${pa ? 'escolher a parte' : f ? 'marcar ' + f : 'apagar'}` : pa ? 'Sem caminho pela rede' : 'Sem caminho pelos trechos escolhidos';
    bDica.style.cssText = `display:block;left:${Math.min(e.clientX - r.left + 14, r.width - 230)}px;top:${e.clientY - r.top + 16}px`;
  }
  // "Do ativo" com o mouse: o ativo (ou ponto) onde o clique vai cair, a prévia tracejada da faixa dele e o km
  function pairaA(e) {
    if (!ativo || !doAt || arrasto) return;
    sobA = alvoEm(e);
    const F = ponta(), f = nomeF(); mc.style.cursor = sobA ? 'pointer' : '';
    if (!sobA) { bDica.style.display = 'none'; return; }
    const r = box.getBoundingClientRect(), tn = T[sobA.t].nome;
    bDica.textContent = !F.qs.length ? `${sobA.nome} · fim do ${tn}: nada a jusante` :
      `${sobA.nome} · ${metros(F.m)} até o fim do ${tn} · clique ${f ? 'para marcar ' + f : 'e escolha Leve ou Pesada'}`;
    bDica.style.cssText = `display:block;left:0;top:${e.clientY - r.top + 16}px`;
    bDica.style.left = Math.max(4, Math.min(e.clientX - r.left + 14, r.width - bDica.offsetWidth - 8)) + 'px';
  }
  const tiraSob = () => { if (sob !== null || sobA) { sob = null; sobA = null; ponta(); bDica.style.display = 'none'; } };
  let pm = 0;
  naJanela(mc, 'pointermove', e => {
    if (!ativo || !(ferr || doAt) || e.pointerType !== 'mouse' || pm) return;
    if (e.buttons) { tiraSob(); return; }                          // arrastando o mapa
    pm = requestAnimationFrame(() => { pm = 0; doAt ? pairaA(e) : paira(e); });
  });
  noMapa('movestart zoomstart', tiraSob);
  // clique (ou toque) com o "Do ativo": a faixa do ativo ou do ponto
  function clicaAtivo(e) {
    calaAviso();
    const A = alvoEm(e);
    if (!A) { aviso(`${toque(e) ? 'Toque' : 'Clique'} num ativo ou na linha.`); return; }
    usaAtivo(A);
    if (!toque(e)) pairaA(e);
  }

  // escolher trechos (e, com a ferramenta, os postes): o clique é tomado antes do Leaflet (que selecionaria o trecho do
  // jeito normal do painel); depois de arrastar o mapa não conta
  let down = null, mov = 0;
  naJanela(mc, 'pointerdown', e => { down = [e.clientX, e.clientY]; }, true);
  naJanela(mc, 'click', e => {
    if (!ativo || e.target.closest('.leaflet-control, .leaflet-popup, .lp-fx, .geo-b')) return;   // .lp-fx e .geo-b: "Faixa a partir daqui", Maps e Earth do pino da busca
    e.stopPropagation();
    if (e.target.closest('.fx-alca')) return;                       // a alça trata o próprio clique (comecaArrasto)
    cancelAnimationFrame(mov); mov = 0;                             // toque: o mousemove de compatibilidade não reacende a dica
    if (map.dragging.moved() || (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6)) return;
    if (doAt) return clicaAtivo(e);
    if (ferr) return clicaPoste(e);
    if (e.shiftKey && !toque(e)) return comecaRapido(e);          // Shift+clique: do ponto ao ponto, sem trocar de modo
    const [x, y] = abs(e), k = vaoPerto(x, y, toque(e) ? 22 : 12), o = outroPerto(e, toque(e) ? 22 : 12);
    if (o) { lHover.setLatLngs([]); bDica.style.display = 'none'; fechaOutro(); ENV.trocaOutro(o); return; }
    if (k < 0) { outroAl(e); return; }
    fechaOutro();
    const ti = V[k][4];
    if (sel.has(ti) && nEx[ti]) tiraParcial(ti);                    // trecho em parte: sai todo (com a parte)
    else { sel.has(ti) ? sel.delete(ti) : sel.add(ti); guarda({ t: ti }); muda(); }
    lHover.setLatLngs([]); bDica.style.display = 'none';
  }, true);
  naJanela(mc, 'dblclick', e => { if (ativo) e.stopPropagation(); }, true);
  naJanela(mc, 'mousemove', e => {                         // passar o mouse: o trecho acende, com nome e km
    if (!ativo || ferr || doAt || mov || arrasto || (e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents)) return;
    mov = requestAnimationFrame(() => {
      mov = 0;
      const [x, y] = abs(e), k = vaoPerto(x, y, 12), o = outroPerto(e, 12);
      if (o) {                                                     // a linha de outro alimentador aberto: clicar troca para ele
        const r = box.getBoundingClientRect();
        lHover.setLatLngs([]);
        bDica.textContent = `${o.cod} · ${o.nome} · ${km(o.m)} km · clique para escolher nele`;
        bDica.style.cssText = `display:block;left:${Math.min(e.clientX - r.left + 14, r.width - 260)}px;top:${e.clientY - r.top + 16}px`;
        return;
      }
      if (k < 0) {
        lHover.setLatLngs([]);
        const cod = vizEm(e), r = box.getBoundingClientRect();
        if (!cod) { bDica.style.display = 'none'; return; }
        bDica.textContent = `${cod} · clique para abrir no Ctrl+M`;
        bDica.style.cssText = `display:block;left:${Math.min(e.clientX - r.left + 14, r.width - 240)}px;top:${e.clientY - r.top + 16}px`;
        return;
      }
      const ti = V[k][4], r = box.getBoundingClientRect();
      lHover.setLatLngs(vaosDe[ti].map(i => [[V[i][0], V[i][1]], [V[i][2], V[i][3]]]));
      bDica.textContent = `${T[ti].nome} · ${km(extDe[ti])} km${sel.has(ti) ? (nEx[ti] ? ' · em parte · clique para tirar' : ' · clique para tirar') : ''}${grosso ? '' : ' · Shift+clique: só uma parte'}`;
      bDica.style.cssText = `display:block;left:${Math.min(e.clientX - r.left + 14, r.width - 200)}px;top:${e.clientY - r.top + 16}px`;
    });
  });
  naJanela(mc, 'mouseleave', () => { lHover.setLatLngs([]); bDica.style.display = 'none'; tiraSob(); });

  // ---------- alças: arrastar a ponta de um pedaço marcado pela linha ----------
  // Para dentro do pedaço encurta (tira a marca do que ficou para trás); para fora estica (marca até onde soltar, cobrindo a
  // outra cor). Para no poste perto (ÍMÃ menor) ou em qualquer ponto, de 5 em 5 m. Uma alteração só para o desfazer.
  // Sem arrastar (só um clique na alça), com Leve/Pesada/Apagar ligado, conta como clique naquele ponto.
  let arrasto = null;
  function comecaArrasto(e, E, el) {
    if (!ativo || e.button) return;
    e.preventDefault(); e.stopPropagation();
    arrasto = { E, m: E.m, el, id: e.pointerId, x: e.clientX, y: e.clientY, mexeu: false, plano: null, parte: E.m === 3 };
    el.classList.add('fx-pega'); bDica.style.display = 'none'; lHover.setLatLngs([]);
    map.dragging.disable(); lPostes.desenha();
    window.addEventListener('pointermove', moveArrasto, true);
    window.addEventListener('pointerup', fimArrasto, true);
    window.addEventListener('pointercancel', fimArrasto, true);
  }
  // a outra cor (≠ m) que encosta no ponto E pelo lado de fora do arrasto (q0 é o 1º pedaço do caminho); 0 se não há
  function outraCor(E, q0, m) {
    const p = posteDe(E), viz = p === null ? [off[E.i] + E.q - 1, off[E.i] + E.q]
      : (grafo().get(p) || []).map(([, j]) => V[j][6] === p ? off[j] : off[j + 1] - 1);
    for (const q of viz) if (q !== q0 && q >= 0 && mk(q) && mk(q) !== m) return mk(q);
    return 0;
  }
  // o que muda soltando em N: trocas = [[pedaços, marca nova], ...]
  const dentroP = q => sel.has(trDe(q)) && !excl[q];               // o pedaço está na escolha
  function planoAte(N) {
    const { E, m } = arrasto, k = igual(N, E) ? null : entre(E, N, arrasto.parte);
    if (!k || !k.qs.length) return null;
    const qs = k.qs;
    if (arrasto.parte) {                                            // parte: para fora estica, para dentro encurta
      if (!dentroP(qs[0])) { const inc = qs.filter(q => !dentroP(q)); return inc.length ? { parte: [inc, []], cor: 3, sinal: '+', metros: metrosDe(inc), mais: 0 } : null; }
      let j = 0; while (j < qs.length && dentroP(qs[j])) j++;
      const dentro = qs.slice(0, j), alem = qs.slice(j).filter(q => !dentroP(q));
      return { parte: [alem, dentro], cor: 3, sinal: '−', metros: metrosDe(dentro), mais: metrosDe(alem) };
    }
    if (mk(qs[0]) !== m) {                                          // para fora: estica (cobre a outra cor)
      const mud = qs.filter(q => mk(q) !== m);
      return mud.length ? { trocas: [[mud, m]], cor: m, sinal: '+', metros: metrosDe(mud), mais: 0 } : null;
    }
    let j = 0; while (j < qs.length && mk(qs[j]) === m) j++;        // o pedaço marcado que o arrasto atravessa
    const dentro = qs.slice(0, j), alem = qs.slice(j).filter(q => mk(q) !== m);
    const o = outraCor(E, qs[0], m);
    // na divisa com a outra cor: a divisa anda (a outra cor avança), em vez de abrir um buraco
    if (o) return { trocas: [[dentro, o]], cor: o, sinal: '+', metros: metrosDe(dentro), mais: 0 };
    // para dentro encurta; passando da outra ponta (ou entrando noutro braço), a ponta vai até onde soltou
    return { trocas: [[dentro, 0], [alem, m]], cor: m, sinal: '−', metros: metrosDe(dentro), mais: metrosDe(alem) };
  }
  function aplicaTrocas(trocas) {                                 // uma alteração só para o desfazer
    const rec = new Map();
    for (const [qs, alvo] of trocas) for (const q of qs) if (marca[q] !== alvo) { if (!rec.has(q)) rec.set(q, marca[q]); marca[q] = alvo; }
    if (rec.size) { guarda({ m: rec }); agenda(); }
    return rec.size;
  }
  function cancelaArrasto() {                                     // Esc ou saída do modo no meio do arrasto: nada muda
    if (!arrasto) return;
    window.removeEventListener('pointermove', moveArrasto, true);
    window.removeEventListener('pointerup', fimArrasto, true);
    window.removeEventListener('pointercancel', fimArrasto, true);
    arrasto = null;
    map.dragging.enable(); bDica.style.display = 'none'; lPrevF.setLatLngs([]); lPrev.setLatLngs([]); lPostes.desenha(); agenda();
  }
  function moveArrasto(e) {
    if (!arrasto || e.pointerId !== arrasto.id) return;
    e.preventDefault(); e.stopPropagation();
    if (!arrasto.mexeu && Math.hypot(e.clientX - arrasto.x, e.clientY - arrasto.y) < 4) return;
    arrasto.mexeu = true;
    const lp = map.containerPointToLayerPoint(map.mouseEventToContainerPoint(e)), o = map.getPixelOrigin();
    const N = pontoEm(lp.x + o.x, lp.y + o.y, toque(e) ? 70 : 48, toque(e) ? 10 : 6, arrasto.parte);
    if (!N) return;                                               // longe das linhas: fica onde estava
    const pl = arrasto.plano = planoAte(N), cor = pl ? (pl.sinal === '−' ? '#94a3b8' : COR[pl.cor] || '#fff') : '#fff';
    const p = map.latLngToLayerPoint(llPt(N)); L.DomUtil.setPosition(arrasto.el, p);   // a alça vai junto, na linha
    const segs = pl ? segsDe(pl.parte ? pl.parte[0].concat(pl.parte[1]) : pl.trocas.flatMap(([qs]) => qs)) : [];
    lPrevF.setLatLngs(segs); lPrev.setStyle({ color: cor }).setLatLngs(segs);
    const r = box.getBoundingClientRect(), nome = c => c === 1 ? 'Leve' : c === 2 ? 'Pesada' : 'Parte';
    bDica.textContent = !pl ? `${nome(arrasto.m)}: sem mudança` :
      `${nome(pl.cor)} ${pl.sinal}${metros(pl.metros)}` + (pl.mais ? ` e +${metros(pl.mais)} depois da outra ponta` : '');
    bDica.style.cssText = `display:block;left:${Math.min(e.clientX - r.left + 16, r.width - 200)}px;top:${e.clientY - r.top + 18}px`;
  }
  function fimArrasto(e) {
    if (!arrasto || e.pointerId !== arrasto.id) return;
    e.preventDefault(); e.stopPropagation();
    window.removeEventListener('pointermove', moveArrasto, true);
    window.removeEventListener('pointerup', fimArrasto, true);
    window.removeEventListener('pointercancel', fimArrasto, true);
    const a = arrasto; arrasto = null;
    map.dragging.enable(); bDica.style.display = 'none'; lPrevF.setLatLngs([]); lPrev.setLatLngs([]); lPostes.desenha();
    if (!a.mexeu) {
      // só clicou, com a ferramenta: vale o ponto sob o ponteiro (a alça é grande e pode cobrir um poste vizinho); bem no
      // centro da alça, a ponta dela
      if (e.type === 'pointerup' && doAt) clicaAtivo(e);
      else if (e.type === 'pointerup' && ferr) {
        const [x, y] = abs(e), h = map.project(llPt(a.E), map.getZoom());
        const p = Math.hypot(h.x - x, h.y - y) <= 7 ? a.E : pontoEm(x, y, TOL(e), IMA(e)) || a.E;
        clicaPonto({ i: p.i, q: p.q }, e);
      } else agenda();
      return;
    }
    if (e.type === 'pointerup' && a.plano) {
      const pl = a.plano, nome = pl.cor === 1 ? 'Leve' : pl.cor === 2 ? 'Pesada' : 'Parte';
      if (pl.parte) mudaParte(pl.parte[0], pl.parte[1], false); else aplicaTrocas(pl.trocas);
      aviso(`${nome}: ${pl.sinal === '−' ? 'menos' : 'mais'} ${metros(pl.metros)}` + (pl.mais ? `, mais ${metros(pl.mais)} depois da outra ponta.` : '.'), 'var(--fg)');
    }
    agenda();                                                     // redesenha as alças no lugar certo
  }

  // ---------- botões ----------
  pill.addEventListener('click', e => {
    if (e.target.closest('.fx-x')) desliga(); else if (e.target.closest('#fx-refaz2')) refaz();
    else if (e.target.closest('#fx-parte2')) { setFerr('parte'); resgata(); }
    else if (e.target.closest('#fx-lista2')) listaFS(!fsPainel.classList.contains('aberta'));
    else if (e.target.closest('#fx-ativo2')) {                  // liga o "Do ativo": o painel aparece (a pílula some)
      const foco = document.activeElement === e.target.closest('#fx-ativo2');
      setAt(true);
      if (foco && !toque()) $('fx-ativo').focus({ preventScroll: true }); else resgata();
    }
  });
  dash.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('fx-x')) return desliga();
    if (b.dataset.f) return setFerr(b.dataset.f);
    if (b.id === 'fx-apagar') return setFerr('apagar');
    if (b.id === 'fx-parte') return setFerr('parte');
    if (b.id === 'fx-ativo') return setAt(!doAt);
    if (b.id === 'fx-desfaz') return desfaz();
    if (b.id === 'fx-refaz') return refaz();
    if (b.dataset.rc) return reclassSel(b.dataset.rc);
    if (b.id === 'fx-rc-exp') return ENV.rc.exporta();
    if (b.id === 'fx-rc-desf') { const ok = ENV.rc.desfaz(); rcMsg(ok ? 'Desfeita a última reclassificação.' : 'Nada a desfazer.'); return rcUi(); }
    if (b.id === 'fx-croqui') return croqui();
    if (b.id === 'fx-rel') return relatorio();
    if (b.id === 'fx-relfx') return relatorio('faixa');
    if (b.id === 'fx-salva') return salvaFaixa();
    if (b.id === 'fx-lista') return listaFS(!fsPainel.classList.contains('aberta'));
  });
  // relatório de manutenção: relatorio-manutencao.js só agora (window.__relManut), com o escolhido no mapa
  // (15/12) no mapa (window.__faixaEnv) quem carrega é faixa-no-mapa.js: com o D e a pasta do alimentador aberto
  const carregaRel = () => (ENV && ENV.carregaRel) ? ENV.carregaRel().then(() => { if (!window.__relManut) throw new Error('relatório'); }) : window.__relManut ? Promise.resolve() : new Promise((ok, erro) => {
    const s = document.createElement('script'); s.src = BASE_JS + 'relatorio-manutencao.js?v=' + V_REL;
    s.onload = () => window.__relManut ? ok() : erro(new Error('relatório')); s.onerror = () => erro(new Error('relatório'));
    document.head.append(s);
  });
  async function relatorio(tipo) {
    const e = escolhaGeo();
    if (!e) { aviso('Escolha um trecho (ou uma parte) antes do relatório.'); return; }
    const bt = $(tipo === 'faixa' ? 'fx-relfx' : 'fx-rel'); bt.disabled = true;
    try { await carregaRel(); await (tipo === 'faixa' ? window.__relManut.abreFaixa(e) : window.__relManut.abre(e)); }
    catch (err) { aviso(`Não foi possível abrir o relatório de ${tipo === 'faixa' ? 'faixa' : 'manutenção'}.`); }
    finally { bt.disabled = false; }
  }
  // o escolhido para o relatório: nomes dos trechos, os em parte, metros e, de cada vão, as sequências de pedaços dentro
  // da escolha ([vão, fração inicial, fração final])
  function escolhaGeo() {
    if (!sel.size) return null;
    const runs = [], parte = {}; let m = 0;
    for (const i of selV) {
      const n = np[i], o = off[i];
      for (let j = 0; j < n;) { const x = excl[o + j]; let k = j + 1; while (k < n && excl[o + k] === x) k++; if (!x) { runs.push([i, j / n, k / n]); m += (k - j) * mpp(i); } j = k; }
    }
    for (const t of sel) if (nEx[t]) parte[T[t].nome] = true;
    return runs.length ? { nomes: [...sel].sort((a, b) => a - b).map(t => T[t].nome), parte, m, runs } : null;
  }
  // croqui: o do painel com os trechos escolhidos e o marcado no mapa no mesmo croqui (Leve = Expedita, Pesada =
  // Convencional; croqui-rascunho.js, que nas páginas de rascunho entra no lugar do croqui.js)
  async function croqui() {
    if (ENV && ENV.carregaCroqui) { try { await ENV.carregaCroqui(); } catch (e) { /* cai no aviso abaixo */ } }
    if (!window.__croqui) { aviso('O croqui não está disponível nesta página.'); return; }
    const a = croquiSel();
    if (!a) { aviso('Escolha um trecho (ou uma parte) antes de baixar o croqui.'); return; }
    const bt = $('fx-croqui'); bt.disabled = true;
    try { await window.__croqui(a.nomes, a.misto); } finally { bt.disabled = false; }
  }
  // o que vai para o croqui: só os trechos escolhidos (e, dos que estão em parte, só a parte); com Leve/Pesada marcado, o
  // croqui misto com os km marcados. Também o Downloads › "Croqui da faixa" com o modo ligado (croqui-rascunho.js), que
  // antes saía com o alimentador inteiro (pedido do usuário: "teria que ser só nos selecionados")
  function croquiSel() {
    if (!sel.size) return null;
    const t = totais(), nomes = [...sel].sort((a, b) => a - b).map(i => T[i].nome);
    // soma dos pedaços arredondada uma vez só, no metro (o 1e-6 só absorve o erro de ponto flutuante de um x,5 m exato)
    const km3 = m => Math.round(m + 1e-6) / 1000;
    return { nomes, misto: { leve: km3(t.leve), pesada: km3(t.pesada), marcas: t.leve || t.pesada ? marcados() : null, parte: partes() } };
  }
  // os trechos escolhidos em parte, para o croqui: nome → { m: metros da parte, segs: [[lat, lon], [lat, lon]] de cada
  // sequência de pedaços dentro dela num vão }; null sem nenhum
  function partes() {
    const r = {}; let tem = false;
    for (const t of sel) {
      if (!nEx[t]) continue;
      const o = r[T[t].nome] = { m: 0, segs: [] }; tem = true;
      for (const i of vaosDe[t]) {
        const n = np[i], b = off[i];
        for (let j = 0; j < n;) { const x = excl[b + j]; let k = j + 1; while (k < n && excl[b + k] === x) k++; if (!x) { o.segs.push([llPt({ i, q: j }), llPt({ i, q: k })]); o.m += (k - j) * mpp(i); } j = k; }
      }
      o.m = Math.round(o.m * 1000) / 1000;
    }
    return tem ? r : null;
  }
  // o marcado nos trechos escolhidos, para o KMZ do croqui: por cor, [[lat, lon] do começo, [lat, lon] do fim] de cada
  // sequência de pedaços da mesma cor num vão
  function marcados() {
    const r = { leve: [], pesada: [] };
    for (const i of selV) {
      const n = np[i], o = off[i];
      for (let j = 0; j < n;) {
        const m = mk(o + j);
        let k = j + 1;
        while (k < n && mk(o + k) === m) k++;
        if (m) r[m === 1 ? 'leve' : 'pesada'].push([llPt({ i, q: j }), llPt({ i, q: k })]);
        j = k;
      }
    }
    return r;
  }

  // ---------- faixas salvas (no navegador) ----------
  const AL_COD = (D.meta && D.meta.al) || '', CH_FS = 'argos-faixas-salvas', CH_FS_VER = 'argos-faixas-salvas-ver';
  const leFS = () => { try { const x = JSON.parse(localStorage.getItem(CH_FS) || '[]'); return Array.isArray(x) ? x.filter(f => f && f.id && f.al) : []; } catch (e) { return []; } };
  const gravaFS = l => { try { localStorage.setItem(CH_FS, JSON.stringify(l)); return true; } catch (e) { return false; } };
  let verFS = true;
  try { verFS = localStorage.getItem(CH_FS_VER) !== '0'; } catch (e) { /* sem armazenamento */ }
  let aberta = null, salvoEm = null;                              // a salva que está aberta para editar e o retrato dela ao abrir/salvar
  const dd = n => String(n).padStart(2, '0');
  const dataTxt = iso => { const d = new Date(iso); return `${dd(d.getDate())}/${dd(d.getMonth() + 1)}`; };
  const horaTxt = iso => { const d = new Date(iso); return `${dd(d.getHours())}:${dd(d.getMinutes())}`; };
  const hojeD = () => { const d = new Date(); return `${d.getFullYear()}-${dd(d.getMonth() + 1)}-${dd(d.getDate())}`; };
  const diaDe = iso => { const d = new Date(iso); return `${d.getFullYear()}-${dd(d.getMonth() + 1)}-${dd(d.getDate())}`; };
  const r6 = x => Math.round(x * 1e6) / 1e6;
  // segmentos → linhas contínuas (menos pontos guardados): segue de ponta em ponta enquanto o ponto liga só dois segmentos
  function linhasDe(segs) {
    const kp = ll => ll[0].toFixed(6) + ',' + ll[1].toFixed(6), viz = new Map(), usado = new Uint8Array(segs.length), out = [];
    segs.forEach((sg, j) => sg.forEach(ll => { const c = kp(ll); if (viz.has(c)) viz.get(c).push(j); else viz.set(c, [j]); }));
    const anda = (c, j) => {
      const l = [];
      while (j !== null && !usado[j]) {
        usado[j] = 1;
        const sg = segs[j], o = kp(sg[0]) === c ? 1 : 0;
        if (!l.length) l.push(sg[1 - o]);
        l.push(sg[o]); c = kp(sg[o]);
        const prox = viz.get(c).filter(x => !usado[x]);
        j = viz.get(c).length === 2 && prox.length === 1 ? prox[0] : null;
      }
      return l.map(ll => [r6(ll[0]), r6(ll[1])]);
    };
    viz.forEach((js, c) => { if (js.length !== 2) js.forEach(j => { if (!usado[j]) out.push(anda(c, j)); }); });
    segs.forEach((sg, j) => { if (!usado[j]) out.push(anda(kp(sg[0]), j)); });
    return out;
  }
  // o escolhido e o marcado agora: por vão (id e postes, para achar de novo), as sequências de pedaços dentro da escolha com a
  // marca (0 só escolhido, 1 leve, 2 pesada), em frações do vão; e as linhas de cada marca para o mapa
  function retrato() {
    if (!sel.size) return null;
    const runs = [], segs = [[], [], []];
    for (const i of selV) {
      const n = np[i], o = off[i], v = V[i];
      for (let j = 0; j < n;) {
        const x = excl[o + j], m = marca[o + j]; let k = j + 1;
        while (k < n && excl[o + k] === x && marca[o + k] === m) k++;
        if (!x) { runs.push([String(v[5]), String(v[6]), String(v[7]), +(j / n).toFixed(6), +(k / n).toFixed(6), m]); segs[m].push([llPt({ i, q: j }), llPt({ i, q: k })]); }
        j = k;
      }
    }
    const t = totais(), nomes = [...sel].sort((a, b) => a - b).map(i => T[i].nome), parte = [...sel].filter(i => nEx[i]).map(i => T[i].nome);
    return { trechos: nomes, parte, runs, km: { l: +(t.leve / 1000).toFixed(3), p: +(t.pesada / 1000).toFixed(3), t: +((t.leve + t.pesada + t.falta) / 1000).toFixed(3) },
      geo: { s: linhasDe(segs[0]), l: linhasDe(segs[1]), p: linhasDe(segs[2]) } };
  }
  const chaveR = r => r ? JSON.stringify(r.runs) : '';
  const mudouDesdeSalvo = () => sel.size > 0 && chaveR(retrato()) !== salvoEm;
  const nomePadrao = r => `${AL_COD} · ${r.trechos.length > 3 ? r.trechos.length + ' trechos' : r.trechos.join(', ')} · ${dataTxt(new Date().toISOString())} ${horaTxt(new Date().toISOString())}`;
  // pede o nome numa caixa (Enter salva, Esc cancela); devolve o nome ou null
  function pedeNome(padrao) {
    return new Promise(ok => {
      const dlg = document.createElement('dialog'); dlg.className = 'fx-nome';
      dlg.innerHTML = `<form method="dialog"><h3>Salvar faixa</h3><p>Fica neste navegador e aparece no mapa, em qualquer alimentador, enquanto o Ctrl+M estiver ligado.</p>
        <input name="n" maxlength="80" autocomplete="off" aria-label="Nome da faixa"><div class="ac"><button value="nao" type="button">Cancelar</button><button value="ok">Salvar</button></div></form>`;
      document.body.append(dlg);
      const f = dlg.querySelector('form'), inp = f.n;
      inp.value = padrao;
      let r = null;
      f.addEventListener('submit', e => { e.preventDefault(); r = inp.value.trim() || padrao; dlg.close(); });
      dlg.querySelector('[value=nao]').addEventListener('click', () => dlg.close());
      dlg.addEventListener('close', () => { dlg.remove(); ok(r); resgata(); });
      dlg.showModal(); inp.select();
    });
  }
  // salva o escolhido: atualiza a aberta (mesmo alimentador) ou cria uma nova (com nome); sem pergunta (auto), nome padrão
  async function salvaFaixa(auto) {
    const r = retrato();
    if (!r) { aviso('Escolha um trecho (ou uma parte) antes de salvar.'); return null; }
    const l = leFS(), agora = new Date().toISOString();
    let f = aberta && l.find(x => x.id === aberta);
    if (f) Object.assign(f, r, { atualizado: agora });
    else {
      const nome = auto ? nomePadrao(r) : await pedeNome(nomePadrao(r));
      if (nome === null) return null;
      f = Object.assign({ v: 1, id: 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), nome, al: AL_COD, criado: agora, atualizado: agora }, r);
      l.push(f);
    }
    if (!gravaFS(l)) { aviso('Não consegui salvar: o navegador está sem espaço (ou bloqueou o armazenamento).'); return null; }
    aberta = f.id; salvoEm = chaveR(r);
    aviso(`Faixa salva: ${f.nome}.`, 'var(--fg)');
    desenhaFS(); listaFS(); return f;
  }
  // volta uma salva deste alimentador para a escolha (substitui a de agora)
  function restaura(f, semZoom) {
    const porId = new Map(), porPar = new Map();
    V.forEach((v, i) => { porId.set(String(v[5]), i); porPar.set(v[6] + '|' + v[7], [i, false]); porPar.set(v[7] + '|' + v[6], [i, true]); });
    tiraPend(); ini = null; ferr = null; doAt = false;
    sel.clear(); excl.fill(0); nEx.fill(0); marca.fill(0); undo.length = 0; redo.length = 0;
    const tr = new Set(), inc = [];
    let faltou = 0;
    for (const [id, p6, p7, t0, t1, m] of f.runs || []) {
      let i = porId.get(String(id)), inv = false;
      if (i === undefined || String(V[i][6]) !== p6 || String(V[i][7]) !== p7) { const x = porPar.get(p6 + '|' + p7); if (!x) { faltou++; continue; } [i, inv] = x; }
      const a = inv ? 1 - t1 : t0, b = inv ? 1 - t0 : t1;
      tr.add(V[i][4]); inc.push([i, Math.round(a * np[i]), Math.round(b * np[i]), m]);
    }
    tr.forEach(t => sel.add(t));
    const parte = new Set(f.parte || []);
    for (const t of tr) if (parte.has(T[t].nome)) for (const i of vaosDe[t]) for (let q = off[i]; q < off[i + 1]; q++) { excl[q] = 1; nEx[t]++; }
    for (const [i, a, b, m] of inc) for (let q = off[i] + a; q < off[i] + b; q++) { if (excl[q]) { excl[q] = 0; nEx[V[i][4]]--; } marca[q] = m; }
    aberta = f.id; muda(); aplicaFerr();
    salvoEm = chaveR(retrato());
    desenhaFS(); listaFS();
    const lls = (f.geo ? [...f.geo.s, ...f.geo.l, ...f.geo.p] : []).flat();
    if (lls.length && !semZoom) enquadra([[lls[0], lls[lls.length - 1]], ...lls.map(ll => [ll, ll])].slice(0, 2000));
    aviso(faltou ? `Faixa aberta: ${f.nome} (${faltou} pedaço(s) não estão mais na rede de hoje).` : `Faixa aberta: ${f.nome}.`, 'var(--fg)');
  }
  // ---------- no mapa: as salvas de qualquer alimentador (menos a aberta, que já está à vista no modo) ----------
  painel('faixa-salvas', 449);
  map.getPane('faixa-salvas').style.pointerEvents = 'none';
  const lFS = L.layerGroup(), rendFS = L.canvas({ pane: 'faixa-salvas' });
  function desenhaFS() {
    lFS.clearLayers();
    if (!ativo || !verFS) return;
    const st = { renderer: rendFS, pane: 'faixa-salvas', interactive: false, lineCap: 'round', lineJoin: 'round' };
    for (const f of leFS()) {
      if (f.id === aberta && f.al === AL_COD) continue;
      const g = f.geo || {}, tudo = [...(g.s || []), ...(g.l || []), ...(g.p || [])];
      if (!tudo.length) continue;
      L.polyline(tudo, Object.assign({}, st, { color: '#0b1220', weight: 9, opacity: .55 })).addTo(lFS);
      if ((g.s || []).length) L.polyline(g.s, Object.assign({}, st, { color: '#e2e8f0', weight: 4.5, opacity: .9, dashArray: '2 7' })).addTo(lFS);
      if ((g.l || []).length) L.polyline(g.l, Object.assign({}, st, { color: COR[1], weight: 5, opacity: .85, dashArray: '10 6' })).addTo(lFS);
      if ((g.p || []).length) L.polyline(g.p, Object.assign({}, st, { color: COR[2], weight: 5, opacity: .85, dashArray: '10 6' })).addTo(lFS);
      const meio = tudo[Math.floor(tudo.length / 2)], ll = meio[Math.floor(meio.length / 2)];
      L.tooltip({ permanent: true, direction: 'top', className: 'fs-rot', interactive: false, pane: 'faixa-salvas' }).setLatLng(ll)
        .setContent(`${esc(f.nome)} · ${dataTxt(f.atualizado || f.criado)}`).addTo(lFS);
    }
  }
  const esc = x => String(x ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // ---------- a lista ----------
  const fsPainel = document.createElement('section');
  fsPainel.className = 'fx-salvas'; fsPainel.setAttribute('aria-label', 'Faixas salvas');
  fsPainel.innerHTML = `<header><h3>Faixas salvas</h3><button type="button" class="fs-nova" title="Tirar a escolha e começar outra faixa (a de agora, se mudou, é salva antes)">Nova</button>
    <button type="button" class="fx-ic fs-x" aria-label="Fechar a lista">✕</button></header>
    <div class="fs-op"><label><input type="checkbox" class="fs-ver"> Mostrar no mapa</label><span class="fs-n"></span></div>
    <div class="fs-lista"></div>
    <div class="fs-pe"><button type="button" class="fs-exp" title="Baixar as faixas salvas num arquivo (para levar a outro computador)">Exportar</button><button type="button" class="fs-imp" title="Juntar as faixas de um arquivo exportado">Importar</button><input type="file" accept=".json,application/json" hidden></div>`;
  const fsLista = fsPainel.querySelector('.fs-lista'), fsVer = fsPainel.querySelector('.fs-ver');
  fsVer.checked = verFS;
  function listaFS(abre) {
    if (abre !== undefined) {
      fsPainel.classList.toggle('aberta', !!abre && ativo);
      [pill.querySelector('#fx-lista2'), $('fx-lista')].forEach(b => b && b.setAttribute('aria-expanded', String(!!abre)));
    }
    const l = leFS().sort((a, b) => (b.atualizado || b.criado).localeCompare(a.atualizado || a.criado)), hoje = hojeD();
    const n = l.length, b2 = pill.querySelector('#fx-lista2');
    if (b2) { if (n) b2.dataset.n = n; else delete b2.dataset.n; }
    if (!fsPainel.classList.contains('aberta')) return;
    fsPainel.querySelector('.fs-n').textContent = n ? `${n} faixa${n > 1 ? 's' : ''} · neste navegador` : '';
    const item = f => {
      const aqui = f.al === AL_COD, k = f.km || {};
      return `<div class="fs-it${f.id === aberta && aqui ? ' atual' : ''}" data-id="${esc(f.id)}"><b>${esc(f.nome)}</b>
        <small>${diaDe(f.atualizado || f.criado) === hoje ? horaTxt(f.atualizado || f.criado) : dataTxt(f.atualizado || f.criado) + ' ' + horaTxt(f.atualizado || f.criado)} · ${esc(f.al)} · ${esc((f.trechos || []).slice(0, 6).join(', '))}${(f.trechos || []).length > 6 ? '…' : ''}</small>
        <span class="fs-km"><span style="--c:${COR[1]}"><i></i>${km((k.l || 0) * 1000)}</span><span style="--c:${COR[2]}"><i></i>${km((k.p || 0) * 1000)}</span><span>${km((k.t || 0) * 1000)} km</span></span>
        <span class="fs-ac"><button type="button" data-a="abre">${aqui ? (f.id === aberta ? 'Aberta' : 'Abrir') : 'Abrir no ' + esc(f.al)}</button><button type="button" data-a="ver">Ver</button><button type="button" data-a="apaga" class="perigo">Apagar</button></span></div>`;
    };
    const hj = l.filter(f => diaDe(f.atualizado || f.criado) === hoje), ant = l.filter(f => diaDe(f.atualizado || f.criado) !== hoje);
    fsLista.innerHTML = !n ? '<p class="fs-vazio">Nenhuma faixa salva ainda. Escolha os trechos, marque Leve/Pesada e toque em Salvar (o disquete do painel).</p>' :
      (hj.length ? '<h4>Hoje</h4>' + hj.map(item).join('') : '<h4>Hoje</h4><p class="fs-vazio">Nenhuma hoje.</p>') + (ant.length ? '<h4>Anteriores</h4>' + ant.map(item).join('') : '');
  }
  fsPainel.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('fs-x')) return listaFS(false);
    if (b.classList.contains('fs-nova')) {
      if (mudouDesdeSalvo()) await salvaFaixa(true);
      tiraPend(); sel.clear(); excl.fill(0); nEx.fill(0); marca.fill(0); undo.length = 0; redo.length = 0; ini = null;
      aberta = null; salvoEm = null; muda(); desenhaFS(); listaFS(); aviso('Escolha os trechos da nova faixa.', 'var(--fg)'); return;
    }
    if (b.classList.contains('fs-exp')) {
      const blob = new Blob([JSON.stringify({ argos: 'faixas-salvas', v: 1, faixas: leFS() }, null, 1)], { type: 'application/json' }), a = document.createElement('a');
      const d = new Date(); a.href = URL.createObjectURL(blob); a.download = `faixas-salvas-argos-${d.getFullYear()}${dd(d.getMonth() + 1)}${dd(d.getDate())}.json`;
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); return;
    }
    if (b.classList.contains('fs-imp')) return fsPainel.querySelector('input[type=file]').click();
    const it = b.closest('.fs-it'), f = it && leFS().find(x => x.id === it.dataset.id);
    if (!f) return;
    if (b.dataset.a === 'abre') {
      if (f.al !== AL_COD) { if (mudouDesdeSalvo()) await salvaFaixa(true); if (ENV && ENV.abreOutro) ENV.abreOutro(f.al, f.id); else location.href = `../${encodeURIComponent(f.al)}/?modo=faixa&faixa=${encodeURIComponent(f.id)}`; return; }
      if (f.id !== aberta || mudouDesdeSalvo()) { if (mudouDesdeSalvo() && aberta !== f.id) await salvaFaixa(true); restaura(f); }
      return;
    }
    if (b.dataset.a === 'ver') { const lls = [...(f.geo.s || []), ...(f.geo.l || []), ...(f.geo.p || [])].flat(); if (lls.length) enquadra(lls.map(ll => [ll, ll])); return; }
    if (b.dataset.a === 'apaga') {
      if (!b.classList.contains('confirma')) { b.classList.add('confirma'); b.textContent = 'Confirmar'; setTimeout(() => { if (b.isConnected) { b.classList.remove('confirma'); b.textContent = 'Apagar'; } }, 3000); return; }
      gravaFS(leFS().filter(x => x.id !== f.id));
      if (aberta === f.id) { aberta = null; salvoEm = null; }
      desenhaFS(); listaFS(); aviso(`Faixa apagada: ${f.nome}.`, 'var(--fg)');
    }
  });
  fsVer.addEventListener('change', () => { verFS = fsVer.checked; try { localStorage.setItem(CH_FS_VER, verFS ? '1' : '0'); } catch (e) { /* */ } desenhaFS(); });
  fsPainel.querySelector('input[type=file]').addEventListener('change', async e => {
    const arq = e.target.files && e.target.files[0]; e.target.value = '';
    if (!arq) return;
    try {
      const j = JSON.parse(await arq.text()), novas = (Array.isArray(j) ? j : j.faixas || []).filter(f => f && f.id && f.al && Array.isArray(f.runs));
      const l = leFS(), por = new Map(l.map(f => [f.id, f]));
      let n = 0;
      novas.forEach(f => { const x = por.get(f.id); if (!x || (f.atualizado || '') > (x.atualizado || '')) { por.set(f.id, f); n++; } });
      if (!gravaFS([...por.values()])) throw new Error('sem espaço');
      desenhaFS(); listaFS(); aviso(`${n} faixa(s) importada(s).`, 'var(--fg)');
    } catch (err) { aviso('Arquivo de faixas inválido.'); }
  });
  naJanela(window, 'storage', e => { if (e.key === CH_FS) { desenhaFS(); listaFS(); } });   // outra aba salvou
  // ---------- rede de outro alimentador no modo ----------
  const vizEm = e => { const V2 = window.__vizinhos; if (!V2 || !V2.em) return null; const p = map.mouseEventToContainerPoint(e), c = V2.em(p.x, p.y); return c && c !== AL_COD ? c : null; };
  const fsOutro = document.createElement('div'); fsOutro.className = 'fx-outro'; fsOutro.setAttribute('role', 'dialog');
  const fechaOutro = () => { fsOutro.style.display = 'none'; };
  function outroAl(e) {
    const cod = vizEm(e);
    if (!cod) { fechaOutro(); return; }
    const r = box.getBoundingClientRect(), tem = sel.size > 0;
    fsOutro.innerHTML = `<b>${esc(cod)}</b><small>Outro alimentador. ${tem ? 'A faixa daqui fica salva e aparece no mapa dele.' : 'Abre a página dele já no Ctrl+M.'}</small><button type="button">Abrir no Ctrl+M</button>`;
    fsOutro.style.cssText = `display:block;left:${Math.max(8, Math.min(e.clientX - r.left + 10, r.width - 270))}px;top:${Math.max(8, Math.min(e.clientY - r.top + 10, r.height - 130))}px`;
    fsOutro.querySelector('button').onclick = async () => {
      if (mudouDesdeSalvo()) { const f = await salvaFaixa(true); if (!f) return; }
      if (ENV && ENV.abreOutro) ENV.abreOutro(cod); else location.href = `../${encodeURIComponent(cod)}/?modo=faixa`;
    };
  }
  noMapa('movestart zoomstart', fechaOutro);

  // ---------- ligar e desligar ----------
  const kb = navigator.keyboard;
  // o foco estava num botão que some (Tela cheia, lápis, ✕ do painel mínimo): vai para o mapa, não se perde
  const resgata = () => requestAnimationFrame(() => { const a = document.activeElement; if (!a || a === document.body || !a.getClientRects().length) mc.focus({ preventScroll: true }); });
  entrada.addEventListener('click', () => liga());
  entrada2.addEventListener('click', () => liga('manut'));
  // modo manutenção: o relatório embutido no painel (relatorio-manutencao.js, carregado agora) e as marcas no mapa
  let manut = false, pmn = null, pmPede = 0;
  const textoPilula = () => { const sp = pill.querySelector('span'); if (sp) sp.textContent = manut ? (grosso ? 'Toque nos trechos' : 'Clique nos trechos do relatório de manutenção') : (grosso ? 'Toque nos trechos' : 'Clique nos trechos'); };
  async function poeModo(m) {
    manut = m === 'manut';
    box.classList.toggle('fx-manut', manut); textoPilula();
    if (manut) {
      if (ferr === 'leve' || ferr === 'pesada' || ferr === 'apagar') ferr = null;
      tiraPend(); listaFS(false);
      const eu = ++pmPede;
      try {
        await carregaRel();
        if (eu !== pmPede || !manut || !ativo) return;
        if (!pmn) pmn = await window.__relManut.painel($('fx-mn'), () => escolhaGeo());
        if (eu !== pmPede || !manut || !ativo) { if (pmn) { pmn.fecha(); pmn = null; } return; }
        pmn.atualiza();
      } catch (err) { aviso('Não foi possível abrir o relatório de manutenção.'); }
    } else if (pmn) { pmPede++; pmn.fecha(); pmn = null; }
    aplicaFerr(); ui();
  }
  naJanela(window, 'faixa-sel', () => { if (manut && pmn) pmn.atualiza(); });
  function liga(modo) {
    if (ativo) { if ((modo === 'manut') !== manut) poeModo(modo); return; }
    ativo = true;
    // 1) visualização normal dos trechos: desliga as camadas (Faixa, Inspeção…) e guarda quais eram, para religar ao sair
    // (a NAE fica como está: ela é o rótulo dos trechos, parte da visualização normal)
    camadasDesligadas = [...document.querySelectorAll('#ctl-camadas .ctl-card > button')].filter(b => b.getAttribute('aria-pressed') === 'true' && !b.classList.contains('ctl-nae'));
    camadasDesligadas.forEach(b => b.click());
    map.closePopup();
    if (window.__limpar) window.__limpar();                      // sem o trecho escolhido do jeito normal por baixo
    // 2) sempre em tela cheia (o fx-modo vai antes: com ele a tela cheia não abre o painel lateral sozinha); se o
    //    painel lateral estava aberto, fecha e guarda, para reabrir ao sair (se ainda em tela cheia)
    box.classList.add('fx-modo');
    if (window.__telaCheia && !document.body.classList.contains('tela-cheia')) { window.__telaCheia(); entrouTC = true; }
    gavAberta = document.body.classList.contains('tc-gaveta');
    if (gavAberta && window.__gaveta) window.__gaveta(false);
    // na tela cheia do navegador o Esc é dele (sairia da tela cheia e do modo): com o Esc preso ele vem para cá (tira o poste
    // inicial, solta a ferramenta, sai do modo) e segurar o Esc sai da tela cheia (Chrome/Edge; nos outros o Esc sai do modo)
    if (kb && kb.lock) kb.lock(['Escape']).catch(() => {});
    camadas.forEach(l => l.addTo(map));
    box.append(fsPainel, fsOutro); lFS.addTo(map); desenhaFS(); listaFS();
    map.doubleClickZoom.disable();
    ferr = null; ini = null; doAt = false; pend = null; sobA = null;
    refazSelV();
    desenha(); desenhaPend(); aplicaFerr(); resgata(); rotulosSel(); window.dispatchEvent(new Event('faixa-sel'));
    poeModo(modo);
    if (modo !== 'manut') poeAjuda();
    if (ENV && ENV.ligou) ENV.ligou();
  }
  function desliga() {
    if (!ativo) return;
    tiraAjuda();
    tiraPend();                                                   // a faixa pendente some (o que foi marcado fica guardado)
    cancelaArrasto(); ativo = false; ferr = null; ini = null; sob = null; doAt = false; sobA = null; lAlcas.clearLayers(); rotulosSel();
    box.classList.remove('fx-modo', 'fx-tem', 'fx-ferr'); mc.style.cursor = '';
    camadas.forEach(l => l.remove()); tIni.remove(); tFim.remove(); tPend.remove();
    lFS.remove(); listaFS(false); fechaOutro();
    if (pmn) { pmPede++; pmn.fecha(); pmn = null; } manut = false; box.classList.remove('fx-manut'); textoPilula();
    if (kb && kb.unlock) kb.unlock();
    map.dragging.enable(); map.doubleClickZoom.enable();
    bDica.style.display = 'none';
    camadasDesligadas.forEach(b => { if (b.getAttribute('aria-pressed') !== 'true') b.click(); }); camadasDesligadas = [];
    const tc = document.body.classList.contains('tela-cheia');
    if (entrouTC) { entrouTC = false; if (tc && window.__telaCheia) window.__telaCheia(); }
    else if (gavAberta && tc && !document.body.classList.contains('tc-gaveta')) {   // já estava em tela cheia: o painel lateral volta
      if (window.__gaveta) window.__gaveta(true);
    }
    gavAberta = false; resgata(); window.dispatchEvent(new Event('faixa-sel'));
    if (ENV && ENV.saiu) ENV.saiu();
  }
  // o modo só existe em tela cheia: saiu dela (botão Tela cheia, Esc do navegador…) com o modo ligado, sai do modo também
  const _mo = new MutationObserver(ms => {
    if (!ativo || document.body.classList.contains('tela-cheia') || !ms.some(m => /\btela-cheia\b/.test(m.oldValue || ''))) return;
    entrouTC = false; gavAberta = false; desliga();
  }).observe(document.body, { attributes: true, attributeFilter: ['class'], attributeOldValue: true });
  _fim.push(() => _mo.disconnect());

  // ---------- teclado ----------
  const editavel = t => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  naJanela(window, 'keydown', e => {
    if (!ENV && e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey && (e.key === 'm' || e.key === 'M')) {
      if (document.querySelector('dialog[open]')) return;          // com uma caixa aberta (menu, croqui) o modo não liga por baixo dela
      e.preventDefault(); e.stopPropagation(); ativo && !manut ? desliga() : liga(); return;   // no modo manutenção, troca para a faixa
    }
    if (!ENV && e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey && (e.key === 'i' || e.key === 'I')) {   // modo manutenção
      if (document.querySelector('dialog[open]')) return;
      e.preventDefault(); e.stopPropagation(); ativo && manut ? desliga() : liga('manut'); return;
    }
    if (!ativo || document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape') {
      if (e.repeat) { e.preventDefault(); e.stopImmediatePropagation(); return; }   // segurar o Esc não corre a fila toda
      if (arrasto) { e.preventDefault(); e.stopImmediatePropagation(); cancelaArrasto(); return; }   // no meio do arrasto: só cancela
      // o que está aberto por cima fecha antes: a barra/listas do olho (lupa-painel.js cuida) e o painel lateral
      if (document.querySelector('.mapbox>.barra-busca:not(.lp-fechada)') || [...document.querySelectorAll('.lp-drop,.lp-fdrop,.lp-sug,#mes-lista')].some(x => !x.hidden && x.getClientRects().length)) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (fsOutro.style.display === 'block') fechaOutro();
      else if (fsPainel.classList.contains('aberta')) listaFS(false);
      else if (document.body.classList.contains('tc-gaveta') && window.__gaveta) window.__gaveta(false);
      else if (pend) tiraPend(); else if (ini !== null) tiraIni(); else if (ferr || doAt) { ferr = null; doAt = false; aplicaFerr(); } else desliga();
      return;
    }
    if (editavel(e.target)) return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.code === 'KeyZ' || e.code === 'KeyY')) {   // Ctrl+Z desfaz a última alteração; Ctrl+Shift+Z / Ctrl+Y refaz
      e.preventDefault(); e.stopPropagation();
      if (e.code === 'KeyY' || e.shiftKey) refaz(); else desfaz();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'a') { e.preventDefault(); if (!e.repeat) setAt(!doAt); return; }   // "Do ativo": também sem trecho escolhido (o do ativo entra)
    const f = (manut ? { s: 'parte' } : { l: 'leve', p: 'pesada', b: 'apagar', s: 'parte' })[k];
    if (f && (sel.size || f === 'parte' || (doAt && f !== 'apagar'))) { e.preventDefault(); if (!e.repeat || f !== 'parte') setFerr(f); }
  }, true);

  // ---------- "Do ativo" pelo código, pela busca do olho e pelo link ----------
  // mostra a faixa inteira fora do painel (no PC à direita dele; no celular, acima)
  function enquadra(segs) {
    if (!segs || !segs.length) return;
    const b = L.latLngBounds(segs.flat());
    requestAnimationFrame(() => {
      const mr = box.getBoundingClientRect(), dr = dash.getBoundingClientRect(), lado = dr.width && mr.width - dr.width > 420;
      map.fitBounds(b, { paddingTopLeft: [lado ? dr.right - mr.left + 24 : 24, 64], paddingBottomRight: [24, !lado && dr.height ? mr.bottom - dr.top + 16 : 24], maxZoom: 17 });
    });
  }
  // código digitado no campo (Enter): como um clique no ativo (com Leve ou Pesada escolhido marca; sem, fica pendente)
  async function vaiCodigo(txt) {
    txt = String(txt || '').trim(); if (!txt) return false;
    let A = acha(txt);
    if (!A && !window.ATIVOS) { await cargaAtivos(); A = acha(txt); }   // transformador: o ativos.js ainda não tinha chegado
    if (!ativo) return false;
    if (!A) { aviso(`Não achei ${txt} neste alimentador.`); return false; }
    setAt(true);
    const ok = usaAtivo(A);
    if (ok) enquadra(faixaDe(A).segs);
    return ok;
  }
  const campo = $('fx-cod');
  // achou: o campo esvazia (o código fica no começo da faixa) e o foco vai para o mapa, para o L e o P valerem em seguida
  campo.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    vaiCodigo(campo.value).then(ok => { if (!ok) return; campo.value = ''; if (document.activeElement === campo) mc.focus({ preventScroll: true }); });
  });
  // busca do olho ("Faixa a partir daqui") e link: liga o modo com a faixa do ativo pendente, pedindo Leve ou Pesada.
  // x: código ou {cod, ll, tr} (ll e tr valem para o ativo que não está nas listas da página)
  async function doAtivo(x) {
    if (!ativo) liga();
    if (!ativo) return false;
    setAt(true);
    let A = acha(x);
    if (!A && !window.ATIVOS) { await cargaAtivos(); A = acha(x); }
    if (!ativo) return false;
    if (!A) { aviso('Esse ativo não está na rede deste alimentador.'); return false; }
    if (!usaAtivo(A, true)) return false;
    enquadra(pend ? pend.segs : faixaDe(A).segs);
    return true;
  }

  // entrada pelo menu ☰ (Croqui de limpeza de faixa, menu.js): a página do alimentador com ?modo=faixa (ou a faixa-rascunho.html
  // de antes, com o aviso no alto) já abre no modo; o botão do aviso ([data-faixa-abre]) também liga. Sem gesto do usuário a tela cheia do navegador é
  // recusada e o mapa cobre a janela (telacheia.js), com o mesmo modo.
  document.querySelectorAll('[data-faixa-abre]').forEach(b => b.addEventListener('click', () => liga()));
  if (!ENV && /[?&]modo=manut(&|$)/.test(location.search)) {
    const vaiM = () => setTimeout(() => { if (!ativo) liga('manut'); }, 0);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', vaiM); else vaiM();
  }
  if (!ENV && /[?&]modo=faixa(&|$)/.test(location.search)) {
    const de = new URLSearchParams(location.search).get('de');   // ?modo=faixa&de=<código>: já com a faixa do ativo
    const qf = new URLSearchParams(location.search).get('faixa');   // ?modo=faixa&faixa=<id>: abre a faixa salva
    const vai = () => setTimeout(() => {
      if (de) doAtivo(de); else if (!ativo) liga();
      const f = qf && leFS().find(x => x.id === qf && x.al === AL_COD);
      if (f && ativo) { const r = () => restaura(f); if (window.__al && window.__al.rede) window.__al.rede.then(() => setTimeout(r, 0)); else r(); }
    }, 0);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', vai); else vai();
  }

  // "Dados" › Downloads › Faixa (extras.js): botão visível que liga o modo, antes do "Croqui da faixa" (o modo termina nele)
  if (window.__baixar && window.__baixar.botao) {
    const b = window.__baixar.botao('faixa', 'Limpeza de faixa · marcar no mapa', () => liga(),
      'Escolher os trechos e marcar a faixa leve e pesada no mapa, depois baixar o croqui (atalho: Ctrl+M)');
    const ic = b.querySelector('svg');
    if (ic) { ic.setAttribute('viewBox', '0 0 24 24'); ic.innerHTML = '<path d="M4 20l3-1 11-11-2-2L5 17zM14 6l2 2"/>'; }
    b.parentNode.prepend(b);
  }

  // acha: o ativo na rede ({trecho, cod, nome}) ou null (a busca do olho só mostra o "Faixa a partir daqui" quando acha);
  // faixa: a faixa do ativo até o fim do trecho (testes)
  const resumo = A => A && { trecho: T[A.t].nome, cod: A.cod, nome: A.nome, ponto: chavePt(A.P) };
  function destroy() {
    desliga(); clearTimeout(tAviso); tAviso = 0; cancelAnimationFrame(quadro); quadro = 0; _fim.forEach(f => { try { f(); } catch (e) { /* já saiu */ } });
    [pill, dash, entrada, entrada2, ajuda, bDica, fsPainel, fsOutro, css].forEach(n => n && n.remove());
    if (window.__rotuloFixo && String(window.__rotuloFixo).indexOf('sel.has') >= 0) delete window.__rotuloFixo;
    if (window.__faixa && window.__faixa.destroy === destroy) delete window.__faixa;
  }
  window.__faixa = { destroy, liga, desliga, ativo: () => ativo, sel: () => [...sel].map(i => T[i].nome), totais, marca, np, off, ferr: () => ferr, desfeitos: () => undo.length, inicio: () => ini,
    doAtivo, acha: x => resumo(acha(x)), doAt: () => doAt, excl, partes, croquiSel, escolhaGeo, relatorio, manut: () => manut, painelManut: () => pmn, salvaFaixa, restaura: (id, semZoom) => { const f = leFS().find(x => x.id === id); if (f) restaura(f, semZoom); return !!f; }, salvas: leFS,
    // (04/12) escolhe o trecho do vão k (o clique que trocou de alimentador, faixa-no-mapa.js)
    escolheVao: k => { if (!(k >= 0 && k < V.length)) return false; const ti = V[k][4]; if (!sel.has(ti)) { sel.add(ti); guarda({ t: ti }); muda(); } return true; }, aberta: () => aberta, listaFS,
    parte: () => Object.fromEntries([...sel].map(t => [T[t].nome, nEx[t] ? pedT[t] - nEx[t] : -1])),
    faixa: x => { const A = acha(x), F = A && faixaDe(A); return A && Object.assign(resumo(A), { m: F.m, pedacos: F.qs.length, vaos: F.segs.length }); },
    pendente: () => pend && Object.assign(resumo(pend), { m: pend.m, pedacos: pend.qs.length }) };
})();
