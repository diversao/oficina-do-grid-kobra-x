# Gera o tutorial de uso: cartoes 1080x1350 (para grupo/Instagram) em
# loja/tutorial e uma pagina unica loja/tutorial/tutorial.html.
# uso: python ferramentas/gerar-tutorial.py
import os, subprocess, tempfile, shutil, time, html

RAIZ = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
SAIDA = os.path.join(RAIZ, 'loja', 'tutorial')
EDGE = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
LOJA = 'https://chromewebstore.google.com/detail/jehimnpphcpgncngpagkbphbocnegebk'
url = lambda *p: 'file:///' + os.path.join(RAIZ, *p).replace('\\', '/')

# (titulo, texto, imagem em loja/fontes ou None, como encaixar a imagem)
PASSOS = [
  ('Instale a extensão', 'Procure por <b>Oficina do Grid</b> na Chrome Web Store e clique em <b>Usar no Chrome</b>. É gratuita e funciona no Chrome, Edge e Brave.', None, ''),
  ('Abra o modelo e escolha o perfil', 'Entre na sua conta do <b>MakerWorld</b>, abra o modelo e clique no perfil de impressão que você quer. O painel da Oficina do Grid aparece no canto da página.', 'makerworld-perfil.png', 'inteira'),
  ('Clique em Converter para Kobra X', 'O painel mostra o perfil selecionado. Um clique e a extensão baixa o projeto, converte e salva na pasta <b>Downloads</b>.', 'painel-antes.png', 'contain'),
  ('Confira o relatório', 'Você vê de qual impressora veio, as cores, o que foi mantido do autor e os pontos de atenção, como mesa maior ou cores demais.', 'painel-depois.png', 'contain'),
  ('Abra no Anycubic Slicer Next e fatie', 'Abra o arquivo <b>“… - Kobra X.3mf”</b>. Confira se cada cor está no filamento certo e clique em <b>Fatiar</b>.', 'fatiador-sem-barra.png', 'inteira'),
  ('Tem o 3MF no computador?', 'Clique no ícone da extensão e arraste o arquivo. Ali também ficam as preferências: bico, altura de camada e o que manter do autor.', 'opcoes-recorte.png', 'inteira'),
]
DICAS = [
  ('Pediu login?', 'O MakerWorld só libera o download para quem está com a conta aberta. Entre e tente de novo.'),
  ('Pediu verificação?', 'Clique uma vez no botão de download do próprio site, resolva a verificação e converta de novo.'),
  ('Mais de 4 cores?', 'A Kobra X troca 4 sozinha. Junte cores no fatiador ou troque carretéis durante a impressão.'),
  ('Antes de imprimir', 'Sempre confira filamentos, suporte e a prévia das camadas no fatiador.'),
]

CSS = '''
*{box-sizing:border-box;margin:0}
body{width:1080px;height:1350px;overflow:hidden;background:#0d0d0d;color:#fff;font-family:"Segoe UI",Arial,sans-serif;display:flex;flex-direction:column}
.topo{flex:none;display:flex;align-items:center;gap:20px;padding:34px 56px;background:#080808;border-bottom:4px solid #ee5206}
.topo img{width:84px;height:84px;border-radius:50%}
.topo b{font-size:30px;font-style:italic;font-weight:800;text-transform:uppercase;letter-spacing:.5px}
.topo b span{color:#ee5206}
.topo small{display:block;font-size:20px;color:#9d9d9d;font-style:normal;font-weight:400;text-transform:none;letter-spacing:0}
.num{margin-left:auto;font-size:22px;color:#9d9d9d;font-weight:600}
.texto{flex:none;padding:44px 56px 34px}
.passo{display:inline-block;background:#ee5206;color:#fff;font-weight:800;font-size:24px;padding:6px 18px;border-radius:999px;margin-bottom:18px}
h1{font-size:54px;line-height:1.1;font-weight:800;letter-spacing:-.5px}
p{margin-top:18px;font-size:29px;line-height:1.4;color:#c9c9c9}
p b{color:#fff}
.foto{flex:1;min-height:0;margin:0 56px 56px;border:1px solid #333;border-radius:18px;overflow:hidden;background:#111;display:flex;align-items:center;justify-content:center}
.foto img{width:100%;height:100%}
.capa{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 70px 40px}
.capa img{width:330px;height:330px;border-radius:50%;margin-bottom:44px}
.capa h1{font-size:76px}.capa h1 span{color:#ee5206}
.capa p{font-size:34px;max-width:820px}
.link{margin-top:40px;font-size:21px;white-space:nowrap;color:#ee5206;font-weight:600;word-break:break-all}
.dicas{flex:1;padding:0 56px 56px;display:grid;gap:22px;align-content:start}
.dica{background:#181818;border:1px solid #2c2c2c;border-left:6px solid #ee5206;border-radius:14px;padding:26px 30px}
.dica b{font-size:31px}.dica span{display:block;margin-top:8px;font-size:26px;line-height:1.4;color:#c4c4c4}
'''
def topo(n, total):
    return f'<div class="topo"><img src="{url("extensao", "icones", "logo192.png")}"><b>Oficina do <span>Grid</span><small>MakerWorld para Kobra X</small></b><span class="num">{n}/{total}</span></div>'
def estilo_foto(modo):
    return {'cover': 'object-fit:cover;object-position:center top', 'cover-left': 'object-fit:cover;object-position:left top',
            'contain': 'object-fit:contain;padding:36px', 'inteira': 'object-fit:contain'}[modo]

def paginas():
    total = len(PASSOS) + 2
    capa = f'<div class="capa"><img src="{url("extensao", "icones", "logo192.png")}"><h1>MakerWorld<br><span>→ Kobra X</span></h1><p>Como converter qualquer perfil do MakerWorld para a Anycubic Kobra X em um clique.</p></div>'
    yield '0-capa', topo(1, total) + capa
    for i, (titulo, texto, foto, modo) in enumerate(PASSOS, 1):
        corpo = f'<div class="texto"><span class="passo">Passo {i}</span><h1>{titulo}</h1><p>{texto}</p></div>'
        if foto: corpo += f'<div class="foto"><img src="{url("loja", "fontes", foto)}" style="{estilo_foto(modo)}"></div>'
        else: corpo += f'<div class="capa" style="justify-content:flex-start;padding-top:30px"><img src="{url("loja", "imagens", "pt", "promocional-440x280.png")}" style="width:760px;height:auto;border-radius:18px;border:1px solid #333"><div class="link">{LOJA}</div></div>'
        yield f'{i}-passo', topo(i + 1, total) + corpo
    dicas = ''.join(f'<div class="dica"><b>{t}</b><span>{d}</span></div>' for t, d in DICAS)
    yield f'{len(PASSOS) + 1}-dicas', topo(total, total) + f'<div class="texto"><span class="passo">Dicas</span><h1>Se algo não sair como esperado</h1></div><div class="dicas">{dicas}</div>'

def fotografar(corpo, saida, tmp, n):
    pagina = os.path.join(tmp, f'p{n}.html')
    open(pagina, 'w', encoding='utf-8').write(f'<!doctype html><meta charset="utf-8"><style>{CSS}</style>{corpo}')
    if os.path.exists(saida): os.remove(saida)
    subprocess.run([EDGE, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
                    f'--user-data-dir={os.path.join(tmp, "perfil" + str(n))}', '--window-size=1080,1350',
                    f'--screenshot={saida}', 'file:///' + pagina.replace('\\', '/')], check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(100):
        if os.path.exists(saida) and os.path.getsize(saida) > 0: return
        time.sleep(0.2)
    raise RuntimeError('o Edge nao gravou ' + saida)

os.makedirs(SAIDA, exist_ok=True)
tmp = tempfile.mkdtemp(prefix='og-tutorial-')
try:
    nomes = []
    for n, (nome, corpo) in enumerate(paginas()):
        arquivo = f'tutorial-{nome}.png'
        fotografar(corpo, os.path.join(SAIDA, arquivo), tmp, n)
        nomes.append(arquivo)
finally:
    shutil.rmtree(tmp, ignore_errors=True)

# pagina unica com os mesmos cartoes, para abrir no navegador ou imprimir em PDF
imagens = '\n'.join(f'<img src="{html.escape(a)}" alt="Tutorial, parte {i + 1}">' for i, a in enumerate(nomes))
open(os.path.join(SAIDA, 'tutorial.html'), 'w', encoding='utf-8', newline='\n').write(f'''<!doctype html><html lang="pt-BR"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Como usar — Oficina do Grid: MakerWorld para Kobra X</title>
<style>body{{margin:0;background:#050505;display:grid;gap:18px;justify-items:center;padding:18px}}img{{width:min(100%,720px);height:auto;border-radius:14px;display:block}}
@media print{{body{{padding:0;gap:0}}img{{width:100%;border-radius:0;page-break-after:always}}}}</style>
{imagens}</html>''')
print(len(nomes), 'cartoes em', SAIDA)
