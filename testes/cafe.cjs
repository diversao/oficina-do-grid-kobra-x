// "Me paga um cafe?": o que o fundo.js envia, e quem pode pedir. uso: node testes/cafe.cjs
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const pasta = path.join(__dirname, '..', 'extensao');
let ouvinte, pedidos = [], resposta = { ok: true, status: 201, json: async () => ({ id: 7, token: 't' }) };
const chrome = {
  action: { onClicked: { addListener() {} } }, storage: { session: {} }, tabs: {}, windows: {},
  runtime: { getManifest: () => ({ version: '9.9.9' }), onMessage: { addListener: (f) => { ouvinte = f; } } },
};
vm.runInNewContext(fs.readFileSync(path.join(pasta, 'fundo.js'), 'utf8'), { chrome, setTimeout, TextEncoder, crypto, fetch: async (u, o) => { pedidos.push({ u, ...o, corpo: JSON.parse(o.body) }); return resposta; } });
const pedir = (dados, url = 'https://makerworld.com/pt/models/1') => new Promise((pronto) => { if (ouvinte({ tipo: 'apoio', dados }, { url }, pronto) !== true) pronto(null); });
(async () => {
  const igual = (a, b) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b);
  igual(await pedir({ valor: 5, pagina: 'segredo' }), { ok: true, dados: { id: 7, token: 't' } });
  assert.equal(pedidos[0].u, 'https://oficinadogrid.com.br/api/public/apoio');
  assert.equal(pedidos[0].credentials, 'omit');
  igual(pedidos[0].corpo, { versao: '9.9.9', valor: 5 }); // nada alem do que a politica diz
  await pedir({ id: 7, token: 't', mensagem: 'oi', contato: '@a' });
  assert.equal(pedidos[1].u, 'https://oficinadogrid.com.br/api/public/apoio/7');
  igual(pedidos[1].corpo, { token: 't', mensagem: 'oi', contato: '@a' });
  assert.equal(await pedir({ valor: 5 }, 'https://outro.com/makerworld.com/'), null);
  resposta = { ok: false, status: 400 };
  igual(await pedir({ valor: 0 }), { ok: false, erro: 'valor' });
  // os textos existem nos dois idiomas
  const { chaves } = require('../extensao/comum/textos.js'); const k = chaves();
  igual(k.pt.filter((c) => !k.en.includes(c)).concat(k.en.filter((c) => !k.pt.includes(c))), []);
  for (const [, c] of fs.readFileSync(path.join(pasta, 'conteudo', 'cafe.js'), 'utf8').matchAll(/'(cafe\.[a-zA-Z]+)'/g)) assert(k.pt.includes(c), c);
  console.log('café: tudo certo');
})().catch((e) => { console.error(e); process.exit(1); });
