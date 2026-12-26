// Servidor local para testar a pagina de opcoes e o painel fora da extensao.
// O painel abre em /pt/models/40146 ou /pt/models/3649928 (testes/modelos).
// A conta do site e simulada com dados inventados; ?semlogin=1 simula quem nao entrou.
// Parametros: ?l=en-US muda o idioma, ?titulo= troca o nome do perfil,
// ?limpo=1 deixa o fundo transparente. Com OG_SEM_SEGOE=1 no ambiente, serve a
// pagina com a fonte reserva, para sistemas que nao tem a Segoe UI em negrito.
// uso: node ferramentas/servidor-teste.cjs [porta]
const http = require('http'), fs = require('fs'), path = require('path');
const raiz = path.join(__dirname, '..', 'extensao');
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png' };
const porta = Number(process.argv[2]) || 4173;
// o minimo da API do Chrome que a extensao usa; as preferencias ficam no localStorage
const CHROME_FALSO = `<script>(() => {
  const ouvintes = [], lidos = () => JSON.parse(localStorage.oficinaDoGrid || '{}');
  window.chrome = {
    i18n: { getUILanguage: () => new URLSearchParams(location.search).get('l') || 'pt-BR' },
    runtime: { getURL: (p) => '/' + p, getManifest: () => ({ version: '${JSON.parse(fs.readFileSync(path.join(raiz, 'manifest.json'), 'utf8')).version}' }), sendMessage: async (m) => {
      if (m.tipo !== 'apoio') return open('/opcoes/opcoes.html' + location.search);
      const r = await fetch('/__apoio' + (m.dados.id ? '/' + m.dados.id : ''), { method: 'POST', body: JSON.stringify(m.dados) });
      return r.ok ? { ok: true, dados: await r.json() } : { ok: false, erro: r.status === 400 ? 'valor' : 'servidor' };
    } },
    permissions: { request: async () => true, remove: async () => true },
    storage: {
      onChanged: { addListener: (f) => ouvintes.push(f) },
      sync: {
        get: (padrao, pronto) => pronto({ ...padrao, ...lidos() }),
        set: (novo, pronto) => {
          localStorage.oficinaDoGrid = JSON.stringify({ ...lidos(), ...novo });
          const mudou = Object.fromEntries(Object.entries(novo).map(([k, v]) => [k, { newValue: v }]));
          ouvintes.forEach((f) => f(mudou));
          if (pronto) pronto();
        },
      },
    },
  };
  const CONTA = {
    '/api/me': { user: { name: 'Oficina Exemplo' }, settings: { kwhPrice: 1.12, laborRate: 40, failPct: 8, profitPct: 120, profitType: 'acrescimo' } },
    '/api/printers': [{ name: 'Kobra da bancada', model: 'Anycubic Kobra X', powerW: 150, price: 3200, lifeH: 5000, maintenanceH: 0.3 }, { name: 'A1 Mini', model: 'Bambu Lab A1 Mini', powerW: 80, price: 2500, lifeH: 6000, maintenanceH: 0.2 }],
    '/api/filaments': [{ material: 'PLA', priceKg: 95 }, { material: 'PLA', priceKg: 105 }, { material: 'PETG', priceKg: 130 }],
  };
  const deVerdade = window.fetch;
  window.fetch = async (u, o) => {
    const site = String(u).startsWith('https://oficinadogrid.com.br') && new URL(u).pathname;
    if (!site) return deVerdade(u, o);
    return new URLSearchParams(location.search).has('semlogin') ? new Response('{}', { status: 401 }) : Response.json(CONTA[site]);
  };
})();</script>`;
// o painel usa shadow DOM fechado: aqui ele abre, para dar para inspecionar
const PAINEL = (scripts) => `<!doctype html><meta charset="utf-8"><title>Painel</title><body style="background:#222">${CHROME_FALSO}<script>
  const P = new URLSearchParams(location.search);
  if (P.has('limpo')) document.body.style.background = 'transparent';
  const original = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function () { return (window.painel = original.call(this, { mode: 'open' })); };
  const buscar = window.fetch;
  window.fetch = async (...a) => {
    const r = await buscar(...a);
    if (!P.has('titulo') || !String(a[0]).includes('/design/')) return r;
    const modelo = await r.json();
    modelo.instances.find((i) => i.id === modelo.defaultInstanceId).title = P.get('titulo');
    return Response.json(modelo);
  };
</script>${scripts.map((s) => `<script src="/${s}"></script>`).join('')}`;

http.createServer((req, res) => {
  const pedido = decodeURIComponent(req.url.split('?')[0]);
  const html = (texto) => res.writeHead(200, { 'Content-Type': tipos['.html'], 'Cache-Control': 'no-store' }).end(texto);
  if (/^\/[a-z]{2}\/models\/\d+/.test(pedido)) {
    return html(PAINEL(JSON.parse(fs.readFileSync(path.join(raiz, 'manifest.json'), 'utf8')).content_scripts[0].js));
  }
  if (pedido === '/opcoes/opcoes.html') {
    return html(fs.readFileSync(path.join(raiz, pedido), 'utf8').replace('<head>', '<head>' + CHROME_FALSO));
  }
  // o cafe passa para um site local (OG_SITE), como o fundo.js faz com o de verdade
  if (pedido.startsWith('/__apoio')) {
    const partes = [];
    req.on('data', (d) => partes.push(d)).on('end', () => fetch((process.env.OG_SITE || 'http://127.0.0.1:3912') + '/api/public/apoio' + pedido.slice(8), {
      method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'chrome-extension://' + 'a'.repeat(32) }, body: Buffer.concat(partes),
    }).then(async (r) => res.writeHead(r.status, { 'Content-Type': tipos['.json'] }).end(await r.text()), () => res.writeHead(502).end('{}')));
    return;
  }
  const modelo = pedido.match(/^\/api\/v1\/design-service\/design\/(\d+)$/);
  if (modelo) {
    const arquivo = path.join(__dirname, '..', 'testes', 'modelos', modelo[1] + '.json');
    if (!fs.existsSync(arquivo)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': tipos['.json'] }).end(fs.readFileSync(arquivo));
    return;
  }
  // /__amostras/ serve os 3MF de testes/amostras, para testar a conversao na pagina
  const base = pedido.startsWith('/__amostras/') ? path.join(__dirname, '..', 'testes', 'amostras') : raiz;
  const caminho = path.normalize(path.join(base, pedido.replace(/^\/__amostras/, '')));
  if (!caminho.startsWith(base)) { res.writeHead(403).end(); return; }
  fs.readFile(caminho, (erro, dados) => {
    if (erro) { res.writeHead(404).end('nao encontrado'); return; }
    if (process.env.OG_SEM_SEGOE && /\.(js|css)$/.test(caminho)) dados = dados.toString().replaceAll('"Segoe UI", ', '');
    res.writeHead(200, { 'Content-Type': tipos[path.extname(caminho)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(dados);
  });
}).listen(porta, '127.0.0.1', () => console.log(`http://127.0.0.1:${porta}/opcoes/opcoes.html`));
