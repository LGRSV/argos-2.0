// Manutenção por situação da OS: o filtro ao lado do botão Manutenção. A executada é a camada de sempre; as outras vêm de ms.json (estado) e ms/ (alimentador).
// O que está marcado fica em E.off, como os outros filtros: 'sit:C' = criada marcada, 'sit:E' = executada desmarcada. Assim o Voltar e a recarga já guardam.
export const SM = {C: ['Criada', '#38bdf8'], P: ['Programada', '#a78bfa'], R: ['Reprogramada', '#f472b6'], D: ['Despachada', '#2dd4bf'], A: ['A reprogramar', '#fbbf24'], X: ['Cancelada', '#94a3b8']};
const KS = Object.keys(SM), AB = 'CPRDA'.split('');
export function situacao({E, le, $, avisa, int, escopo, feitas, antes, refaz}) {
  const cx = $('ms'), AL = {}; let M = null, pm = null; const on = k => E.off.has('sit:' + k), exec = () => !on('E'), lig = () => KS.filter(on), algum = () => KS.some(on);
  const pega = () => M || (pm ||= le('ms.json').then(j => { M = j; refaz(); }).catch(() => { pm = null; if (algum()) avisa('Não consegui carregar as OS por situação. Confira a internet.'); setTimeout(() => { if (algum()) pega(); }, 61e3); }), null);
  const traz = als => Promise.all([M || le('ms.json').then(j => { M = j; }), ...als.map(a => AL[a] || le(`ms/${a}.json`).then(j => { AL[a] = j; }))]);
  const sit = c => KS[Math.floor(c / 1000)], passa = c => !E.off.has('dep:' + 'DOS'[Math.floor(c / 100) % 10]) && !E.off.has('man:20' + c % 100), passaL = r => on(r[2]) && !E.off.has('dep:' + r[3]) && !E.off.has('man:' + Math.floor(r[4] / 1e4));
  // cada (lugar, código, quantas) do recorte da tela
  const cada = (f, s = escopo()) => { const P = M.p, O = M.o; for (let i = 0; i < O.length; i += 3) { const k = O[i] * 5; if (passa(O[i + 1]) && s.on.includes(P[k + 2]) && (!s.als || s.als.has(M.al[P[k]])) && (!s.mun || M.mun[P[k + 1]] === s.mun)) f(O[i], sit(O[i + 1]), O[i + 2], O[i + 1]); } };
  const conta = () => { const n = {}; if (M) cada((_, k, q) => { n[k] = (n[k] || 0) + q; }); return n; };
  const nome = () => { const L = lig(), t = L.length + exec(); return !L.length && exec() ? 'Situação' : !t ? 'Nenhuma' : t === 7 ? 'Todas' : !exec() && L.length === 5 && !on('X') ? 'Em aberto' : t === 1 ? SM[L[0]][0] : `${t} situações`; };
  const botao = () => !E.man ? '' : `<button data-ms="1" class="${algum() || !exec() ? 'on' : ''}" aria-expanded="${!cx.hidden}" aria-controls="ms" title="Escolher a situação da OS"><span>${nome()}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>`;
  function mostra() {
    if (cx.hidden) return; if (!E.man) return fecha(); if (!M) pega(); const n = conta(), f = feitas(), v = x => M ? int(x) : '…', cai = (ks, t, m, cor, c, filho) => { const q = ks.filter(c).length; return `<label class="${filho ? 'f' : ''}"><input type="checkbox" data-si="${ks.join('')}"${q === ks.length ? ' checked' : q ? ' data-meio="1"' : ''}>${cor ? `<b class="q" style="--c:${cor}"></b>` : ''}<span>${t}</span><i>${m}</i></label>`; };
    $('msl').innerHTML = cai(['E'], 'Executada', f == null ? '…' : int(f), '#22c55e', exec) + cai(AB, 'Em aberto', v(AB.reduce((a, k) => a + (n[k] || 0), 0)), '', on) + AB.map(k => cai([k], SM[k][0], v(n[k] || 0), SM[k][1], on, true)).join('') + cai(['X'], 'Cancelada', v(n.X || 0), SM.X[1], on);
    for (const i of cx.querySelectorAll('[data-meio]')) i.indeterminate = true;
  }
  const fecha = () => { cx.hidden = true; if ($('cz').hidden) document.body.classList.remove('cza'); }, alterna = () => { if (!cx.hidden) { fecha(); refaz(true); const b = document.querySelector('#camadas [data-ms]'); return b && b.focus({preventScroll: true}); } $('busca').hidden = true; $('olho').setAttribute('aria-expanded', false); cx.hidden = false; document.body.classList.add('cza'); mostra(); refaz(true); };
  cx.addEventListener('change', e => { const L = e.target.dataset.si; if (!L) return; antes(); for (const k of L) e.target.checked === (k !== 'E') ? E.off.add('sit:' + k) : E.off.delete('sit:' + k); if (algum()) pega(); refaz(); const i = cx.querySelector(`[data-si="${L}"]`); if (i) i.focus({preventScroll: true}); });
  $('msx').onclick = alterna; new MutationObserver(() => { if (!$('busca').hidden && !cx.hidden) { fecha(); refaz(true); } }).observe($('busca'), {attributes: true, attributeFilter: ['hidden']});
  // o alimentador aberto (ou o trecho escolhido, np) lista OS por OS
  const doAl = (al, clOn, np) => { const q = AL[al]; return q ? q.o.filter(r => { const p = q.pt[r[6]]; return passaL(r) && clOn(p[3]) && (!np || np(p[4], p[1], p[2])); }).map(r => ({n: r[0], t: M.tipos[r[1]], s: r[2], d: r[3], c: r[4], l: r[5], p: q.pt[r[6]]})) : null; };
  const soma = L => L.reduce((n, r) => (n[r.s] = (n[r.s] || 0) + 1, n), {}), itens = n => lig().map(k => [SM[k][0], n[k] || 0, SM[k][1]]);
  // no mapa: um símbolo por lugar, com quantas de cada situação; de longe os vizinhos se juntam
  const pontos = s => { const F = new Map(); if (M) cada((p, k, q) => { if (!on(k) || !M.p[p * 5 + 3]) return; const o = F.get(p) || F.set(p, {n: 0}).get(p); o[k] = (o[k] || 0) + q; o.n += q; }, s); return {type: 'FeatureCollection', features: [...F].map(([p, o]) => { const la = M.p[p * 5 + 3] / 1e5, lo = M.p[p * 5 + 4] / 1e5; return {type: 'Feature', properties: {a: M.al[M.p[p * 5]], la, lo, ...o}, geometry: {type: 'Point', coordinates: [lo, la]}}; })}; };
  const q = k => ['coalesce', ['get', k], 0], cor = ['case', ...KS.flatMap(k => [['==', q(k), ['max', ...KS.map(q)]], SM[k][1]]), '#888'];
  return {SM, exec, algum, lig, pega, traz, botao, mostra, fecha, alterna, aberto: () => !cx.hidden, conta, doAl, soma, itens, pontos, tem: () => !!M, leu: al => !!AL[al], cor, grupos: {n: ['+', ['get', 'n']], ...Object.fromEntries(KS.map(k => [k, ['+', q(k)]]))}};
}
