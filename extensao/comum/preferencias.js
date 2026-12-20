// Preferencias do usuario, guardadas no armazenamento do navegador.
(function (root) {
  'use strict';

  const PADRAO = Object.freeze({
    bico: 'auto',
    alturaDeCamada: 'autor',
    ajustesDoAutor: true,
    suporteDoAutor: true,
    limitarVelocidades: true,
    painelRecolhido: false,
    mostrarPreco: true,
  });
  const PACOTE = 'perfis/anycubic-kobra-x.json';

  // `custos` guarda so o que o usuario mudou; o resto vem dos valores de partida
  function ler() {
    const completar = (v) => ({ ...PADRAO, ...v, custos: { ...root.OGPreco.padroes(root.OGTextos.idioma()), ...(v && v.custos) } });
    return new Promise((ok) => {
      try { chrome.storage.sync.get({ ...PADRAO, custos: {} }, (v) => ok(completar(v))); }
      catch { ok(completar({})); }
    });
  }
  function gravar(parcial) {
    return new Promise((ok) => {
      try { chrome.storage.sync.set(parcial, () => ok()); } catch { ok(); }
    });
  }
  // guarda so o que difere dos valores de partida
  function gravarCustos(custos) {
    const partida = root.OGPreco.padroes(root.OGTextos.idioma());
    return gravar({ custos: Object.fromEntries(Object.keys(partida).filter((k) => custos[k] !== partida[k]).map((k) => [k, custos[k]])) });
  }
  // so o que o motor entende
  function paraOMotor(p) {
    return {
      bico: p.bico, alturaDeCamada: p.alturaDeCamada, ajustesDoAutor: p.ajustesDoAutor,
      suporteDoAutor: p.suporteDoAutor, limitarVelocidades: p.limitarVelocidades,
    };
  }
  let pacoteEmCache = null;
  async function carregarPacote() {
    if (!pacoteEmCache) {
      // fora da extensao (pagina aberta por um servidor de teste) usa caminho relativo
      const naExtensao = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL;
      const r = await fetch(naExtensao ? chrome.runtime.getURL(PACOTE) : new URL('../' + PACOTE, location.href));
      if (!r.ok) throw new Error(root.OGTextos.t('erro.pacote'));
      pacoteEmCache = await r.json();
    }
    return pacoteEmCache;
  }
  function salvarArquivo(bytes, nome) {
    const url = URL.createObjectURL(new Blob([bytes], { type: 'model/3mf' }));
    const a = document.createElement('a');
    a.href = url; a.download = nome; a.style.display = 'none';
    document.documentElement.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 30000);
  }
  function nomeConvertido(nome) {
    const base = String(nome || 'projeto').replace(/\.3mf$/i, '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() || 'projeto';
    return `${base} - Kobra X.3mf`;
  }

  root.OGPreferencias = { PADRAO, ler, gravar, gravarCustos, paraOMotor, carregarPacote, salvarArquivo, nomeConvertido };
})(typeof globalThis !== 'undefined' ? globalThis : this);
