// Traz da conta da Oficina do Grid os custos, as impressoras e os filamentos que o
// usuario ja cadastrou no painel do site. So le, so quando ele clica, e guarda o
// resultado nas preferencias da extensao. O acesso ao site e uma permissao opcional.
(function (root) {
  'use strict';
  const Impressoras = root.OGImpressoras || require('./impressoras.js');
  const { MATERIAIS } = root.OGPreco || require('./preco.js');

  const SITE = 'https://oficinadogrid.com.br';
  const ORIGEM = { origins: [SITE + '/*'] };

  const valido = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  const positivo = (v) => valido(v) && v > 0;
  const media = (lista) => Math.round(lista.reduce((a, b) => a + b, 0) / lista.length * 100) / 100;

  // dados do site -> preferencias da extensao; campo ausente ou invalido fica de fora
  function converter(eu, impressoras, filamentos) {
    const ajustes = (eu && eu.settings) || {};
    const custos = { moeda: 'BRL' };
    const levar = (destino, campo, valor, ok = valido) => { if (ok(valor)) destino[campo] = valor; };
    levar(custos, 'kwh', ajustes.kwhPrice);
    levar(custos, 'maoDeObraHora', ajustes.laborRate);
    levar(custos, 'falhasPct', ajustes.failPct);
    levar(custos, 'lucroPct', ajustes.profitPct);
    if (['acrescimo', 'margem'].includes(ajustes.profitType)) custos.tipoDeLucro = ajustes.profitType;

    const precos = {};
    for (const f of Array.isArray(filamentos) ? filamentos : []) {
      if (!f || f.archived || !positivo(f.priceKg)) continue;
      const nome = String(f.material || 'PLA').trim().toUpperCase();
      const material = nome.startsWith('PLA') ? 'PLA' : MATERIAIS.find((m) => nome.startsWith(m));
      if (material) (precos[material] = precos[material] || []).push(f.priceKg);
    }
    for (const [material, lista] of Object.entries(precos)) custos[material === 'PLA' ? 'precoKg' : 'preco' + material] = media(lista);

    const maquinas = {};
    for (const p of Array.isArray(impressoras) ? impressoras : []) {
      if (!p) continue;
      const id = (Impressoras.porNome(p.model) || Impressoras.porNome(p.name) || Impressoras.OUTRA).id;
      if (maquinas[id]) continue; // duas do mesmo modelo: vale a primeira
      const m = maquinas[id] = { apelido: String(p.name || '').slice(0, 60) };
      levar(m, 'potenciaW', p.powerW, positivo);
      levar(m, 'precoImpressora', p.price);
      levar(m, 'vidaUtilH', p.lifeH, positivo);
      levar(m, 'manutencaoHora', p.maintenanceH);
    }
    return { custos, maquinas, nome: String((eu && eu.user && eu.user.name) || '').slice(0, 80), filamentos: Object.values(precos).flat().length };
  }

  class SemLogin extends Error {}

  async function ler(caminho) {
    const r = await fetch(SITE + caminho, { credentials: 'include', headers: { Accept: 'application/json' } });
    if (r.status === 401) throw new SemLogin();
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  }

  const permitir = () => chrome.permissions.request(ORIGEM); // precisa vir direto de um clique
  const revogar = () => chrome.permissions.remove(ORIGEM).catch(() => false);
  async function trazer() {
    const [eu, impressoras, filamentos] = await Promise.all([ler('/api/me'), ler('/api/printers'), ler('/api/filaments')]);
    return converter(eu, impressoras, filamentos);
  }

  const api = { SITE, SemLogin, converter, permitir, revogar, trazer };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.OGConta = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
