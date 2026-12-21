// Estimativa de preco de venda a partir do tempo e do peso que o MakerWorld
// publica em cada perfil de impressao. Mesma conta da calculadora de
// oficinadogrid.com.br. Sem DOM: roda no navegador e no Node.
(function (root) {
  'use strict';

  const Impressoras = root.OGImpressoras || require('./impressoras.js');

  // Valores de partida por idioma; o usuario troca no painel, nas preferencias ou
  // traz da conta. Os da impressora (MAQUINA) ficam guardados por impressora.
  const COMUNS = { maoDeObraMin: 15, insumos: 0, falhasPct: 5, tipoDeLucro: 'acrescimo', lucroPct: 100 };
  const GERAIS = {
    pt: { ...COMUNS, moeda: 'BRL', precoKg: 120, kwh: 0.95, maoDeObraHora: 30, embalagem: 2 },
    en: { ...COMUNS, moeda: 'USD', precoKg: 20, kwh: 0.17, maoDeObraHora: 15, embalagem: 1 },
  };
  const MAQUINA = {
    pt: { vidaUtilH: 6000, ajusteTempoPct: 0, precoImpressora: 4500, manutencaoHora: 0.25 },
    en: { vidaUtilH: 6000, ajusteTempoPct: 0, precoImpressora: 400, manutencaoHora: 0.05 },
  };
  const DA_MAQUINA = ['potenciaW', 'precoImpressora', 'vidaUtilH', 'manutencaoHora', 'ajusteTempoPct'];
  // materiais com preco proprio; sem preco, vale o do filamento comum (precoKg)
  const MATERIAIS = ['PETG', 'ABS', 'ASA', 'TPU'];
  const padroesGerais = (idioma) => ({ ...(GERAIS[idioma] || GERAIS.pt) });
  const padroesDaMaquina = (idioma, id) => ({ potenciaW: Impressoras.porId(id || Impressoras.PADRAO).potenciaW || 120, ...(MAQUINA[idioma] || MAQUINA.pt) });
  // tudo o que a conta usa, com os valores de partida da impressora escolhida
  const padroes = (idioma, id) => ({ ...padroesGerais(idioma), ...padroesDaMaquina(idioma, id) });

  const MAXIMO = 9999; // pecas num pedido ou numa impressao
  const numero = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };

  // Com varias cores, a purga muda tudo. Num perfil de 4 cores (4187398) a Kobra X
  // deu 6h23 e 96,5 g no Anycubic Slicer Next; X2D 6h15 e 85 g, A1 11h20 e 132 g.
  // Por isso a Kobra X parte da X2D ou da H2D; as outras, da A1 (ou outra de bico unico).
  const DE_BICO_UNICO = ['A1', 'A1 mini', 'P1S', 'P1P', 'X1 Carbon', 'P2S'];
  const KOBRA_X_VARIAS_CORES = ['X2D', 'H2D'];

  // faixa aceita em cada custo; os que nao estao aqui vao de zero para cima
  const FAIXAS = { falhasPct: [0, 90], ajusteTempoPct: [-90, 500] };
  // Numero digitado a mao: aceita virgula ou ponto e separador de milhar do
  // idioma ("4.500" e 4500 em portugues). Vazio, invalido ou fora da faixa: null.
  function lerCusto(chave, texto, idioma) {
    let s = String(texto).replace(/[^\d.,-]/g, '');
    const milhar = idioma === 'en' ? ',' : '.', decimal = idioma === 'en' ? '.' : ',';
    const agrupado = new RegExp(`^-?[1-9]\\d{0,2}(\\${milhar}\\d{3})+(\\${decimal}\\d*)?$`);
    if (agrupado.test(s)) s = s.split(milhar).join('');
    s = s.replace(',', '.');
    if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
    const n = Number(s), [min, max] = FAIXAS[chave] || [0, 1e7];
    return n >= min && n <= max ? n : null;
  }

  // Tempo (segundos) e peso (gramas) do perfil na impressora escolhida; null quando
  // o site nao informa. `exato`: o MakerWorld fatiou para essa mesma impressora;
  // senao, o tempo de `base` vezes o fator de velocidade medido (impressoras.js).
  function dadosDoPerfil(perfil, idImpressora) {
    if (!perfil) return null;
    const ext = perfil.extention || {};
    const ler = (o, modelo, nome) => {
      const placas = modelo?.plates || [];
      const somar = (campo) => placas.reduce((total, p) => total + numero(p[campo]), 0);
      const segundos = numero(o.prediction) || somar('prediction');
      const gramas = numero(o.weight) || somar('weight');
      return segundos && gramas ? { segundos, gramas, base: nome || '', filamentos: o.instanceFilaments || perfil.instanceFilaments || [] } : null;
    };
    const opcoes = [
      ler(perfil, ext.modelInfo, ext.modelInfo?.compatibility?.devProductName),
      ...(ext.otherCompatibilityModelInfo || []).map((o) => ler(o, o.modelInfo, o.devProductName)),
    ].filter(Boolean);
    if (!opcoes.length) return null;

    const alvo = Impressoras.porId(idImpressora || Impressoras.PADRAO);
    const achar = (nomes) => nomes.map((n) => opcoes.find((o) => o.base === n)).find(Boolean);
    const propria = alvo.mw && achar([alvo.mw]);
    if (propria) return { ...propria, exato: true };
    if (alvo.id === 'anycubickobrax' && perfil.materialColorCnt > 1) {
      const proxima = achar(KOBRA_X_VARIAS_CORES);
      if (proxima) return { ...proxima, exato: false };
    }
    const base = achar(DE_BICO_UNICO) || opcoes[0];
    const fatorDaBase = Impressoras.porMakerWorld(base.base)?.fator || 1;
    return { ...base, segundos: base.segundos * alvo.fator / fatorDaBase, exato: false };
  }

  // preco medio do quilo, pelo material de cada filamento do perfil
  function precoDoQuilo(filamentos, custos) {
    const doMaterial = (tipo) => {
      const nome = String(tipo || '').toUpperCase();
      const material = MATERIAIS.find((m) => nome.startsWith(m));
      return (material && numero(custos['preco' + material])) || numero(custos.precoKg);
    };
    let gramas = 0, valor = 0;
    for (const f of filamentos || []) { const g = numero(f.usedG); gramas += g; valor += g * doMaterial(f.type); }
    return gramas ? valor / gramas : numero(custos.precoKg);
  }

  // quantidade: pecas que a pessoa vai vender (multiplica o total).
  // porImpressao: pecas que ja saem juntas de uma impressao do perfil (divide o
  // custo da impressao). `partes`, custo, preco e lucro sao de UMA impressao.
  function calcular(dados, custos, quantidade, porImpressao) {
    const inteiro = (v) => Math.min(MAXIMO, Math.max(1, Math.round(numero(v)) || 1));
    const qtd = inteiro(quantidade), por = inteiro(porImpressao);
    // o ajuste pode ser negativo (impressora mais rapida que a estimativa)
    const ajuste = Math.max(-90, Number(custos.ajusteTempoPct) || 0);
    const horas = dados.segundos / 3600 * (1 + ajuste / 100);
    const vida = numero(custos.vidaUtilH);
    const partes = {
      filamento: dados.gramas * precoDoQuilo(dados.filamentos, custos) / 1000,
      energia: numero(custos.potenciaW) / 1000 * horas * numero(custos.kwh),
      desgaste: ((vida ? numero(custos.precoImpressora) / vida : 0) + numero(custos.manutencaoHora)) * horas,
      maoDeObra: numero(custos.maoDeObraHora) * numero(custos.maoDeObraMin) / 60,
      embalagem: numero(custos.embalagem) + numero(custos.insumos),
    };
    const base = Object.values(partes).reduce((a, b) => a + b, 0);
    // se F% das impressoes se perdem, cada uma boa carrega base / (1 - F)
    const falhas = Math.min(numero(custos.falhasPct), 90) / 100;
    partes.reserva = base * falhas / (1 - falhas);
    const custo = base + partes.reserva;
    const lucro = numero(custos.lucroPct);
    const preco = custos.tipoDeLucro === 'margem'
      ? custo / (1 - Math.min(lucro, 99) / 100)
      : custo * (1 + lucro / 100);
    // arredonda o preco da peca antes de multiplicar, para o total bater na calculadora
    const precoUnidade = Math.round(preco / por * 100) / 100;
    const impressoes = Math.ceil(qtd / por);
    const total = precoUnidade * qtd, custoTotal = custo / por * qtd;
    return {
      partes, custo, preco, lucro: preco - custo, segundos: horas * 3600, gramas: dados.gramas,
      quantidade: qtd, porImpressao: por, impressoes, sobram: impressoes * por - qtd, precoUnidade,
      pedido: {
        preco: total, custo: custoTotal, lucro: total - custoTotal,
        segundos: horas * 3600 * impressoes, gramas: dados.gramas * impressoes,
      },
    };
  }

  // 'nao' = a licenca publica proibe vender; 'credito' = pode, citando o autor;
  // 'sim' = pode; 'conferir' = licenca ausente ou desconhecida.
  function venda(licenca) {
    const l = String(licenca || '').trim().toUpperCase().replace(/^CC[ -]+/, '').replace(/[\s_]+/g, '-');
    if (/(^|-)NC(-|$)/.test(l) || /STANDARD-DIGITAL-FILE|EXCLUSIVE/.test(l)) return 'nao';
    if (/^CC0/.test(l)) return 'sim';
    if (/^BY(-SA|-ND)?(-\d\.\d)?$/.test(l)) return 'credito';
    return 'conferir';
  }

  function dinheiro(valor, moeda, idioma) {
    return new Intl.NumberFormat(idioma === 'en' ? 'en-US' : 'pt-BR', { style: 'currency', currency: moeda || 'BRL' }).format(valor);
  }
  function duracao(segundos) {
    const min = Math.max(1, Math.round(segundos / 60));
    const h = Math.floor(min / 60), m = min % 60;
    return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
  }

  function peso(gramas, idioma) {
    if (gramas < 1000) return `${Math.round(gramas)} g`;
    return new Intl.NumberFormat(idioma === 'en' ? 'en-US' : 'pt-BR', { maximumFractionDigits: 2 }).format(gramas / 1000) + ' kg';
  }

  const api = { padroes, padroesGerais, padroesDaMaquina, DA_MAQUINA, MATERIAIS, precoDoQuilo, dadosDoPerfil, calcular, venda, dinheiro, duracao, peso, lerCusto, MAXIMO };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.OGPreco = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
