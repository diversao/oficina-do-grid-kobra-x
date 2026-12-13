// Oficina do Grid - painel de conversao nas paginas de modelo do MakerWorld.
//
// Nao altera nem intercepta nada do site: o painel fica num canto, isolado
// em shadow DOM, e pede o 3MF pela mesma chamada que o botao de download do
// MakerWorld usa, com a sessao que o usuario ja tem aberta.
(() => {
  'use strict';
  if (window.__oficinaDoGridKX) return;
  window.__oficinaDoGridKX = true;

  const { OGMotor, OGPreferencias, OGRelatorio, OGTextos } = globalThis;
  const t = OGTextos.t;
  const idDoModelo = () => (location.pathname.match(/\/models\/(\d+)/) || [])[1] || null;

  // ------------------------------------------------------------------ MakerWorld

  class Falha extends Error {
    constructor(mensagem, dica) { super(mensagem); this.dica = dica || ''; }
  }

  async function lerModelo(id) {
    try {
      const pagina = JSON.parse(document.getElementById('__NEXT_DATA__').textContent).props.pageProps.design;
      if (pagina && String(pagina.id) === String(id) && Array.isArray(pagina.instances)) return pagina;
    } catch { /* pagina aberta por navegacao interna: busca abaixo */ }
    const r = await fetch(`/api/v1/design-service/design/${id}`, { credentials: 'include' });
    if (!r.ok) throw new Falha(t('erro.lerPerfis'), t('erro.recarregue'));
    return r.json();
  }

  function perfilEscolhido(modelo) {
    const instancias = modelo.instances || [];
    const daUrl = (location.hash.match(/profileId-(\d+)/) || [])[1];
    return instancias.find((i) => String(i.id) === daUrl)
      || instancias.find((i) => i.id === modelo.defaultInstanceId)
      || instancias[0] || null;
  }

  async function baixarOriginal(perfil) {
    const r = await fetch(`/api/v1/design-service/instance/${perfil.id}/f3mf?type=download`, { credentials: 'include' });
    if (r.status === 401 || r.status === 403) {
      throw new Falha(t('erro.login'), t('erro.loginDica'));
    }
    if (r.status === 418 || r.status === 429) {
      throw new Falha(t('erro.verificacao'), t('erro.verificacaoDica'));
    }
    if (!r.ok) throw new Falha(t('erro.http', r.status), t('erro.instantes'));
    const dados = await r.json().catch(() => null);
    if (!dados || !dados.url) throw new Falha(t('erro.naoLiberou'), t('erro.naoLiberouDica'));
    const arquivo = await fetch(dados.url);
    if (!arquivo.ok) throw new Falha(t('erro.download'), t('erro.instantes'));
    return { bytes: new Uint8Array(await arquivo.arrayBuffer()), nome: dados.name || `${perfil.title || 'projeto'}.3mf` };
  }

  // ------------------------------------------------------------------ painel

  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; }
    .caixa {
      position: fixed; right: 20px; bottom: 20px; z-index: 2147483000; width: 348px; max-width: calc(100vw - 24px);
      font: 14px/1.4 "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; color: #f2f2f2;
      background: #141414; border: 1px solid #2c2c2c; border-radius: 12px;
      box-shadow: 0 18px 44px rgba(0,0,0,.55); overflow: hidden;
    }
    .topo { display: flex; align-items: center; gap: 10px; padding: 10px 12px; background: #0b0b0b; border-bottom: 2px solid #ee5206; }
    .topo img { width: 38px; height: 38px; border-radius: 50%; flex: none; }
    .marca { flex: 1; min-width: 0; }
    .marca b { display: block; font-size: 15px; font-style: italic; font-weight: 800; letter-spacing: .4px; text-transform: uppercase; color: #fff; }
    .marca b span { color: #ee5206; }
    .marca small { display: block; font-size: 11.5px; color: #9a9a9a; }
    .icone { all: unset; cursor: pointer; width: 28px; height: 28px; border-radius: 6px; display: grid; place-items: center; color: #9a9a9a; font-size: 18px; line-height: 1; }
    .icone:hover { background: #222; color: #fff; }
    .icone:focus-visible, .botao:focus-visible, .bolha:focus-visible { outline: 2px solid #ee5206; outline-offset: 2px; }
    .corpo { padding: 12px; max-height: min(62vh, 520px); overflow: auto; }
    .perfil { font-size: 12px; color: #9a9a9a; margin-bottom: 4px; }
    .titulo { font-weight: 600; color: #fff; margin-bottom: 12px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .botao {
      all: unset; box-sizing: border-box; cursor: pointer; display: block; width: 100%; text-align: center;
      padding: 11px 14px; border-radius: 8px; background: #ee5206; color: #fff; font: inherit; font-weight: 700;
    }
    .botao:hover { background: #ff6a1f; }
    .botao[disabled] { background: #3a2a20; color: #c9a691; cursor: default; }
    .estado { margin-top: 10px; font-size: 13px; color: #cfcfcf; }
    .estado.ok { color: #7fd18a; font-weight: 600; }
    .estado.erro { color: #ff8f8f; font-weight: 600; }
    .dica { margin-top: 4px; font-size: 12.5px; color: #b5b5b5; }
    .resultado { margin-top: 12px; padding-top: 12px; border-top: 1px solid #2a2a2a; }
    .rodape { padding: 8px 12px; border-top: 1px solid #222; font-size: 11.5px; color: #7d7d7d; display: flex; justify-content: space-between; gap: 8px; }
    .rodape a { color: #b5b5b5; text-decoration: none; cursor: pointer; }
    .rodape a:hover { color: #ee5206; }
    .bolha {
      all: unset; position: fixed; right: 20px; bottom: 20px; z-index: 2147483000; cursor: pointer;
      width: 56px; height: 56px; border-radius: 50%; background: #0b0b0b; border: 2px solid #ee5206;
      box-shadow: 0 10px 28px rgba(0,0,0,.5); display: grid; place-items: center;
    }
    .bolha img { width: 48px; height: 48px; border-radius: 50%; }
    [hidden] { display: none !important; }
  ` + OGRelatorio.CSS;

  const hospedeiro = document.createElement('div');
  hospedeiro.id = 'oficina-do-grid';
  const sombra = hospedeiro.attachShadow({ mode: 'closed' });
  const logo = chrome.runtime.getURL('icones/logo192.png');
  const el = (tag, classe, texto) => {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto !== undefined) e.textContent = texto;
    return e;
  };

  const estilo = el('style');
  estilo.textContent = CSS;
  const bolha = el('button', 'bolha');
  bolha.title = t('painel.bolha');
  bolha.setAttribute('aria-label', bolha.title);
  const imgBolha = el('img'); imgBolha.src = logo; imgBolha.alt = '';
  bolha.appendChild(imgBolha);

  const caixa = el('section', 'caixa');
  caixa.setAttribute('aria-label', 'Oficina do Grid');
  const topo = el('header', 'topo');
  const imgTopo = el('img'); imgTopo.src = logo; imgTopo.alt = '';
  const marca = el('div', 'marca');
  const nomeMarca = el('b');
  nomeMarca.append('Oficina do ', el('span', '', 'Grid'));
  marca.append(nomeMarca, el('small', '', t('painel.subtitulo')));
  const recolher = el('button', 'icone', '–');
  recolher.title = t('painel.recolher');
  recolher.setAttribute('aria-label', t('painel.recolher'));
  topo.append(imgTopo, marca, recolher);

  const corpo = el('div', 'corpo');
  const rotuloPerfil = el('div', 'perfil', t('painel.perfil'));
  const tituloPerfil = el('div', 'titulo', '…');
  const botao = el('button', 'botao', t('painel.converter'));
  const estado = el('div', 'estado');
  estado.setAttribute('role', 'status');
  const dica = el('div', 'dica');
  const resultado = el('div', 'resultado');
  resultado.hidden = true;
  corpo.append(rotuloPerfil, tituloPerfil, botao, estado, dica, resultado);

  const rodape = el('footer', 'rodape');
  const preferencias = el('a', '', t('painel.preferencias'));
  preferencias.setAttribute('role', 'link');
  preferencias.tabIndex = 0;
  rodape.append(el('span', '', t('painel.rodape')), preferencias);
  caixa.append(topo, corpo, rodape);
  sombra.append(estilo, bolha, caixa);

  function mostrar(recolhido) {
    caixa.hidden = recolhido;
    bolha.hidden = !recolhido;
  }
  function dizer(texto, tipo, ajuda) {
    estado.textContent = texto || '';
    estado.className = 'estado' + (tipo ? ' ' + tipo : '');
    dica.textContent = ajuda || '';
  }

  // ------------------------------------------------------------------ estado da pagina

  let modelo = null;
  let chaveAtual = '';
  let ocupado = false;

  async function atualizar() {
    const id = idDoModelo();
    if (!id) {
      if (hospedeiro.isConnected) hospedeiro.remove();
      chaveAtual = '';
      return;
    }
    if (!hospedeiro.isConnected) document.documentElement.appendChild(hospedeiro);
    const chave = id + location.hash;
    if (chave === chaveAtual || ocupado) return;
    chaveAtual = chave;
    try {
      if (!modelo || String(modelo.id) !== id) {
        tituloPerfil.textContent = '…';
        modelo = await lerModelo(id);
        resultado.hidden = true;
        dizer('');
      }
      const perfil = perfilEscolhido(modelo);
      tituloPerfil.textContent = perfil ? (perfil.title || t('painel.semNome')) : t('painel.semPerfil');
      botao.disabled = !perfil;
    } catch (e) {
      tituloPerfil.textContent = t('painel.modelo');
      dizer(e.message, 'erro', e.dica);
    }
  }

  async function converter() {
    if (ocupado) return;
    const id = idDoModelo();
    if (!id) return;
    ocupado = true;
    botao.disabled = true;
    resultado.hidden = true;
    try {
      dizer(t('painel.lendo'));
      if (!modelo || String(modelo.id) !== id) modelo = await lerModelo(id);
      const perfil = perfilEscolhido(modelo);
      if (!perfil) throw new Falha(t('painel.semPerfil'));
      tituloPerfil.textContent = perfil.title || t('painel.semNome');

      dizer(t('painel.baixando'));
      const original = await baixarOriginal(perfil);

      dizer(t('painel.convertendo'));
      const prefs = await OGPreferencias.ler();
      const pacote = await OGPreferencias.carregarPacote();
      const saida = await OGMotor.converter(original.bytes, pacote, OGPreferencias.paraOMotor(prefs));

      const nome = OGPreferencias.nomeConvertido(original.nome);
      OGPreferencias.salvarArquivo(saida.bytes, nome);
      dizer(t('painel.pronto'), 'ok', nome);
      resultado.replaceChildren(OGRelatorio.montar(saida.relatorio));
      resultado.hidden = false;
    } catch (e) {
      console.error('[Oficina do Grid]', e);
      dizer(e.message || t('painel.falhou'), 'erro', e.dica || t('painel.falhouDica'));
    } finally {
      ocupado = false;
      botao.disabled = false;
    }
  }

  botao.addEventListener('click', converter);
  recolher.addEventListener('click', () => { mostrar(true); OGPreferencias.gravar({ painelRecolhido: true }); });
  bolha.addEventListener('click', () => { mostrar(false); OGPreferencias.gravar({ painelRecolhido: false }); });
  const abrirPreferencias = () => chrome.runtime.sendMessage({ abrir: 'opcoes' });
  preferencias.addEventListener('click', abrirPreferencias);
  preferencias.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') abrirPreferencias(); });

  OGPreferencias.ler().then((p) => { mostrar(!!p.painelRecolhido); atualizar(); });
  // o MakerWorld troca de pagina sem recarregar: acompanha o endereco
  window.addEventListener('hashchange', atualizar);
  window.addEventListener('popstate', atualizar);
  setInterval(atualizar, 1000);
})();
