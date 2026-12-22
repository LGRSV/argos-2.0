// Pop-up fixo: aparece quando a atualização das bases falha e some sozinho quando volta ao normal. Confere a cada 5 min.
(() => {
  const s = document.currentScript, url = (s && s.dataset.url) || 'https://raw.githubusercontent.com/LGRSV/argos-2.0/avisos/aviso.json';
  let caixa;
  const ve = async () => {
    let d; try { d = await (await fetch(url + '?t=' + Math.floor(Date.now() / 3e5), {cache: 'no-store'})).json(); } catch { return; }
    if (d.estado !== 'falha') { if (caixa) caixa.remove(); caixa = null; return; }
    if (!caixa) {
      caixa = document.createElement('div'); caixa.setAttribute('role', 'alert');
      caixa.style.cssText = 'position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:9999;box-sizing:border-box;width:max-content;max-width:min(440px,calc(100vw - 24px));padding:12px 16px;border-radius:12px;background:#7a1f1f;color:#fff;border:1px solid #ff8a7a;box-shadow:0 8px 30px #0009;font:500 15px/1.4 "IBM Plex Sans",system-ui,sans-serif';
      caixa.append(document.createElement('b'), document.createElement('div')); document.body.append(caixa);
    }
    caixa.firstChild.textContent = 'Base não atualizou (' + (d.quando || '') + ')'; caixa.lastChild.textContent = d.texto || '';
  };
  ve(); setInterval(ve, 3e5);
})();
