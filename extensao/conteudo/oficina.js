// Oficina do Grid - ponte entre o painel (oficinadogrid.com.br/painel) e a extensao.
//
// Avisa o painel que a extensao esta instalada e, quando a pessoa clica em
// "Conectar conta Anycubic", pede ao fundo da extensao o login do site da
// Anycubic. Nada e lido do painel: so as mensagens que ele mesmo envia.
(() => {
  'use strict';
  if (window.__oficinaDoGridPonte) return;
  window.__oficinaDoGridPonte = true;

  const versao = chrome.runtime.getManifest().version;
  const paraPagina = (dados) => window.postMessage({ source: 'odg-ext', ...dados }, location.origin);
  const ola = () => paraPagina({ type: 'hello', version: versao });

  window.addEventListener('message', (e) => {
    if (e.source !== window || e.origin !== location.origin) return;
    const m = e.data;
    if (!m || m.source !== 'odg-page') return;
    if (m.type === 'ping') ola();
    else if (m.type === 'get-anycubic-token') {
      chrome.runtime.sendMessage({ tipo: 'anycubic-pedir', novo: !!m.fresh, recusado: typeof m.rejected === 'string' ? m.rejected : '' }).catch(() => {
        paraPagina({ type: 'anycubic-error', error: 'A extensão foi atualizada. Recarregue esta página e tente de novo.' });
      });
    }
  });

  chrome.runtime.onMessage.addListener((m) => {
    if (m && m.tipo === 'anycubic-token') paraPagina({ type: 'anycubic-token', token: m.token });
    else if (m && m.tipo === 'anycubic-erro') paraPagina({ type: 'anycubic-error', error: m.erro });
  });

  ola();
})();
