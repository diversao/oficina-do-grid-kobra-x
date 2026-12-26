# Gera loja/preencher.html: os campos do painel da Chrome Web Store na ordem
# em que aparecem, cada um com um botao de copiar. Os textos vem da ficha.
# uso: python ferramentas/gerar-guia-preenchimento.py [--atualizacao]
# Com --atualizacao traz so o que muda numa versao nova e junta o pacote e as
# capturas em loja/enviar.
import glob, html, json, os, re, shutil, sys

RAIZ = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
ficha = open(os.path.join(RAIZ, 'loja', 'FICHA-DA-LOJA.md'), encoding='utf-8').read()
blocos = [b.strip() for b in re.findall(r'```\n(.*?)```', ficha, re.S)]
desc_pt, desc_en, finalidade, just_storage, just_host, just_anycubic, just_conta, url_privacidade = blocos[:8]
pasta = os.path.join(RAIZ, 'loja', 'enviar')
REPO = 'https://github.com/diversao/oficina-do-grid-kobra-x'

TESTE = '''No account or login is needed to test the conversion itself.

1. Click the extension icon in the toolbar: the options page opens.
2. Drop any Bambu Studio .3mf project on "Drop a 3MF here". The converted file is saved to Downloads and a report is shown.

On makerworld.com: open any model page (for example https://makerworld.com/en/models/3649928). A small "Oficina do Grid" panel appears at the bottom right. Clicking "Convert to Kobra X" needs a signed-in MakerWorld account (free), because MakerWorld only releases downloads to signed-in users. The suggested selling price on the panel needs no account: it uses the print time and weight published on the page, the printer chosen on the panel (each one has its own speed factor) and the costs set on the panel or in the options page.

Optional support line (new in 1.4.0): at the bottom of the panel, "Buy me a coffee?" is collapsed by default. Opening it and picking an amount shows a Pix (Brazilian instant payment) QR code created by https://oficinadogrid.com.br, and an optional suggestion field. Nothing is charged by the extension and no feature depends on it.

Optional cost import (new in 1.3.0): in the options page, "Bring from my account" asks for optional access to oficinadogrid.com.br and reads the costs, printers and filaments of a signed-in Oficina do Grid account. Without an account it only shows a message asking to sign in.

Optional Anycubic connection (new in 1.2.0): it needs a free account at https://oficinadogrid.com.br and an Anycubic cloud account with a printer. In the dashboard, open "Impressoras" and click "Conectar conta Anycubic". The extension opens cloud-universe.anycubic.com; after signing in there, the tab closes and the dashboard lists the printers with their progress. Without an Anycubic printer the list is simply empty.'''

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
 arquivo('Capturas de tela — português (as 4 da pasta)', os.path.join(pasta, 'portugues'), 'Envie as quatro imagens, na ordem do nome.'),
 arquivo('Bloco promocional pequeno (440 × 280)', os.path.join(pasta, '3-bloco-promocional-pequeno-440x280.png')),
 arquivo('Bloco promocional em letreiro (1400 × 560) — opcional', os.path.join(pasta, '4-letreiro-1400x560.png')),
 escolha('Vídeo promocional', 'Deixar em branco'),
 campo('URL da página inicial', 'https://oficinadogrid.com.br', 'Se o painel pedir para verificar o domínio, deixe este campo em branco: ele é opcional.'),
 campo('URL de suporte', REPO + '/issues'),
 escolha('Conteúdo adulto', 'Não'),
 '<h3 class="sub">Ficha em inglês (depois de trocar o idioma para English)</h3>',
 campo('Description — English', desc_en),
 arquivo('Capturas de tela — inglês (as 4 da pasta)', os.path.join(pasta, 'ingles')),

 '<h2>2. Práticas de privacidade</h2>',
 campo('Descrição da finalidade única', finalidade),
 campo('Justificativa da permissão "storage"', just_storage),
 campo('Justificativa da permissão de host', just_host),
 campo('Justificativa das permissões da Anycubic e do painel', just_anycubic, 'Se o painel pedir uma justificativa por site, use este texto para cloud-universe.anycubic.com e oficinadogrid.com.br.'),
 campo('Justificativa da permissão opcional (oficinadogrid.com.br)', just_conta, 'Se o painel não tiver um campo só para ela, junte este texto ao da permissão de host.'),
 escolha('Você usa código remoto?', '<b>Não</b>, não estou usando código remoto'),
 escolha('Uso de dados — o que a extensão coleta', 'Marcar <b>Informações de autenticação</b>, <b>Informações de identificação pessoal</b> e <b>Atividade do usuário</b>', 'Na ordem: o login da Anycubic entregue ao painel quando a pessoa pede; o contato opcional escrito junto da sugestão; e a contagem de quem clicou em "Me paga um café?".'),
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

if '--atualizacao' in sys.argv:
    versao = json.load(open(os.path.join(RAIZ, 'extensao', 'manifest.json'), encoding='utf-8'))['version']
    pacote = os.path.join(RAIZ, 'loja', f'oficina-do-grid-kobra-x-{versao}.zip')
    shutil.rmtree(pasta, ignore_errors=True)
    for idioma, nome in (('pt', 'portugues'), ('en', 'ingles')):
        os.makedirs(os.path.join(pasta, nome))
        for imagem in sorted(glob.glob(os.path.join(RAIZ, 'loja', 'imagens', idioma, 'captura-*.png'))): shutil.copy(imagem, os.path.join(pasta, nome))
    shutil.copy(pacote, pasta)
    trocar = 'Apague as capturas antigas e envie as quatro da pasta, na ordem do nome.'
    partes = [
     f'<h2>1. Pacote {versao}</h2>',
     arquivo('Novo pacote', os.path.join(pasta, os.path.basename(pacote)), 'No menu do item, abra "Pacote" e envie um novo pacote.'),
     '<h2>2. Ficha da loja em português</h2>',
     campo('Descrição — Português (Brasil)', desc_pt, 'Apague a descrição atual e cole esta.'),
     arquivo('Capturas de tela — português', os.path.join(pasta, 'portugues'), trocar),
     '<h2>3. Ficha da loja em inglês <small>(troque o idioma no topo da ficha)</small></h2>',
     campo('Description — English', desc_en, 'Apague a descrição atual e cole esta.'),
     arquivo('Capturas de tela — inglês', os.path.join(pasta, 'ingles'), trocar),
     '<h2>4. Práticas de privacidade</h2>',
     campo('Descrição da finalidade única', finalidade),
     campo('Justificativa da permissão "storage"', just_storage),
     campo('Justificativa da permissão de host', just_host),
     campo('Justificativa das permissões da Anycubic e do painel', just_anycubic, 'Novo nesta versão. Se o painel pedir uma justificativa por site, use este texto para cloud-universe.anycubic.com e oficinadogrid.com.br.'),
     campo('Justificativa da permissão opcional (oficinadogrid.com.br)', just_conta, 'Novo nesta versão. Se o painel não tiver um campo só para ela, junte este texto ao da permissão de host.'),
     escolha('Uso de dados', 'Muda nesta versão: marcar também <b>Informações de identificação pessoal</b> (contato opcional da sugestão) e <b>Atividade do usuário</b> (contagem de quem clicou em "Me paga um café?"). <b>Informações de autenticação</b> continua marcada. Continua sem código remoto e com as três declarações marcadas.'),
     '<h2>5. Instruções de teste</h2>',
     campo('Instruções adicionais', TESTE),
     '<h2>6. Enviar</h2>',
     '<div class="campo"><p class="valor">Clique em <b>Salvar rascunho</b> e depois em <b>Enviar para análise</b>.</p></div>',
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
