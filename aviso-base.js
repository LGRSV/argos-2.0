// Pop-up fixo: aparece quando a atualização das bases falha e some sozinho quando volta ao normal. Confere a cada 5 min.
(() => {
  const s = document.currentScript, url = (s && s.dataset.url) || 'https://raw.githubusercontent.com/LGRSV/argos-2.0/avisos/aviso.json';
  const FECHADO = 'argos-aviso-fechado', lido = () => { try { return localStorage.getItem(FECHADO); } catch { return fechado; } };
  let caixa, chave, fechado;      // fechado no × só volta quando houver uma falha nova
  const ve = async () => {
    let d; try { d = await (await fetch(url + '?t=' + Math.floor(Date.now() / 3e5), {cache: 'no-store'})).json(); } catch { return; }
    chave = (d.quando || '') + '|' + (d.texto || '');
    if (d.estado !== 'falha' || lido() === chave) { if (caixa) caixa.remove(); caixa = null; return; }
    if (!caixa) {
      caixa = document.createElement('div'); caixa.setAttribute('role', 'alert');
      caixa.style.cssText = 'position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:9999;box-sizing:border-box;width:max-content;max-width:min(440px,calc(100vw - 24px));padding:12px 52px 12px 16px;border-radius:12px;background:#7a1f1f;color:#fff;border:1px solid #ff8a7a;box-shadow:0 8px 30px #0009;font:500 15px/1.4 "IBM Plex Sans",system-ui,sans-serif';
      const x = document.createElement('button'); x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', 'Fechar aviso');
      x.style.cssText = 'position:absolute;top:2px;right:2px;width:44px;height:44px;padding:0;border:0;background:none;color:#fff;font:400 26px/1 system-ui,sans-serif;cursor:pointer';
      x.onclick = () => { fechado = chave; try { localStorage.setItem(FECHADO, chave); } catch { /* sem armazenamento: vale só nesta página */ } caixa.remove(); caixa = null; };
      caixa.append(document.createElement('b'), document.createElement('div'), x); document.body.append(caixa);
    }
    caixa.firstChild.textContent = 'Base não atualizou (' + (d.quando || '') + ')'; caixa.children[1].textContent = d.texto || '';
  };
  ve(); setInterval(ve, 3e5);
})();
