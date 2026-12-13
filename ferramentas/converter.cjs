// Converte um 3MF pela linha de comando e mostra o relatorio.
// uso: node ferramentas/converter.cjs <entrada.3mf> [saida.3mf] [--json]
const fs = require('fs');
const path = require('path');
const motor = require('../extensao/motor/motor.js');

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const emJson = process.argv.includes('--json');
if (!args[0]) { console.error('uso: node ferramentas/converter.cjs <entrada.3mf> [saida.3mf]'); process.exit(2); }

const pacote = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'extensao', 'perfis', 'anycubic-kobra-x.json'), 'utf8'));
const entrada = args[0];
const saida = args[1] || entrada.replace(/\.3mf$/i, '') + ' - Oficina do Grid.3mf';
const curto = (v) => { const s = JSON.stringify(v ?? null); return s.length > 50 ? s.slice(0, 50) + '…' : s; };

motor.converter(new Uint8Array(fs.readFileSync(entrada)), pacote).then(({ bytes, relatorio: r }) => {
  fs.writeFileSync(saida, bytes);
  if (emJson) { console.log(JSON.stringify(r, null, 2)); return; }
  console.log(`${path.basename(entrada)}`);
  console.log(`  de   : ${r.origem.impressora} | ${r.origem.processo} | ${r.origem.fatiador}`);
  console.log(`  para : ${r.destino.impressora} | ${r.destino.processo} | camada ${r.destino.camada}`);
  for (const f of r.destino.filamentos) console.log(`  fil ${f.posicao}: ${f.cor} ${f.perfil}  <-  ${f.doAutor}`);
  for (const a of r.aplicados) console.log(`  + ${a.chave}: ${curto(a.de)} -> ${curto(a.para)}${a.doAutor ? '' : '  (suporte/camada)'}`);
  for (const a of r.limitados) console.log(`  ~ ${a.chave}: autor ${curto(a.autor)}, mantido ${curto(a.mantido)} (mais rápido que a impressora)`);
  for (const a of r.bloqueados) console.log(`  x ${a.chave}: autor ${curto(a.autor)}, mantido ${curto(a.mantido)} (preso à máquina)`);
  for (const a of r.ignorados) console.log(`  ? ${a.chave}: ${curto(a.valor)} (${a.motivo})`);
  for (const a of r.acoes) console.log(`  * ${a}`);
  for (const a of r.avisos) console.log(`  ! ${a}`);
  console.log(`  -> ${saida} (${bytes.length} bytes)`);
}).catch((e) => { console.error('ERRO:', e.message); process.exit(1); });
