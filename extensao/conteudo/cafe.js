// "Me paga um cafe?": uma linha discreta no fim do painel do MakerWorld.
// So abre quando a pessoa clica. O Pix e gerado em oficinadogrid.com.br (pelo
// fundo.js), que conta quantas pessoas clicaram e recebe a sugestao, se houver.
(function (root) {
  'use strict';
  const { t } = root.OGTextos;
  const VALORES = [1, 5, 10];
  const SVG = 'http://www.w3.org/2000/svg';

  const CSS = `
    .cafe { border-top: 1px solid #222; }
    .cafe-abrir { all: unset; box-sizing: border-box; cursor: pointer; display: flex; align-items: center; gap: 8px; width: 100%; padding: 9px 12px; font-size: 12.5px; color: #b5b5b5; }
    .cafe-abrir svg { width: 17px; height: 17px; flex: none; fill: none; stroke: #ee5206; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
    .cafe-abrir i { margin-left: auto; width: 6px; height: 6px; margin-right: 4px; border: solid #8a8a8a; border-width: 0 1.5px 1.5px 0; transform: rotate(45deg) translate(-2px, -2px); }
    .cafe-abrir[aria-expanded="true"] i { transform: rotate(-135deg) translate(-2px, -2px); }
    .cafe-abrir:hover { color: #fff; }
    /* aberto, ocupa o lugar do corpo do painel: os dois juntos nao caberiam na tela */
    .caixa:has(.cafe-abrir[aria-expanded="true"]) .corpo { display: none; }
    .cafe-corpo { max-height: min(calc(100vh - 170px), 600px); overflow-y: auto; padding: 2px 12px 14px; font-size: 13px; color: #cfcfcf; }
    .cafe-corpo p { margin: 0 0 10px; line-height: 1.4; }
    .cafe-valores { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
    .cafe-valores button { all: unset; box-sizing: border-box; cursor: pointer; height: 34px; line-height: 32px; text-align: center; border-radius: 7px; background: #232323; border: 1px solid #3a3a3a; color: #fff; font-weight: 600; }
    .cafe-valores button:hover { border-color: #6a6a6a; }
    .cafe-valores button[aria-pressed="true"], .cafe-valores button[aria-expanded="true"] { border-color: #ee5206; color: #ff8a4c; }
    .cafe-linha { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px; margin-top: 6px; }
    .cafe input, .cafe textarea { all: unset; box-sizing: border-box; display: block; width: 100%; background: #111; border: 1px solid #3a3a3a; border-radius: 7px; color: #fff; padding: 8px 10px; font-size: 13px; line-height: 1.4; }
    .cafe textarea { min-height: 58px; white-space: pre-wrap; overflow-wrap: anywhere; overflow-y: auto; resize: vertical; }
    .cafe input::placeholder, .cafe textarea::placeholder { color: #8c8c8c; }
    .cafe input:focus, .cafe textarea:focus { border-color: #ee5206; }
    .cafe-ok { all: unset; box-sizing: border-box; cursor: pointer; padding: 8px 12px; text-align: center; border-radius: 7px; border: 1px solid #4a4a4a; color: #fff; font-weight: 600; font-size: 13px; }
    .cafe-ok:hover { border-color: #ee5206; }
    .cafe-ok[disabled] { opacity: .5; cursor: default; }
    .cafe-ok.cheio { display: block; width: 100%; background: #ee5206; border-color: #ee5206; }
    .cafe-ok.cheio:hover { background: #ff6a1f; }
    .cafe-qr { width: 150px; margin: 12px auto 8px; border-radius: 6px; overflow: hidden; }
    .cafe-qr svg { display: block; width: 100%; }
    .cafe .cafe-info { text-align: center; text-wrap: balance; font-size: 12.5px; }
    .cafe-info b { color: #fff; }
    .cafe-chave { all: unset; cursor: pointer; display: block; margin: 8px auto 0; font-size: 12px; color: #b5b5b5; text-decoration: underline; text-underline-offset: 2px; }
    .cafe-chave:hover { color: #fff; }
    .cafe-sugestao { display: grid; gap: 6px; margin-top: 12px; padding-top: 12px; border-top: 1px solid #2a2a2a; }
    .cafe-sugestao label { font-weight: 600; color: #fff; }
    .cafe-sugestao small { font-weight: 400; font-size: 12px; color: #9a9a9a; }
    .cafe .cafe-erro { margin: 8px 0 0; color: #ff8f8f; }
    .cafe .cafe-certo { margin: 12px 0 0; color: #7fd18a; font-weight: 600; }
    .cafe button:focus-visible { outline: 2px solid #ee5206; outline-offset: 2px; }
    .cafe-abrir:focus-visible { outline-offset: -2px !important; }
  `;

  const el = (tag, classe, texto) => {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto !== undefined) e.textContent = texto;
    return e;
  };
  function desenho(caixa, ...caminhos) {
    const s = document.createElementNS(SVG, 'svg');
    s.setAttribute('viewBox', `0 0 ${caixa} ${caixa}`);
    for (const [d, cor] of caminhos) {
      const p = document.createElementNS(SVG, 'path');
      p.setAttribute('d', d);
      if (cor) p.setAttribute('fill', cor);
      s.append(p);
    }
    return s;
  }
  // linhas de 0 e 1 vindas do servidor, com a margem branca que o leitor precisa
  function qrCode(linhas) {
    const lado = linhas.length + 8;
    let d = '';
    linhas.forEach((l, y) => { for (let x = 0; x < l.length; x++) if (l[x] === '1') d += `M${x + 4} ${y + 4}h1v1h-1z`; });
    const s = desenho(lado, [`M0 0h${lado}v${lado}H0z`, '#fff'], [d, '#000']);
    s.setAttribute('shape-rendering', 'crispEdges');
    s.setAttribute('role', 'img');
    s.setAttribute('aria-label', t('cafe.qr'));
    return s;
  }
  // as teclas digitadas no painel nao podem acionar atalhos do site
  const isolar = (e) => { for (const tipo of ['keydown', 'keypress', 'keyup']) e.addEventListener(tipo, (ev) => ev.stopPropagation()); return e; };

  async function pedir(dados) {
    let r;
    try { r = await chrome.runtime.sendMessage({ tipo: 'apoio', dados }); } catch { /* extensao recarregada */ }
    if (!r || !r.ok) throw new Error(t((r && r.erro) === 'valor' ? 'cafe.erroValor' : 'cafe.erro'));
    return r.dados;
  }

  function montar() {
    let apoio = null;
    let ocupado = false;
    const caixa = el('section', 'cafe');
    const abrir = el('button', 'cafe-abrir');
    abrir.append(desenho(20, ['M3.500 8h10v4.500a3.500 3.500 0 0 1-3.500 3.500H7a3.500 3.500 0 0 1-3.500-3.500zM13.500 9.300h1a2 2 0 0 1 0 4h-1.100M6.500 3c-.7.900.7 1.600 0 2.500M10 3c-.7.900.7 1.600 0 2.500']), el('span', '', t('cafe.titulo')), el('i'));
    abrir.setAttribute('aria-expanded', 'false');
    const corpo = el('div', 'cafe-corpo');
    corpo.hidden = true;
    caixa.append(abrir, corpo);

    const erro = el('p', 'cafe-erro');
    erro.setAttribute('role', 'alert');
    erro.hidden = true;
    const falhou = (m) => { erro.textContent = m || ''; erro.hidden = !m; };

    const valores = el('div', 'cafe-valores');
    const botoes = VALORES.map((v) => {
      const b = el('button', '', `R$ ${v}`);
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', () => { linhaOutro.hidden = true; outro.setAttribute('aria-expanded', 'false'); gerar(v); });
      return b;
    });
    const outro = el('button', '', t('cafe.outro'));
    outro.setAttribute('aria-expanded', 'false');
    valores.append(...botoes, outro);

    const linhaOutro = el('div', 'cafe-linha');
    linhaOutro.hidden = true;
    const campoValor = isolar(el('input'));
    Object.assign(campoValor, { type: 'text', inputMode: 'decimal', maxLength: 8, placeholder: t('cafe.valor') });
    campoValor.setAttribute('aria-label', t('cafe.valor'));
    const gerarOutro = el('button', 'cafe-ok', t('cafe.gerar'));
    linhaOutro.append(campoValor, gerarOutro);
    outro.addEventListener('click', () => { linhaOutro.hidden = false; outro.setAttribute('aria-expanded', 'true'); campoValor.focus(); });
    const valorDigitado = () => {
      const v = Number(campoValor.value.replace(/[^\d.,]/g, '').replace(/[.,](?=\d{3}(\D|$))/g, '').replace(',', '.'));
      if (!(v >= 1 && v <= 1000)) return falhou(t('cafe.erroValor'));
      gerar(v);
    };
    gerarOutro.addEventListener('click', valorDigitado);
    campoValor.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') valorDigitado(); });

    // ---- depois de gerar
    const pix = el('div');
    pix.hidden = true;
    const qr = el('div', 'cafe-qr');
    const info = el('p', 'cafe-info');
    const copiarCodigo = el('button', 'cafe-ok cheio', t('cafe.copiar'));
    const copiarChave = el('button', 'cafe-chave');
    const rotuloChave = () => t('cafe.copiarChave', apoio.chave);
    async function copiar(botao, texto, rotulo) {
      pedir({ id: apoio.id, token: apoio.token, copiou: true }).catch(() => {});
      try {
        await navigator.clipboard.writeText(texto);
        botao.textContent = t('cafe.copiado');
        setTimeout(() => { botao.textContent = rotulo(); }, 2200);
      } catch { falhou(t('cafe.erroCopiar', apoio.chave)); }
    }
    copiarCodigo.addEventListener('click', () => copiar(copiarCodigo, apoio.copia, () => t('cafe.copiar')));
    copiarChave.addEventListener('click', () => copiar(copiarChave, apoio.chave, rotuloChave));

    const sugestao = el('div', 'cafe-sugestao');
    const rotulo = el('label', '', t('cafe.sugestao') + ' ');
    rotulo.append(el('small', '', t('cafe.opcional')));
    const mensagem = isolar(el('textarea'));
    Object.assign(mensagem, { id: 'cafe-mensagem', maxLength: 1000, placeholder: t('cafe.sugestaoDica') });
    rotulo.htmlFor = mensagem.id;
    const contato = isolar(el('input'));
    Object.assign(contato, { type: 'text', maxLength: 120, placeholder: t('cafe.contato') });
    contato.setAttribute('aria-label', t('cafe.contato'));
    const enviar = el('button', 'cafe-ok', t('cafe.enviar'));
    enviar.addEventListener('click', async () => {
      if (mensagem.value.trim().length < 3) return mensagem.focus();
      falhou('');
      enviar.disabled = true;
      try {
        await pedir({ id: apoio.id, token: apoio.token, mensagem: mensagem.value, contato: contato.value });
        const certo = el('p', 'cafe-certo', t('cafe.enviada'));
        certo.setAttribute('role', 'status');
        sugestao.replaceWith(certo);
      } catch (e) { enviar.disabled = false; falhou(e.message); }
    });
    sugestao.append(rotulo, mensagem, contato, enviar);
    pix.append(qr, info, copiarCodigo, copiarChave, sugestao);

    async function gerar(valor) {
      if (ocupado) return;
      ocupado = true;
      falhou('');
      try {
        const r = await pedir(apoio ? { id: apoio.id, token: apoio.token, valor } : { valor });
        apoio = { ...apoio, ...r };
        botoes.forEach((b, i) => b.setAttribute('aria-pressed', String(VALORES[i] === apoio.valor)));
        qr.replaceChildren(qrCode(apoio.qr));
        info.replaceChildren(el('b', '', new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(apoio.valor)), ' · ' + t('cafe.comoPagar'));
        copiarChave.textContent = rotuloChave();
        pix.hidden = false;
      } catch (e) { falhou(e.message); } finally { ocupado = false; }
    }

    corpo.append(el('p', '', t('cafe.texto')), valores, linhaOutro, erro, pix);
    abrir.addEventListener('click', () => {
      corpo.hidden = !corpo.hidden;
      abrir.setAttribute('aria-expanded', String(!corpo.hidden));
    });
    return caixa;
  }

  root.OGCafe = { CSS, montar };
})(globalThis);
