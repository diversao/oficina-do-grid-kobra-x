# Monta as imagens da Chrome Web Store (capturas 1280x800, bloco promocional
# 440x280 e letreiro 1400x560) a partir das capturas em loja/fontes. Usa o Edge sem janela.
# uso: python ferramentas/gerar-imagens-loja.py
import os, subprocess, tempfile, shutil, time

RAIZ = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
LOJA = os.path.join(RAIZ, 'loja')
EDGE = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
url = lambda *p: 'file:///' + os.path.join(RAIZ, *p).replace('\\', '/')

CSS = '''
*{box-sizing:border-box;margin:0}
body{width:1280px;height:800px;overflow:hidden;background:#0d0d0d;color:#fff;font-family:"Segoe UI",Arial,sans-serif}
.topo{height:150px;padding:0 50px;display:flex;align-items:center;gap:22px;border-bottom:3px solid #ee5206;background:#080808}
.topo img{width:92px;height:92px;border-radius:50%}
h1{font-size:38px;line-height:1.15;font-weight:800;letter-spacing:-.3px}
h1 span{color:#ee5206}
p{margin-top:8px;font-size:19px;color:#b4b4b4}
.quadro{position:absolute;left:50px;right:50px;top:186px;bottom:0;border:1px solid #333;border-bottom:0;border-radius:14px 14px 0 0;overflow:hidden;background:#141414;box-shadow:0 0 60px rgba(238,82,6,.13)}
.quadro img{width:100%;height:100%;object-fit:cover}
'''
PAGINA = '''<!doctype html><meta charset="utf-8"><style>{css}</style>
<div class="topo"><img src="{logo}"><div><h1>{titulo}</h1><p>{texto}</p></div></div>
<div class="quadro"><img src="{foto}" style="object-position:{pos}"></div>'''

PROMO = '''<!doctype html><meta charset="utf-8"><style>
*{{box-sizing:border-box;margin:0}}
body{{width:440px;height:280px;overflow:hidden;background:#0b0b0b;color:#fff;font-family:"Segoe UI",Arial,sans-serif;display:flex;align-items:center;gap:18px;padding:0 26px;border-bottom:6px solid #ee5206}}
img{{width:150px;height:150px;border-radius:50%;flex:none}}
b{{display:block;font-size:27px;line-height:1.12;font-weight:800}}
b span{{color:#ee5206}}
small{{display:block;margin-top:10px;font-size:15px;color:#b4b4b4;line-height:1.35}}
</style><img src="{logo}"><div><b>MakerWorld<br><span>→ Kobra X</span></b><small>{texto}</small></div>'''

LETREIRO = '''<!doctype html><meta charset="utf-8"><style>
*{{box-sizing:border-box;margin:0}}
body{{width:1400px;height:560px;overflow:hidden;background:#0b0b0b;color:#fff;font-family:"Segoe UI",Arial,sans-serif;display:flex;align-items:center;gap:60px;padding:0 110px;border-bottom:12px solid #ee5206}}
img{{width:360px;height:360px;border-radius:50%;flex:none}}
b{{display:block;font-size:84px;line-height:1.05;font-weight:800;letter-spacing:-1px}}
b span{{color:#ee5206}}
small{{display:block;margin-top:26px;font-size:32px;color:#b4b4b4;line-height:1.3}}
</style><img src="{logo}"><div><b>MakerWorld<br><span>→ Kobra X</span></b><small>{texto}</small></div>'''

SLIDES = {
  'pt': [
    ('1-makerworld', 'Converta perfis do MakerWorld para a <span>Kobra X</span>', 'Um clique no painel e o projeto sai pronto para o Anycubic Slicer Next.', 'makerworld.jpg', 'right top'),
    ('2-arquivo-local', 'Também converte arquivos <span>3MF do seu computador</span>', 'Você escolhe o que manter do autor. Nada é enviado para servidor.', 'opcoes-pt-BR.png', 'center top'),
    ('3-fatiador', 'Abre e fatia no <span>Anycubic Slicer Next</span>', 'Cores, suporte e ajustes do autor mantidos; temperaturas e velocidades da Kobra X.', 'fatiador.jpg', 'left top'),
  ],
  'en': [
    ('1-makerworld', 'Convert MakerWorld profiles for the <span>Kobra X</span>', 'One click on the panel and the project is ready for Anycubic Slicer Next.', 'makerworld.jpg', 'right top'),
    ('2-local-file', 'Also converts <span>3MF files from your computer</span>', 'You choose what to keep from the author. Nothing is sent to any server.', 'opcoes-en-US.png', 'center top'),
    ('3-slicer', 'Opens and slices in <span>Anycubic Slicer Next</span>', 'Author colors, supports and settings kept; Kobra X temperatures and speeds.', 'fatiador.jpg', 'left top'),
  ],
}
PROMOS = {'pt': 'Perfis do MakerWorld prontos para o Anycubic Slicer Next', 'en': 'MakerWorld profiles ready for Anycubic Slicer Next'}

conta = 0
def fotografar(html, saida, largura, altura, tmp):
    # um perfil novo por foto: com o mesmo perfil o Edge reaproveita o processo e nao grava
    global conta
    conta += 1
    pagina = os.path.join(tmp, f'pagina{conta}.html')
    with open(pagina, 'w', encoding='utf-8') as f: f.write(html)
    if os.path.exists(saida): os.remove(saida)
    subprocess.run([EDGE, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
                    f'--user-data-dir={os.path.join(tmp, "perfil" + str(conta))}', f'--window-size={largura},{altura}',
                    f'--screenshot={saida}', 'file:///' + pagina.replace('\\', '/')], check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(100):
        if os.path.exists(saida) and os.path.getsize(saida) > 0: return
        time.sleep(0.2)
    raise RuntimeError('o Edge nao gravou ' + saida)

tmp = tempfile.mkdtemp(prefix='og-loja-')
try:
    logo = url('extensao', 'icones', 'logo192.png')
    for idioma, slides in SLIDES.items():
        pasta = os.path.join(LOJA, 'imagens', idioma)
        os.makedirs(pasta, exist_ok=True)
        for nome, titulo, texto, foto, pos in slides:
            html = PAGINA.format(css=CSS, logo=logo, titulo=titulo, texto=texto, foto=url('loja', 'fontes', foto), pos=pos)
            fotografar(html, os.path.join(pasta, f'captura-{nome}.png'), 1280, 800, tmp)
        fotografar(PROMO.format(logo=logo, texto=PROMOS[idioma]), os.path.join(pasta, 'promocional-440x280.png'), 440, 280, tmp)
        fotografar(LETREIRO.format(logo=logo, texto=PROMOS[idioma]), os.path.join(pasta, 'letreiro-1400x560.png'), 1400, 560, tmp)
        print(idioma, sorted(os.listdir(pasta)))
finally:
    shutil.rmtree(tmp, ignore_errors=True)
