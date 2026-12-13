// Procura projetos 3MF e mostra de qual fatiador/impressora cada um veio.
// uso: node procurar-nativos.cjs <pasta> [<pasta> ...]
const fs = require('fs');
const path = require('path');
const zip = require('../extensao/motor/zip.js');

async function olhar(arquivo) {
  const entradas = zip.abrir(fs.readFileSync(arquivo));
  const achar = (n) => entradas.find((e) => e.nome === n);
  const cfg = achar('Metadata/project_settings.config');
  if (!cfg) return null;
  const j = JSON.parse(await zip.lerTexto(cfg));
  const modelo = achar('3D/3dmodel.model');
  let app = '';
  if (modelo && modelo.tam < 5e6) app = ((await zip.lerTexto(modelo)).match(/name="Application">([^<]*)</) || [])[1] || '';
  const fatia = achar('Metadata/slice_info.config');
  const cliente = fatia ? ((await zip.lerTexto(fatia)).match(/key="(X-[A-Za-z]+)-Client-Type"/) || [])[1] : '';
  return { impressora: j.printer_settings_id, versao: j.version, chaves: Object.keys(j).length, app, cliente, filamentos: (j.filament_colour || []).length };
}

(async () => {
  for (const pasta of process.argv.slice(2)) {
    const pilha = [pasta];
    while (pilha.length) {
      const atual = pilha.pop();
      let itens = [];
      try { itens = fs.readdirSync(atual, { withFileTypes: true }); } catch { continue; }
      for (const it of itens) {
        const p = path.join(atual, it.name);
        if (it.isDirectory()) { if (!/node_modules|\.git$/.test(it.name)) pilha.push(p); continue; }
        if (!/\.3mf$/i.test(it.name)) continue;
        try {
          const r = await olhar(p);
          if (r) console.log(`${r.impressora} | v${r.versao} | ${r.chaves} chaves | ${r.filamentos} fil | ${r.cliente} | ${r.app} | ${p}`);
        } catch (e) { console.log(`ERRO ${e.message} | ${p}`); }
      }
    }
  }
})();
