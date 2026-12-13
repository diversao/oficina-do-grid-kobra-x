// Compara um projeto salvo pelo Anycubic Slicer Next com os perfis de sistema.
// uso: node analisar-nativo.cjs <projeto.3mf>
const fs = require('fs');
const path = require('path');
const zip = require('../extensao/motor/zip.js');

const SIS = path.join(process.env.APPDATA, 'AnycubicSlicerNext', 'system', 'Anycubic');
const ler = (tipo, nome) => JSON.parse(fs.readFileSync(path.join(SIS, tipo, nome + '.json'), 'utf8'));

function resolver(tipo, nome, visto = []) {
  const j = ler(tipo, nome);
  if (j.inherits) return { ...resolver(tipo, j.inherits, [...visto, nome]), ...j };
  return j;
}

(async () => {
  const entradas = zip.abrir(fs.readFileSync(process.argv[2]));
  const txt = async (n) => { const e = entradas.find((x) => x.nome === n); return e ? zip.lerTexto(e) : null; };
  const proj = JSON.parse(await txt('Metadata/project_settings.config'));
  console.log('impressora:', proj.printer_settings_id, '| processo:', proj.print_settings_id);
  console.log('filamentos:', proj.filament_settings_id);
  console.log('different_settings_to_system:', JSON.stringify(proj.different_settings_to_system));
  console.log('inherits_group:', JSON.stringify(proj.inherits_group));

  const maq = resolver('machine', proj.printer_settings_id);
  const baseProc = proj.inherits_group && proj.inherits_group[0] ? proj.inherits_group[0] : proj.print_settings_id;
  const proc = resolver('process', baseProc);
  const filNome = (proj.inherits_group && proj.inherits_group[1]) || proj.filament_settings_id[0];
  const fil = resolver('filament', filNome);
  const meta = new Set(['type', 'from', 'setting_id', 'instantiation', 'inherits', 'name', 'version', 'is_custom_defined', 'filament_id', 'description']);
  const chaves = (o) => Object.keys(o).filter((k) => !meta.has(k));
  const kM = new Set(chaves(maq)), kP = new Set(chaves(proc)), kF = new Set(chaves(fil));
  console.log(`chaves: maquina ${kM.size} | processo ${kP.size} | filamento ${kF.size} | projeto ${Object.keys(proj).length}`);
  const sobra = Object.keys(proj).filter((k) => !kM.has(k) && !kP.has(k) && !kF.has(k));
  console.log(`\nno projeto e em nenhum perfil (${sobra.length}):`);
  for (const k of sobra) console.log('  ', k, '=', JSON.stringify(proj[k]).slice(0, 90));
  const falta = [...kM, ...kP, ...kF].filter((k) => !(k in proj));
  console.log(`\nnos perfis e nao no projeto (${falta.length}):`, falta.join(', '));
  const dup = [...kM].filter((k) => kP.has(k) || kF.has(k)).concat([...kP].filter((k) => kF.has(k)));
  console.log(`\nchaves em mais de um perfil (${dup.length}):`, dup.join(', '));

  const norm = (v) => JSON.stringify(Array.isArray(v) ? [...new Set(v.map(String))] : [String(v)]);
  const difs = [];
  for (const [nome, perfil] of [['maquina', maq], ['processo', proc], ['filamento', fil]]) {
    for (const k of chaves(perfil)) if (k in proj && norm(proj[k]) !== norm(perfil[k])) difs.push(`  [${nome}] ${k}: perfil ${JSON.stringify(perfil[k]).slice(0, 60)} | projeto ${JSON.stringify(proj[k]).slice(0, 60)}`);
  }
  console.log(`\nvalor do projeto diferente do perfil (${difs.length}):\n` + difs.join('\n'));

  console.log('\n--- model_settings (placa) ---');
  const ms = await txt('Metadata/model_settings.config');
  console.log((ms.match(/<plate>[\s\S]*?<\/plate>/) || [''])[0].slice(0, 1600));
  console.log('\n--- slice_info ---\n' + (await txt('Metadata/slice_info.config')));
  console.log('--- 3dmodel.model (cabecalho) ---');
  console.log((await txt('3D/3dmodel.model')).slice(0, 1300));
  console.log('--- entradas ---\n' + entradas.map((e) => e.nome).join('\n'));
})();
