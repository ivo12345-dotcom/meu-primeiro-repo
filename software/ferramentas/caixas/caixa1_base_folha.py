# A folha da base da caixa 1 (versão 3) para mostrar ao Ivo antes de imprimir: o conjunto com as
# legendas, o sítio da plaquinha de perto e as medidas.
#
#   python -X utf8 caixa1_base_folha.py <pasta das imagens do caixa1_imagens.py> <ficheiro de saída .jpg>
#
# Os sítios das legendas vêm dos .json que o caixa1_imagens.py escreve ao lado de cada imagem.
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

W, MARGEM = 1240, 30
FUNDO, TINTA, CINZA = (247, 246, 243), (25, 25, 28), (95, 95, 100)
AZUL, VERDE, PRETO, LARANJA = (30, 80, 190), (20, 125, 70), (40, 42, 46), (235, 115, 15)


def fonte(tam, negrito=True):
    try:
        return ImageFont.truetype('C:/Windows/Fonts/' + ('segoeuib.ttf' if negrito else 'segoeui.ttf'), tam)
    except OSError:
        return ImageFont.load_default()


def quebra(d, texto, letra, largura):
    linhas, atual = [], ''
    for palavra in texto.split():
        tenta = (atual + ' ' + palavra).strip()
        if d.textlength(tenta, font=letra) <= largura:
            atual = tenta
        else:
            linhas.append(atual)
            atual = palavra
    return linhas + [atual]


class Painel:
    """Um recorte de uma imagem, posto à largura da folha, com legendas apontadas a sítios da imagem."""

    def __init__(self, caminho, recorte):
        im = Image.open(caminho).convert('RGB').crop(recorte)
        self.x0, self.y0 = recorte[0], recorte[1]
        self.s = W / im.width
        self.im = im.resize((W, round(im.height * self.s)), Image.LANCZOS)
        self.d = ImageDraw.Draw(self.im)

    def p(self, x, y):
        return (x - self.x0) * self.s, (y - self.y0) * self.s

    def legenda(self, texto, onde, alvos, cor, tam=27):
        """Uma etiqueta centrada em `onde` e uma linha dela a cada alvo (tudo em pixels da imagem de origem)."""
        letra = fonte(tam)
        cx, cy = self.p(*onde)
        linhas = texto.split('\n')
        larg = max(self.d.textlength(t, font=letra) for t in linhas) + 30
        alt = len(linhas) * (tam + 7) + 16
        caixa = [cx - larg / 2, cy - alt / 2, cx + larg / 2, cy + alt / 2]
        for alvo in alvos:
            ax, ay = self.p(*alvo)
            px = min(max(ax, caixa[0] + 12), caixa[2] - 12)
            py = caixa[1] if ay < cy else caixa[3]
            self.d.line([px, py, ax, ay], fill=(255, 255, 255), width=8)
            self.d.line([px, py, ax, ay], fill=cor, width=4)
            self.d.ellipse([ax - 9, ay - 9, ax + 9, ay + 9], fill=cor, outline=(255, 255, 255), width=3)
        self.d.rounded_rectangle(caixa, radius=12, fill=cor, outline=(255, 255, 255), width=3)
        for i, t in enumerate(linhas):
            self.d.text((cx, caixa[1] + 8 + i * (tam + 7) + (tam + 7) / 2), t, font=letra, fill=(255, 255, 255), anchor='mm')

    def cota(self, x_a, x_b, y_peca, y_linha, texto, cor=LARANJA):
        """Uma medida: dois traços a descer da peça e uma linha com setas entre eles."""
        (xa, ya), (xb, _) = self.p(x_a, y_peca), self.p(x_b, y_peca)
        _, yl = self.p(0, y_linha)
        for x in (xa, xb):
            self.d.line([x, ya, x, yl + 10], fill=cor, width=3)
        self.d.line([xa, yl, xb, yl], fill=cor, width=4)
        for x, s in ((xa, 1), (xb, -1)):
            self.d.polygon([(x, yl), (x + s * 18, yl - 9), (x + s * 18, yl + 9)], fill=cor)
        letra = fonte(28)
        larg = self.d.textlength(texto, font=letra) + 24
        xm = (xa + xb) / 2
        self.d.rounded_rectangle([xm - larg / 2, yl - 22, xm + larg / 2, yl + 22], radius=10, fill=(255, 255, 255), outline=cor, width=3)
        self.d.text((xm, yl), texto, font=letra, fill=cor, anchor='mm')


def faixa(texto, tam=32, cor=TINTA, alt=64):
    im = Image.new('RGB', (W, alt), FUNDO)
    ImageDraw.Draw(im).text((MARGEM, alt / 2), texto, font=fonte(tam), fill=cor, anchor='lm')
    return im


def paragrafos(itens, tam=27):
    """Lista de (marca, cor, texto); devolve a imagem com os parágrafos."""
    letra, forte = fonte(tam, False), fonte(tam)
    rascunho = ImageDraw.Draw(Image.new('RGB', (W, 10)))
    blocos, total = [], 20
    for marca, cor, texto in itens:
        linhas = quebra(rascunho, texto, letra, W - 2 * MARGEM - 62)
        blocos.append((marca, cor, linhas))
        total += len(linhas) * (tam + 9) + 18
    im = Image.new('RGB', (W, total + 10), FUNDO)
    d = ImageDraw.Draw(im)
    y = 20
    for marca, cor, linhas in blocos:
        d.ellipse([MARGEM, y + 2, MARGEM + 40, y + 42], fill=cor)
        d.text((MARGEM + 20, y + 21), marca, font=forte, fill=(255, 255, 255), anchor='mm')
        for i, t in enumerate(linhas):
            d.text((MARGEM + 62, y + i * (tam + 9)), t, font=letra, fill=TINTA)
        y += len(linhas) * (tam + 9) + 18
    return im


def main():
    pasta, saida = sys.argv[1], sys.argv[2]
    with open(os.path.join(pasta, 'caixa1-conjunto.json'), encoding='utf-8') as f:
        m = json.load(f)
    with open(os.path.join(pasta, 'caixa1-plaquinha.json'), encoding='utf-8') as f:
        mp = json.load(f)

    # 1. o conjunto: o que fica onde, e a medida que mudou
    a = Painel(os.path.join(pasta, 'caixa1-conjunto.png'), (50, 175, 1590, 690))
    x_de = lambda x_mm: m['ponta0'][0] + (m['ponta1'][0] - m['ponta0'][0]) * x_mm / 280.0   # ao comprido da base
    a.legenda('SENSOR', (m['sensor'][0], 228), [m['sensor']], AZUL)
    a.legenda('PLACA DA CAIXA 1', (m['esp'][0] + 10, 228), [(m['esp'][0], m['esp'][1] - 40)], PRETO)
    a.legenda('PLAQUINHA NOVA', (m['plaquinha'][0], 566), [(m['plaquinha'][0], m['plaquinha'][1] + 40)], VERDE)
    a.legenda('CABO USB', (m['cabo'][0] + 40, 470), [(m['cabo'][0] + 60, m['cabo'][1] + 4)], CINZA)
    a.cota(x_de(25.0), x_de(150.0), 505, 640, '12,5 cm  (eram 15)')

    # 2. o sítio da plaquinha, de perto
    b = Painel(os.path.join(pasta, 'caixa1-plaquinha.png'), (0, 60, 1600, 1000))
    b.legenda('2 UNHAS\na placa entra inclinada\npor baixo delas', (250, 870), [mp['unhas'], (300, 515)], LARANJA, tam=25)
    b.legenda('GOTA DE COLA\nnesta ponta', (1330, 640), [(mp['cola'][0] + 6, mp['cola'][1] + 12)], LARANJA, tam=25)
    b.legenda('as fichas dos\nteus dez fios', (1180, 120), [(1100, 240)], PRETO, tam=25)

    pecas = [
        faixa('Base da caixa 1, versão 3', 46, alt=84),
        faixa('A placa 2,5 cm mais perto do sensor, e a plaquinha nova com o seu sítio.', 27, CINZA, alt=50),
        a.im,
        faixa('O sítio da plaquinha, de perto', 34, alt=78),
        b.im,
        paragrafos([
            ('1', VERDE, 'A plaquinha entra inteira, sem cortar. Pousa em seis apoios, com as soldas no ar, 4,5 mm acima do fundo.'),
            ('2', LARANJA, 'Mete-se inclinada: primeiro a ponta do lado do sensor, por baixo das duas unhas; depois baixa-se a outra '
                           'ponta e leva uma gota de cola. Tanto faz para que lado ficam as peças.'),
            ('3', PRETO, 'A base fica com 28 cm por 6 cm (8,4 cm nas orelhas). É 8 mm mais larga do que a que tens, por causa da '
                         'plaquinha. O comprimento e os furos das orelhas ao comprido são os mesmos.'),
            ('4', AZUL, 'O sensor fica a 12,5 cm da placa em vez de 15. A bússola aguenta: a placa não mexe em relação ao sensor, '
                        'e ele aprende a descontá-la quando o rodamos.'),
            ('5', CINZA, 'Os fios não estão desenhados. A seta PROA passou para a ponta do cabo, onde continua à vista.'),
        ]),
    ]
    folha = Image.new('RGB', (W, sum(p.height for p in pecas) + 20), FUNDO)
    y = 0
    for p in pecas:
        folha.paste(p, (0, y))
        y += p.height
    folha.save(saida, quality=90)
    print('escrita', saida, folha.size)


if __name__ == '__main__':
    main()
