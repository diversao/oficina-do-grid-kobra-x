// Gera o pacote de perfis de uma impressora a partir do Anycubic Slicer Next
// instalado neste computador.
// uso: node ferramentas/gerar-perfis.cjs ["Anycubic Kobra X"]
// Rode de novo sempre que o fatiador atualizar os perfis.
const fs = require('fs');
const path = require('path');

const MODELO = process.argv[2] || 'Anycubic Kobra X';
const DADOS = path.join(process.env.APPDATA, 'AnycubicSlicerNext');
const SIS = path.join(DADOS, 'system', 'Anycubic');
const SAIDA = path.join(__dirname, '..', 'extensao', 'perfis');

// campos que descrevem o perfil e nao sao ajustes de impressao
const DESCRITIVOS = new Set([
  'type', 'from', 'setting_id', 'instantiation', 'inherits', 'name', 'version',
  'is_custom_defined', 'description', 'filament_id',
  'compatible_printers', 'compatible_printers_condition',
  'compatible_prints', 'compatible_prints_condition',
]);
// existem nos perfis mas o fatiador nao grava no projeto
const FORA_DO_PROJETO = new Set([
  'retract_on_top_layer', 'lattice_angle_1', 'lattice_angle_2', 'overhang_speed_classic',
  'overhang_totally_speed', 'rotate_solid_infill_direction', 'solid_infill_filament',
  'sparse_infill_filament', 'wall_filament', 'filament_adhesiveness_category',
]);

// Valor que o fatiador grava quando o perfil de filamento nao define a opcao
// (conferido num projeto salvo pelo Anycubic Slicer Next 2.0.0.7).
const PADROES_DE_FILAMENTO = {
  fan_p2_after_x_layers: '0', fan_p2_before_x_layers: '0', fan_p2_speed_before_x_layers: '0',
  fan_p3_speed: '0', fan_p4_speed: '0', fan_speed_after_x_layers: '100', fan_speed_before_x_layers: '0',
  ironing_fan_speed: '-1', slow_down_layer_time_HS: '8', slow_down_layer_time_BRASS: '8',
};

function carregar(tipo, nome, pilha = []) {
  if (pilha.includes(nome)) throw new Error('Herança circular em ' + nome);
  const j = JSON.parse(fs.readFileSync(path.join(SIS, tipo, nome + '.json'), 'utf8'));
  return j.inherits ? { ...carregar(tipo, j.inherits, [...pilha, nome]), ...j, inherits: '' } : j;
}
function ajustes(perfil) {
  const o = {};
  for (const [k, v] of Object.entries(perfil)) if (!DESCRITIVOS.has(k) && !FORA_DO_PROJETO.has(k)) o[k] = v;
  return o;
}
// guarda uma vez o que e igual em todos e, em cada item, so o que muda
function compactar(itens) {
  const comum = {};
  const chaves = new Set(itens.flatMap((i) => Object.keys(i.valores)));
  for (const k of chaves) {
    const ref = JSON.stringify(itens[0].valores[k]);
    if (itens.every((i) => k in i.valores && JSON.stringify(i.valores[k]) === ref)) comum[k] = itens[0].valores[k];
  }
  for (const i of itens) for (const k of Object.keys(comum)) delete i.valores[k];
  return { chaves: [...chaves].sort(), comum, itens };
}
const listar = (tipo) => fs.readdirSync(path.join(SIS, tipo)).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));

const maquinas = [];
for (const nome of listar('machine')) {
  const p = carregar('machine', nome);
  if (p.type !== 'machine' || p.printer_model !== MODELO) continue;
  maquinas.push({ nome: p.name, bico: String(p.nozzle_diameter[0]), valores: ajustes(p) });
}
if (!maquinas.length) throw new Error('Nenhum perfil de máquina para ' + MODELO);
const nomesMaquina = new Set(maquinas.map((m) => m.nome));
const bicoDe = (compat) => {
  const m = maquinas.find((x) => (compat || []).includes(x.nome));
  return m ? m.bico : null;
};

const processos = [];
for (const nome of listar('process')) {
  const p = carregar('process', nome);
  if (p.instantiation !== 'true' || !(p.compatible_printers || []).some((c) => nomesMaquina.has(c))) continue;
  processos.push({
    nome: p.name, bico: bicoDe(p.compatible_printers), camada: Number(p.layer_height),
    padrao: /\bStandard\b/.test(p.name), valores: ajustes(p),
  });
}

const filamentos = [];
for (const nome of listar('filament')) {
  const p = carregar('filament', nome);
  if (p.instantiation !== 'true' || !(p.compatible_printers || []).some((c) => nomesMaquina.has(c))) continue;
  filamentos.push({
    nome: p.name, bico: bicoDe(p.compatible_printers),
    material: String([].concat(p.filament_type)[0] || ''),
    familia: p.name.split(' @')[0],
    id: p.filament_id || '',
    valores: ajustes(p),
  });
}

let versaoFatiador = '';
try {
  const conf = fs.readFileSync(path.join(DADOS, 'AnycubicSlicerNext.conf'), 'utf8');
  versaoFatiador = (conf.match(/"version":\s*"([0-9.]+)"/) || [])[1] || '';
} catch { /* sem conf */ }
const versaoPerfis = JSON.parse(fs.readFileSync(path.join(DADOS, 'system', 'Anycubic.json'), 'utf8')).version;

const pacote = {
  modelo: MODELO,
  origem: { fatiador: 'Anycubic Slicer Next', versaoFatiador, versaoPerfis },
  maquinas: compactar(maquinas),
  processos: compactar(processos),
  filamentos: { ...compactar(filamentos), padroes: PADROES_DE_FILAMENTO },
};
fs.mkdirSync(SAIDA, { recursive: true });
const arquivo = path.join(SAIDA, MODELO.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.json');
fs.writeFileSync(arquivo, JSON.stringify(pacote));
console.log(`${MODELO}: ${maquinas.length} máquinas, ${processos.length} processos, ${filamentos.length} filamentos`);
console.log(`fatiador ${versaoFatiador}, perfis ${versaoPerfis}`);
console.log(`${arquivo} (${Math.round(fs.statSync(arquivo).size / 1024)} KB)`);
