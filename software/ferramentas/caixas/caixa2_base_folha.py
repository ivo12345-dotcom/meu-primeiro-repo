# A folha da base da caixa 2 (versão 2) para mostrar ao Ivo antes de imprimir: o conjunto com as
# legendas, a vista por cima com as medidas, a base sozinha e o que falta confirmar.
#
#   python -X utf8 caixa2_base_folha.py <pasta das imagens do caixa2_imagens.py> <ficheiro de saída .jpg>
#
# Os sítios das legendas vêm dos .json que o caixa2_imagens.py escreve ao lado de cada imagem.
import json
import os
import sys

from PIL import Image

from caixa1_base_folha import AZUL, CINZA, FUNDO, LARANJA, PRETO, VERDE, W, Painel, faixa, paragrafos

VERMELHO = (200, 45, 40)


def main():
    pasta, saida = sys.argv[1], sys.argv[2]
    with open(os.path.join(pasta, 'caixa2-conjunto.json'), encoding='utf-8') as f:
        m = json.load(f)
    with open(os.path.join(pasta, 'caixa2-por-cima.json'), encoding='utf-8') as f:
        c = json.load(f)

    # 1. o conjunto: o que fica onde
    a = Painel(os.path.join(pasta, 'caixa2-conjunto.png'), (70, 235, 1530, 790))
    a.legenda('PLACA DA CAIXA 2', (m['esp'][0] - 10, 285), [(m['esp'][0], m['esp'][1] - 60)], PRETO)
    a.legenda('ficha USB-C\ndo conversor', (m['usb'][0] + 35, 300), [(m['usb'][0], m['usb'][1] - 10)], CINZA, tam=23)
    a.legenda('CONVERSOR 12 V', (m['conversor'][0], 285), [(m['conversor'][0], m['conversor'][1] - 30)], VERMELHO)
    a.legenda('PLAQUINHA\nDO MOTOR', (m['plaquinha'][0] + 70, 300), [(m['plaquinha'][0], m['plaquinha'][1] - 12)], AZUL, tam=23)
    a.legenda('RELÉ LIGAR', (m['ligar'][0], 735), [(m['ligar'][0], m['ligar'][1] + 50)], VERDE)
    a.legenda('RELÉ PARAR', (m['parar'][0], 735), [(m['parar'][0], m['parar'][1] + 50)], VERDE)
    a.legenda('saem os cabos', (m['saida_b'][0] - 60, 745), [(m['saida_b'][0] - 30, m['saida_b'][1] + 6)], CINZA, tam=23)

    # 2. por cima: o comprimento e por onde entram os fios em cada relé
    b = Painel(os.path.join(pasta, 'caixa2-por-cima.png'), (60, 30, 1540, 640))
    px = lambda x_mm: c['ponta0'][0] + (c['ponta1'][0] - c['ponta0'][0]) * x_mm / 210.0   # ao comprido da base
    y_rele = c['ligar'][1]
    b.cota(c['ponta0'][0], c['ponta1'][0], c['canto'][1] - 6, 70, '21 cm  (23,4 com as orelhas)')
    for x_mm, texto, cor in ((21.25 + 4.3, 'fios da\nplaca', PRETO), (21.25 + 70 - 4.3, 'fios do\nmotor', LARANJA),
                             (117.0 + 4.3, 'fios da\nplaca', PRETO), (117.0 + 70 - 4.3, 'fios do\nmotor', LARANJA)):
        b.legenda(texto, (px(x_mm), 585), [(px(x_mm), y_rele + 38)], cor, tam=22)

    # 3. só a base
    d = Painel(os.path.join(pasta, 'caixa2-base.png'), (70, 300, 1530, 760))

    pecas = [
        faixa('Base da caixa 2, versão 2', 46, alt=84),
        faixa('Tudo na mesma base: a placa, a plaquinha do motor, os dois relés e o conversor.', 27, CINZA, alt=50),
        a.im,
        faixa('Por cima', 34, alt=78),
        b.im,
        faixa('Só a base, como sai da impressora', 34, alt=78),
        d.im,
        paragrafos([
            ('1', PRETO, 'Tem 23,4 cm por 6,6 cm com as orelhas (o teu espaço dá 30 por 8,5). Com a tampa fica com uns 3,5 cm de alto.'),
            ('2', AZUL, 'A placa e a plaquinha do motor enfiam-se nos espigões, de pinos para cima, com a gota de cola: igual à base '
                        'que já tens.'),
            ('3', VERDE, 'Cada relé pousa no seu sítio (os nomes LIGAR e PARAR ficam moldados no fundo) e leva uma abraçadeira por '
                         'cima do relé azul. Não usa os furos da placa do relé. À frente de cada borne há espaço para meter os fios.'),
            ('4', VERMELHO, 'O conversor pousa no fundo e leva duas abraçadeiras. O cabo dele que sobrar enrola-se por cima.'),
            ('5', CINZA, 'Os cabos saem todos pela mesma ponta, por duas passagens: os 12 V e o cabo do motor por uma, os fios dos '
                         'botões pela outra. Os fios não estão desenhados.'),
            ('!', LARANJA, 'Antes de imprimir faltam-me medidas tuas, com o paquímetro: o conversor (não tenho nenhuma: aqui está um '
                           'parecido) e a placa de um relé (tirei-a pela tua foto: 70 por 17 mm).'),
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
