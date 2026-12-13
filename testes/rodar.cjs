// Converte todos os 3MF de uma pasta e confere o resultado.
// uso: node testes/rodar.cjs <pasta com 3MF> [--tudo]
// Sem --tudo, so testa projetos que NAO sao da impressora de destino.
const fs = require('fs');
const path = require('path');
const zip = require('../extensao/motor/zip.js');
const motor = require('../extensao/motor/motor.js');

const pasta = process.argv[2];
const tudo = process.argv.includes('--tudo');
const pacote = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'extensao', 'perfis', 'anycubic-kobra-x.json'), 'utf8'));
const saidaDir = path.join(__dirname, 'saida');
fs.mkdirSync(saidaDir, { recursive: true });

function exigir(cond, msg, erros) { if (!cond) erros.push(msg); }

async function testar(arquivo) {
  const original = new Uint8Array(fs.readFileSync(arquivo));
  const antes = zip.abrir(original);
  const cfgAntes = antes.find((e) => e.nome === 'Metadata/project_settings.config');
  if (!cfgAntes) return { pulado: 'sem configurações' };
  const origem = JSON.parse(await zip.lerTexto(cfgAntes));
  if (!tudo && origem.printer_model === pacote.modelo) return { pulado: 'já é ' + pacote.modelo };

  const { bytes, relatorio, config } = await motor.converter(original, pacote);
  const erros = [];
  const depois = zip.abrir(bytes);
  const nomes = new Map(depois.map((e) => [e.nome, e]));

  // 1. tudo que nao e configuracao tem de sair identico
  const mexidos = new Set(['3D/3dmodel.model', 'Metadata/model_settings.config', 'Metadata/project_settings.config', 'Metadata/slice_info.config', 'Metadata/_rels/model_settings.config.rels']);
  for (const e of antes) {
    if (mexidos.has(e.nome) || /\.gcode(\.md5)?$/i.test(e.nome)) continue;
    const d = nomes.get(e.nome);
    exigir(d && d.crc === e.crc && d.tam === e.tam, `arquivo alterado ou perdido: ${e.nome}`, erros);
  }
  // 2. o ZIP gravado confere (CRC de cada entrada reescrita)
  for (const e of depois) {
    if (e.tam > 5e6) continue;
    const dados = await zip.lerBytes(e);
    exigir(dados.length === e.tam && zip.crc32(dados) === e.crc, `CRC errado: ${e.nome}`, erros);
  }
  exigir(![...nomes.keys()].some((n) => /\.gcode/i.test(n)), 'sobrou g-code', erros);

  // 3. configuracao coerente
  const n = config.filament_colour.length;
  exigir(config.printer_model === pacote.modelo, 'impressora errada', erros);
  exigir(config.flush_volumes_matrix.length === n * n, 'matriz de purga com tamanho errado', erros);
  exigir(config.different_settings_to_system.length === n + 2, 'lista de alterados com tamanho errado', erros);
  for (const k of pacote.filamentos.chaves) {
    if (!(k in config)) continue;
    exigir(Array.isArray(config[k]) && config[k].length === n, `filamento: ${k} sem ${n} posições`, erros);
    if (/fan|temperature|speed|time/.test(k)) exigir(config[k].every((v) => v !== ''), `filamento: ${k} com valor vazio`, erros);
  }
  exigir(config.nozzle_temperature_initial_layer && config.nozzle_temperature_initial_layer.every((v) => Number(v) > 150), 'temperatura da 1ª camada inválida', erros);
  for (const [k, v] of Object.entries(config)) exigir(v !== undefined && v !== null, `valor vazio: ${k}`, erros);
  const semVentoinha = !config.different_settings_to_system[0].split(';').some((k) => /(^|_)fan(_|$)|temperature/.test(k));
  exigir(semVentoinha, 'ventoinha/temperatura marcada como alterada', erros);

  // 4. pecas dentro da mesa de destino (centro da peca na celula certa)
  const modelo = await zip.lerTexto(nomes.get('3D/3dmodel.model'));
  const itens = [...modelo.matchAll(/<item\b[^>]*\btransform="([^"]*)"/g)].map((m) => m[1].trim().split(/\s+/).map(Number));
  const passo = 260 * 1.2;
  let fora = 0;
  for (const t of itens) {
    const lx = ((t[9] % passo) + passo) % passo, ly = (((t[10] + 1e6 * passo) % passo));
    if (lx > 262 || (ly > 262 && ly < passo - 2)) fora++;
  }
  // 5. XML bem formado no trecho que mexemos
  const ms = nomes.get('Metadata/model_settings.config');
  if (ms) {
    const x = await zip.lerTexto(ms);
    exigir((x.match(/<plate>/g) || []).length === (x.match(/<\/plate>/g) || []).length, 'placas desbalanceadas', erros);
    exigir((x.match(/key="filament_maps"/g) || []).length === (x.match(/<plate>/g) || []).length, 'filament_maps faltando em placa', erros);
  }

  const nome = path.basename(arquivo).replace(/\.3mf$/i, '');
  fs.writeFileSync(path.join(saidaDir, nome + ' - OG.3mf'), bytes);
  return { erros, relatorio, n, itens: itens.length, fora };
}

(async () => {
  let ok = 0, falhou = 0, pulados = 0;
  for (const f of fs.readdirSync(pasta).filter((x) => /\.3mf$/i.test(x)).sort()) {
    const arq = path.join(pasta, f);
    try {
      const r = await testar(arq);
      if (r.pulado) { pulados++; continue; }
      const rel = r.relatorio;
      const linha = `${rel.origem.impressora} -> ${rel.destino.processo.split(' @')[0]} | ${r.n} cor(es) | ${r.itens} peça(s)${r.fora ? `, ${r.fora} fora da mesa?` : ''} | +${rel.aplicados.length} ~${rel.limitados.length} x${rel.bloqueados.length} ?${rel.ignorados.length} !${rel.avisos.length}`;
      if (r.erros.length) { falhou++; console.log(`FALHOU ${f}\n   ${linha}\n   - ${r.erros.slice(0, 6).join('\n   - ')}`); }
      else { ok++; console.log(`ok     ${f}\n   ${linha}`); }
    } catch (e) { falhou++; console.log(`ERRO   ${f}: ${e.message}`); }
  }
  console.log(`\n${ok} ok, ${falhou} com problema, ${pulados} pulados`);
  process.exit(falhou ? 1 : 0);
})();
