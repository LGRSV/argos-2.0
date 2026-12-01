// Incêndios na camada Queimadas do satélite (pedido do usuário: "quando eu selecionasse a base de incêndios era legal
// aparecer embaixo como incêndios pra filtrar o que é incêndio que mostra no mapa e o que tá na base de ocorrências de
// incêndio da Energisa").
// Com a Queimadas ligada, a legenda de baixo (.st-aviso do mapa-sat-to.js) ganha a seção "Incêndios":
//   - Focos de calor (INPE/FIRMS): os focos de satélite que a Queimadas já mostra (dados/focos/agora.json); liga/desliga
//     por window.ARGOS_FOCOS_OFF + ARGOS_SATMAP.redesenha() (as duas linhas que o mapa-sat-to.js ganhou para isso);
//   - Ocorrências Energisa: as ocorrências de incêndio da base da Energisa (dados/redes/incendios.json, feito por
//     gis/gera_incendios.py a partir das planilhas Incendios_x_Trechos_Argos_<ano>.xlsx), num símbolo próprio (quadrado
//     azul com o raio), com o cartão ao clicar; filtro por ano; as sem localização ficam numa lista, sem ponto.
// Não mexe no mapa-sat-to.js: ouve 'argos-sat-cams' {cams} e 'argos-sat-estado' {estado}, desenha no ARGOS_SATMAP.map().
(function () {
  'use strict';
  if (window.ARGOS_INCENDIOS) return;
  const eu = document.currentScript;
  const ARQ = new URL('../dados/redes/incendios.json', (eu && eu.src) || location.href).href;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const NF = new Intl.NumberFormat('pt-BR');
  const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { /* sem armazenamento */ } return null; };
  const dataBr = s => s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '—';

  // o que está ligado (guardado por quem vê)
  let focosOn = ls('inc-focos') !== '0';
  let energOn = ls('inc-energ') !== '0';
  const anosOff = new Set(String(ls('inc-anos-off') || '').split(',').filter(Boolean).map(Number));
  window.ARGOS_FOCOS_OFF = false;                          // (só vale com a seção na tela)

  let dados = null, lendo = null, camada = null, secao = null, ligado = false, obs = null;
  const SM = () => window.ARGOS_SATMAP;
  const le = () => lendo || (lendo = fetch(ARQ, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('incendios.json ' + r.status); return r.json(); })
    .then(j => { dados = j; return j; }).catch(e => { lendo = null; throw e; }));

  // ---------------------------------------------------------------- o símbolo (bem diferente da bolinha com a chama)
  const RAIO = 'M13.2 3 6.5 13.2h4.6L10 21l7.5-10.6h-4.7z';
  const simb = px => `<svg class="inc-ic" width="${px}" height="${px}" viewBox="0 0 24 24" aria-hidden="true">` +
    `<rect x="1.5" y="1.5" width="21" height="21" rx="4" fill="#1d4ed8" stroke="#fff" stroke-width="2.2"/><path d="${RAIO}" fill="#fde047"/></svg>`;

  function estilo() {
    if (document.getElementById('inc-estilo')) return;
    const st = document.createElement('style');
    st.id = 'inc-estilo';
    st.textContent =
      '.inc-s{padding-top:5px;margin-top:5px;border-top:1px solid var(--vidro-borda,rgba(255,255,255,.12))}' +
      // (o mapa tem regra geral para svg: o tamanho dos nossos vai com !important)
      'svg.inc-ic{flex:none;display:block;width:var(--inc-px,15px)!important;height:var(--inc-px,15px)!important;min-height:0!important;max-height:none!important;max-width:none!important;margin:0 -1px;overflow:visible}' +
      '.inc-s .ch-ic{flex:none;display:block;width:15px!important;height:15px!important;min-height:0!important;max-height:none!important;margin:0 -1px;overflow:visible}' +
      '.inc-s .lg-g.c1{grid-template-columns:minmax(0,1fr)}' +
      '.inc-anos{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap}.inc-anos>small{font:500 11px/1.2 var(--f-body,sans-serif);color:var(--lg-mute)}' +
      '.inc-anos button[aria-pressed="false"]{text-decoration:line-through;opacity:.7}' +
      '.inc-sem{padding:0 4px 2px;font:500 11.5px/1.3 var(--f-body,sans-serif);color:var(--lg-mute)}' +
      '.inc-sem summary{cursor:pointer}.inc-sem ul{margin:3px 0 0;padding:0 0 0 14px;max-height:110px;overflow:auto}' +
      '.lg-fechada .inc-s .lg-g,.lg-fechada .inc-s .lg-ctl,.lg-fechada .inc-sem{display:none}' +
      '.inc-mk{background:none;border:0}.inc-mk svg.inc-ic{--inc-px:18px;margin:0;filter:drop-shadow(0 1px 1.5px rgba(0,0,0,.6))}.inc-c h4 svg.inc-ic{--inc-px:16px;margin:0}' +
      '.inc-pop .leaflet-popup-content-wrapper{border-radius:10px;background:#11161c;color:#f3f4f4;box-shadow:0 6px 24px rgba(0,0,0,.5)}' +
      '.inc-pop .leaflet-popup-tip{background:#11161c}.inc-pop .leaflet-popup-content{margin:10px 12px;font:13px/1.35 var(--f-body,sans-serif);min-width:240px}' +
      '.inc-pop a.leaflet-popup-close-button{color:#cbd5e1}' +
      '.inc-c h4{display:flex;align-items:center;gap:7px;margin:0 0 6px;font:700 13px/1.2 var(--f-body,sans-serif)}' +
      '.inc-c dl{display:grid;grid-template-columns:auto 1fr;gap:2px 10px;margin:0}.inc-c dt{color:#94a3b8}.inc-c dd{margin:0}' +
      '.inc-c p{margin:7px 0 0;padding-top:6px;border-top:1px solid rgba(255,255,255,.12);white-space:pre-wrap}' +
      '.inc-c small{display:block;margin-top:6px;color:#94a3b8}';
    document.head.append(st);
  }

  // ---------------------------------------------------------------- os pontos da Energisa
  const visiveis = () => (dados ? dados.ocorrencias : []).filter(o => !anosOff.has(o.ano));
  function cartao(o) {
    const linha = (t, v) => v !== '' && v !== null && v !== undefined ? `<dt>${t}</dt><dd>${esc(v)}</dd>` : '';
    return `<div class="inc-c"><h4>${simb(16)}Ocorrência de incêndio · Energisa</h4><dl>` +
      linha('Nº', o.n) + linha('Data', dataBr(o.data)) + linha('Município', o.mun) + linha('Tamanho', o.tam) +
      linha('Clientes interr.', o.cli === null ? '' : NF.format(o.cli)) + linha('Cabo rompido', o.cabo) +
      linha('Alimentador', o.al) + linha('Trecho', o.trecho) + linha('Trafo', o.tr) + '</dl>' +
      (o.danos ? `<p><b>Danos:</b> ${esc(o.danos)}</p>` : '') +
      `<small>Posição ${o.loc === 'trafo' ? 'do trafo' : 'da UC'} na base GIS</small></div>`;
  }
  function desenha() {
    const S = SM(), map = S && S.map && S.map(), L = (S && S.L && S.L()) || window.L;
    if (camada) { camada.remove(); camada = null; }
    if (!ligado || !energOn || !dados || !map || !L) return;
    camada = L.layerGroup();
    const ic = L.divIcon({ className: 'inc-mk', html: simb(18), iconSize: [18, 18], iconAnchor: [9, 9], popupAnchor: [0, -9] });
    for (const o of visiveis()) {
      if (o.la === null || o.lo === null) continue;
      L.marker([o.la, o.lo], { icon: ic, keyboard: false, riseOnHover: true, zIndexOffset: 500 })
        .bindTooltip(`Incêndio Energisa · ${esc(dataBr(o.data))} · ${esc(o.mun)}`, { direction: 'top', offset: [0, -9] })
        .bindPopup(cartao(o), { className: 'inc-pop', maxWidth: 340 })
        .addTo(camada);
    }
    camada.addTo(map);
  }

  // ---------------------------------------------------------------- a seção da legenda
  // os focos que a Queimadas conta agora (a soma das fichas dela, no nível aberto)
  function nFocos() {
    const s = [...document.querySelectorAll('.st-leg .lg-s')].find(x => /queimadas/i.test((x.querySelector('.lg-h b') || {}).textContent || ''));
    if (!s) return null;
    let n = 0;
    s.querySelectorAll('.st-fa em').forEach(e => { n += parseInt(e.textContent.replace(/\D/g, ''), 10) || 0; });
    return s.querySelector('.st-fa em') ? n : null;
  }
  function html() {
    const CH = window.ARGOS_CHAMA, nf = nFocos();
    const vs = visiveis(), com = vs.filter(o => o.la !== null), sem = vs.filter(o => o.la === null);
    const anos = dados ? [...new Set(dados.ocorrencias.map(o => o.ano).filter(Boolean))].sort() : [];
    const ficha = (k, on, ic, nome, num, dica) => `<button type="button" class="st-fa" data-inc="${k}" aria-pressed="${on}" title="${esc(dica)}">` +
      `${ic}<span>${nome}</span>${num !== '' ? `<em>${num}</em>` : ''}</button>`;
    const fichas = ficha('focos', focosOn, CH ? CH.svg(0, 15) : '<i class="bol" style="background:#dc2626"></i>', 'Focos de calor (INPE/FIRMS)', nf === null ? '' : NF.format(nf),
      'Mostrar ou esconder os focos de calor de satélite (INPE e NASA FIRMS)') +
      ficha('energ', energOn, simb(15), 'Ocorrências Energisa', dados ? NF.format(com.length) : (lendo ? '…' : ''),
        'Mostrar ou esconder as ocorrências de incêndio da base da Energisa');
    const ctl = anos.length ? `<span class="inc-anos"><small>Energisa:</small><span class="st-vfx" role="group" aria-label="Anos das ocorrências">` +
      anos.map(a => `<button type="button" data-inc-ano="${a}" aria-pressed="${!anosOff.has(a)}" title="Mostrar ou esconder as ocorrências de ${a}">${a}</button>`).join('') + '</span></span>' : '';
    const semH = sem.length ? `<details class="inc-sem"><summary>${NF.format(sem.length)} sem localização (trafo e UC fora da base GIS)</summary><ul>` +
      sem.map(o => `<li>${esc(o.n)} · ${esc(dataBr(o.data))} · ${esc(o.mun)}</li>`).join('') + '</ul></details>' : '';
    const sub = dados ? 'filtre o que aparece no mapa' : (lendo ? 'carregando as ocorrências…' : 'as ocorrências não carregaram');
    return `<header class="lg-h"><b>Incêndios</b><span class="lg-sub">${sub}</span></header>` +
      (ctl ? `<div class="lg-ctl">${ctl}</div>` : '') + `<div class="lg-g c1">${fichas}</div>` + semH;
  }
  function poeSecao() {
    const aviso = document.querySelector('.st-lgs .st-aviso');
    if (!ligado || !aviso) { tiraSecao(); return; }
    estilo();
    if (!secao) {
      secao = document.createElement('section');
      secao.className = 'lg-s inc-s';
      secao.addEventListener('click', clique);
    }
    const aberto = secao.querySelector('details[open]');
    secao.innerHTML = html();
    if (aberto) { const d = secao.querySelector('details'); if (d) d.open = true; }
    if (secao.parentNode !== aviso || secao.previousElementSibling !== aviso.querySelector('.st-leg')) {
      const leg = aviso.querySelector('.st-leg');
      if (leg) leg.after(secao); else aviso.append(secao);
    }
    // a legenda é refeita a cada mudança (innerHTML do .st-leg): o número dos focos acompanha
    if (!obs) {
      const leg = aviso.querySelector('.st-leg');
      if (leg) {
        obs = new MutationObserver(() => { if (secao && ligado) { const e = secao.querySelector('[data-inc="focos"] em'), n = nFocos(); if (e && n !== null) e.textContent = NF.format(n); else if (!e && n !== null) poeSecao(); } });
        obs.observe(leg, { childList: true, subtree: true, characterData: true });
      }
    }
  }
  function tiraSecao() { if (secao) secao.remove(); }
  function clique(e) {
    const b = e.target.closest('button');
    if (!b) return;
    let foco;
    if (b.dataset.inc === 'focos') { focosOn = !focosOn; ls('inc-focos', focosOn ? '1' : '0'); aplicaFocos(); foco = '[data-inc="focos"]'; }
    else if (b.dataset.inc === 'energ') { energOn = !energOn; ls('inc-energ', energOn ? '1' : '0'); desenha(); foco = '[data-inc="energ"]'; }
    else if (b.dataset.incAno) {
      const a = +b.dataset.incAno;
      if (anosOff.has(a)) anosOff.delete(a); else anosOff.add(a);
      ls('inc-anos-off', [...anosOff].join(','));
      desenha(); foco = `[data-inc-ano="${a}"]`;
    } else return;
    poeSecao();
    const f = secao && secao.querySelector(foco);
    if (f) f.focus({ preventScroll: true });
  }
  function aplicaFocos() {
    const off = ligado && !focosOn;
    if (window.ARGOS_FOCOS_OFF === off) return;
    window.ARGOS_FOCOS_OFF = off;
    const S = SM();
    if (S && S.redesenha) S.redesenha();
  }

  // ---------------------------------------------------------------- liga com a Queimadas
  function sinc() {
    const S = SM();
    const quer = !!(S && S.estado && S.estado() === 'on' && S.cams && S.cams().includes('fogo'));
    if (quer === ligado && (!quer || secao && secao.isConnected)) { if (quer) poeSecao(); return; }
    ligado = quer;
    aplicaFocos();
    if (!quer) { tiraSecao(); desenha(); return; }
    poeSecao();
    if (dados) desenha();
    else le().then(() => { desenha(); poeSecao(); }, () => poeSecao());
  }
  document.addEventListener('argos-sat-cams', () => setTimeout(sinc, 0));
  document.addEventListener('argos-sat-estado', () => setTimeout(sinc, 0));
  if (SM()) setTimeout(sinc, 0);

  window.ARGOS_INCENDIOS = { dados: () => dados, sinc, estado: () => ({ ligado, focosOn, energOn, anosOff: [...anosOff], pontos: camada ? camada.getLayers().length : 0 }) };
})();
