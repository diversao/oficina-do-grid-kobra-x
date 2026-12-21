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
    impressora: 'anycubickobrax',
    conta: null, // { nome, em } quando os custos vieram da conta da Oficina do Grid
  });
  const PACOTE = 'perfis/anycubic-kobra-x.json';

  // No armazenamento, `custos` (gerais) e `maquinas` (por impressora) guardam so o que
  // o usuario mudou; o resto vem dos valores de partida.
  const preco = () => root.OGPreco;
  function completar(v) {
    const p = { ...PADRAO, ...v, custos: { ...(v && v.custos) }, maquinas: { ...(v && v.maquinas) } };
    // ate a 1.2.2 os dados da impressora ficavam junto dos custos, e so havia a Kobra X
    const antigos = preco().DA_MAQUINA.filter((k) => k in p.custos);
    if (antigos.length) {
      const id = PADRAO.impressora;
      p.maquinas[id] = { ...Object.fromEntries(antigos.map((k) => [k, p.custos[k]])), ...p.maquinas[id] };
      antigos.forEach((k) => delete p.custos[k]);
    }
    return p;
  }
  // o que esta guardado, ja com a migracao, sem os valores de partida
  function lerSalvos() {
    return new Promise((ok) => {
      try { chrome.storage.sync.get({ ...PADRAO, custos: {}, maquinas: {} }, (v) => ok(completar(v))); }
      catch { ok(completar({})); }
    });
  }
  // todos os custos que a conta usa, para a impressora escolhida
  function custosDe(salvos) {
    const idioma = root.OGTextos.idioma();
    return { ...preco().padroes(idioma, salvos.impressora), ...salvos.custos, ...salvos.maquinas[salvos.impressora] };
  }
  // `custos`: os da impressora escolhida, prontos para a conta. `gerais` e `maquinas`: o guardado.
  async function ler() {
    const salvos = await lerSalvos();
    return { ...salvos, gerais: salvos.custos, custos: custosDe(salvos) };
  }
  function gravar(parcial) {
    return new Promise((ok) => {
      try { chrome.storage.sync.set(parcial, () => ok()); } catch { ok(); }
    });
  }
  // Separa os custos: os da impressora vao para `maquinas[impressora]` (o apelido
  // trazido da conta fica), os outros para `custos`. Guarda so o que difere dos
  // valores de partida; preco de material vazio volta a valer o do PLA.
  async function gravarCustos(custos, impressora) {
    const salvos = await lerSalvos();
    const id = impressora || salvos.impressora;
    const idioma = root.OGTextos.idioma();
    const gerais = preco().padroesGerais(idioma), daMaquina = preco().padroesDaMaquina(idioma, id);
    const diferentes = (partida, chaves) => Object.fromEntries(chaves
      .filter((k) => custos[k] !== undefined && custos[k] !== '' && custos[k] !== partida[k]).map((k) => [k, custos[k]]));
    const novosGerais = diferentes(gerais, [...Object.keys(gerais), ...preco().MATERIAIS.map((m) => 'preco' + m)]);
    const { apelido } = salvos.maquinas[id] || {};
    const maquina = { ...(apelido ? { apelido } : {}), ...diferentes(daMaquina, preco().DA_MAQUINA) };
    const maquinas = { ...salvos.maquinas };
    if (Object.keys(maquina).length) maquinas[id] = maquina; else delete maquinas[id];
    return gravar({ custos: novosGerais, maquinas });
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

  root.OGPreferencias = { PADRAO, completar, custosDe, lerSalvos, ler, gravar, gravarCustos, paraOMotor, carregarPacote, salvarArquivo, nomeConvertido };
})(typeof globalThis !== 'undefined' ? globalThis : this);
