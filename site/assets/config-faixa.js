// Configurações da limpeza de faixa guardadas neste navegador (pedido do dono, 02/12/2026):
// - Prazo de vencimento por classe, em MESES (window.ARGOS_PRAZO). Padrão: T1 36 (3 anos), T2 48 (4 anos), T3 60 (5 anos).
//   (10/12) O T1 tinha virado 3 MESES na troca de anos para meses (02/12): corrigido para 36; quem tinha guardado T1 = 3 passa
//   para 36 ao abrir (le()).
//   Antes os prazos eram fixos em anos (T1 3, T2 4, T3 5: PRAZO_PADRAO de mapa-sat-to.js e regra_anos do limpeza.js do
//   gerador). Vencimento = data da última limpeza + o prazo da classe. "Vence em breve": falta até 12 meses para vencer,
//   ou um terço do prazo quando ele é curto (prazo de 6 meses: 2 meses), senão nada ficaria "em dia". Guardado em localStorage
//   'argos-prazo-meses'; mudar avisa a página pelo evento 'argos-prazo' (document), e as outras abas pelo 'storage'.
// - Reclassificações de trecho feitas no mapa (window.ARGOS_RECLASS, alimentador-no-mapa.js): ficam só neste navegador
//   (localStorage 'argos-reclass') até alguém exportar o JSON para o gerador oficial. Evento 'argos-reclass'.
// - ARGOS_PRAZO.painel(op) devolve o conteúdo pronto. (04/12, pedido do dono) o prazo fica só na tela Configurações de
//   faixa (priorizacao/pesos.html: painel({reclass: false})); a engrenagem do satélite (mapa-sat-to.js) mostra só as
//   reclassificações (painel({prazo: false})). O mapa aberto em outra aba recalcula pelo evento 'storage' (abaixo).
(function () {
  'use strict';
  if (window.ARGOS_PRAZO) return;
  const K = 'argos-prazo-meses', KR = 'argos-reclass';
  const PADRAO = Object.freeze({ T1: 36, T2: 48, T3: 60 }), AVISO = 12, MAX = 240;
  const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  const valido = n => Number.isFinite(n) && n >= 1 && n <= MAX;
  function le() {
    const o = Object.assign({}, PADRAO);
    try {
      const j = JSON.parse(lsGet(K) || 'null');
      if (j && +j.T1 === 3) { j.T1 = 36; lsSet(K, JSON.stringify(j)); }   // (10/12) o "3 meses" do bug de 02/12 vira 36
      if (j) for (const c of ['T1', 'T2', 'T3']) if (valido(+j[c])) o[c] = Math.round(+j[c]);
    } catch (e) { /* guardado estranho: o padrão */ }
    return o;
  }
  let cfg = le();
  const avisa = (nome, d) => document.dispatchEvent(new CustomEvent(nome, { detail: d }));
  const meses = c => cfg[c] || PADRAO[c] || 60;
  // a janela do "vence em breve" de cada classe (meses)
  const janela = c => Math.min(AVISO, Math.max(1, Math.round(meses(c) / 3)));
  // AAAA-MM-DD + n meses (o dia que não existe no mês de chegada vira o último dia dele: 31/01 + 1 mês = 28 ou 29/02)
  const SOMA = new Map();
  function somaMeses(d, n) {
    if (!d) return '';
    const k = d.slice(0, 10) + '|' + n;
    let r = SOMA.get(k);
    if (r) return r;
    const y = +d.slice(0, 4), m = +d.slice(5, 7) - 1 + n, dia = +d.slice(8, 10) || 1;
    const y2 = y + Math.floor(m / 12), m2 = ((m % 12) + 12) % 12, ult = new Date(Date.UTC(y2, m2 + 1, 0)).getUTCDate();
    r = `${y2}-${String(m2 + 1).padStart(2, '0')}-${String(Math.min(dia, ult)).padStart(2, '0')}`;
    if (SOMA.size > 20000) SOMA.clear();
    SOMA.set(k, r);
    return r;
  }
  const hojeIso = () => { const h = new Date(); return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`; };
  const vence = (d, c) => (d ? somaMeses(d.slice(0, 10), meses(c)) : '');
  // situação de uma limpeza em d (AAAA-MM-DD) da classe c contra a data hoje (AAAA-MM-DD; sem ela, hoje)
  function situacao(d, c, hoje) {
    if (!d) return 'sem';
    hoje = hoje || hojeIso();
    const v = vence(d, c);
    return v < hoje ? 'vencida' : v <= somaMeses(hoje, janela(c)) ? 'vence' : 'dia';
  }
  const texto = c => { const n = meses(c); return n % 12 === 0 ? `${n / 12} ano${n === 12 ? '' : 's'}` : `${n} ${n === 1 ? 'mês' : 'meses'}`; };
  function poe(novo) {
    const o = Object.assign({}, cfg);
    for (const c of ['T1', 'T2', 'T3']) if (novo && valido(+novo[c])) o[c] = Math.round(+novo[c]);
    const igual = ['T1', 'T2', 'T3'].every(c => o[c] === cfg[c]);
    cfg = o;
    lsSet(K, ['T1', 'T2', 'T3'].every(c => o[c] === PADRAO[c]) ? null : JSON.stringify(o));
    if (!igual) { SOMA.clear(); avisa('argos-prazo', { prazo: Object.assign({}, cfg) }); }
    return Object.assign({}, cfg);
  }
  window.addEventListener('storage', e => {
    if (e.key === K) { const a = JSON.stringify(cfg); cfg = le(); if (JSON.stringify(cfg) !== a) avisa('argos-prazo', { prazo: Object.assign({}, cfg) }); }
    else if (e.key === KR) { rc = null; avisa('argos-reclass', { de: 'outra aba' }); }
  });

  // ---------- reclassificações (alimentador-no-mapa.js grava; o painel e o export leem) ----------
  // item: {id, al, classe, trecho (nome ou ''), de, ate (poste ou vão de início e fim, quando marcado no mapa), km,
  //        vaos: [[id do vão no dados.js, poste1, poste2, classe de antes], ...], quando (AAAA-MM-DD hh:mm)}
  let rc = null;
  const lista = () => { if (!rc) { try { rc = JSON.parse(lsGet(KR) || '[]'); if (!Array.isArray(rc)) rc = []; } catch (e) { rc = []; } } return rc; };
  const grava = (motivo, al) => { const ok = lsSet(KR, rc.length ? JSON.stringify(rc) : null); avisa('argos-reclass', { motivo, al }); return ok; };
  const RECLASS = {
    lista: () => lista().slice(),
    doAl: al => lista().filter(x => x.al === al),
    poe(item) {
      lista();
      const agora = new Date();
      item = Object.assign({ id: 'r' + agora.getTime().toString(36) + Math.random().toString(36).slice(2, 5), quando: agora.toISOString().slice(0, 16).replace('T', ' ') }, item);
      rc.push(item);
      return grava('poe', item.al) ? item : null;
    },
    tira(id) { lista(); const i = rc.findIndex(x => x.id === id); if (i < 0) return false; const al = rc[i].al; rc.splice(i, 1); grava('tira', al); return true; },
    limpa(al) { lista(); rc = al ? rc.filter(x => x.al !== al) : []; grava('limpa', al); },
    // o JSON para o gerador oficial (documentado no próprio arquivo)
    exporta() {
      const als = {};
      for (const it of lista()) {
        const a = als[it.al] || (als[it.al] = { vaos: {}, vaos_id: {}, itens: [] });
        for (const v of it.vaos || []) { a.vaos[`${v[1]}-${v[2]}`] = it.classe; a.vaos_id[v[0]] = it.classe; }
        a.itens.push({ classe: it.classe, trecho: it.trecho || '', de: it.de || '', ate: it.ate || '', km: it.km || 0, n_vaos: (it.vaos || []).length, quando: it.quando });
      }
      return {
        _leia: [
          'Reclassificações de trecho feitas no mapa do ARGOS 2.0 (satélite > alimentador aberto > trecho > Reclassificar).',
          'Ficaram só no navegador de quem fez até este arquivo ser exportado: para valer para todos, o gerador oficial (dados.js, faixa.txt, estado.txt, limpeza.js) precisa ler este arquivo e refazer tudo.',
          'alimentadores.<COD>.vaos: cada vão do alimentador, "poste1-poste2" (as pontas do vão no dados.js do alimentador: colunas 6 e 7 de D.vaos) → a classe nova (T1, T2 ou T3).',
          'alimentadores.<COD>.vaos_id: o mesmo pelo id do vão no dados.js (coluna 5 de D.vaos, ex.: "TR-001").',
          'alimentadores.<COD>.itens: o que foi feito, na ordem (o trecho inteiro ou de um ponto a outro no mapa: de/ate são os postes); a última reclassificação de um vão vale.',
          'prazo_meses: os prazos de vencimento da faixa por classe que estavam em uso neste navegador (Configurações).'],
        formato: 1, gerado: new Date().toISOString().slice(0, 19), prazo_meses: Object.assign({}, cfg), alimentadores: als,
      };
    },
    baixa() {
      const j = RECLASS.exporta(), b = new Blob([JSON.stringify(j, null, 1)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = `reclassificacoes-argos-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      return j;
    },
  };

  // ---------- o painel Configurações (a casca é de quem chama: mapa-sat-to.js põe no vidro dele) ----------
  const CSS = '.cfg{display:grid;gap:10px;font:500 12.5px/1.4 var(--f-body,sans-serif);color:#f3f4f4}' +
    '.cfg h4{margin:0;font:700 11px/1.2 var(--f-body,sans-serif);letter-spacing:.08em;text-transform:uppercase;color:rgb(243 244 244 / .72)}' +
    '.cfg p{margin:0;color:rgb(243 244 244 / .7);font-size:11.5px}' +
    '.cfg-g{display:grid;grid-template-columns:auto 1fr auto;gap:6px 8px;align-items:center}' +
    '.cfg-g label{font:700 12px var(--f-mono,monospace)}.cfg-g i{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:6px;background:var(--c)}' +
    '.cfg-g input{box-sizing:border-box;width:100%;min-height:32px;padding:0 8px;border:1px solid rgba(255,255,255,.18);border-radius:8px;background:rgb(0 0 0 / .3);color:inherit;font:600 13px var(--f-mono,monospace)}' +
    '.cfg-g small{color:rgb(243 244 244 / .6);font-size:11px;white-space:nowrap}' +
    '.cfg-b{display:flex;flex-wrap:wrap;gap:6px}.cfg-b button{min-height:32px;padding:0 10px;border:1px solid rgba(255,255,255,.18);border-radius:8px;background:rgb(255 255 255 / .06);color:inherit;font:600 12px var(--f-body,sans-serif);cursor:pointer}' +
    '.cfg-b button:hover{background:rgb(255 255 255 / .12)}.cfg-b button.pri{background:var(--accent,#f08a5d);color:var(--on-accent,#14181b);border-color:transparent}' +
    '.cfg button:focus-visible,.cfg input:focus-visible{outline:2px solid var(--foco-mapa,#fde047);outline-offset:1px}' +
    '.cfg-ok{min-height:16px;color:#86efac;font-size:11.5px}';
  const COR = { T1: '#3b82f6', T2: '#22c55e', T3: '#facc15' };
  // op: {prazo, reclass} (os dois por padrão). (04/12, pedido do dono) o prazo saiu do mapa: fica só na tela Configurações de
  // faixa (priorizacao/pesos.html, {reclass: false}); a engrenagem do mapa fica com as reclassificações ({prazo: false})
  function painel(op) {
    op = Object.assign({ prazo: true, reclass: true }, op);
    if (!document.getElementById('cfg-css') && !op.semCss) { const s = document.createElement('style'); s.id = 'cfg-css'; s.textContent = CSS; document.head.append(s); }
    const el = document.createElement('form');
    el.className = 'cfg';
    el.noValidate = true;
    const pinta = () => {
      const n = lista().length, als = new Set(lista().map(x => x.al)).size;
      el.innerHTML = (op.prazo ? '<h4>Prazo de vencimento da faixa</h4>' +
        '<p>Meses entre uma limpeza e a próxima, por classe. Vale para a vista Vencimento, as cores, a legenda e o painel do alimentador.</p>' +
        `<div class="cfg-g">${['T1', 'T2', 'T3'].map(c => `<label for="cfg-${c}"><i style="--c:${COR[c]}"></i>${c}</label>` +
          `<input id="cfg-${c}" name="${c}" type="number" inputmode="numeric" min="1" max="${MAX}" step="1" value="${meses(c)}" aria-describedby="cfg-${c}-t">` +
          `<small id="cfg-${c}-t">${meses(c) % 12 ? 'meses' : 'meses · ' + texto(c)}</small>`).join('')}</div>` +
        `<p>"Vence em breve": falta até ${AVISO} meses, ou 1/3 do prazo se ele for curto (T1 agora: ${janela('T1')} ${janela('T1') === 1 ? 'mês' : 'meses'}).</p>` +
        '<div class="cfg-b"><button type="submit" class="pri">Aplicar</button><button type="button" data-cfg="padrao">Padrão (3 · 48 · 60)</button></div>' +
        '<div class="cfg-ok" role="status"></div>' : '') +
        (op.reclass ? '<h4>Reclassificações de trecho</h4>' +
        `<p>${n ? `${n} reclassificaç${n === 1 ? 'ão' : 'ões'} em ${als} alimentador${als === 1 ? '' : 'es'}, <b>só neste navegador</b> até exportar.` : 'Nenhuma. No alimentador aberto, escolha um trecho e use "Reclassificar".'}</p>` +
        (n ? '<div class="cfg-b"><button type="button" data-cfg="exporta">Exportar reclassificações (JSON)</button><button type="button" data-cfg="apaga">Apagar todas</button></div>' : '') : '') +
        '<p>Fica guardado só neste navegador.</p>';
    };
    const ok = t => { const o = el.querySelector('.cfg-ok'); if (o) o.textContent = t; };
    el.addEventListener('submit', e => {
      e.preventDefault();
      const novo = {}, ruins = [];
      for (const c of ['T1', 'T2', 'T3']) { const v = +el.elements[c].value; if (valido(v)) novo[c] = v; else ruins.push(c); }
      poe(novo); pinta();
      ok(ruins.length ? `${ruins.join(', ')}: use de 1 a ${MAX} meses (ficou o de antes).` : 'Prazos aplicados.');
    });
    el.addEventListener('click', e => {
      const b = e.target.closest('button[data-cfg]');
      if (!b) return;
      if (b.dataset.cfg === 'padrao') { poe(PADRAO); pinta(); ok('Prazos do padrão.'); }
      else if (b.dataset.cfg === 'exporta') RECLASS.baixa();
      else if (b.dataset.cfg === 'apaga' && confirm('Apagar todas as reclassificações guardadas neste navegador?')) { RECLASS.limpa(); pinta(); }
    });
    const ouve = () => { if (el.isConnected) pinta(); else { document.removeEventListener('argos-reclass', ouve); document.removeEventListener('argos-prazo', ouve); } };
    document.addEventListener('argos-reclass', ouve);
    if (op.prazo) document.addEventListener('argos-prazo', ouve);   // (mudado em outra aba: os campos acompanham)
    pinta();
    return el;
  }

  window.ARGOS_PRAZO = { padrao: PADRAO, get: () => Object.assign({}, cfg), poe, meses, janela, texto, somaMeses, vence, situacao, hoje: hojeIso, painel };
  window.ARGOS_RECLASS = RECLASS;
})();
