// Estimativa de preco de venda a partir do tempo e do peso que o MakerWorld
// publica em cada perfil de impressao. Mesma conta da calculadora de
// oficinadogrid.com.br. Sem DOM: roda no navegador e no Node.
(function (root) {
  'use strict';

  // Valores de partida por idioma; o usuario troca nas preferencias.
  // potenciaW e o consumo medio da Kobra X imprimindo, nao a potencia da fonte.
  const COMUNS = {
    potenciaW: 140, vidaUtilH: 6000, maoDeObraMin: 15, falhasPct: 5,
    tipoDeLucro: 'acrescimo', lucroPct: 100, ajusteTempoPct: 0,
  };
  const PADROES = {
    pt: { ...COMUNS, moeda: 'BRL', precoKg: 120, kwh: 0.95, maoDeObraHora: 30, embalagem: 2, precoImpressora: 4500, manutencaoHora: 0.25 },
    en: { ...COMUNS, moeda: 'USD', precoKg: 20, kwh: 0.17, maoDeObraHora: 15, embalagem: 1, precoImpressora: 400, manutencaoHora: 0.05 },
  };
  const padroes = (idioma) => ({ ...(PADROES[idioma] || PADROES.pt) });

  const MAXIMO = 9999; // pecas num pedido ou numa impressao
  const numero = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };

  // O MakerWorld refatia cada perfil para varias Bambu Lab, e em pecas de varias
  // cores o resultado muda muito por causa da purga. Com uma cor a conta usa a A1.
  // Com varias, a X2D ou a H2D: num perfil de 4 cores (4187398) a Kobra X deu
  // 6h23 e 96,5 g no Anycubic Slicer Next; X2D 6h15 e 85 g, A1 11h20 e 132 g.
  // Sem nenhuma da lista, vale a do autor.
  const VARIAS_CORES = ['X2D', 'H2D', 'H2D Pro'];
  const UMA_COR = ['A1', 'A1 mini', 'P1S', 'P1P', 'X1 Carbon', 'X1', 'X1E', 'P2S'];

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

  // Tempo (segundos) e peso (gramas) do perfil; null quando o site nao informa.
  function dadosDoPerfil(perfil) {
    if (!perfil) return null;
    const ext = perfil.extention || {};
    const ler = (o, modelo, impressora) => {
      const placas = modelo?.plates || [];
      const somar = (campo) => placas.reduce((total, p) => total + numero(p[campo]), 0);
      const segundos = numero(o.prediction) || somar('prediction');
      const gramas = numero(o.weight) || somar('weight');
      return segundos && gramas ? { segundos, gramas, impressora: impressora || '' } : null;
    };
    const opcoes = [
      ler(perfil, ext.modelInfo, ext.modelInfo?.compatibility?.devProductName),
      ...(ext.otherCompatibilityModelInfo || []).map((o) => ler(o, o.modelInfo, o.devProductName)),
    ].filter(Boolean);
    const ordem = perfil.materialColorCnt > 1 ? [...VARIAS_CORES, ...UMA_COR] : UMA_COR;
    for (const nome of ordem) {
      const achada = opcoes.find((o) => o.impressora === nome);
      if (achada) return achada;
    }
    return opcoes[0] || null;
  }

  // quantidade: pecas que a pessoa vai vender (multiplica o total).
  // porImpressao: pecas que ja saem juntas de uma impressao do perfil (divide o
  // custo da impressao). `partes`, custo, preco e lucro sao de UMA impressao.
  function calcular(dados, custos, quantidade, porImpressao) {
    const inteiro = (v) => Math.min(MAXIMO, Math.max(1, Math.round(numero(v)) || 1));
    const qtd = inteiro(quantidade), por = inteiro(porImpressao);
    // o ajuste pode ser negativo (impressora mais rapida que a do autor)
    const ajuste = Math.max(-90, Number(custos.ajusteTempoPct) || 0);
    const horas = dados.segundos / 3600 * (1 + ajuste / 100);
    const vida = numero(custos.vidaUtilH);
    const partes = {
      filamento: dados.gramas * numero(custos.precoKg) / 1000,
      energia: numero(custos.potenciaW) / 1000 * horas * numero(custos.kwh),
      desgaste: ((vida ? numero(custos.precoImpressora) / vida : 0) + numero(custos.manutencaoHora)) * horas,
      maoDeObra: numero(custos.maoDeObraHora) * numero(custos.maoDeObraMin) / 60,
      embalagem: numero(custos.embalagem),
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

  const api = { padroes, dadosDoPerfil, calcular, venda, dinheiro, duracao, peso, lerCusto, MAXIMO };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.OGPreco = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
