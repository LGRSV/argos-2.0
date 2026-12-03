// "Ímã" de seleção do mapa (pedido do dono, 03/12/2026: "facilitar acertar o clique sem precisar mirar o pixel").
// Uma central só para o mouse e o toque no mapa do satélite:
// - Cada coisa clicável (solicitações do app, linhas T1/T2, ativos da base GIS...) se registra aqui como FONTE:
//   registra(map, { nome, bonus, exclusivo, achar(ctx) -> {id, d, pos, ...} | null, realca(h|null, ctx), abre(h, ctx) }).
// - O raio do ímã depende do zoom: de longe é maior (o alvo tem poucos pixels), de perto menor; no toque, maior ainda
//   (o dedo). raio(z, toque): mouse 10 px (zoom 7 ou menos) a 6 px (zoom 16 ou mais); toque 22 a 16 px (05/12: só bem de perto, a pedido do dono).
// - Leve: o mouse só é lido no pointermove, no máximo uma vez por quadro (requestAnimationFrame), e cada fonte consulta o
//   índice em grade (Grade) dos itens à vista, refeito só quando a vista muda: nada de varrer tudo a cada movimento.
// - Quem ganha: a menor distância, com um bônus em px para os pontos (ativos, solicitações: bonus 10 = ganham da linha quando
//   estão a poucos px). O vencedor fica realçado (a fonte realça; um anel suave marca o ponto escolhido; cursor de mãozinha).
// - Clique: o mais perto dentro do raio. Fontes "exclusivas" (pontos) tomam o clique (fase de captura, antes do Leaflet);
//   as outras (linhas) só marcam o evento (ev._ima) e a própria fonte trata no clique do mapa (assim o resto do que já
//   acontecia no clique da linha continua).
// - Toque: sem hover; só o toque escolhe o mais perto, com o raio maior.
// window.ARGOS_IMA = { raio, registra, vencedor, Grade, dSeg, medidas, zera }
(function () {
  'use strict';
  if (window.ARGOS_IMA) return;
  const MED = { n: 0, soma: 0, max: 0, ult: [], montagens: {} };
  const raio = (z, toque) => {
    const t = Math.max(0, Math.min(1, ((+z || 0) - 7) / 9));
    return Math.round((toque ? 22 - 6 * t : 10 - 4 * t) * 10) / 10;
  };
  function mede(ms) {
    MED.n++; MED.soma += ms; if (ms > MED.max) MED.max = ms;
    MED.ult.push(ms); if (MED.ult.length > 600) MED.ult.shift();
  }
  const medidas = () => {
    const u = MED.ult.slice().sort((a, b) => a - b);
    return { n: MED.n, mediaMs: MED.n ? MED.soma / MED.n : 0, maxMs: MED.max, p95Ms: u.length ? u[Math.min(u.length - 1, Math.floor(u.length * 0.95))] : 0,
      montagens: JSON.parse(JSON.stringify(MED.montagens)), erro: MED.erro || null };
  };
  const montagem = (nome, ms, n) => { const m = MED.montagens[nome] || (MED.montagens[nome] = { vezes: 0, somaMs: 0, maxMs: 0, itens: 0 }); m.vezes++; m.somaMs += ms; if (ms > m.maxMs) m.maxMs = ms; m.itens = n; };

  // distância de um ponto a um segmento (e o ponto do segmento mais perto, em out)
  function dSeg(px, py, x1, y1, x2, y2, out) {
    const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
    let t = l2 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = x1 + t * dx, qy = y1 + t * dy;
    if (out) { out.x = qx; out.y = qy; }
    return Math.hypot(px - qx, py - qy);
  }

  // grade (hash espacial) de pontos e segmentos: ids inteiros; consulta(x, y, r, fn) chama fn(id) uma vez por id nas células
  // que o quadrado de lado 2r (mais a margem) toca. Os segmentos entram nas células de pontos amostrados a cada cel/2: a
  // margem da consulta cobre essa folga (cel/4).
  class Grade {
    constructor(cel) { this.cel = cel || 48; this.m = new Map(); this.est = null; this.sel = 0; }
    fim(n) { this.est = new Uint32Array(n); this.sel = 0; return this; }
    _add(cx, cy, id) {
      if (cx < -60000 || cx > 60000 || cy < -60000 || cy > 60000) return;
      const k = (cx + 65536) * 131072 + (cy + 65536);
      const a = this.m.get(k);
      if (a) a.push(id); else this.m.set(k, [id]);
    }
    ponto(x, y, id) { this._add(Math.floor(x / this.cel), Math.floor(y / this.cel), id); }
    seg(x1, y1, x2, y2, id) {
      const c = this.cel, n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / (c / 2)));
      let uc = NaN, ud = NaN;
      for (let i = 0; i <= n; i++) {
        const f = i / n, cx = Math.floor((x1 + (x2 - x1) * f) / c), cy = Math.floor((y1 + (y2 - y1) * f) / c);
        if (cx !== uc || cy !== ud) { this._add(cx, cy, id); uc = cx; ud = cy; }
      }
    }
    consulta(x, y, r, fn, margem) {
      const c = this.cel, m = r + (margem == null ? c / 4 : margem), est = this.est, s = ++this.sel;
      const x0 = Math.floor((x - m) / c), x1 = Math.floor((x + m) / c), y0 = Math.floor((y - m) / c), y1 = Math.floor((y + m) / c);
      for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
        const a = this.m.get((cx + 65536) * 131072 + (cy + 65536));
        if (!a) continue;
        for (let j = 0; j < a.length; j++) {
          const id = a[j];
          if (est) { if (est[id] === s) continue; est[id] = s; }
          fn(id);
        }
      }
    }
  }

  const estados = new WeakMap();
  const UI = '.leaflet-popup,.leaflet-control,.gis-cartao,.st-card,.st-balao,button,a,input,select,textarea,label,[role="dialog"]';
  let cssOk = false;
  function css() {
    if (cssOk) return; cssOk = true;
    const s = document.createElement('style');
    s.id = 'ima-css';
    s.textContent = '.ima-anel{position:absolute;left:0;top:0;width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:50%;border:2px solid #fff;box-sizing:border-box;' +
      'background:rgba(250,204,21,.16);box-shadow:0 0 0 2px rgba(11,15,20,.55),0 0 12px 3px rgba(250,204,21,.5);pointer-events:none;z-index:401;opacity:0;transition:opacity .12s}' +
      '.ima-anel[data-on="1"]{opacity:1}@media (prefers-reduced-motion:reduce){.ima-anel{transition:none}}';
    document.head.append(s);
  }

  function cria(map) {
    css();
    const el = map.getContainer();
    const anel = document.createElement('div');
    anel.className = 'ima-anel';
    anel.setAttribute('aria-hidden', 'true');
    el.append(anel);
    const st = { map, el, anel, fontes: [], atual: null, ult: null, raf: 0, down: null, cur: false, tipo: 'mouse' };
    estados.set(map, st);
    const ponto = ev => { const r = el.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; };
    st.ponto = ponto;
    el.addEventListener('pointermove', ev => {
      if (ev.pointerType === 'touch') { st.tipo = 'touch'; return; }
      st.tipo = 'mouse';
      st.ult = ev;
      if (ev.buttons) { limpa(st); return; }          // (arrastando o mapa)
      if (!st.raf) st.raf = requestAnimationFrame(() => { st.raf = 0; calcula(st); });
    }, { passive: true });
    el.addEventListener('pointerleave', () => { st.ult = null; limpa(st); });
    map.on('movestart zoomstart', () => limpa(st));
    map.on('moveend zoomend', () => { if (st.ult && st.tipo === 'mouse' && !st.raf) st.raf = requestAnimationFrame(() => { st.raf = 0; calcula(st); }); });
    const aoDescer = ev => { st.down = { x: ev.clientX, y: ev.clientY, t: ev.pointerType || 'mouse' }; };
    const aoClicar = ev => clique(st, ev);
    document.addEventListener('pointerdown', aoDescer, true);
    document.addEventListener('click', aoClicar, true);
    map.on('unload', () => { document.removeEventListener('pointerdown', aoDescer, true); document.removeEventListener('click', aoClicar, true); st.fontes.length = 0; estados.delete(map); });
    return st;
  }
  // só vale o que está no mapa (o container ou as camadas dele): o que fica por cima (cartões, botões, painéis, popups) é da interface
  const noMapa = (st, t) => !!t && (t === st.el || (!!t.closest && !!t.closest('.leaflet-pane') && !t.closest(UI)));

  function melhor(st, ctx) {
    let w = null, ws = Infinity;
    for (const f of st.fontes) {
      let h = null;
      try { h = f.achar(ctx); } catch (e) { h = null; MED.erro = f.nome + ': ' + (e && e.message); }
      if (!h || !(h.d <= ctx.r + (f.folga || 0))) continue;
      const sc = Math.max(0, h.d - (f.bonus || 0));
      if (sc < ws) { ws = sc; w = { f, h }; }
    }
    return w;
  }
  const contexto = (st, x, y, toque, ev) => {
    const z = st.map.getZoom(), cp = { x, y };
    return { cp, ll: st.map.containerPointToLatLng(cp), z, r: raio(z, toque), toque, ev, map: st.map };
  };

  function limpa(st) {
    if (st.raf) { cancelAnimationFrame(st.raf); st.raf = 0; }
    aplica(st, null, null);
  }
  function aplica(st, w, ctx) {
    const a = st.atual;
    const igual = (!a && !w) || (a && w && a.f === w.f && a.h.id === w.h.id);
    if (!igual) {
      st.atual = w;
      if (a && a.f.realca) { try { a.f.realca(null, ctx); } catch (e) { /* (a fonte saiu) */ } }
      if (w && w.f.realca) { try { w.f.realca(w.h, ctx); } catch (e) { /* (a fonte saiu) */ } }
    } else if (w) st.atual = w;
    // o anel no ponto escolhido (a posição do container) e a mãozinha
    if (w && w.h.pos) {
      st.anel.style.transform = `translate(${w.h.pos.x}px,${w.h.pos.y}px)`;
      if (st.anel.dataset.on !== '1') st.anel.dataset.on = '1';
    } else if (st.anel.dataset.on === '1') st.anel.dataset.on = '0';
    if (w) { if (st.el.style.cursor !== 'pointer') st.el.style.cursor = 'pointer'; st.cur = true; }
    else if (st.cur) { st.el.style.cursor = ''; st.cur = false; }
  }
  function calcula(st) {
    const ev = st.ult;
    if (!ev || st.map._animatingZoom || !st.fontes.length) return;
    if (!noMapa(st, ev.target)) { aplica(st, null, null); return; }
    const t0 = performance.now(), p = st.ponto(ev), ctx = contexto(st, p.x, p.y, false, ev);
    aplica(st, melhor(st, ctx), ctx);
    mede(performance.now() - t0);
  }

  // clique (fase de captura no documento: antes do Leaflet e do resto): o mais perto dentro do raio; no toque, com o raio maior
  function clique(st, ev) {
    if (!st.fontes.length || ev.defaultPrevented) return;
    if (!st.el.contains(ev.target) || !noMapa(st, ev.target)) return;
    const d = st.down;
    if (d && Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 6) return;         // (arrasto)
    const toque = !!(d && d.t === 'touch') || ev.pointerType === 'touch';
    const p = st.ponto(ev), ctx = contexto(st, p.x, p.y, toque, ev);
    const w = melhor(st, ctx);
    if (!w) return;
    if (w.f.exclusivo) {
      ev.stopImmediatePropagation(); ev.preventDefault();
      limpa(st);
      if (w.f.abre) w.f.abre(w.h, ctx);
      return;
    }
    ev._ima = { src: w.f.nome, h: w.h, toque };
  }

  function registra(map, fonte) {
    const st = estados.get(map) || cria(map);
    const i = st.fontes.findIndex(f => f.nome === fonte.nome);
    if (i >= 0) st.fontes[i] = fonte; else st.fontes.push(fonte);
    return () => { const j = st.fontes.indexOf(fonte); if (j >= 0) st.fontes.splice(j, 1); limpa(st); };
  }
  const vencedor = map => { const st = estados.get(map); return st && st.atual ? { src: st.atual.f.nome, h: st.atual.h } : null; };
  // (testes) o que o ímã escolheria num ponto do container, sem mexer em nada
  function escolhe(map, x, y, toque, todas) {
    const st = estados.get(map);
    if (!st) return null;
    const ctx = contexto(st, x, y, !!toque, null);
    if (todas) return st.fontes.map(f => { let h = null; try { h = f.achar(ctx); } catch (e) { /* (fonte sem dado) */ } return h && { src: f.nome, id: h.id, d: h.d, h }; }).filter(Boolean);
    const w = melhor(st, ctx);
    return w ? { src: w.f.nome, id: w.h.id, d: w.h.d, h: w.h } : null;
  }
  window.ARGOS_IMA = { raio, registra, vencedor, escolhe, Grade, dSeg, medidas, montagem, zera: () => { MED.n = 0; MED.soma = 0; MED.max = 0; MED.ult = []; MED.montagens = {}; } };
})();
