// Gera o zip para enviar a Chrome Web Store, com o conteudo da pasta extensao.
// uso: node ferramentas/empacotar.cjs
const fs = require('fs');
const path = require('path');
const zip = require('../extensao/motor/zip.js');

const raiz = path.join(__dirname, '..', 'extensao');
const manifesto = JSON.parse(fs.readFileSync(path.join(raiz, 'manifest.json'), 'utf8'));

function listar(pasta, prefixo = '') {
  const saida = [];
  for (const item of fs.readdirSync(pasta, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (item.name.startsWith('.')) continue;
    const caminho = path.join(pasta, item.name);
    if (item.isDirectory()) saida.push(...listar(caminho, prefixo + item.name + '/'));
    else saida.push({ nome: prefixo + item.name, caminho });
  }
  return saida;
}

(async () => {
  const arquivos = listar(raiz);
  // tudo o que o manifesto cita tem de existir
  const citados = [
    manifesto.background.service_worker, manifesto.options_ui.page,
    ...Object.values(manifesto.icons), ...Object.values(manifesto.action.default_icon),
    ...manifesto.content_scripts.flatMap((c) => c.js),
    `_locales/${manifesto.default_locale}/messages.json`,
  ];
  const nomes = new Set(arquivos.map((a) => a.nome));
  const faltando = citados.filter((c) => !nomes.has(c));
  if (faltando.length) { console.error('Faltam arquivos citados no manifesto:', faltando); process.exit(1); }

  const entradas = [];
  for (const a of arquivos) entradas.push(await zip.novaEntrada(a.nome, new Uint8Array(fs.readFileSync(a.caminho))));
  const bytes = await zip.gravar(entradas);
  const destino = path.join(__dirname, '..', 'loja', `oficina-do-grid-kobra-x-${manifesto.version}.zip`);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, bytes);
  console.log(`${arquivos.length} arquivos, ${(bytes.length / 1024).toFixed(0)} KB -> ${destino}`);
})();
