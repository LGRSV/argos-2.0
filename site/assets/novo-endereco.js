// O ARGOS mudou de endereço (pedido do usuário): este (lgrsv.github.io/argos-2.0/site/) é o antigo. Em qualquer página
// dele publicada no GitHub Pages, um aviso por cima de tudo leva à mesma página no novo
// (lgrsv.github.io/vera-vegeta-o-back/teste/), com o mesmo ?… e #… (central/#mapa → central/#mapa); a página que não
// existe lá vai para a Central. Sozinho, ele abre o novo em 6 s; "Ir agora" já vai. Fora do GitHub Pages (a cópia local,
// servidor.py) e dentro de um quadro (a página que a Central antiga mostra: o aviso fica com a Central) não faz nada.
// Entra pelo menu.js (todas as páginas que o têm) e direto nas que não o carregam (central, apresentação, programação,
// acompanhamento).
(function () {
  if (window.__novoEndereco) return;
  window.__novoEndereco = true;
  if (!/(^|\.)github\.io$/.test(location.hostname)) return;
  try { if (window.top !== window) return; } catch (e) { return; }
  const NOVO = 'https://lgrsv.github.io/vera-vegeta-o-back/teste/', ESPERA = 6;
  const m = /\/site\/(.*)$/.exec(location.pathname);
  const resto = m ? m[1] : 'central/';
  const alvo = NOVO + resto + location.search + location.hash, central = NOVO + 'central/' + (resto.startsWith('central/') ? location.hash : '');
  let destino = alvo;
  // a página existe no novo? (o mesmo endereço lgrsv.github.io: a consulta vale); sem resposta, vai ao mesmo caminho
  const confere = fetch(NOVO + resto, { method: 'HEAD', cache: 'no-store' })
    .then(r => { if (!r.ok) destino = central; }).catch(() => {});
  const vai = () => confere.then(() => location.replace(destino));
  const poe = () => {
    const css = document.createElement('style');
    css.textContent = '.ne-fundo{position:fixed;inset:0;z-index:2147483646;background:rgba(5,8,12,.72);display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,-apple-system,"Segoe UI",sans-serif}' +
      '.ne-caixa{max-width:440px;width:100%;background:#12171d;color:#e8edf2;border:1px solid #2a323b;border-radius:14px;box-shadow:0 18px 50px rgba(0,0,0,.5);padding:22px 22px 18px}' +
      '.ne-caixa *{text-transform:none;font-family:system-ui,-apple-system,"Segoe UI",sans-serif}.ne-caixa .ne-url{font-family:ui-monospace,Menlo,Consolas,monospace}.ne-caixa h2{margin:0 0 8px;font-size:19px;letter-spacing:.02em}.ne-caixa p{margin:0 0 12px;font-size:14px;line-height:1.5;color:#b8c2cc}' +
      '.ne-url{display:block;word-break:break-all;font:600 13px ui-monospace,Menlo,Consolas,monospace;color:#fb923c;margin:0 0 14px}' +
      '.ne-acoes{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.ne-ir{background:#fb923c;color:#111;border:0;border-radius:10px;padding:11px 18px;font:700 14px system-ui,sans-serif;cursor:pointer;min-height:44px}' +
      '.ne-ir:focus-visible{outline:3px solid #fff;outline-offset:2px}.ne-conta{font-size:13px;color:#8b96a1}';
    document.head.appendChild(css);
    const f = document.createElement('div');
    f.className = 'ne-fundo';
    f.setAttribute('role', 'dialog'); f.setAttribute('aria-modal', 'true'); f.setAttribute('aria-labelledby', 'ne-tit');
    f.innerHTML = '<div class="ne-caixa"><h2 id="ne-tit">O ARGOS mudou de endereço</h2>' +
      '<p>Esta é a versão antiga. A versão atual, com todas as atualizações, fica no novo endereço:</p>' +
      '<a class="ne-url" href="' + NOVO + 'central/">' + NOVO.replace('https://', '') + 'central/</a>' +
      '<p>Atualize o seu favorito. As faixas salvas e as preferências deste navegador continuam lá.</p>' +
      '<div class="ne-acoes"><button type="button" class="ne-ir">Ir agora</button><span class="ne-conta" aria-live="polite"></span></div></div>';
    document.body.appendChild(f);
    const bt = f.querySelector('.ne-ir'), conta = f.querySelector('.ne-conta');
    bt.addEventListener('click', vai);
    bt.focus();
    let s = ESPERA;
    const tique = () => { if (s <= 0) { conta.textContent = 'Abrindo…'; vai(); return; } conta.textContent = 'Abrindo em ' + s + ' s…'; s--; setTimeout(tique, 1000); };
    tique();
  };
  if (document.body) poe(); else document.addEventListener('DOMContentLoaded', poe);
})();
