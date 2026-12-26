// Oficina do Grid - painel de conversao nas paginas de modelo do MakerWorld.
//
// Nao altera nem intercepta nada do site: o painel fica num canto, isolado
// em shadow DOM, e pede o 3MF pela mesma chamada que o botao de download do
// MakerWorld usa, com a sessao que o usuario ja tem aberta.
(() => {
  'use strict';
  if (window.__oficinaDoGridKX) return;
  window.__oficinaDoGridKX = true;

  const { OGCafe, OGMotor, OGPreco, OGPreferencias, OGRelatorio, OGTextos } = globalThis;
  const t = OGTextos.t;
  const idDoModelo = () => (location.pathname.match(/\/models\/(\d+)/) || [])[1] || null;

  // ------------------------------------------------------------------ MakerWorld

  class Falha extends Error {
    constructor(mensagem, dica) { super(mensagem); this.dica = dica || ''; }
  }

  async function lerModelo(id) {
    try {
      const pagina = JSON.parse(document.getElementById('__NEXT_DATA__').textContent).props.pageProps.design;
      const completa = pagina && Array.isArray(pagina.instances) && 'license' in pagina
        && (!pagina.instances.length || pagina.instances.some((i) => OGPreco.dadosDoPerfil(i)));
      if (completa && String(pagina.id) === String(id)) return pagina;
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
      font: 14px/1.4 "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; color: #f2f2f2; color-scheme: dark;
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
    .preco { margin-bottom: 12px; padding: 10px 12px; border: 1px solid #2c2c2c; border-radius: 8px; background: #1b1b1b; }
    .preco .resumo { position: sticky; top: -12px; z-index: 1; margin: -10px -12px 0; padding: 10px 12px 4px; border-radius: 8px; background: #1b1b1b; }
    .preco .rotulo { font-size: 12px; color: #b5b5b5; }
    .preco .valor { font-size: 26px; line-height: 1.2; font-weight: 800; color: #fff; font-variant-numeric: tabular-nums; }
    .preco .linha { font-size: 12.5px; color: #cfcfcf; font-variant-numeric: tabular-nums; }
    .preco .maquina { display: flex; align-items: center; gap: 10px; margin-top: 8px; font-size: 12.5px; color: #cfcfcf; }
    .preco .maquina select { font: inherit; color: #fff; background: #111; border: 1px solid #3a3a3a; border-radius: 6px; padding: 4px 6px; flex: 1; min-width: 0; text-overflow: ellipsis; cursor: pointer; }
    .preco .maquina select:focus-visible { outline: none; border-color: #ee5206; }
    .preco .cores { margin-top: 4px; color: #a8a8a8; }
    .preco .unidades { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 8px; font-size: 12.5px; color: #cfcfcf; }
    .preco .contador { display: flex; align-items: center; gap: 4px; }
    .preco .numero { all: unset; box-sizing: border-box; width: 46px; height: 26px; border-radius: 6px; text-align: center; background: #111; border: 1px solid #3a3a3a; color: #fff; font-weight: 700; font-variant-numeric: tabular-nums; }
    .preco .numero:focus { border-color: #ee5206; }
    .preco .cada { font-size: 14px; font-weight: 700; color: #fff; }
    .preco .passo { all: unset; box-sizing: border-box; cursor: pointer; width: 26px; height: 26px; border-radius: 6px; text-align: center; line-height: 26px; background: #2a2a2a; color: #fff; font-size: 16px; }
    .preco .passo:hover { background: #3a3a3a; }
    .preco .passo[disabled] { color: #6a6a6a; cursor: default; background: #222; }
    .preco .licenca { margin-top: 8px; padding: 6px 9px; border-left: 3px solid #6a6a6a; border-radius: 0 6px 6px 0; background: #232323; font-size: 12.5px; color: #d6d6d6; }
    .preco .licenca.nao { border-color: #ff8f8f; background: #2b1a1a; color: #ffc9c9; }
    .preco .licenca.pode { border-color: #7fd18a; }
    .preco details { margin-top: 8px; font-size: 12.5px; }
    .preco summary { cursor: pointer; color: #d6d6d6; font-weight: 600; }
    .preco .conta { display: grid; grid-template-columns: minmax(0, 1fr) 64px 70px; align-items: center; gap: 5px 8px; margin-top: 8px; color: #cfcfcf; line-height: 1.25; }
    .preco .conta output { text-align: right; color: #fff; font-variant-numeric: tabular-nums; }
    .preco .conta .cab { font-size: 11.5px; color: #9a9a9a; text-align: right; }
    .preco .conta .cab:first-child { text-align: left; }
    .preco .conta .numero { width: 64px; }
    .preco .conta .numero.ruim { border-color: #ff8f8f; }
    .preco .conta select { grid-column: 1 / -1; box-sizing: border-box; width: 100%; height: 28px; padding: 0 6px; border-radius: 6px; background: #111; border: 1px solid #3a3a3a; color: #fff; font: inherit; }
    .preco .conta select:focus { outline: none; border-color: #ee5206; }
    .preco .conta .soma { border-top: 1px solid #2c2c2c; padding-top: 5px; color: #fff; font-weight: 700; }
    .preco p { margin: 6px 0 0; color: #9a9a9a; }
    .preco .restaurar { all: unset; cursor: pointer; margin-top: 6px; color: #ff8a4c; text-decoration: underline; }
    .preco .passo:focus-visible, .preco summary:focus-visible, .preco .restaurar:focus-visible { outline: 2px solid #ee5206; outline-offset: 2px; }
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
  ` + OGRelatorio.CSS + OGCafe.CSS;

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
  const blocoPreco = el('div', 'preco');
  blocoPreco.hidden = true;
  const botao = el('button', 'botao', t('painel.converter'));
  const estado = el('div', 'estado');
  estado.setAttribute('role', 'status');
  const dica = el('div', 'dica');
  const resultado = el('div', 'resultado');
  resultado.hidden = true;
  corpo.append(rotuloPerfil, tituloPerfil, blocoPreco, botao, estado, dica, resultado);

  const rodape = el('footer', 'rodape');
  const preferencias = el('a', '', t('painel.preferencias'));
  preferencias.setAttribute('role', 'link');
  preferencias.tabIndex = 0;
  rodape.append(el('span', '', t('painel.rodape')), preferencias);
  caixa.append(topo, corpo, OGCafe.montar(), rodape);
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

  // ------------------------------------------------------------------ preco de venda

  const pedidoPorPerfil = new Map(); // so enquanto a pagina estiver aberta
  // cada custo editavel e a parte da conta que ele muda (so o primeiro mostra o valor)
  const CUSTOS_NA_CONTA = [
    ['precoKg', 'filamento'], ['maoDeObraHora', 'maoDeObra'], ['maoDeObraMin'], ['embalagem', 'embalagem'], ['insumos'],
    ['kwh', 'energia'], ['potenciaW'], ['precoImpressora', 'desgaste'], ['vidaUtilH'], ['manutencaoHora'],
    ['ajusteTempoPct'], ['falhasPct', 'reserva'],
  ];
  let custosNaTela = null; // os custos que o painel esta mostrando
  let impressoraNaTela = null; // e a impressora deles (cada uma guarda os seus)
  let gravacao = 0;
  let gravando = Promise.resolve();
  function guardarCustos(ja) {
    clearTimeout(gravacao);
    const custos = custosNaTela, impressora = impressoraNaTela;
    gravacao = setTimeout(() => { gravacao = 0; gravando = OGPreferencias.gravarCustos(custos, impressora); }, ja ? 0 : 500);
  }
  // grava ja o que estiver esperando (antes de trocar de impressora)
  async function descarregar() {
    if (gravacao) { clearTimeout(gravacao); gravacao = 0; gravando = OGPreferencias.gravarCustos(custosNaTela, impressoraNaTela); }
    await gravando;
  }
  let contaAberta = false;

  function avisoDaLicenca(licenca) {
    const venda = OGPreco.venda(licenca);
    const chave = { nao: 'preco.licencaNao', credito: 'preco.licencaCredito', sim: 'preco.licencaSim', conferir: 'preco.licencaConferir' }[venda];
    const classe = { nao: ' nao', credito: ' pode', sim: ' pode', conferir: '' }[venda];
    return el('div', 'licenca' + classe, t(chave, licenca));
  }

  async function mostrarPreco() {
    const prefs = await OGPreferencias.ler();
    if (gravacao && prefs.impressora === impressoraNaTela) prefs.custos = custosNaTela; // ainda ha mudanca para gravar
    custosNaTela = prefs.custos;
    impressoraNaTela = prefs.impressora;
    const perfil = modelo && String(modelo.id) === idDoModelo() ? perfilEscolhido(modelo) : null;
    blocoPreco.hidden = !prefs.mostrarPreco || !perfil;
    if (blocoPreco.hidden) return;
    const dados = OGPreco.dadosDoPerfil(perfil, prefs.impressora);
    if (!dados) {
      blocoPreco.replaceChildren(el('div', 'linha', t('preco.semDados')), avisoDaLicenca(modelo.license));
      return;
    }
    const pedido = pedidoPorPerfil.get(perfil.id) || { quantidade: 1, porImpressao: 1 };
    pedidoPorPerfil.set(perfil.id, pedido);
    const idioma = OGTextos.idioma();
    const reais = (v) => OGPreco.dinheiro(v, prefs.custos.moeda, idioma);

    // so o resumo e a conta sao refeitos: os campos ficam, para nao perder o foco ao digitar
    const resumo = el('div', 'resumo');
    resumo.setAttribute('aria-live', 'polite');
    const valores = {}; // onde aparece o valor de cada parte da conta
    const calcular = () => {
      const c = OGPreco.calcular(dados, prefs.custos, pedido.quantidade, pedido.porImpressao);
      const varias = c.quantidade > 1, porPeca = varias || c.porImpressao > 1;
      const impressoes = c.impressoes > 1 ? t('preco.impressoes', c.impressoes) : t('preco.umaImpressao');
      const linhas = [
        el('div', 'rotulo', varias ? t('preco.total', c.quantidade) : t(porPeca ? 'preco.porUnidade' : 'preco.sugerido')),
        el('div', 'valor', reais(c.pedido.preco)),
      ];
      if (varias) linhas.push(el('div', 'linha cada', t('preco.cada', reais(c.precoUnidade))));
      linhas.push(
        el('div', 'linha', t('preco.resumo', reais(c.pedido.custo), reais(c.pedido.lucro))),
        el('div', 'linha', `${porPeca ? impressoes + ' · ' : ''}${OGPreco.duracao(c.pedido.segundos)} · ${OGPreco.peso(c.pedido.gramas, idioma)}`),
        el('div', 'linha cores', t(dados.exato ? 'preco.exato' : 'preco.estimado', dados.base || '?')),
      );
      if (varias && c.sobram) linhas.push(el('div', 'linha cores', t('preco.sobram', c.sobram)));
      if (!dados.exato && perfil.materialColorCnt > 1) linhas.push(el('div', 'linha cores', t('preco.cores')));
      resumo.replaceChildren(...linhas);

      const custo = c.custo / c.porImpressao;
      const mostrados = { custo, lucro: c.precoUnidade - custo };
      for (const [parte, valor] of Object.entries(c.partes)) mostrados[parte] = valor / c.porImpressao;
      for (const [parte, saida] of Object.entries(valores)) saida.textContent = reais(mostrados[parte]);
    };
    // as teclas digitadas no painel nao podem acionar atalhos do site
    const isolarTeclas = (e) => { for (const tipo of ['keydown', 'keypress', 'keyup']) e.addEventListener(tipo, (ev) => ev.stopPropagation()); };

    const campo = (qual) => {
      const nome = t('preco.' + qual);
      const entrada = el('input', 'numero');
      Object.assign(entrada, { type: 'text', inputMode: 'numeric', maxLength: 4, value: pedido[qual] });
      entrada.setAttribute('aria-label', nome);
      const botoes = [-1, 1].map((passo) => {
        const b = el('button', 'passo', passo < 0 ? '−' : '+');
        b.setAttribute('aria-label', t(passo < 0 ? 'preco.menos' : 'preco.mais', nome));
        b.addEventListener('click', () => { mudar(pedido[qual] + passo); entrada.value = pedido[qual]; });
        return b;
      });
      const mudar = (valor) => {
        pedido[qual] = Math.min(OGPreco.MAXIMO, Math.max(1, Math.round(Number(valor)) || 1));
        botoes[0].disabled = pedido[qual] <= 1;
        botoes[1].disabled = pedido[qual] >= OGPreco.MAXIMO;
        calcular();
      };
      entrada.addEventListener('focus', () => entrada.select());
      entrada.addEventListener('input', () => { entrada.value = entrada.value.replace(/\D/g, ''); mudar(entrada.value); });
      entrada.addEventListener('blur', () => { entrada.value = pedido[qual]; });
      isolarTeclas(entrada);
      const contador = el('div', 'contador');
      contador.append(botoes[0], entrada, botoes[1]);
      const linha = el('div', 'unidades');
      linha.append(el('span', '', nome), contador);
      mudar(pedido[qual]);
      return linha;
    };

    const conta = el('details');
    conta.open = contaAberta;
    conta.addEventListener('toggle', () => { contaAberta = conta.open; });
    const grade = el('div', 'conta');
    const formatar = (n) => new Intl.NumberFormat(idioma === 'en' ? 'en-US' : 'pt-BR', { maximumFractionDigits: 4 }).format(n);
    const saida = (parte, classe) => (valores[parte] = el('output', classe));
    const custo = (chave, parte) => {
      const nome = t('custos.' + chave);
      const entrada = el('input', 'numero');
      Object.assign(entrada, { type: 'text', inputMode: 'decimal', maxLength: 12, value: formatar(prefs.custos[chave]) });
      entrada.dataset.custo = chave;
      entrada.setAttribute('aria-label', nome);
      entrada.addEventListener('focus', () => entrada.select());
      entrada.addEventListener('input', () => {
        const n = OGPreco.lerCusto(chave, entrada.value, idioma);
        entrada.classList.toggle('ruim', n === null && entrada.value.trim() !== '');
        if (n === null) return; // vazio ou invalido: a conta segue com o ultimo valor bom
        prefs.custos[chave] = n;
        calcular();
        guardarCustos();
      });
      entrada.addEventListener('blur', () => { entrada.value = formatar(prefs.custos[chave]); entrada.classList.remove('ruim'); });
      isolarTeclas(entrada);
      grade.append(el('span', '', nome), entrada, parte ? saida(parte) : el('span'));
    };
    grade.append(el('span', 'cab', t('preco.seusValores')), el('span'), el('span', 'cab', t('preco.naPeca')));
    for (const [chave, parte] of CUSTOS_NA_CONTA) custo(chave, parte);
    grade.append(el('span', 'soma', t('preco.custoTotal')), el('span', 'soma', '\u00a0'), saida('custo', 'soma'));
    const tipo = el('select');
    tipo.setAttribute('aria-label', t('custos.tipoDeLucro'));
    for (const v of ['acrescimo', 'margem']) { const o = el('option', '', t('preco.lucro') + ': ' + t('custos.' + v).toLowerCase()); o.value = v; tipo.append(o); }
    tipo.value = prefs.custos.tipoDeLucro;
    tipo.addEventListener('change', () => { prefs.custos.tipoDeLucro = tipo.value; calcular(); guardarCustos(); });
    isolarTeclas(tipo);
    grade.append(tipo);
    custo('lucroPct', 'lucro');

    const restaurar = el('button', 'restaurar', t('custos.restaurar'));
    restaurar.addEventListener('click', () => {
      const { moeda } = prefs.custos;
      custosNaTela = { ...OGPreco.padroes(idioma, prefs.impressora), moeda };
      guardarCustos(true);
      mostrarPreco();
    });
    conta.append(el('summary', '', t('preco.conta')), grade, el('p', '', t('preco.salvo')), el('p', '', t('preco.nota')), restaurar);
    // a impressora escolhida muda o tempo e os custos dela (consumo, desgaste, ajuste)
    const linhaMaquina = el('label', 'maquina');
    const escolha = OGRelatorio.seletorDeImpressora(prefs);
    isolarTeclas(escolha);
    escolha.addEventListener('change', async () => {
      await descarregar();
      await OGPreferencias.gravar({ impressora: escolha.value });
      await mostrarPreco();
      blocoPreco.querySelector('.maquina select')?.focus();
    });
    linhaMaquina.append(el('span', '', t('preco.impressora')), escolha);
    blocoPreco.replaceChildren(resumo, linhaMaquina, campo('quantidade'), campo('porImpressao'), avisoDaLicenca(modelo.license), conta);
    calcular();
  }

  // ------------------------------------------------------------------ estado da pagina

  let modelo = null;
  let chaveAtual = '';
  let ocupado = false;

  // Duas copias instaladas (a da loja e a da pasta): so a mais nova aparece.
  // As versoes ate a 1.2.1 nao dizem qual sao, entao contam como mais velhas.
  const VERSAO = chrome.runtime.getManifest().version;
  hospedeiro.dataset.versao = VERSAO;
  const esconder = (e, sim) => (sim ? e.style.setProperty('display', 'none', 'important') : e.style.removeProperty('display'));
  function umPainelSo() {
    const todos = [...document.querySelectorAll('[id="oficina-do-grid"]')];
    if (todos.length < 2) { esconder(hospedeiro, false); return; }
    const peso = (e) => (e.dataset.versao || '0').split('.').reduce((n, p) => n * 1000 + Number(p), 0);
    const escolhido = todos.reduce((a, b) => (peso(b) > peso(a) ? b : a));
    for (const e of todos) esconder(e, e !== escolhido);
  }

  async function atualizar() {
    const id = idDoModelo();
    if (!id) {
      if (hospedeiro.isConnected) hospedeiro.remove();
      chaveAtual = '';
      return;
    }
    if (!hospedeiro.isConnected) document.documentElement.appendChild(hospedeiro);
    umPainelSo();
    const chave = id + location.hash;
    if (chave === chaveAtual || ocupado) return;
    chaveAtual = chave;
    try {
      if (!modelo || String(modelo.id) !== id) {
        tituloPerfil.textContent = '…';
        blocoPreco.hidden = true;
        modelo = await lerModelo(id);
        resultado.hidden = true;
        dizer('');
      }
      const perfil = perfilEscolhido(modelo);
      tituloPerfil.textContent = perfil ? (perfil.title || t('painel.semNome')) : t('painel.semPerfil');
      botao.disabled = !perfil;
      await mostrarPreco();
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
  // custos e impressora mudados na pagina de preferencias aparecem na hora
  // (o eco do que foi digitado aqui nao redesenha, para nao tirar a pessoa do campo)
  chrome.storage.onChanged.addListener(async (m) => {
    if (!modelo || !['custos', 'maquinas', 'impressora', 'mostrarPreco'].some((k) => k in m)) return;
    if (!('impressora' in m) && !('mostrarPreco' in m) && custosNaTela) {
      if (gravacao) return;
      const agora = await OGPreferencias.ler();
      const iguais = agora.impressora === impressoraNaTela && Object.keys(agora.custos).every((k) => agora.custos[k] === custosNaTela[k]);
      if (iguais) return;
    }
    mostrarPreco();
  });
  // o MakerWorld troca de pagina sem recarregar: acompanha o endereco
  window.addEventListener('hashchange', atualizar);
  window.addEventListener('popstate', atualizar);
  setInterval(atualizar, 1000);
})();
