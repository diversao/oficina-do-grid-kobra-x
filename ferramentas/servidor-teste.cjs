// Servidor local so para testar a pagina de opcoes fora da extensao.
// uso: node ferramentas/servidor-teste.cjs [porta]
const http = require('http'), fs = require('fs'), path = require('path');
const raiz = path.join(__dirname, '..', 'extensao');
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png' };
const porta = Number(process.argv[2]) || 4173;
http.createServer((req, res) => {
  const pedido = decodeURIComponent(req.url.split('?')[0]);
  // /__amostras/ serve os 3MF de testes/amostras, para testar a conversao na pagina
  const base = pedido.startsWith('/__amostras/') ? path.join(__dirname, '..', 'testes', 'amostras') : raiz;
  const caminho = path.normalize(path.join(base, pedido.replace(/^\/__amostras/, '')));
  if (!caminho.startsWith(base)) { res.writeHead(403).end(); return; }
  fs.readFile(caminho, (erro, dados) => {
    if (erro) { res.writeHead(404).end('nao encontrado'); return; }
    res.writeHead(200, { 'Content-Type': tipos[path.extname(caminho)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(dados);
  });
}).listen(porta, '127.0.0.1', () => console.log(`http://127.0.0.1:${porta}/opcoes/opcoes.html`));
