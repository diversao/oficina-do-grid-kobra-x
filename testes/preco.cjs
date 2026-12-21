// Confere a conta do preco, a leitura das licencas e os textos nos dois idiomas.
// uso: node testes/preco.cjs [resposta-da-api.json ...]
// Com arquivos, tambem calcula o preco de cada perfil de respostas salvas de
// https://makerworld.com/api/v1/design-service/design/<id>
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const impressoras = require('../extensao/comum/impressoras.js');
const preco = require('../extensao/comum/preco.js');
const textos = require('../extensao/comum/textos.js');
const conta = require('../extensao/comum/conta.js');
textos.definirIdioma('pt'); // o Node diz en-US; as preferencias comparam com os valores de partida do idioma
require('../extensao/comum/preferencias.js');
const prefs = globalThis.OGPreferencias;
const perto = (a, b) => assert.ok(Math.abs(a - b) < 0.005, `${a} != ${b}`);

// valores conferidos com a calculadora do site
const custos = preco.padroes('pt');
let r = preco.calcular({ segundos: 1895, gramas: 12 }, custos, 1);
perto(r.custo, 12.144); perto(r.preco, 24.288);
perto(Object.values(r.partes).reduce((a, b) => a + b, 0), r.custo);
// vender mais pecas multiplica; pecas que ja saem juntas da impressao dividem
perto(preco.calcular({ segundos: 1895, gramas: 12 }, custos, 1, 4).precoUnidade, r.preco / 4);
perto(preco.calcular({ segundos: 1895, gramas: 12 }, custos, 4).precoUnidade, r.preco);
// bandeja de 35 g e 1 h 11 min: vender 50 nao pode derrubar o preco da peca
const bandeja = preco.calcular({ segundos: 4260, gramas: 35 }, custos, 50);
perto(bandeja.precoUnidade, preco.calcular({ segundos: 4260, gramas: 35 }, custos).precoUnidade);
perto(bandeja.pedido.preco, bandeja.precoUnidade * 50);
perto(bandeja.pedido.preco - bandeja.pedido.custo, bandeja.pedido.lucro);
assert.deepStrictEqual([bandeja.impressoes, bandeja.sobram, bandeja.pedido.gramas, bandeja.pedido.segundos], [50, 0, 1750, 213000]);
const dez = preco.calcular({ segundos: 3600, gramas: 40 }, custos, 10, 4);
assert.deepStrictEqual([dez.impressoes, dez.sobram, dez.pedido.gramas], [3, 2, 120]);
for (const ruim of [0, -3, 'x', NaN, undefined]) assert.strictEqual(preco.calcular({ segundos: 60, gramas: 1 }, custos, ruim, ruim).impressoes, 1);
assert.strictEqual(preco.peso(1750, 'pt'), '1,75 kg');
assert.strictEqual(preco.peso(35, 'pt'), '35 g');
r = preco.calcular({ segundos: 3600, gramas: 100 }, { ...custos, tipoDeLucro: 'margem', lucroPct: 50 }, 1);
perto(r.preco, r.custo * 2);
perto(preco.calcular({ segundos: 3600, gramas: 1 }, { ...custos, ajusteTempoPct: -10 }, 1).segundos, 3240);
for (const ruim of [{ lucroPct: 100, tipoDeLucro: 'margem' }, { falhasPct: 100 }, { vidaUtilH: 0 }, { precoKg: 'x' }]) {
  assert.ok(Number.isFinite(preco.calcular({ segundos: 60, gramas: 1 }, { ...custos, ...ruim }, 0).preco));
}

// preco por material; sem preco proprio, vale o do PLA; insumos somam a embalagem
const dois = [{ type: 'PLA Basic', usedG: '30' }, { type: 'PETG HF', usedG: '10' }];
perto(preco.precoDoQuilo(dois, { precoKg: 100 }), 100);
perto(preco.precoDoQuilo(dois, { precoKg: 100, precoPETG: 140 }), 110);
perto(preco.precoDoQuilo([], { precoKg: 100, precoPETG: 140 }), 100);
perto(preco.calcular({ segundos: 60, gramas: 40, filamentos: dois }, { ...custos, precoPETG: 140 }).partes.filamento, (30 * 120 + 10 * 140) / 1000);
perto(preco.calcular({ segundos: 60, gramas: 1 }, { ...custos, insumos: 1.5 }).partes.embalagem, 3.5);

// tempo e peso na impressora escolhida
assert.strictEqual(preco.dadosDoPerfil(null), null);
assert.strictEqual(preco.dadosDoPerfil({ prediction: 10 }), null);
const simples = preco.dadosDoPerfil({ extention: { modelInfo: { plates: [{ prediction: 10, weight: 1 }, { prediction: 20, weight: 2 }] } } }, 'a1');
assert.deepStrictEqual([simples.segundos, simples.gramas, simples.exato], [30, 3, false]);
const deH2C = {
  prediction: 100, weight: 5, extention: {
    modelInfo: { compatibility: { devProductName: 'H2C' } },
    otherCompatibilityModelInfo: [{ devProductName: 'P1S', prediction: 310, weight: 14 }, { devProductName: 'A1', prediction: 300, weight: 12 }, { devProductName: 'H2D', prediction: 200, weight: 8 }],
  },
};
const em = (id, cores = 1) => { const d = preco.dadosDoPerfil({ ...deH2C, materialColorCnt: cores }, id); return [d.base, Math.round(d.segundos), d.gramas, d.exato]; };
assert.deepStrictEqual(em('p1s'), ['P1S', 310, 14, true]);            // o site fatiou para ela
assert.deepStrictEqual(em('bambulabh2c', 4), ['H2C', 100, 5, true]);
assert.deepStrictEqual(em('anycubickobrax'), ['A1', 285, 12, false]);  // 300 x 0,95
assert.deepStrictEqual(em(undefined), ['A1', 285, 12, false]);         // sem escolha: Kobra X
assert.deepStrictEqual(em('anycubickobrax', 4), ['H2D', 200, 8, false]);
assert.deepStrictEqual(em('kobra3', 4), ['A1', 285, 12, false]);
assert.deepStrictEqual(em('outra'), ['A1', 300, 12, false]);
deH2C.extention.otherCompatibilityModelInfo.length = 1;                // sem a A1, parte da P1S
assert.strictEqual(em('outra')[1], Math.round(310 / impressoras.porId('p1s').fator));

// lista de impressoras
assert.strictEqual(new Set(impressoras.LISTA.map((i) => i.id)).size, impressoras.LISTA.length);
for (const i of impressoras.LISTA) assert.ok(i.nome && i.fator > 0.4 && i.fator < 4, i.id);
assert.strictEqual(impressoras.porId('nao-existe').id, 'outra');
assert.strictEqual(preco.padroes('pt', 'a1mini').potenciaW, 80);
assert.strictEqual(preco.padroes('pt', 'bambulabp2s').potenciaW, 120); // sem referencia

// preferencias: migracao da 1.2.2 e valores por impressora
let p = prefs.completar({ custos: { precoKg: 90, potenciaW: 200, ajusteTempoPct: 10 } });
assert.deepStrictEqual(p.custos, { precoKg: 90 });
assert.deepStrictEqual(p.maquinas.anycubickobrax, { potenciaW: 200, ajusteTempoPct: 10 });
assert.strictEqual(prefs.custosDe(p).potenciaW, 200);
p.impressora = 'a1mini';
assert.deepStrictEqual([prefs.custosDe(p).potenciaW, prefs.custosDe(p).ajusteTempoPct, prefs.custosDe(p).precoKg], [80, 0, 90]);

// dados da conta do site
const trazido = conta.converter(
  { user: { name: 'Ana' }, settings: { kwhPrice: 1.1, laborRate: 0, failPct: 8, profitPct: 40, profitType: 'margem', company: { doc: 'x' } } },
  [{ name: 'Kobra da bancada', model: 'Anycubic Kobra X', powerW: 150, price: 3200, lifeH: 5000, maintenanceH: 0 }, { name: 'Outra Kobra', model: 'Anycubic Kobra X', powerW: 1 }, { name: 'Caseira', model: '', powerW: 0, price: 900 }],
  [{ material: 'PLA', priceKg: 100 }, { material: 'PLA Silk', priceKg: 140 }, { material: 'PETG', priceKg: 130 }, { material: 'PLA', priceKg: 999, archived: true }, { material: 'Nylon', priceKg: 300 }, { priceKg: 0 }]);
assert.deepStrictEqual(trazido.custos, { moeda: 'BRL', kwh: 1.1, maoDeObraHora: 0, falhasPct: 8, lucroPct: 40, tipoDeLucro: 'margem', precoKg: 120, precoPETG: 130 });
assert.deepStrictEqual(trazido.maquinas, {
  anycubickobrax: { apelido: 'Kobra da bancada', potenciaW: 150, precoImpressora: 3200, vidaUtilH: 5000, manutencaoHora: 0 },
  outra: { apelido: 'Caseira', precoImpressora: 900 },
});
assert.strictEqual(trazido.filamentos, 3);
assert.deepStrictEqual(conta.converter({}, { erro: 1 }, null).maquinas, {});

// numeros digitados no painel
for (const [texto, idioma, esperado] of [['120', 'pt', 120], ['95,5', 'pt', 95.5], ['95.5', 'pt', 95.5], ['4.500', 'pt', 4500], ['4.500,75', 'pt', 4500.75],
  ['0.250', 'pt', 0.25], ['0,25', 'pt', 0.25], ['R$ 89,90', 'pt', 89.9], ['4,500', 'en', 4500], ['4,500.5', 'en', 4500.5], ['0', 'pt', 0], ['12,', 'pt', 12],
  ['', 'pt', null], ['abc', 'pt', null], ['-5', 'pt', null], ['1,2,3', 'pt', null]]) assert.strictEqual(preco.lerCusto('precoKg', texto, idioma), esperado, texto);
assert.strictEqual(preco.lerCusto('ajusteTempoPct', '-10', 'pt'), -10);
assert.strictEqual(preco.lerCusto('falhasPct', '95', 'pt'), null);
assert.strictEqual(preco.lerCusto('insumos', '1,50', 'pt'), 1.5);

const licencas = {
  nao: ['BY-NC', 'BY-NC-SA', 'BY-NC-ND', 'CC BY-NC 4.0', 'Standard Digital File License',
    'Standard Digital File License - Community Use', 'MakerWorld Exclusive License'],
  credito: ['BY', 'BY-SA', 'BY-ND', 'CC BY-SA 4.0'], sim: ['CC0'], conferir: ['', undefined, 'Licença nova'],
};
for (const [esperado, nomes] of Object.entries(licencas)) for (const n of nomes) assert.strictEqual(preco.venda(n), esperado, String(n));
assert.strictEqual(preco.duracao(1895), '32 min');
assert.strictEqual(preco.duracao(9720), '2 h 42 min');

// todo texto usado existe nos dois idiomas
const chaves = textos.chaves();
assert.deepStrictEqual([...chaves.pt].sort(), [...chaves.en].sort());
const raiz = path.join(__dirname, '..', 'extensao');
for (const f of ['comum/relatorio.js', 'conteudo/makerworld.js', 'opcoes/opcoes.js', 'opcoes/opcoes.html']) {
  for (const m of fs.readFileSync(path.join(raiz, f), 'utf8').matchAll(/['"]((?:preco|custos|conta|painel|opcoes|erro)\.(?!css|js)[A-Za-z0-9]+)['"]/g)) assert.ok(chaves.pt.includes(m[1]), `${f}: ${m[1]}`);
}
for (const p of Object.keys(r.partes)) assert.ok(chaves.pt.includes('preco.' + p), p);
// cada custo tem seu campo na pagina de preferencias
const pagina = fs.readFileSync(path.join(raiz, 'opcoes/opcoes.html'), 'utf8');
for (const c of [...Object.keys(custos), ...preco.MATERIAIS.map((m) => 'preco' + m)]) assert.ok(pagina.includes(`id="${c}"`), c);

for (const arquivo of process.argv.slice(2)) {
  const m = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  const linhas = (m.instances || []).map((i) => ({ i, d: preco.dadosDoPerfil(i, 'anycubickobrax') }));
  console.log(`${m.id} | ${m.license || 'sem licença'} -> ${preco.venda(m.license)} | ${linhas.length} perfis, ${linhas.filter((l) => !l.d).length} sem dados`);
  for (const { i, d } of linhas.slice(0, 3)) if (d) {
    const c = preco.calcular(d, custos, 1);
    console.log(`   ${preco.duracao(c.segundos)}, ${c.gramas} g, ${i.extention?.modelInfo?.plates?.length} placa(s), ${d.exato ? 'fatiado para' : 'a partir da'} ${d.base}: ${preco.dinheiro(c.preco, 'BRL', 'pt')}`);
  }
}
console.log('preço: tudo certo');
