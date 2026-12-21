// Pagina de conversao local e preferencias.
(() => {
  'use strict';
  const { OGConta, OGMotor, OGPreco, OGPreferencias, OGRelatorio, OGTextos } = globalThis;
  const t = OGTextos.t;

  // a pagina vem escrita em portugues; em outro idioma troca os textos marcados
  if (OGTextos.idioma() !== 'pt') {
    document.documentElement.lang = 'en';
    document.title = t('opcoes.titulo');
    for (const e of document.querySelectorAll('[data-t]')) e.textContent = t(e.dataset.t);
    for (const o of document.querySelectorAll('option')) if (!o.dataset.t) o.textContent = o.textContent.replace(',', '.');
  }
  const $ = (id) => document.getElementById(id);

  const estilo = document.createElement('style');
  estilo.textContent = OGRelatorio.CSS;
  document.head.appendChild(estilo);
  try { $('versao').textContent = t('opcoes.versao', chrome.runtime.getManifest().version); } catch { /* aberta fora da extensao */ }

  // ---------------------------------------------------------------- preferencias
  const caixas = ['ajustesDoAutor', 'suporteDoAutor', 'limitarVelocidades'];
  OGPreferencias.ler().then((p) => {
    $('bico').value = p.bico;
    $('camada').value = String(p.alturaDeCamada);
    for (const c of caixas) $(c).checked = !!p[c];
  });
  $('bico').addEventListener('change', (e) => OGPreferencias.gravar({ bico: e.target.value }));
  $('camada').addEventListener('change', (e) => OGPreferencias.gravar({ alturaDeCamada: e.target.value }));
  for (const c of caixas) $(c).addEventListener('change', (e) => OGPreferencias.gravar({ [c]: e.target.checked }));

  // ---------------------------------------------------------------- preco de venda
  const { DA_MAQUINA, MATERIAIS } = OGPreco;
  const OPCIONAIS = MATERIAIS.map((m) => 'preco' + m); // em branco = preco do PLA
  const GERAIS = [...Object.keys(OGPreco.padroesGerais('pt')), ...OPCIONAIS];
  let prefs = null;
  let escolha = null;

  function preencher() {
    for (const c of [...GERAIS, ...DA_MAQUINA]) $(c).value = String(prefs.custos[c] ?? '');
    const nova = OGRelatorio.seletorDeImpressora(prefs);
    nova.id = 'impressora';
    nova.addEventListener('change', async () => {
      await OGPreferencias.gravar({ impressora: nova.value });
      await recarregar();
      $('impressora').focus();
    });
    if (escolha) escolha.replaceWith(nova); else $('lugarImpressora').replaceWith(nova);
    escolha = nova;
    $('trazerConta').textContent = t(prefs.conta ? 'conta.atualizar' : 'conta.trazer');
    $('desligarConta').hidden = !prefs.conta;
  }
  async function recarregar() {
    prefs = await OGPreferencias.ler();
    preencher();
    situacaoDaConta();
  }

  const dizerConta = (texto, tipo) => { $('estadoConta').textContent = texto; $('estadoConta').className = 'estado' + (tipo ? ' ' + tipo : ''); };
  function situacaoDaConta() {
    const c = prefs.conta;
    dizerConta(c ? t('conta.ligada', c.nome, new Date(c.em).toLocaleDateString(OGTextos.idioma() === 'en' ? 'en-US' : 'pt-BR')) : '');
  }

  recarregar().then(() => {
    $('mostrarPreco').checked = !!prefs.mostrarPreco;
    for (const c of [...GERAIS, ...DA_MAQUINA]) {
      $(c).addEventListener('change', (e) => {
        const campo = e.target;
        const vazio = campo.value === '';
        // campo vazio ou fora da faixa volta ao ultimo valor bom (o de material pode ficar vazio)
        if ((vazio && !OPCIONAIS.includes(c)) || !campo.checkValidity()) { campo.value = String(prefs.custos[c] ?? ''); return; }
        prefs.custos[c] = vazio ? '' : campo.type === 'number' ? Number(campo.value) : campo.value;
        OGPreferencias.gravarCustos(prefs.custos, prefs.impressora);
      });
    }
  });
  $('mostrarPreco').addEventListener('change', (e) => OGPreferencias.gravar({ mostrarPreco: e.target.checked }));
  // volta tudo, de todas as impressoras; o apelido trazido da conta fica
  $('restaurar').addEventListener('click', async () => {
    const maquinas = Object.fromEntries(Object.entries(prefs.maquinas).filter(([, m]) => m.apelido).map(([id, m]) => [id, { apelido: m.apelido }]));
    await OGPreferencias.gravar({ custos: {}, maquinas });
    await recarregar();
  });

  $('trazerConta').addEventListener('click', async () => {
    $('abrirSite').hidden = true;
    try {
      if (!await OGConta.permitir()) { dizerConta(t('conta.semPermissao'), 'erro'); return; }
      $('trazerConta').disabled = true;
      dizerConta(t('conta.lendo'));
      const dados = await OGConta.trazer();
      const salvos = await OGPreferencias.lerSalvos();
      const maquinas = { ...salvos.maquinas };
      for (const [id, m] of Object.entries(dados.maquinas)) maquinas[id] = { ...maquinas[id], ...m };
      const ids = Object.keys(dados.maquinas);
      const impressora = ids.length && !ids.includes(salvos.impressora) ? ids[0] : salvos.impressora;
      const conta = { nome: dados.nome, em: new Date().toISOString() };
      await OGPreferencias.gravar({ custos: { ...salvos.custos, ...dados.custos }, maquinas, impressora, conta });
      await recarregar();
      dizerConta(t('conta.pronto', ids.length, dados.filamentos, dados.nome), 'ok');
    } catch (e) {
      const semLogin = e instanceof OGConta.SemLogin;
      if (!semLogin) console.error('[Oficina do Grid]', e);
      dizerConta(t(semLogin ? 'conta.entre' : 'conta.falhou'), 'erro');
      $('abrirSite').hidden = !semLogin;
    } finally { $('trazerConta').disabled = false; }
  });
  // esquece a ligacao com a conta; os valores ja trazidos continuam
  $('desligarConta').addEventListener('click', async () => {
    await OGPreferencias.gravar({ conta: null });
    await OGConta.revogar();
    await recarregar();
  });
  // mudancas feitas no painel do MakerWorld aparecem aqui
  chrome.storage.onChanged.addListener((mudou) => {
    if (prefs && ['impressora', 'maquinas', 'custos'].some((k) => k in mudou) && !document.activeElement?.matches('input')) recarregar();
  });

  // ---------------------------------------------------------------- conversao
  const soltar = $('soltar'), estado = $('estado'), resultado = $('resultado');
  const dizer = (texto, tipo) => { estado.textContent = texto; estado.className = 'estado' + (tipo ? ' ' + tipo : ''); };

  async function converter(arquivo) {
    if (!arquivo) return;
    resultado.hidden = true;
    if (!/\.3mf$/i.test(arquivo.name)) { dizer(t('opcoes.escolha3mf'), 'erro'); return; }
    try {
      dizer(t('opcoes.convertendo', arquivo.name));
      const bytes = new Uint8Array(await arquivo.arrayBuffer());
      const prefs = await OGPreferencias.ler();
      const pacote = await OGPreferencias.carregarPacote();
      const saida = await OGMotor.converter(bytes, pacote, OGPreferencias.paraOMotor(prefs));
      const nome = OGPreferencias.nomeConvertido(arquivo.name);
      OGPreferencias.salvarArquivo(saida.bytes, nome);
      dizer(t('opcoes.pronto', nome), 'ok');
      resultado.replaceChildren(OGRelatorio.montar(saida.relatorio));
      resultado.hidden = false;
    } catch (e) {
      console.error(e);
      dizer(e.message || t('painel.falhou'), 'erro');
    }
  }

  $('arquivo').addEventListener('change', (e) => { converter(e.target.files[0]); e.target.value = ''; });
  for (const ev of ['dragenter', 'dragover']) {
    soltar.addEventListener(ev, (e) => { e.preventDefault(); soltar.classList.add('sobre'); });
  }
  for (const ev of ['dragleave', 'drop']) {
    soltar.addEventListener(ev, (e) => { e.preventDefault(); soltar.classList.remove('sobre'); });
  }
  soltar.addEventListener('drop', (e) => converter(e.dataTransfer.files[0]));
  // soltar fora da area nao deve fazer o navegador abrir o arquivo
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => e.preventDefault());
})();
