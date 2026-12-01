// Busca de vários ativos de uma vez no mapa (pedido do usuário: "deixa uma opção mais inteligente caso eu queira buscar mais
// de um ativo no mapa").
// - Entrada: colar ou digitar vários códigos (IDs do GIS, postes, UCs, códigos de equipamento, OS, SS — misturados),
//   separados por vírgula, ponto e vírgula, espaço ou quebra de linha, ou colados de uma coluna do Excel. Colar uma lista
//   na barra de busca (busca-ativo.js) já abre aqui; o menu da busca também tem "Buscar vários ativos de uma vez…".
// - Resolução em lote no servidor: POST /api/gis/lote (gis/api_gis.py: separa os códigos e resolve todos numa consulta só;
//   código ambíguo — o mesmo número é poste e UC — fica com o tipo da maioria da lista quando dá, senão pergunta).
// - Mapa: marcadores numerados (a cor do tipo; OS por área aproximada com borda tracejada) e zoom para enquadrar todos.
// - Painel lateral compacto: achado / ambíguo / não achado, filtro, clique leva ao item e abre o cartão (busca-gis.js),
//   remover item, limpar tudo e exportar CSV (Excel: ponto e vírgula, UTF-8 com BOM). A última lista fica guardada neste
//   navegador (reabrir o painel vazio a traz de volta).
(function () {
  const AQUI = (document.currentScript && document.currentScript.src) || location.href;
  const API = (function () { try { return new URL('../api/gis/', AQUI).href; } catch (e) { return '/api/gis/'; } })();
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* sem armazenamento */ } };
  const nf = n => (n || 0).toLocaleString('pt-BR');

  // ---------- separar os códigos (a mesma regra do servidor, separa_lote em gis/api_gis.py; aqui só para contar) ----------
  const RX_OSSS = /(?:\b(?:O\.?\s?S|S\.?\s?S)\b\.?\s*)?(?:[A-Z]{2,6}(?:-[A-Z0-9]{1,6}){1,3}\s*)?\d{1,7}\s*\/\s*\d{2,4}(?!\d)/gi;
  const RX_PRE = /\b(?:O\.?\s?S|S\.?\s?S)\b\.?\s*\d{1,7}(?:\s*[-\s]\s*20\d{2})?(?!\d)/gi;
  const RX_UC = /\b(?:U\.?\s?C|CDC)\b\.?\s*[:#nº°]?\s*\d[\d.-]*/gi;
  const PAL_TIPO = new Set(['uc', 'cdc', 'poste', 'postes', 'trafo', 'transformador', 'tr', 'et', 'religador', 'religadores', 'rl', 'rd', 'regulador',
    'rt', 'rg', 'capacitor', 'bc', 'fusivel', 'fusiveis', 'fu', 'chave', 'chaves', 'cf', 'faca', 'seccionadora', 'ip', 'iluminacao', 'luminaria',
    'lampada', 'torre', 'torres', 'se', 'subestacao', 'subestacoes', 'pe', 'entrega', 'pararaio', 'pararaios', 'pr']);
  const semAcento = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  function separa(texto) {
    const out = [], vistos = new Set();
    String(texto || '').normalize('NFKC').split(/[\r\n\t;,|]+/).forEach(parte => {
      parte = parte.trim();
      if (!parte) return;
      const ach = [];
      [RX_OSSS, RX_PRE, RX_UC].forEach(rx => { parte = parte.replace(rx, (m, ...a) => { ach.push([a[a.length - 2], m.trim().replace(/\s+/g, ' ')]); return ' '.repeat(m.length); }); });
      const pal = [...parte.matchAll(/\S+/g)].map(m => [m.index, m[0].replace(/^[.:()[\]"']+|[.:()[\]"']+$/g, '')]);
      for (let i = 0; i < pal.length; i++) {
        const [ini, p] = pal[i];
        if (PAL_TIPO.has(semAcento(p)) && i + 1 < pal.length && /\d/.test(pal[i + 1][1])) { ach.push([ini, p + ' ' + pal[i + 1][1]]); i++; continue; }
        if (/\d/.test(p) && p.replace(/[^0-9A-Za-z]/g, '').length >= 2) ach.push([ini, p]);
      }
      ach.sort((a, b) => a[0] - b[0]).forEach(([, a]) => { const k = a.toUpperCase(); if (!vistos.has(k)) { vistos.add(k); out.push(a); } });
    });
    return out;
  }
  const conta = t => separa(t).length;

  // ---------- estado ----------
  let itens = [], filtro = '', sel = -1, painel = null, camada = null, map = null, L = null, buscando = 0;
  const GIS = () => window.ARGOS_GIS || null;
  const S = () => window.ARGOS_SATMAP || null;
  const cor = t => (GIS() ? GIS().cor(t) : '#e7eaeb');
  const temLL = it => it && it.lat != null && it.lon != null && isFinite(+it.lat) && isFinite(+it.lon);
  const guarda = () => lsSet('argos-lote', itens.length ? JSON.stringify(itens.slice(0, 500)) : null);
  const espera = (cond, ms) => new Promise(res => { const t0 = Date.now(); (function v() { if (cond()) res(true); else if (Date.now() - t0 > ms) res(false); else setTimeout(v, 100); })(); });
  async function satPronto() {
    const s = S();
    if (!s) return false;
    if (s.estado() !== 'on') { s.abre(); if (!(await espera(() => s.estado() === 'on' && s.map(), 20000))) return false; }
    if (map !== s.map()) {
      map = s.map(); L = s.L();
      if (!map.getPane('gis-lote')) { const p = map.createPane('gis-lote'); p.style.zIndex = 650; }
      camada = L.layerGroup().addTo(map);
    }
    return true;
  }

  // ---------- painel ----------
  function caixa() {
    if (painel && painel.isConnected) return painel;
    const s = S(), pai = s && s.map() ? s.map().getContainer().parentNode : document.body;
    painel = document.createElement('aside');
    painel.className = 'lote';
    painel.setAttribute('aria-label', 'Vários ativos no mapa');
    painel.innerHTML = `<header><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="6" r="2.2"/><circle cx="17" cy="8" r="2.2"/><circle cx="9" cy="17" r="2.2"/><path d="M14 14.5h7M17.5 11v7"/></svg>` +
      `<div><b>Vários ativos</b><span class="lote-res" aria-live="polite"></span></div>` +
      `<button type="button" class="lote-min" aria-expanded="true" title="Recolher / abrir a lista">▾</button><button type="button" class="gis-x lote-x" aria-label="Fechar">×</button></header>` +
      `<div class="lote-corpo"><div class="lote-ent"><label class="vh" for="lote-txt">Códigos</label>` +
      `<textarea id="lote-txt" rows="3" spellcheck="false" placeholder="Cole ou digite os códigos: IDs do GIS, postes, UCs, equipamentos, OS, SS… (um por linha, ou separados por vírgula, ponto e vírgula ou espaço; pode colar a coluna do Excel)"></textarea>` +
      `<div class="lote-acoes"><button type="button" class="gis-bt lote-buscar">Buscar no mapa</button><label><input type="checkbox" class="lote-soma"> somar à lista</label><span class="lote-conta"></span></div></div>` +
      `<div class="lote-filtro" role="group" aria-label="Mostrar"></div><ol class="lote-l"></ol>` +
      `<footer><button type="button" class="gis-bt" data-a="enquadra">Enquadrar</button><button type="button" class="gis-bt" data-a="csv">Exportar CSV</button>` +
      `<button type="button" class="gis-bt" data-a="texto">Editar códigos</button><button type="button" class="gis-bt lote-limpa" data-a="limpa">Limpar</button></footer></div>`;
    ['pointerdown', 'wheel', 'dblclick', 'click', 'keydown'].forEach(ev => painel.addEventListener(ev, e => e.stopPropagation()));
    painel.addEventListener('click', clique);
    painel.addEventListener('input', e => { if (e.target.id === 'lote-txt') contaTxt(); });
    painel.addEventListener('keydown', e => {
      if (e.target.id === 'lote-txt' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); busca(); }
      if (e.key === 'Escape') { e.preventDefault(); if (GIS()) GIS().fechaCartao(); }
    });
    pai.append(painel);
    return painel;
  }
  const txtEl = () => painel && painel.querySelector('#lote-txt');
  function contaTxt() {
    const n = conta(txtEl().value), el = painel.querySelector('.lote-conta');
    el.textContent = n ? `${nf(n)} código${n === 1 ? '' : 's'}` + (n > 500 ? ' (máx. 500)' : '') : '';
  }
  function mostraEntrada(sim) {
    const ent = painel.querySelector('.lote-ent');
    ent.hidden = !sim;
    if (sim) { contaTxt(); txtEl().focus({ preventScroll: true }); }
  }
  function abre(texto) {
    const pn = caixa();
    pn.hidden = false;
    pn.classList.remove('min');
    pn.querySelector('.lote-min').setAttribute('aria-expanded', 'true');
    if (!itens.length && !texto) {                    // painel vazio: a última lista deste navegador
      try { const v = JSON.parse(lsGet('argos-lote') || 'null'); if (Array.isArray(v) && v.length) itens = v; } catch (e) { /* lista guardada inválida */ }
    }
    desenha();
    if (texto) { txtEl().value = texto; busca(); }
    else { mostraEntrada(!itens.length); if (itens.length) marca(true); }
  }
  function fecha() {
    if (painel) painel.hidden = true;
    if (camada) camada.clearLayers();
    sel = -1;
  }

  async function busca() {
    const t = txtEl().value, cods = separa(t);
    if (!cods.length) { painel.querySelector('.lote-conta').textContent = 'Nenhum código no texto.'; return; }
    const meu = ++buscando, soma = painel.querySelector('.lote-soma').checked && itens.length;
    painel.querySelector('.lote-res').textContent = `buscando ${nf(Math.min(cods.length, 500))} códigos…`;
    painel.classList.add('ocupado');
    let j = null;
    try {
      const r = await fetch(API + 'lote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q: t }) });
      j = await r.json();
    } catch (e) { j = null; }
    if (meu !== buscando) return;
    painel.classList.remove('ocupado');
    if (!j || !j.ok) { painel.querySelector('.lote-res').textContent = (j && j.msg) || 'A busca não respondeu (o servidor do ARGOS está aberto?).'; return; }
    const novos = j.itens.map(o => ({ q: o.q, sit: o.sit, item: o.item || null, cands: o.cands || [], auto: o.auto || '', n: o.n || 0 }));
    if (soma) { const ja = new Set(itens.map(x => x.q.toUpperCase())); itens = itens.concat(novos.filter(x => !ja.has(x.q.toUpperCase()))); }
    else itens = novos;
    filtro = ''; sel = -1; gEstado = {};
    guarda();
    mostraEntrada(false);
    desenha(j);
    // celular: a lista recolhe (fica o resumo) para os marcadores aparecerem; o ▾ abre de novo
    if (window.matchMedia && window.matchMedia('(max-width:640px)').matches) {
      painel.classList.add('min');
      painel.querySelector('.lote-min').setAttribute('aria-expanded', 'false');
    }
    marca(true);
  }

  const sitTxt = { ok: 'achado', amb: 'ambíguo', nao: 'não achado' };
  function linhaDe(x) {
    const it = x.item;
    if (!it) return '';
    if (it.os) return [it.os.esquema, it.os.situacao, it.al, it.os.faixa ? 'trecho da faixa' : it.os.aprox ? 'área aproximada' : it.os.sem_local ? 'sem localização' : it.os.ativo].filter(Boolean).join(' · ');
    if (it.ss) return [String(it.sub || ''), it.ss.sem_local ? 'sem localização' : ''].filter(Boolean).join(' · ');
    return [it.tipo, it.sub, it.al].filter(Boolean).join(' · ');
  }
  const grupoDe = x => x.sit !== 'ok' ? x.sit : 't:' + (x.item && x.item.tipo || 'Outros');
  const NOMES_G = { UC: 'UCs', OS: 'OS', SS: 'SS' };
  const nomeGrupo = t => NOMES_G[t] || t || 'Outros';
  let gEstado = {};                                     // aberto/fechado escolhido pelo usuário, por grupo (até a próxima busca)
  const gAberto = (k, n) => k in gEstado ? gEstado[k] : (n === 1 || k === 'amb');
  function desenha(j) {
    if (!painel) return;
    const c = { ok: 0, amb: 0, nao: 0 };
    itens.forEach(x => { c[x.sit]++; });
    const res = painel.querySelector('.lote-res');
    res.textContent = itens.length ? `${nf(itens.length)} · ${nf(c.ok)} achado${c.ok === 1 ? '' : 's'}` + (c.amb ? ` · ${nf(c.amb)} ambíguo${c.amb === 1 ? '' : 's'}` : '') +
      (c.nao ? ` · ${nf(c.nao)} não achado${c.nao === 1 ? '' : 's'}` : '') + (j && j.ms != null ? ` · ${(j.ms / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s` : '') : '';
    if (j && j.cortados) res.textContent += ` · ${nf(j.cortados)} ficaram de fora (máx. 500)`;
    filtro = '';
    painel.querySelector('.lote-filtro').innerHTML = '';
    painel.querySelector('footer').hidden = !itens.length;
    const ol = painel.querySelector('.lote-l');
    const linha = (x, i) => {
      const it = x.item, n = i + 1, semPonto = x.sit === 'ok' && !temLL(it);
      const num = `<span class="lote-n${it && it.os && it.os.aprox ? ' aprox' : ''}" style="--c:${esc(x.sit === 'ok' ? cor(it.tipo) : 'transparent')}">${n}</span>`;
      let corpo;
      if (x.sit === 'ok') {
        corpo = `<button type="button" class="lote-ir" data-i="${i}">${num}<span class="lote-tx"><b>${esc(it.tipo === 'UC' ? 'UC ' + it.rot : it.rot)}</b>` +
          `<small>${esc(linhaDe(x))}</small>` + (x.auto ? `<small class="lote-auto">${esc(x.auto)}${x.cands.length > 1 ? ' · <u data-troca="' + i + '">trocar</u>' : ''}</small>` : '') +
          (semPonto ? '<small class="lote-auto">sem ponto no mapa: abre só o cartão</small>' : '') + `</span></button>`;
      } else {
        corpo = `<div class="lote-ir">${num}<span class="lote-tx"><b>${esc(x.q)}</b><small>${x.sit === 'amb' ? `${nf(x.n)} ativos com este código: escolha` : 'não encontrado na base GIS'}</small></span></div>`;
      }
      const cands = x.sit === 'amb' || x.mostraCands ? `<div class="lote-cands">${x.cands.map((cd, k) => `<button type="button" data-i="${i}" data-c="${k}">` +
        `<i style="--c:${esc(cor(cd.tipo))}"></i><b>${esc(cd.tipo === 'UC' ? 'UC ' + cd.rot : cd.rot)}</b><small>${esc([cd.tipo, cd.sub, cd.al].filter(Boolean).join(' · '))}</small></button>`).join('')}</div>` : '';
      return `<li class="lote-li ${x.sit}${i === sel ? ' sel' : ''}" data-li="${i}"><div class="lote-lin">${corpo}` +
        `<button type="button" class="lote-rm" data-rm="${i}" aria-label="Remover ${esc(x.q)}" title="Remover da lista">×</button></div>` +
        (x.sit !== 'ok' || x.q.toUpperCase() === String(it && it.rot || '').toUpperCase() ? '' : `<small class="lote-q">buscado: ${esc(x.q)}</small>`) + cands + '</li>';
    };
    // (30/11, pedido do usuário: "um menu suspenso pra cada opção") a lista em grupos recolhíveis: os ambíguos (abertos:
    // pedem escolha), um grupo por tipo achado (Poste, UC, OS…) e os não achados; cada grupo com o número e o enquadrar dele
    const gs = new Map();
    itens.forEach((x, i) => { const k = grupoDe(x); if (!gs.has(k)) gs.set(k, []); gs.get(k).push(i); });
    const ordem = [...gs.keys()].sort((a, b) => (a === 'amb' ? -1 : b === 'amb' ? 1 : a === 'nao' ? 1 : b === 'nao' ? -1 : gs.get(b).length - gs.get(a).length));
    ol.innerHTML = ordem.map(k => {
      const is = gs.get(k), aberto = gAberto(k, gs.size), x0 = itens[is[0]];
      const nome = k === 'amb' ? 'Ambíguos: escolha' : k === 'nao' ? 'Não achados' : nomeGrupo(x0.item.tipo);
      const corG = k === 'amb' ? '#ffb54d' : k === 'nao' ? 'var(--line-forte,#5f6b73)' : cor(x0.item.tipo);
      const comPonto = k !== 'amb' && k !== 'nao' && is.some(i => temLL(itens[i].item));
      return `<li class="lote-g${aberto ? ' aberto' : ''}" data-g="${esc(k)}"><div class="lote-gh"><button type="button" class="lote-gb" aria-expanded="${aberto}">` +
        `<span class="lote-seta" aria-hidden="true">▸</span><i style="--c:${esc(corG)}"></i><b>${esc(nome)}</b><em>${nf(is.length)}</em></button>` +
        (comPonto ? `<button type="button" class="lote-ge" data-eg="${esc(k)}" title="Enquadrar só estes no mapa" aria-label="Enquadrar ${esc(nome)}">⤢</button>` : '') +
        `</div><ol class="lote-gl"${aberto ? '' : ' hidden'}>${is.map(i => linha(itens[i], i)).join('')}</ol></li>`;
    }).join('');
    if (!itens.length) ol.innerHTML = '';
  }

  // ---------- mapa: marcadores numerados ----------
  function marca(enquadrar) {
    satPronto().then(ok => {
      if (!ok || !camada) return;
      camada.clearLayers();
      const pts = [];
      itens.forEach((x, i) => {
        if (x.sit !== 'ok' || !temLL(x.item)) return;
        const it = x.item, ll = [+it.lat, +it.lon], ap = !!(it.os && it.os.aprox);
        pts.push(ll);
        const m = L.marker(ll, { pane: 'gis-lote', keyboard: false, riseOnHover: true, title: `${i + 1}. ${it.rot}${ap ? ' (área aproximada)' : ''}`,
          icon: L.divIcon({ className: 'lote-mk' + (ap ? ' aprox' : '') + (i === sel ? ' sel' : ''), iconSize: [26, 26], iconAnchor: [13, 13],
            html: `<span style="--c:${esc(cor(it.tipo))}">${i + 1}</span>` }) });
        m.on('click', () => seleciona(i));
        camada.addLayer(m);
      });
      if (enquadrar) enquadra(pts);
    });
  }
  function enquadra(pts) {
    if (!map) return;
    pts = pts || itens.filter(x => x.sit === 'ok' && temLL(x.item)).map(x => [+x.item.lat, +x.item.lon]);
    if (!pts.length) return;
    const estreita = window.matchMedia && window.matchMedia('(max-width:640px)').matches;
    const esq = painel && !painel.hidden && !estreita ? painel.getBoundingClientRect().width + 36 : 30;
    if (pts.length === 1) { map.flyTo(pts[0], Math.max(map.getZoom(), 16), { duration: 0.9 }); return; }
    map.flyToBounds(L.latLngBounds(pts), { paddingTopLeft: [esq, estreita ? 40 + (painel ? painel.getBoundingClientRect().height : 0) : 50], paddingBottomRight: [30, 40], maxZoom: 17, duration: 1 });
  }
  function seleciona(i) {
    const x = itens[i];
    if (!x || x.sit !== 'ok') return;
    sel = i;
    if (painel) {
      painel.querySelectorAll('.lote-li').forEach(li => li.classList.toggle('sel', +li.dataset.li === i));
      const li = painel.querySelector(`.lote-li[data-li="${i}"]`), g = li && li.closest('.lote-g');
      if (g && !g.classList.contains('aberto')) abreG(g, true);
      if (li) li.scrollIntoView({ block: 'nearest' });
    }
    if (camada) camada.eachLayer(m => { const el = m.getElement && m.getElement(); if (el) el.classList.toggle('sel', m.options.title && m.options.title.startsWith(`${i + 1}. `)); });
    if (GIS()) GIS().vai(x.item);
  }

  // ---------- ações ----------
  function clique(e) {
    const t = e.target;
    if (t.closest('.lote-x')) { fecha(); return; }
    if (t.closest('.lote-min')) {
      const min = painel.classList.toggle('min');
      t.closest('.lote-min').setAttribute('aria-expanded', String(!min));
      return;
    }
    if (t.closest('.lote-buscar')) { busca(); return; }
    const gb = t.closest('.lote-gb');
    if (gb) { const g = gb.closest('.lote-g'); abreG(g, !g.classList.contains('aberto')); return; }
    const eg = t.closest('[data-eg]');
    if (eg) { const k = eg.dataset.eg; abreG(eg.closest('.lote-g'), true); enquadra(itens.filter(x => grupoDe(x) === k && x.sit === 'ok' && temLL(x.item)).map(x => [+x.item.lat, +x.item.lon])); return; }
    const tr = t.closest('[data-troca]');
    if (tr) { const x = itens[+tr.dataset.troca]; x.mostraCands = !x.mostraCands; desenha(); return; }
    const f = t.closest('[data-f]');
    if (f) { filtro = f.dataset.f; desenha(); return; }
    const rm = t.closest('[data-rm]');
    if (rm) {
      const i = +rm.dataset.rm;
      itens.splice(i, 1);
      if (sel === i) { sel = -1; if (GIS()) GIS().fechaCartao(); } else if (sel > i) sel--;
      guarda(); desenha(); marca(false);
      return;
    }
    const cd = t.closest('[data-c]');
    if (cd) {
      const x = itens[+cd.dataset.i], c = x && x.cands[+cd.dataset.c];
      if (!c) return;
      x.item = c; x.sit = 'ok'; x.auto = 'escolhido na lista'; x.mostraCands = false;
      guarda(); desenha(); marca(false); seleciona(+cd.dataset.i);
      return;
    }
    const ir = t.closest('button.lote-ir');
    if (ir) { seleciona(+ir.dataset.i); return; }
    const a = t.closest('[data-a]');
    if (!a) return;
    if (a.dataset.a === 'enquadra') enquadra();
    else if (a.dataset.a === 'csv') csv();
    else if (a.dataset.a === 'texto') { if (!txtEl().value.trim()) txtEl().value = itens.map(x => x.q).join('\n'); mostraEntrada(painel.querySelector('.lote-ent').hidden); }
    else if (a.dataset.a === 'limpa') {
      if (itens.length > 5 && !confirm(`Limpar a lista de ${itens.length} códigos?`)) return;
      itens = []; sel = -1; filtro = ''; txtEl().value = '';
      guarda(); desenha(); marca(false); mostraEntrada(true);
      if (GIS()) GIS().fechaCartao();
    }
  }
  function abreG(g, sim) {
    if (!g) return;
    gEstado[g.dataset.g] = sim;
    g.classList.toggle('aberto', sim);
    g.querySelector('.lote-gb').setAttribute('aria-expanded', String(sim));
    g.querySelector('.lote-gl').hidden = !sim;
  }
  function csv() {
    const cel = v => { const s = String(v ?? ''); return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const linhas = [['n', 'codigo_buscado', 'situacao', 'tipo', 'codigo', 'descricao', 'alimentador', 'latitude', 'longitude', 'ligacao', 'observacao']];
    itens.forEach((x, i) => {
      const it = x.item || {};
      const lig = it.os ? it.os.ligacao : it.ss ? it.ss.ligacao : '';
      const obs = x.sit === 'amb' ? `${x.n} candidatos: ` + x.cands.map(c => `${c.tipo} ${c.rot}`).join(' | ') : x.auto || '';
      linhas.push([i + 1, x.q, sitTxt[x.sit], x.sit === 'ok' ? it.tipo : '', x.sit === 'ok' ? it.rot : '', x.sit === 'ok' ? linhaDe(x) : '', x.sit === 'ok' ? it.al || '' : '',
        x.sit === 'ok' && temLL(it) ? String(it.lat).replace('.', ',') : '', x.sit === 'ok' && temLL(it) ? String(it.lon).replace('.', ',') : '', x.sit === 'ok' ? lig || x.item.como || '' : '', obs]);
    });
    const blob = new Blob(['﻿' + linhas.map(l => l.map(cel).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const d = new Date(), p = n => String(n).padStart(2, '0');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `ARGOS-busca-multipla-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.csv`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  // ---------- estilo (mesmo visual dos cartões da base GIS, busca-gis.js; segue o tema claro/escuro pelas variáveis do site.css) ----------
  const css = document.createElement('style');
  css.textContent = `
.lote{position:absolute;left:12px;top:176px;z-index:10;width:min(340px,calc(100% - 24px));max-height:calc(100% - 290px);display:flex;flex-direction:column;
  background:var(--paper,#111314);color:var(--fg,#e7eaeb);border:1px solid var(--line,#2a2f33);border-radius:14px;box-shadow:0 10px 30px rgb(0 0 0/.45);overflow:hidden;
  font:13px/1.4 var(--f-body,system-ui)}
.lote[hidden]{display:none}
#mapa-to:not(.sat-to) .lote{display:none}
.sat-to .mt-mapa>aside.lote{opacity:1!important;pointer-events:auto!important}   /* (mapa-sat-to.js apaga os outros filhos do .mt-mapa com o satélite aberto) */
.lote header{flex:none;display:flex;gap:8px;align-items:center;padding:10px 10px 8px 12px;border-bottom:1px solid var(--line,#2a2f33)}
.lote header svg{flex:none;width:20px;height:20px;min-height:0;max-height:none;max-width:none;margin:0;fill:none;stroke:var(--accent,#f08a5d);stroke-width:1.8;stroke-linecap:round}
.lote header div{flex:1;min-width:0;display:flex;flex-direction:column}
.lote header b{font:600 14px var(--f-body,system-ui)}
.lote-res{font-size:11.5px;color:var(--muted,#9aa4ab)}
.lote.ocupado .lote-res::after{content:'';display:inline-block;width:10px;height:10px;margin-left:6px;border:2px solid var(--accent,#f08a5d);border-right-color:transparent;border-radius:50%;animation:loteGira .8s linear infinite;vertical-align:-1px}
@keyframes loteGira{to{transform:rotate(360deg)}}
.lote-min{flex:none;border:0;background:none;color:var(--muted,#9aa4ab);font-size:16px;line-height:1;padding:2px 6px;cursor:pointer;transition:transform var(--dur,.16s)}
.lote.min .lote-min{transform:rotate(-90deg)}
.lote.min .lote-corpo{display:none}
.lote.min header{border-bottom:0}
.lote-corpo{display:flex;flex-direction:column;min-height:0;flex:1}
.lote-ent{padding:8px 12px;border-bottom:1px solid var(--line,#2a2f33)}
.lote-ent[hidden]{display:none}
.lote-ent textarea{width:100%;box-sizing:border-box;min-height:84px;max-height:30vh;resize:vertical;padding:8px;border-radius:8px;border:1px solid var(--line-forte,#5f6b73);
  background:var(--bg,#000);color:var(--fg,#e7eaeb);font:12.5px/1.4 var(--f-mono,monospace)}
.lote-ent textarea:focus{outline:2px solid var(--accent,#f08a5d);outline-offset:0}
.lote-acoes{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:6px}
.lote-acoes label{display:inline-flex;gap:4px;align-items:center;font-size:12px;color:var(--muted,#9aa4ab);cursor:pointer}
.lote-conta{margin-left:auto;font-size:11.5px;color:var(--muted,#9aa4ab)}
.lote .lote-buscar{background:var(--accent,#f08a5d);color:var(--on-accent,#14181b);border-color:var(--accent,#f08a5d)}
.lote-filtro{display:flex;flex-wrap:wrap;gap:4px;padding:6px 10px}
.lote-filtro:empty{display:none}
.lote-filtro button{border:1px solid var(--line,#2a2f33);background:none;color:var(--fg,#e7eaeb);border-radius:999px;padding:3px 9px;font:500 11.5px var(--f-body,system-ui);cursor:pointer}
.lote-filtro button i{font-style:normal;color:var(--muted,#9aa4ab)}
.lote-filtro button[aria-pressed=true]{border-color:var(--accent,#f08a5d);background:var(--sel,#2a1f1a)}
.lote-l{list-style:none;margin:0;padding:0 4px 4px;overflow:auto;overscroll-behavior:contain;flex:1;min-height:0}
.lote-g{border-top:1px solid var(--line,#2a2f33)}
.lote-g:first-child{border-top:0}
.lote-gh{display:flex;align-items:center;position:sticky;top:0;z-index:1;background:var(--paper,#111314)}
.lote-gb{flex:1;min-width:0;display:flex;align-items:center;gap:7px;padding:8px 6px;border:0;background:none;color:inherit;font:600 12.5px var(--f-body,system-ui);text-align:left;cursor:pointer;border-radius:8px}
.lote-gb:hover{background:var(--hover,rgb(231 234 235/.06))}
.lote-gb i{flex:none;width:10px;height:10px;border-radius:50%;background:var(--c)}
.lote-gb b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lote-gb em{margin-left:auto;font:700 11px var(--f-mono,monospace);font-style:normal;color:var(--muted,#9aa4ab);padding:1px 7px;border:1px solid var(--line,#2a2f33);border-radius:999px}
.lote-seta{flex:none;width:10px;color:var(--muted,#9aa4ab);transition:transform var(--dur,.16s)}
.lote-g.aberto .lote-seta{transform:rotate(90deg)}
.lote-ge{flex:none;border:0;background:none;color:var(--muted,#9aa4ab);font-size:15px;padding:4px 8px;cursor:pointer;border-radius:6px}
.lote-ge:hover{color:var(--fg,#e7eaeb);background:var(--hover,rgb(231 234 235/.06))}
.lote-gl{list-style:none;margin:0;padding:0 0 4px 10px}
.lote-gl[hidden]{display:none}
.lote-li{border-top:1px solid var(--line,#2a2f33);padding:2px 0}
.lote-li:first-child{border-top:0}
.lote-lin{display:flex;align-items:stretch}
.lote-ir{flex:1;min-width:0;display:flex;gap:8px;align-items:flex-start;padding:6px;border:0;background:none;color:inherit;text-align:left;font:inherit;border-radius:8px}
button.lote-ir{cursor:pointer}
button.lote-ir:hover{background:var(--hover,rgb(231 234 235/.06))}
.lote-li.sel button.lote-ir{background:var(--sel,#2a1f1a);box-shadow:inset 3px 0 0 var(--accent,#f08a5d)}
.lote-n{flex:none;min-width:22px;height:22px;padding:0 4px;box-sizing:border-box;border-radius:11px;display:grid;place-items:center;font:700 11px/1 var(--f-mono,monospace);
  background:var(--c);color:#111;box-shadow:0 0 0 1.5px rgb(0 0 0/.55)}
.lote-n.aprox{background:transparent;color:var(--fg,#e7eaeb);border:2px dashed var(--c)}
.lote-li.amb .lote-n{background:none;color:#ffb54d;border:1.5px solid #ffb54d;box-shadow:none}
.lote-li.nao .lote-n{background:none;color:var(--muted,#9aa4ab);border:1.5px solid var(--line-forte,#5f6b73);box-shadow:none}
.lote-tx{display:flex;flex-direction:column;min-width:0;gap:1px}
.lote-tx b{font:600 12.5px var(--f-mono,monospace);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lote-tx small{font-size:11.5px;color:var(--muted,#9aa4ab);overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.lote-tx small.lote-auto{font-style:italic}
.lote-tx u{cursor:pointer;color:var(--accent,#f08a5d);font-style:normal}
.lote-li.nao .lote-tx b{color:var(--muted,#9aa4ab);text-decoration:line-through;text-decoration-color:rgb(160 170 178/.5)}
.lote-li.amb .lote-tx small{color:#ffb54d}
.lote-q{display:block;padding:0 6px 4px 36px;font-size:11px;color:var(--muted,#9aa4ab)}
.lote-rm{flex:none;border:0;background:none;color:var(--muted,#9aa4ab);font-size:18px;line-height:1;padding:4px 8px;cursor:pointer;border-radius:6px}
.lote-rm:hover{color:var(--fg,#fff);background:var(--hover,rgb(231 234 235/.06))}
.lote-cands{display:grid;gap:2px;padding:0 6px 6px 36px}
.lote-cands button{display:grid;grid-template-columns:auto 1fr;column-gap:6px;align-items:center;text-align:left;border:1px solid var(--line,#2a2f33);background:none;color:var(--fg,#e7eaeb);
  border-radius:7px;padding:4px 7px;font:inherit;cursor:pointer}
.lote-cands button:hover{border-color:var(--accent,#f08a5d)}
.lote-cands i{width:9px;height:9px;border-radius:50%;background:var(--c);box-shadow:0 0 0 1.5px #000;grid-row:span 2}
.lote-cands b{font:600 12px var(--f-mono,monospace)}
.lote-cands small{font-size:11px;color:var(--muted,#9aa4ab);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lote footer{display:flex;flex-wrap:wrap;gap:6px;padding:8px 10px;border-top:1px solid var(--line,#2a2f33)}
.lote footer[hidden]{display:none}
.lote footer .lote-limpa{margin-left:auto}
.lote footer .gis-bt{padding:4px 7px}
.lote button:focus-visible{outline:2px solid var(--foco-mapa,#fde047);outline-offset:1px}
.lote-mk span{position:absolute;inset:0;display:grid;place-items:center;border-radius:50%;background:var(--c,#fff);color:#111;font:700 11px/1 system-ui,sans-serif;
  box-shadow:0 0 0 2px #000,0 2px 6px rgb(0 0 0/.6);cursor:pointer}
.lote-mk.aprox span{background:rgb(15 20 23/.75);color:#fff;border:2px dashed var(--c,#fff);box-shadow:0 0 0 1px #000}
.lote-mk.sel span{box-shadow:0 0 0 2px #000,0 0 0 5px var(--foco-mapa,#fde047),0 2px 8px rgb(0 0 0/.6)}
.lote-mk.sel{z-index:1000!important}
#ativo-res .sug-lote{border:1px solid var(--line,#2a2f33);background:none;color:var(--accent);font:600 var(--t-xs,12px) var(--f-body,system-ui);padding:4px 8px;border-radius:6px;cursor:pointer}
#ativo-res .sug-lote:hover{border-color:var(--accent)}
#ativo-res .so-sit{display:inline-block;margin-left:6px;font:700 9.5px/1 var(--f-body,system-ui);letter-spacing:.04em;text-transform:uppercase;padding:3px 5px;border-radius:5px;
  background:rgb(127 127 127/.14);color:var(--muted);vertical-align:1px}
#ativo-res .so-sit[data-s=pend]{background:rgb(255 159 28/.18);color:#d97f00}
#ativo-res .so-sit[data-s=ok]{background:rgb(91 227 125/.16);color:#2f9b4d}
#ativo-res .so-sit[data-s=rep]{background:rgb(77 171 255/.16);color:#3d8fe0}
:root:not([data-theme=light]) #ativo-res .so-sit[data-s=pend]{color:#ffb54d}
:root:not([data-theme=light]) #ativo-res .so-sit[data-s=ok]{color:#7be898}
:root:not([data-theme=light]) #ativo-res .so-sit[data-s=rep]{color:#7fc1ff}
#ativo-res .sug-op .so-x small em{font-style:normal;color:#ffb54d}
@media (max-width:640px){.lote{top:64px;left:8px;width:calc(100% - 16px);max-height:42%}}
`;
  document.head.append(css);

  window.ARGOS_LOTE = { abre, fecha, conta, separa, itens: () => itens.slice() };
})();
