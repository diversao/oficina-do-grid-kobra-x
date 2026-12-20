// Oficina do Grid - no site da nuvem Anycubic (cloud-universe.anycubic.com).
//
// So age quando o painel da Oficina do Grid pediu para conectar a conta: ai
// espera a pessoa entrar na conta (o proprio site guarda o login em
// localStorage "XX-Token") e entrega esse login ao fundo da extensao, que o
// repassa ao painel. A senha e digitada so no site da Anycubic e nunca e lida.
(() => {
  'use strict';
  if (window.__oficinaDoGridAnycubic) return;
  window.__oficinaDoGridAnycubic = true;

  const CHAVE = 'XX-Token';
  const INICIO = Date.now();
  const LIMITE = 15 * 60 * 1000;

  let parado = false;
  async function olhar() {
    if (parado) return;
    if (Date.now() - INICIO > LIMITE) { parado = true; return; }
    let pedido = null;
    try { pedido = await chrome.runtime.sendMessage({ tipo: 'anycubic-pendente' }); } catch (e) { parado = true; return; }
    if (pedido && pedido.pendente) {
      let token = '';
      try { token = String(localStorage.getItem(CHAVE) || '').replace(/^"|"$/g, '').trim(); } catch (e) {}
      if (token.length >= 20) {
        const r = await chrome.runtime.sendMessage({ tipo: 'anycubic-achado', token }).catch(() => null);
        if (r && r.entregue) { parado = true; mostrarAviso(); return; }
      }
    }
    setTimeout(olhar, 1500);
  }

  function mostrarAviso() {
    try {
      const caixa = document.createElement('div');
      caixa.setAttribute('role', 'status');
      caixa.textContent = 'Oficina do Grid: conta Anycubic conectada. Pode voltar ao painel.';
      caixa.style.cssText = 'position:fixed;z-index:2147483647;right:18px;bottom:18px;background:#000;color:#fff;border-left:4px solid #fa4309;padding:12px 16px;font:600 14px system-ui,sans-serif;border-radius:4px;box-shadow:0 8px 24px rgba(0,0,0,.35)';
      document.documentElement.appendChild(caixa);
      setTimeout(() => caixa.remove(), 6000);
    } catch (e) {}
  }

  olhar();
})();
