// Solicitações de limpeza de faixa do app no satélite (pedido do dono, 02/12/2026: "na visão Faixa, um botãozinho bem
// resumido Solicitações: mostrar/ocultar, filtro por prioridade e por classe; clicar abre um cartão com os detalhes; as
// improcedentes numa área separada, fora do mapa, com exportar CSV para conferência").
// - Dados: dados/solicitacoes-app.json (gis/solicitacoes_app.py, da planilha "SOLICITAÇÕES APP"): cada solicitação com o
//   ativo inicial (a), os finais (b), o trecho pela rede do alimentador (t: polilinhas do Google, 1e-5 grau) e imp = 1
//   nas improcedentes (Contratada = NÃO: a planilha não tem coluna de procedência). Baixado no 1º uso.
// - O botão fica na coluna da esquerda do satélite com a camada Faixa ligada (também no alimentador aberto no modo Faixa,
//   o Ctrl+M); mapa-sat-to.js cria (ARGOS_SOL.cria) e liga/desliga (mostra).
// - No mapa (canvas próprio, pane st-sol): um quadradinho na cor da prioridade no ativo inicial de cada solicitação
//   procedente que passa nos filtros, maior de perto (zoom 11+) para clicar fácil (o ímã pega o quadradinho inteiro).
//   (04/12/2026, pedido do dono: "deixa pra aparecer o trecho que foi solicitado só quando eu clicar na solicitação") o
//   trecho tracejado (A → B, na cor da prioridade) aparece SÓ da solicitação clicada, junto com o cartão (popup), e some ao
//   fechar o cartão ou escolher outra (sem trecho na rede: a reta pontilhada entre os ativos, avisada no cartão). Antes, de
//   perto, todas desenhavam o trecho e poluíam o mapa.
// - Improcedentes: a aba delas lista todas (fora do mapa; "mostrar no mapa" põe por cima, em cinza), cada uma vai ao
//   lugar dela, e "Exportar CSV" baixa a lista (separador ;, UTF-8 com BOM, para o Excel).
// - Escolhas guardadas neste navegador (sol-cfg): ligado, prioridades e classes.
(function () {
  'use strict';
  if (window.ARGOS_SOL) return;
  const PRI = ['Emergencial', 'Alta', 'Programável', 'Baixa'];
  const PRI_COR = { Emergencial: '#dc2626', Alta: '#f97316', 'Programável': '#38bdf8', Baixa: '#a3a3a3' };
  const CLS = ['T1', 'T2', 'T3'], CLS_COR = { T1: '#3b82f6', T2: '#22c55e', T3: '#facc15' };
  const Z_TR = 11, IMP_COR = '#9ca3af';
  // o meio lado do quadradinho (px) pelo zoom: de perto maior, para acertar o clique
  const raioQuad = z => (z >= 13 ? 8 : z >= Z_TR ? 7 : z >= 9 ? 5 : 4.5);
  const NF0 = new Intl.NumberFormat('pt-BR'), NF1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
  const CSS = '.st-solw{width:min(300px,calc(100vw - 40px));color:var(--vidro-fg,#f3f4f4);background:var(--vidro,rgba(15,20,23,.86));-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);' +
    'border:1px solid var(--vidro-borda,rgba(255,255,255,.12));border-radius:var(--r2,10px);box-shadow:var(--sh-vidro,0 2px 8px rgb(0 0 0 / .35));font:500 12.5px/1.35 var(--f-body,sans-serif);box-sizing:border-box}' +
    '.st-solw[hidden]{display:none}.st-solw{position:relative;z-index:6}.sol-h{display:flex;align-items:stretch;min-height:40px}' +
    '.sol-t{all:unset;box-sizing:border-box;flex:1;min-width:0;display:flex;align-items:center;gap:8px;padding:0 6px 0 12px;cursor:pointer;font:600 13px var(--f-body,sans-serif)}' +
    '.sol-b{all:unset;box-sizing:border-box;display:flex;align-items:center;justify-content:center;width:40px;flex:none;cursor:pointer}' +
    '.sol-t:focus-visible,.sol-b:focus-visible,.sol-p button:focus-visible,.sol-p input:focus-visible{outline:2px solid var(--foco-mapa,#fde047);outline-offset:1px}' +
    '.sol-t i{flex:none;width:10px;height:10px;border-radius:2px;background:#f97316;box-shadow:0 0 0 2px #0b0f14,0 0 0 3px #fff}.sol-t[aria-pressed="false"] i{background:transparent;box-shadow:0 0 0 2px #0b0f14,0 0 0 3px rgb(255 255 255 / .75)}' +
    '.sol-t em{margin-left:auto;font-style:normal;font-weight:500;color:rgb(243 244 244 / .7)}.sol-t[aria-pressed="false"]{color:rgb(243 244 244 / .65)}' +
    '.sol-b svg{width:17px!important;height:17px!important;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;opacity:.85}.sol-b:hover,.sol-b[aria-expanded="true"]{background:rgb(255 255 255 / .12);border-radius:0 var(--r2,10px) var(--r2,10px) 0}' +
    '.sol-p{position:absolute;left:0;top:calc(100% + 4px);z-index:30;box-sizing:border-box;width:min(340px,calc(100vw - 24px));display:grid;gap:8px;padding:10px;border:1px solid var(--vidro-borda,rgba(255,255,255,.12));border-radius:var(--r2,10px);background:rgba(15,20,23,.97);box-shadow:var(--sh-vidro,0 4px 16px rgb(0 0 0 / .5));max-height:var(--sol-max,min(60vh,520px));overflow:auto;overscroll-behavior:contain}.sol-p[hidden]{display:none}' +
    '.sol-cfg{display:grid;gap:8px;margin-top:4px;padding-top:10px;border-top:1px solid rgb(255 255 255 / .16)}.sol-cfg>b{font:700 10.5px var(--f-body,sans-serif);letter-spacing:.07em;text-transform:uppercase;color:rgb(243 244 244 / .6)}' +
    '.sol-l{display:flex;flex-wrap:wrap;gap:4px;align-items:center}.sol-l>b{width:100%;font:700 10.5px var(--f-body,sans-serif);letter-spacing:.07em;text-transform:uppercase;color:rgb(243 244 244 / .6)}' +
    '.sol-f{display:inline-flex;align-items:center;gap:5px;min-height:28px;padding:0 8px;border:0;border-radius:7px;background:rgb(255 255 255 / .07);color:inherit;font:600 12px var(--f-body,sans-serif);cursor:pointer}' +
    '.sol-f i{width:9px;height:9px;border-radius:2px;background:var(--c)}.sol-f small{font-weight:500;color:rgb(243 244 244 / .65)}' +
    '.sol-f[aria-pressed="false"]{opacity:.45;text-decoration:line-through}.sol-f:hover{background:rgb(255 255 255 / .13)}' +
    '.sol-tabs{display:flex;gap:2px;padding:3px;border-radius:9px;background:rgb(255 255 255 / .06)}.sol-tabs button{flex:1;min-height:30px;border:0;border-radius:7px;background:none;color:rgb(243 244 244 / .75);font:600 12px var(--f-body,sans-serif);cursor:pointer}' +
    '.sol-tabs button[aria-selected="true"]{background:var(--accent,#f08a5d);color:var(--on-accent,#14181b)}' +
    '.sol-sw{display:flex;align-items:center;gap:8px;font-weight:600}.sol-sw input{width:16px;height:16px;accent-color:var(--accent,#f08a5d)}' +
    '.sol-ls{display:grid;gap:3px;margin:0;padding:0;list-style:none}.sol-ls button{all:unset;box-sizing:border-box;display:grid;grid-template-columns:auto 1fr auto;gap:2px 8px;width:100%;padding:6px 8px;border-radius:7px;background:rgb(255 255 255 / .04);cursor:pointer}' +
    '.sol-ls button:hover{background:rgb(255 255 255 / .1)}.sol-ls i{width:9px;height:9px;margin-top:3px;border-radius:2px;background:var(--c)}.sol-ls small{grid-column:2/4;color:rgb(243 244 244 / .65)}' +
    '.sol-ls b{font:600 12px var(--f-mono,monospace)}.sol-ls em{font-style:normal;color:rgb(243 244 244 / .7)}' +
    '.sol-x{min-height:32px;padding:0 10px;border:0;border-radius:8px;background:var(--accent,#f08a5d);color:var(--on-accent,#14181b);font:600 12px var(--f-body,sans-serif);cursor:pointer}' +
    '.sol-n{margin:0;color:rgb(243 244 244 / .65);font-size:11.5px}' +
    '.sol-pop .leaflet-popup-content-wrapper{background:#14181b;color:#f3f4f4;border-radius:10px;box-shadow:0 4px 16px #000a}.sol-pop .leaflet-popup-tip{background:#14181b}' +
    '.sol-pop .leaflet-popup-content{margin:12px 14px;font:500 12.5px/1.4 var(--f-body,sans-serif);min-width:220px;max-width:min(320px,70vw)}.sol-pop a.leaflet-popup-close-button{color:#fff}' +
    '.sol-c h4{margin:0 0 6px;font:700 13px var(--f-body,sans-serif)}.sol-c h4 span{display:inline-block;margin-right:6px;padding:2px 6px;border-radius:5px;background:var(--c);color:#111;font-size:11px}' +
    '.sol-c dl{display:grid;grid-template-columns:auto 1fr;gap:2px 10px;margin:0}.sol-c dt{font:600 10.5px/1.6 var(--f-body,sans-serif);letter-spacing:.05em;text-transform:uppercase;color:rgb(243 244 244 / .55)}.sol-c dd{margin:0}' +
    '.sol-c p{margin:6px 0 0;padding:6px 8px;border-radius:7px;background:rgb(255 255 255 / .06);white-space:pre-wrap;max-height:140px;overflow:auto}.sol-c .sol-av{color:#fcd34d;font-size:11.5px}';

  // a polilinha do Google (1e-5 grau) → [[lat, lon], ...]
  function decodifica(s) {
    const out = [];
    let la = 0, lo = 0, i = 0;
    while (i < s.length) {
      let v = 0, sh = 0, b;
      do { b = s.charCodeAt(i++) - 63; v |= (b & 31) << sh; sh += 5; } while (b >= 32);
      la += v & 1 ? ~(v >> 1) : v >> 1;
      v = 0; sh = 0;
      do { b = s.charCodeAt(i++) - 63; v |= (b & 31) << sh; sh += 5; } while (b >= 32);
      lo += v & 1 ? ~(v >> 1) : v >> 1;
      out.push([la / 1e5, lo / 1e5]);
    }
    return out;
  }

  function cria(ctx) {
    const { map, L, RAIZ, el } = ctx;
    const esc = ctx.esc || (s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])));
    const br = d => (d ? d.slice(0, 10).split('-').reverse().join('/') : '');
    if (!document.getElementById('sol-css')) { const s = document.createElement('style'); s.id = 'sol-css'; s.textContent = CSS; document.head.append(s); }
    // escolhas guardadas
    const cfg = (() => { try { return Object.assign({ on: true, pri: PRI.slice(), cls: CLS.slice(), impMapa: false }, JSON.parse(localStorage.getItem('sol-cfg') || '{}')); } catch (e) { return { on: true, pri: PRI.slice(), cls: CLS.slice(), impMapa: false }; } })();
    const grava = () => { try { localStorage.setItem('sol-cfg', JSON.stringify(cfg)); } catch (e) { /* sem armazenamento */ } };
    let S = null, carregou = null, aberto = false, aba = 'mapa', visivel = false, sel = null;
    let camada = null, realce = null, pop = null, cfgBloco = null;
    let ultLista = [], idx = null;                                // (ímã: os itens à vista e o índice em grade)
    const marcas = new Map();                                     // (n da solicitação → quadradinho)
    if (!map.getPane('st-sol')) { const p = map.createPane('st-sol'); p.style.zIndex = 645; }
    const rend = L.canvas({ pane: 'st-sol', padding: 0.2 });
    // o quadradinho (no canvas do Leaflet: o clique e o mouse do Leaflet valem)
    const Quad = L.CircleMarker.extend({
      _updatePath() {
        const R = this._renderer, x = R && R._ctx;
        if (!x || !R._drawing || this._empty()) return;      // (só dentro do redesenho do canvas, como o _updateCircle)
        const p = this._point, r = this._radius, o = this.options;
        x.beginPath(); x.rect(p.x - r - 2, p.y - r - 2, 2 * r + 4, 2 * r + 4); x.fillStyle = '#0b0f14'; x.globalAlpha = o.opacity; x.fill();
        x.beginPath(); x.rect(p.x - r, p.y - r, 2 * r, 2 * r); x.fillStyle = '#fff'; x.fill();
        x.beginPath(); x.rect(p.x - r + 1.6, p.y - r + 1.6, 2 * r - 3.2, 2 * r - 3.2); x.fillStyle = o.fillColor; x.fill();
        x.globalAlpha = 1;
      },
    });

    const carrega = () => carregou || (carregou = fetch(RAIZ + 'dados/solicitacoes-app.json', { cache: 'no-cache' })
      .then(r => { if (!r.ok) throw new Error('solicitacoes-app.json ' + r.status); return r.json(); })
      .then(j => { S = j; S.s.forEach(o => { o.ll = o.a || (o.b && o.b[0]) || null; }); return S; })
      .catch(e => { carregou = null; throw e; }));
    const passa = o => !o.imp && cfg.pri.includes(PRI.includes(o.p) ? o.p : 'Baixa') && cfg.cls.includes(CLS.includes(o.c) ? o.c : 'T3');
    const corDe = o => (o.imp ? IMP_COR : PRI_COR[o.p] || PRI_COR.Baixa);

    function pintaBotao() {
      const n = S ? S.s.filter(passa).length : null;
      // (04/12) o quadradinho e o nome ligam e desligam as solicitações no mapa (cheio = no mapa, vazio = fora; guardado no
      // navegador); a setinha só abre e fecha o painel de filtros
      el.innerHTML = `<div class="sol-h"><button type="button" class="sol-t" aria-pressed="${cfg.on}" title="${cfg.on ? 'Tirar as solicitações do mapa' : 'Mostrar as solicitações no mapa'} (planilha SOLICITAÇÕES APP)">` +
        `<i aria-hidden="true"></i>Solicitações<em>${n === null ? (carregou ? '…' : '') : NF0.format(n) + (cfg.on ? '' : ' · ocultas')}</em></button>` +
        `<button type="button" class="sol-b" aria-expanded="${aberto}" aria-controls="sol-p" aria-haspopup="true" aria-label="Filtros das solicitações e configurações da faixa" title="Filtros das solicitações e configurações da faixa">` +
        '<svg viewBox="0 0 24 24" aria-hidden="true" style="width:17px!important;height:17px!important;min-height:0!important;flex:none"><path d="M4 7h9M17 7h3M4 17h3M11 17h9M4 12h16"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg></button></div><div class="sol-p" id="sol-p"' + (aberto ? '' : ' hidden') + '></div>';
      if (aberto) pintaPainel();
    }
    function conta(f) { const c = {}; if (S) for (const o of S.s) if (!o.imp) { const k = f(o); c[k] = (c[k] || 0) + 1; } return c; }
    function pintaPainel() {
      const p = el.querySelector('.sol-p');
      if (!p) return;
      if (!S) { p.innerHTML = `<p class="sol-n">${carregou ? 'carregando as solicitações…' : 'as solicitações não carregaram'}</p>`; return; }
      const imps = S.s.filter(o => o.imp), cp = conta(o => (PRI.includes(o.p) ? o.p : 'Baixa')), cc = conta(o => (CLS.includes(o.c) ? o.c : 'T3'));
      const tabs = `<div class="sol-tabs" role="tablist"><button type="button" role="tab" data-sol-aba="mapa" aria-selected="${aba === 'mapa'}">No mapa</button>` +
        `<button type="button" role="tab" data-sol-aba="imp" aria-selected="${aba === 'imp'}">Improcedentes (${NF0.format(imps.length)})</button></div>`;
      if (aba === 'mapa') {
        p.innerHTML = tabs + `<label class="sol-sw"><input type="checkbox" data-sol="on"${cfg.on ? ' checked' : ''}> Mostrar no mapa</label>` +
          `<div class="sol-l" role="group" aria-label="Prioridade"><b>Prioridade</b>${PRI.map(k => `<button type="button" class="sol-f" data-sol-pri="${k}" aria-pressed="${cfg.pri.includes(k)}" style="--c:${PRI_COR[k]}"><i></i>${k}<small>${NF0.format(cp[k] || 0)}</small></button>`).join('')}</div>` +
          `<div class="sol-l" role="group" aria-label="Classe do trecho"><b>Classe</b>${CLS.map(k => `<button type="button" class="sol-f" data-sol-cls="${k}" aria-pressed="${cfg.cls.includes(k)}" style="--c:${CLS_COR[k]}"><i></i>${k}<small>${NF0.format(cc[k] || 0)}</small></button>`).join('')}</div>` +
          `<p class="sol-n">${NF0.format(S.s.filter(passa).length)} de ${NF0.format(S.total - S.improcedentes)} procedentes · o quadradinho é o ativo inicial; clique nele para ver o trecho solicitado (tracejado) e o cartão. ${NF0.format(S.loc.trecho)} com o trecho pela rede, as outras só pelos ativos.</p>`;
        // (05/12, pedido do dono) as Configurações da faixa no mesmo menu (prazo de vencimento T1/T2/T3 e abrir alimentador)
        if (ctx.config) {
          if (!cfgBloco) { cfgBloco = document.createElement('div'); cfgBloco.className = 'sol-cfg'; cfgBloco.innerHTML = '<b>Configurações da faixa</b>'; cfgBloco.append(ctx.config()); }
          p.append(cfgBloco);
        }
      } else {
        imps.sort((a, b) => String(b.d).localeCompare(String(a.d)));
        p.innerHTML = tabs + `<p class="sol-n">Improcedentes: <b>Contratada = NÃO</b> na planilha (não há coluna de procedência). Ficam fora do mapa.</p>` +
          `<div class="sol-l"><button type="button" class="sol-x" data-sol="csv">Exportar CSV</button><label class="sol-sw"><input type="checkbox" data-sol="impmapa"${cfg.impMapa ? ' checked' : ''}> mostrar no mapa</label></div>` +
          `<ol class="sol-ls">${imps.map(o => `<li><button type="button" data-sol-i="${o.i}" title="Ir à solicitação ${o.i}"><i style="--c:${PRI_COR[o.p] || IMP_COR}"></i><b>${esc(o.al || 'sem alimentador')}</b><em>${br(o.d)}</em>` +
            `<small>${esc(o.p || '')} · ${esc(o.c || '')}${o.km != null ? ' · ' + NF1.format(o.km) + ' km' : ''}${o.os ? ' · ' + esc(o.os) : ''}${o.ll ? '' : ' · sem lugar'}</small></button></li>`).join('')}</ol>`;
      }
    }
    el.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.classList.contains('sol-t')) { liga(!cfg.on); foco('.sol-t'); return; }
      if (b.classList.contains('sol-b')) { aberto = !aberto; if (aberto && !S) carrega().then(() => { pintaBotao(); desenha(); }, () => pintaBotao()); pintaBotao(); foco('.sol-b'); ctx.mudou && ctx.mudou(); return; }
      if (b.dataset.solAba) { aba = b.dataset.solAba; pintaPainel(); foco(`[data-sol-aba="${aba}"]`); return; }
      if (b.dataset.solPri) { troca(cfg.pri, b.dataset.solPri); grava(); pintaBotao(); desenha(); foco(`[data-sol-pri="${b.dataset.solPri}"]`); return; }
      if (b.dataset.solCls) { troca(cfg.cls, b.dataset.solCls); grava(); pintaBotao(); desenha(); foco(`[data-sol-cls="${b.dataset.solCls}"]`); return; }
      if (b.dataset.sol === 'csv') { csv(); return; }
      if (b.dataset.solI) { const o = S && S.s.find(x => x.i === +b.dataset.solI); if (o) vai(o); }
    });
    el.addEventListener('change', e => {
      const t = e.target;
      if (t.dataset.sol === 'on') { liga(t.checked); foco('[data-sol="on"]'); }
      else if (t.dataset.sol === 'impmapa') { cfg.impMapa = t.checked; grava(); desenha(); }
    });
    // (05/12) o menu fecha sozinho ~400 ms depois de o mouse sair dele; no toque, ao tocar fora
    if (ctx.autoFecha) ctx.autoFecha([el], () => aberto, () => { aberto = false; pintaBotao(); ctx.mudou && ctx.mudou(); });
    // liga ou desliga as solicitações no mapa (o quadradinho do cabeçalho e a caixa "Mostrar no mapa" do painel)
    function liga(on) {
      cfg.on = !!on; grava(); pintaBotao(); desenha();
      if (!cfg.on && sel && !sel.imp && pop) map.closePopup(pop);
    }
    const troca = (l, k) => { const i = l.indexOf(k); if (i >= 0) l.splice(i, 1); else l.push(k); };
    const foco = s => { const f = el.querySelector(s); if (f) f.focus({ preventScroll: true }); };

    // ---------- no mapa ----------
    function tira() { if (camada) { camada.remove(); camada = null; } ultLista = []; idx = null; marcas.clear(); }
    function desenha() {
      tira();
      if (!visivel || !S) return;
      const lista = S.s.filter(o => o.ll && ((cfg.on && passa(o)) || (o.imp && cfg.impMapa)));
      const r = raioQuad(map.getZoom());
      ultLista = lista; idx = null; marcas.clear();
      camada = L.layerGroup(lista.map(o => {
        const m = new Quad(o.ll, { renderer: rend, pane: 'st-sol', radius: r, fillColor: corDe(o), opacity: o.imp ? 0.85 : 1, bubblingMouseEvents: false });
        marcas.set(o.i, m);
        m.bindTooltip(`#${o.i} · ${esc(o.p)} · ${esc(o.c)} · ${esc(o.al)}${o.imp ? ' · improcedente' : ''}`, { direction: 'top', offset: [0, -6] });
        m.on('click', e => { L.DomEvent.stopPropagation(e); abre(o, m.getLatLng()); });
        return m;
      })).addTo(map);
      // (04/12) o trecho de cada solicitação não é mais desenhado aqui: só o da clicada (abre → realce)
    }
    map.on('zoomend moveend', () => { if (visivel && S) { clearTimeout(desenha.t); desenha.t = setTimeout(desenha, 60); } });
    // o cartão (popup) e o trecho da solicitação: tracejado na cor da prioridade (com um fio escuro por baixo, para não se
    // confundir com as linhas contínuas da situação da faixa) e um anel no quadradinho dela; só enquanto o cartão está aberto
    function abre(o, ll) {
      tiraRealce();
      sel = o;
      const linhas = o.t ? (o.tl || (o.tl = o.t.map(decodifica))) : (o.a && o.b && o.b.length ? o.b.map(b => [o.a, b]) : null);
      const ls = [];
      if (linhas) {
        ls.push(L.polyline(linhas, { renderer: rend, pane: 'st-sol', color: '#0b0f14', weight: 9, opacity: 0.7, interactive: false }),
          L.polyline(linhas, { renderer: rend, pane: 'st-sol', color: corDe(o), weight: 5, opacity: 1, dashArray: o.t ? '12 8' : '3 9', lineCap: o.t ? 'butt' : 'round', interactive: false }));
      }
      if (o.ll) ls.push(L.circleMarker(o.ll, { renderer: rend, pane: 'st-sol', radius: raioQuad(map.getZoom()) + 7, color: '#ffffff', weight: 2.5, opacity: 0.95, fill: false, interactive: false }));
      if (ls.length) realce = L.layerGroup(ls).addTo(map);
      const loc = { trecho: `trecho pela rede do alimentador: ${o.tm != null ? NF1.format(o.tm) + ' km' : ''}`, pontos: 'sem o trecho na rede: a reta liga os ativos (aproximado)',
        inicio: 'só o ativo inicial foi achado na base', fim: 'só o ativo final foi achado na base', sem: 'nenhum dos ativos foi achado na base' }[o.loc] || '';
      const html = `<div class="sol-c"><h4><span style="--c:${corDe(o)}">${esc(o.p || 'sem prioridade')}</span>Solicitação #${o.i}${o.imp ? ' · improcedente' : ''}</h4><dl>` +
        `<dt>Data</dt><dd>${br(o.d) || '—'}</dd><dt>Alimentador</dt><dd>${esc(o.al || '—')}</dd><dt>Classe</dt><dd>${esc(o.c || '—')}</dd>` +
        `<dt>Km previsto</dt><dd>${o.km != null ? NF1.format(o.km) + ' km' : '—'}</dd><dt>Depto.</dt><dd>${esc(o.dep || '—')}</dd>` +
        `<dt>OS</dt><dd>${esc(o.os || '—')}</dd><dt>Contratada</dt><dd>${esc(o.ctr || '—')}</dd>` +
        `<dt>Ativos</dt><dd>${esc(o.ai || '?')} → ${esc(o.af || '?')}</dd><dt>Local</dt><dd>${esc([o.reg, o.polo].filter(Boolean).join(' · ') || '—')}</dd></dl>` +
        (o.info ? `<p>${esc(o.info)}</p>` : '') + `<div class="sol-av">${esc(loc)}</div></div>`;
      if (!pop) pop = L.popup({ className: 'sol-pop', autoPanPadding: [24, 24], maxWidth: 340 }).on('remove', () => { tiraRealce(); sel = null; avisaLeg(); });
      pop.setLatLng(ll || o.ll).setContent(html).openOn(map);
      avisaLeg();
    }
    function tiraRealce() { if (realce) { realce.remove(); realce = null; } }
    const avisaLeg = () => { if (ctx.legenda) { try { ctx.legenda(); } catch (e) { /* (a legenda é de quem chamou) */ } } };
    function vai(o) {
      if (!o.ll) return;
      if (o.imp && !cfg.impMapa) { cfg.impMapa = true; grava(); pintaPainel(); }
      map.setView(o.ll, Math.max(map.getZoom(), 14), { animate: false });
      desenha();
      abre(o, L.latLng(o.ll));
    }
    // ---------- ímã (ima.js): o quadradinho mais perto do mouse, dentro do raio do zoom ----------
    // Índice em grade (px do mundo no zoom de agora: o arrasto não o invalida) dos quadradinhos; refeito só quando o desenho
    // muda (desenha) ou o zoom muda, na 1ª consulta depois disso. (04/12) Só os quadradinhos: o trecho não fica mais no mapa.
    // A distância conta da BORDA do quadradinho (de perto ele é grande: clicar em qualquer ponto dele vale) e a folga da fonte
    // soma o meio lado ao raio do ímã.
    function montaIdx() {
      const t0 = performance.now(), z = map.getZoom(), IMA = window.ARGOS_IMA, g = new IMA.Grade(48), it = [];
      for (const o of ultLista) { const p = map.project(o.ll, z); g.ponto(p.x, p.y, it.length); it.push({ o, x1: p.x, y1: p.y }); }
      g.fim(it.length);
      idx = { z, g, it, r: raioQuad(z) + 2 };
      IMA.montagem('sol', performance.now() - t0, it.length);
    }
    const fonteIma = {
      nome: 'sol', bonus: 10, exclusivo: true,
      get folga() { return raioQuad(map.getZoom()) + 2; },
      achar(ctx) {
        if (!visivel || !S || !camada || map._animatingZoom) return null;
        if (!idx || idx.z !== map.getZoom()) montaIdx();
        const w = map.getPixelOrigin().add(map.containerPointToLayerPoint(ctx.cp)), rq = idx.r;
        let mi = -1, md = Infinity;
        idx.g.consulta(w.x, w.y, ctx.r + rq, i => {
          const e = idx.it[i], d = Math.hypot(w.x - e.x1, w.y - e.y1);
          if (d < md) { md = d; mi = i; }
        });
        if (mi < 0) return null;
        const e = idx.it[mi], o = e.o;
        // dentro do quadradinho (com a borda escura) vale 0; fora, a distância até a borda mais o meio lado (a folga da fonte
        // devolve o meio lado: o ímã fica com o raio dele em volta do quadradinho inteiro)
        const dx = Math.max(0, Math.abs(w.x - e.x1) - rq), dy = Math.max(0, Math.abs(w.y - e.y1) - rq), dq = Math.hypot(dx, dy);
        return { id: 's' + o.i, o, d: dq ? dq + rq : 0, pos: map.layerPointToContainerPoint(L.point(e.x1, e.y1).subtract(map.getPixelOrigin())) };
      },
      realca(h) {
        for (const m of marcas.values()) if (m.isTooltipOpen && m.isTooltipOpen()) m.closeTooltip();
        if (!h) return;
        const m = marcas.get(h.o.i);
        if (m) m.openTooltip();
      },
      abre(h) { abre(h.o, L.latLng(h.o.ll)); },
    };
    if (window.ARGOS_IMA) window.ARGOS_IMA.registra(map, fonteIma);

    // CSV das improcedentes (separador ; e BOM: abre certo no Excel em português)
    function csv() {
      if (!S) return;
      const cab = ['n', 'data', 'prioridade', 'classe', 'km_previsto', 'alimentador', 'regional', 'polo', 'departamento', 'num_os', 'contratada', 'ativo_inicial', 'ativo_final', 'lat', 'lon', 'localizacao', 'informacoes'];
      const q = v => { const s = v == null ? '' : String(v); return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
      const ls = S.s.filter(o => o.imp).map(o => [o.i, br(o.d), o.p, o.c, o.km == null ? '' : String(o.km).replace('.', ','), o.al, o.reg, o.polo, o.dep, o.os, o.ctr, o.ai, o.af,
        o.ll ? String(o.ll[0]).replace('.', ',') : '', o.ll ? String(o.ll[1]).replace('.', ',') : '', o.loc, o.info].map(q).join(';'));
      const b = new Blob(['﻿' + [cab.join(';')].concat(ls).join('\r\n')], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = `solicitacoes-improcedentes-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      return ls.length;
    }

    function mostra(sim) {
      sim = !!sim;
      if (sim === visivel && (el.firstChild || !sim)) return;
      visivel = sim;
      if (!sim) { tira(); if (pop) map.closePopup(pop); return; }
      pintaBotao();
      carrega().then(() => { if (!visivel) return; pintaBotao(); desenha(); ctx.mudou && ctx.mudou(); }, () => pintaBotao());
    }
    return {
      mostra,
      esc: () => { if (pop && map.hasLayer(pop)) { map.closePopup(pop); return true; } if (aberto) { aberto = false; pintaBotao(); foco('.sol-b'); return true; } return false; },
      // (testes)
      teste: () => ({ carregado: !!S, total: S ? S.total : 0, imp: S ? S.improcedentes : 0, noMapa: camada ? camada.getLayers().length : 0, trechos: realce ? realce.getLayers().filter(l => !(l instanceof L.CircleMarker)).length / 2 : 0, sel: sel ? sel.i : null, raio: raioQuad(map.getZoom()), cfg: JSON.parse(JSON.stringify(cfg)) }),
      abreI: i => { const o = S && S.s.find(x => x.i === i); if (o) vai(o); return !!o; },
      csv,
    };
  }
  window.ARGOS_SOL = { cria };
})();
