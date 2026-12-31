// Escolher o lugar: um botão com o nome de onde se está e uma caixa com regional, polo e município, que também acha o que se escreve. O select #regiao continua guardando a escolha.
const liso = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function lugar({E, $, polos, nome, vai, abre}) {
  const cx = $('lg'), bt = $('lgb'), q = $('lgq'), atual = () => E.reg ? E.reg.k + ':' + (E.reg.v || '') : ''; let at = -1;
  const b = (v, t, x = '') => `<button data-v="${v}" aria-pressed="${atual() === v}">${t}${x ? `<small>${x}</small>` : ''}</button>`;
  // o que começa com o texto vem antes do que só o contém
  function lista() {
    const t = liso(q.value.trim()), M = (E.mun || []).map(m => [`mun:${m.n}`, m.n, m.p || '']).sort((x, y) => x[1].localeCompare(y[1])), P = polos(), R = ['Norte', 'Centro', 'Sul']; at = -1;
    if (!t) { $('lgl').innerHTML = `<button class="es" data-v="to:" aria-pressed="${atual() === 'to:'}">Números do Tocantins inteiro</button><h4>Regional</h4><div class="ch">${R.map(r => b('reg:' + r, r)).join('')}</div><h4>Polo</h4><div class="ch">${P.map(([p]) => b('polo:' + p, p)).join('')}</div><h4>Município</h4><div class="li">${M.map(m => b(...m)).join('')}</div>`; return; }
    const L = [['to:', 'Tocantins', 'estado'], ...R.map(r => ['reg:' + r, 'Regional ' + r, 'regional']), ...P.map(([p, r]) => ['polo:' + p, 'Polo ' + p, 'regional ' + r]), ...M.map(([v, n, p]) => [v, n, p ? 'polo ' + p : 'município'])].filter(x => liso(x[1]).includes(t)), c = x => liso(x[1]).replace(/^(polo|regional) /, '').startsWith(t) ? 0 : 1; L.sort((x, y) => c(x) - c(y));
    $('lgl').innerHTML = L.length ? `<div class="li">${L.map(x => b(...x)).join('')}</div>` : '<p>Nenhum lugar com esse nome.</p>'; marca(L.length ? 0 : -1);
  }
  const marca = i => { const L = [...$('lgl').querySelectorAll('[data-v]')]; if (at >= 0 && L[at]) L[at].classList.remove('at'); at = L.length ? Math.max(0, Math.min(L.length - 1, i)) : -1; if (at >= 0) { L[at].classList.add('at'); L[at].scrollIntoView({block: 'nearest'}); } };
  const mostra = () => { const v = !!E.reg; $('lgn').textContent = v ? nome(E.reg) : 'Todo o estado'; $('lgx').hidden = !v; $('alto').classList.toggle('on', v); if (!cx.hidden) lista(); };
  const fecha = foco => { if (cx.hidden) return; cx.hidden = true; q.value = ''; bt.setAttribute('aria-expanded', false); document.body.classList.remove('lga'); if (foco) bt.focus({preventScroll: true}); };
  bt.onclick = () => { if (!cx.hidden) return fecha(); abre(); cx.hidden = false; bt.setAttribute('aria-expanded', true); document.body.classList.add('lga'); lista(); $('lgl').scrollTop = 0; if (matchMedia('(pointer:fine)').matches) q.focus({preventScroll: true}); };
  $('lgx').onclick = () => { fecha(); vai(''); }; q.oninput = lista;
  q.onkeydown = e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); marca(at + (e.key === 'ArrowDown' ? 1 : -1)); } else if (e.key === 'Enter') { const x = $('lgl').querySelectorAll('[data-v]')[at]; if (x) x.click(); } };
  $('lgl').onclick = e => { const x = e.target.closest('[data-v]'); if (!x) return; fecha(); vai(x.dataset.v); };
  new MutationObserver(() => { if (!$('busca').hidden) fecha(); }).observe($('busca'), {attributes: true, attributeFilter: ['hidden']}); document.addEventListener('pointerdown', e => { if (!cx.hidden && !cx.contains(e.target) && !$('alto').contains(e.target)) fecha(); });
  return {mostra, fecha, aberto: () => !cx.hidden};
}
