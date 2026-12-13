# Gera loja/preencher.html: os campos do painel da Chrome Web Store na ordem
# em que aparecem, cada um com um botao de copiar. Os textos vem da ficha.
# uso: python ferramentas/gerar-guia-preenchimento.py
import os, re, html

RAIZ = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
ficha = open(os.path.join(RAIZ, 'loja', 'FICHA-DA-LOJA.md'), encoding='utf-8').read()
blocos = [b.strip() for b in re.findall(r'```\n(.*?)```', ficha, re.S)]
desc_pt, desc_en, finalidade, just_storage, just_host, url_privacidade = blocos[:6]
pasta = os.path.join(RAIZ, 'loja', 'enviar')
REPO = 'https://github.com/diversao/oficina-do-grid-kobra-x'

TESTE = '''No account or login is needed to test the conversion itself.

1. Click the extension icon in the toolbar: the options page opens.
2. Drop any Bambu Studio .3mf project on "Drop a 3MF here". The converted file is saved to Downloads and a report is shown.

On makerworld.com: open any model page (for example https://makerworld.com/en/models/3649928). A small "Oficina do Grid" panel appears at the bottom right. Clicking "Convert to Kobra X" needs a signed-in MakerWorld account (free), because MakerWorld only releases downloads to signed-in users.'''

def campo(titulo, texto, nota=''):
    return f'''<div class="campo"><div class="cab"><h3>{html.escape(titulo)}</h3><button>Copiar</button></div>
{f'<p class="nota">{nota}</p>' if nota else ''}<pre>{html.escape(texto)}</pre></div>'''
def escolha(titulo, valor, nota=''):
    return f'''<div class="campo"><div class="cab"><h3>{html.escape(titulo)}</h3></div><p class="valor">{valor}</p>{f'<p class="nota">{nota}</p>' if nota else ''}</div>'''
def arquivo(titulo, caminho, nota=''):
    return campo(titulo, caminho, (nota + ' ' if nota else '') + 'Copie o caminho e cole na janela de escolher arquivo, ou arraste o arquivo da pasta.')

partes = [
 '<h2>1. Ficha da loja <small>(aba "Detalhes do item")</small></h2>',
 campo('Descrição — Português (Brasil)', desc_pt),
 escolha('Categoria', 'Produtividade → <b>Ferramentas</b>', 'Na lista aparece como "Ferramentas", dentro do grupo Produtividade.'),
 escolha('Idioma', 'Português (Brasil)', 'O pacote já traz inglês como idioma padrão. Para preencher a ficha em inglês, troque o idioma no seletor do topo da ficha e cole a descrição abaixo.'),
 arquivo('Ícone da Store (128 × 128)', os.path.join(pasta, '1-icone-da-store-128.png')),
 arquivo('Capturas de tela — português (as 3 da pasta)', os.path.join(pasta, 'portugues'), 'Envie as três imagens, na ordem do nome.'),
 arquivo('Bloco promocional pequeno (440 × 280)', os.path.join(pasta, '3-bloco-promocional-pequeno-440x280.png')),
 arquivo('Bloco promocional em letreiro (1400 × 560) — opcional', os.path.join(pasta, '4-letreiro-1400x560.png')),
 escolha('Vídeo promocional', 'Deixar em branco'),
 campo('URL da página inicial', 'https://oficinadogrid.com.br', 'Se o painel pedir para verificar o domínio, deixe este campo em branco: ele é opcional.'),
 campo('URL de suporte', REPO + '/issues'),
 escolha('Conteúdo adulto', 'Não'),
 '<h3 class="sub">Ficha em inglês (depois de trocar o idioma para English)</h3>',
 campo('Description — English', desc_en),
 arquivo('Capturas de tela — inglês (as 3 da pasta)', os.path.join(pasta, 'ingles')),

 '<h2>2. Práticas de privacidade</h2>',
 campo('Descrição da finalidade única', finalidade),
 campo('Justificativa da permissão "storage"', just_storage),
 campo('Justificativa da permissão de host', just_host),
 escolha('Você usa código remoto?', '<b>Não</b>, não estou usando código remoto'),
 escolha('Uso de dados — o que a extensão coleta', 'Não marcar nenhuma caixa'),
 escolha('Declarações', 'Marcar as <b>três</b> caixas (não vendo dados, não uso para outra finalidade, não uso para crédito)'),
 campo('URL da política de privacidade', url_privacidade),

 '<h2>3. Distribuição</h2>',
 escolha('Formas de pagamento', 'Gratuita, sem compras no app'),
 escolha('Visibilidade', 'Pública'),
 escolha('Regiões', 'Todas as regiões'),

 '<h2>4. Instruções de teste <small>(aba opcional, ajuda o revisor)</small></h2>',
 escolha('Usuário e senha', 'Deixar em branco'),
 campo('Instruções adicionais', TESTE),

 '<h2>5. Enviar</h2>',
 '<div class="campo"><p class="valor">Clique em <b>Salvar rascunho</b> e depois em <b>Enviar para análise</b>. Se o botão estiver cinza, clique em "Por que não consigo enviar?" para ver o campo que falta.</p></div>',
]

pagina = '''<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Preencher a Chrome Web Store — Oficina do Grid</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#0f0f0f;color:#e8e8e8;font:15px/1.5 "Segoe UI",Arial,sans-serif}
main{max-width:860px;margin:0 auto;padding:28px 20px 80px}
h1{font-size:24px;margin:0 0 4px}h1 span{color:#ee5206}.intro{color:#a5a5a5;margin:0 0 8px}
h2{margin:38px 0 12px;padding-bottom:8px;border-bottom:2px solid #ee5206;font-size:19px}h2 small{color:#8c8c8c;font-weight:400;font-size:14px}
.sub{margin:26px 0 10px;color:#ee5206;font-size:15px}
.campo{background:#181818;border:1px solid #2a2a2a;border-radius:10px;padding:14px 16px;margin:10px 0}
.cab{display:flex;justify-content:space-between;align-items:center;gap:12px}h3{margin:0;font-size:15px;color:#fff}
button{background:#ee5206;color:#fff;border:0;border-radius:7px;padding:7px 16px;font:inherit;font-weight:600;cursor:pointer;flex:none}
button:hover{background:#ff6a1f}button.ok{background:#2e7d32}
pre{margin:10px 0 0;padding:12px;background:#0c0c0c;border:1px solid #262626;border-radius:8px;white-space:pre-wrap;word-break:break-word;font:13px/1.5 Consolas,monospace;color:#d6d6d6;max-height:230px;overflow:auto}
.nota{margin:6px 0 0;color:#9a9a9a;font-size:13.5px}.valor{margin:8px 0 0;color:#f0f0f0}
</style><main>
<h1>Preencher a <span>Chrome Web Store</span></h1>
<p class="intro">Os campos estão na ordem do painel. Clique em Copiar e cole no campo de mesmo nome.</p>
''' + '\n'.join(partes) + '''
</main><script>
for (const b of document.querySelectorAll('button')) b.addEventListener('click', async () => {
  const texto = b.closest('.campo').querySelector('pre').textContent;
  try { await navigator.clipboard.writeText(texto); }
  catch { const t = document.createElement('textarea'); t.value = texto; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); }
  b.textContent = 'Copiado'; b.classList.add('ok');
  setTimeout(() => { b.textContent = 'Copiar'; b.classList.remove('ok'); }, 1600);
});
</script></html>'''
saida = os.path.join(RAIZ, 'loja', 'preencher.html')
open(saida, 'w', encoding='utf-8', newline='\n').write(pagina)
print(saida, len(blocos), 'blocos lidos da ficha')
