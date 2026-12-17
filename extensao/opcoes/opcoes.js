// Pagina de conversao local e preferencias.
(() => {
  'use strict';
  const { OGMotor, OGPreco, OGPreferencias, OGRelatorio, OGTextos } = globalThis;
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
  const deFabrica = OGPreco.padroes(OGTextos.idioma());
  const campos = Object.keys(deFabrica);
  let custos = { ...deFabrica };
  const preencher = () => { for (const c of campos) $(c).value = String(custos[c]); };
  OGPreferencias.ler().then((p) => {
    $('mostrarPreco').checked = !!p.mostrarPreco;
    custos = p.custos;
    preencher();
  });
  $('mostrarPreco').addEventListener('change', (e) => OGPreferencias.gravar({ mostrarPreco: e.target.checked }));
  for (const c of campos) {
    $(c).addEventListener('change', (e) => {
      const campo = e.target;
      // campo vazio ou fora da faixa volta ao ultimo valor bom
      if (campo.value === '' || !campo.checkValidity()) { campo.value = String(custos[c]); return; }
      custos[c] = campo.type === 'number' ? Number(campo.value) : campo.value;
      // guarda so o que difere dos valores de partida
      OGPreferencias.gravar({ custos: Object.fromEntries(campos.filter((k) => custos[k] !== deFabrica[k]).map((k) => [k, custos[k]])) });
    });
  }
  $('restaurar').addEventListener('click', () => {
    custos = { ...deFabrica };
    preencher();
    OGPreferencias.gravar({ custos: {} });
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
