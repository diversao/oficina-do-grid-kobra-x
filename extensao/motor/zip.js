// Oficina do Grid - leitor e gravador de ZIP (o 3MF e um ZIP).
// Sem dependencias: usa CompressionStream / DecompressionStream, que existem
// no Chrome e no Node 18+. Arquivos que nao mudam sao copiados ja comprimidos,
// entao a malha de um projeto grande nao e recomprimida.
(function (root) {
  'use strict';

  const SIG_LOCAL = 0x04034b50;
  const SIG_CENTRAL = 0x02014b50;
  const SIG_FIM = 0x06054b50;
  const utf8 = new TextDecoder('utf-8');
  const paraUtf8 = new TextEncoder();

  let tabelaCrc = null;
  function crc32(bytes) {
    if (!tabelaCrc) {
      tabelaCrc = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        tabelaCrc[n] = c >>> 0;
      }
    }
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) crc = tabelaCrc[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }

  async function passarPorFluxo(bytes, fluxo) {
    const saida = new Response(new Blob([bytes]).stream().pipeThrough(fluxo));
    return new Uint8Array(await saida.arrayBuffer());
  }
  const inflar = (bytes) => passarPorFluxo(bytes, new DecompressionStream('deflate-raw'));
  const deflacionar = (bytes) => passarPorFluxo(bytes, new CompressionStream('deflate-raw'));

  // Le o diretorio central e devolve a lista de entradas.
  function abrir(entrada) {
    const bytes = entrada instanceof Uint8Array ? entrada : new Uint8Array(entrada);
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let fim = -1;
    const limite = Math.max(0, bytes.length - 22 - 0xffff);
    for (let i = bytes.length - 22; i >= limite; i--) {
      if (v.getUint32(i, true) === SIG_FIM) { fim = i; break; }
    }
    if (fim < 0) throw new Error('O arquivo não é um ZIP/3MF válido.');
    const total = v.getUint16(fim + 10, true);
    let pos = v.getUint32(fim + 16, true);
    if (pos === 0xffffffff || total === 0xffff) throw new Error('3MF grande demais (ZIP64 não suportado).');

    const entradas = [];
    for (let n = 0; n < total; n++) {
      if (v.getUint32(pos, true) !== SIG_CENTRAL) throw new Error('Diretório do ZIP corrompido.');
      const bandeiras = v.getUint16(pos + 8, true);
      const metodo = v.getUint16(pos + 10, true);
      const crc = v.getUint32(pos + 16, true);
      const tamComp = v.getUint32(pos + 20, true);
      const tam = v.getUint32(pos + 24, true);
      const tamNome = v.getUint16(pos + 28, true);
      const tamExtra = v.getUint16(pos + 30, true);
      const tamComent = v.getUint16(pos + 32, true);
      const local = v.getUint32(pos + 42, true);
      const nome = utf8.decode(bytes.subarray(pos + 46, pos + 46 + tamNome));
      if (bandeiras & 1) throw new Error('3MF protegido por senha não é suportado.');
      if (metodo !== 0 && metodo !== 8) throw new Error(`Compressão não suportada em ${nome}.`);
      if (v.getUint32(local, true) !== SIG_LOCAL) throw new Error(`Entrada corrompida: ${nome}.`);
      const inicio = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      entradas.push({
        nome, metodo, crc, tam,
        pasta: nome.endsWith('/'),
        bruto: bytes.subarray(inicio, inicio + tamComp),
      });
      pos += 46 + tamNome + tamExtra + tamComent;
    }
    return entradas;
  }

  async function lerBytes(entrada) {
    if (entrada.dados) return entrada.dados;
    return entrada.metodo === 8 ? inflar(entrada.bruto) : entrada.bruto;
  }
  async function lerTexto(entrada) {
    return utf8.decode(await lerBytes(entrada));
  }

  // Cria uma entrada nova a partir de texto ou bytes (sera comprimida ao gravar).
  function novaEntrada(nome, conteudo) {
    const dados = typeof conteudo === 'string' ? paraUtf8.encode(conteudo) : conteudo;
    return { nome, dados, pasta: false };
  }

  async function gravar(entradas) {
    const partes = [];
    const central = [];
    let deslocamento = 0;
    // data fixa (01/01/2026 00:00) para o resultado ser reproduzivel
    const hora = 0;
    const data = ((2026 - 1980) << 9) | (1 << 5) | 1;

    for (const e of entradas) {
      let metodo, crc, tam, corpo;
      if (e.dados) {
        tam = e.dados.length;
        crc = crc32(e.dados);
        const comprimido = tam > 0 ? await deflacionar(e.dados) : e.dados;
        if (tam > 0 && comprimido.length < tam) { metodo = 8; corpo = comprimido; }
        else { metodo = 0; corpo = e.dados; }
      } else {
        metodo = e.metodo; crc = e.crc; tam = e.tam; corpo = e.bruto;
      }
      const nome = paraUtf8.encode(e.nome);

      const cab = new Uint8Array(30 + nome.length);
      const c = new DataView(cab.buffer);
      c.setUint32(0, SIG_LOCAL, true);
      c.setUint16(4, 20, true);
      c.setUint16(6, 0x0800, true);          // nomes em UTF-8
      c.setUint16(8, metodo, true);
      c.setUint16(10, hora, true);
      c.setUint16(12, data, true);
      c.setUint32(14, crc, true);
      c.setUint32(18, corpo.length, true);
      c.setUint32(22, tam, true);
      c.setUint16(26, nome.length, true);
      cab.set(nome, 30);

      const dir = new Uint8Array(46 + nome.length);
      const d = new DataView(dir.buffer);
      d.setUint32(0, SIG_CENTRAL, true);
      d.setUint16(4, 20, true);
      d.setUint16(6, 20, true);
      d.setUint16(8, 0x0800, true);
      d.setUint16(10, metodo, true);
      d.setUint16(12, hora, true);
      d.setUint16(14, data, true);
      d.setUint32(16, crc, true);
      d.setUint32(20, corpo.length, true);
      d.setUint32(24, tam, true);
      d.setUint16(28, nome.length, true);
      d.setUint32(38, e.pasta ? 0x10 : 0, true);
      d.setUint32(42, deslocamento, true);
      dir.set(nome, 46);

      partes.push(cab, corpo);
      central.push(dir);
      deslocamento += cab.length + corpo.length;
      if (deslocamento > 0xfffffffe) throw new Error('3MF grande demais (mais de 4 GB).');
    }

    const tamCentral = central.reduce((s, p) => s + p.length, 0);
    const fim = new Uint8Array(22);
    const f = new DataView(fim.buffer);
    f.setUint32(0, SIG_FIM, true);
    f.setUint16(8, entradas.length, true);
    f.setUint16(10, entradas.length, true);
    f.setUint32(12, tamCentral, true);
    f.setUint32(16, deslocamento, true);

    const tudo = new Uint8Array(deslocamento + tamCentral + 22);
    let p = 0;
    for (const parte of [...partes, ...central, fim]) { tudo.set(parte, p); p += parte.length; }
    return tudo;
  }

  const api = { abrir, lerBytes, lerTexto, novaEntrada, gravar, crc32 };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.OGZip = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
