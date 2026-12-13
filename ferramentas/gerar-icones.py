# Gera os icones da extensao a partir do logo em marca/.
# 48 e 128 px usam o logo inteiro; 16 e 32 px usam um selo "OG", porque o logo
# completo vira um borrao nesse tamanho.
# uso: python ferramentas/gerar-icones.py
import os
from PIL import Image, ImageDraw, ImageFont

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SAIDA = os.path.join(RAIZ, 'extensao', 'icones')
LARANJA, PRETO, BRANCO = (238, 82, 6), (11, 11, 11), (255, 255, 255)

def fonte(tamanho):
    for nome in ('seguibli.ttf', 'ariblk.ttf', 'arialbi.ttf'):
        try: return ImageFont.truetype(os.path.join('C:/Windows/Fonts', nome), tamanho)
        except OSError: pass
    return ImageFont.load_default()

def selo(lado):
    g = 1024
    im = Image.new('RGBA', (g, g), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, g - 1, g - 1), radius=220, fill=PRETO)
    d.rounded_rectangle((36, 36, g - 37, g - 37), radius=190, outline=LARANJA, width=64)
    f = fonte(560)
    lo, lg = d.textlength('O', font=f), d.textlength('G', font=f)
    x = (g - (lo + lg) + 40) / 2 - 20
    caixa = d.textbbox((0, 0), 'OG', font=f)
    y = (g - (caixa[3] - caixa[1])) / 2 - caixa[1]
    d.text((x, y), 'O', font=f, fill=BRANCO)
    d.text((x + lo - 40, y), 'G', font=f, fill=LARANJA)
    return im.resize((lado, lado), Image.LANCZOS)

def logo(lado, margem):
    base = Image.open(os.path.join(RAIZ, 'marca', 'oficina-do-grid.jpg')).convert('RGB')
    g = 1024
    base = base.resize((g, g), Image.LANCZOS)
    mascara = Image.new('L', (g, g), 0)
    ImageDraw.Draw(mascara).ellipse((8, 8, g - 9, g - 9), fill=255)
    redondo = Image.new('RGBA', (g, g), (0, 0, 0, 0))
    redondo.paste(base, (0, 0), mascara)
    dentro = lado - 2 * margem
    im = Image.new('RGBA', (lado, lado), (0, 0, 0, 0))
    im.paste(redondo.resize((dentro, dentro), Image.LANCZOS), (margem, margem))
    return im

selo(16).save(os.path.join(SAIDA, 'icone16.png'))
selo(32).save(os.path.join(SAIDA, 'icone32.png'))
logo(48, 0).save(os.path.join(SAIDA, 'icone48.png'))
logo(128, 8).save(os.path.join(SAIDA, 'icone128.png'))   # a loja pede margem no de 128
logo(192, 0).save(os.path.join(SAIDA, 'logo192.png'))
print('icones gerados em', os.path.normpath(SAIDA))
