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

  const numero = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };

  // Tempo (segundos) e peso (gramas) do perfil; null quando o site nao informa.
  function dadosDoPerfil(perfil) {
    if (!perfil) return null;
    const placas = perfil.extention?.modelInfo?.plates || [];
    const somar = (campo) => placas.reduce((total, p) => total + numero(p[campo]), 0);
    const segundos = numero(perfil.prediction) || somar('prediction');
    const gramas = numero(perfil.weight) || somar('weight');
    return segundos && gramas ? { segundos, gramas } : null;
  }

  function calcular(dados, custos, unidades) {
    const un = Math.max(1, Math.round(numero(unidades)) || 1);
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
    return {
      partes, custo, preco, lucro: preco - custo, unidades: un, precoUnidade: preco / un,
      segundos: horas * 3600, gramas: dados.gramas,
    };
  }

  // 'nao' = a licenca publica proibe vender; 'credito' = pode, citando o autor;
  // 'sim' = pode; 'conferir' = licenca ausente ou desconhecida.
  function venda(licenca) {
    const l = String(licenca || '').trim().toUpperCase().replace(/^CC[ -]+/, '').replace(/[\s_]+/g, '-');
    if (/(^|-)NC(-|$)/.test(l) || /^STANDARD-DIGITAL-FILE/.test(l)) return 'nao';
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

  const api = { padroes, dadosDoPerfil, calcular, venda, dinheiro, duracao };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.OGPreco = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
