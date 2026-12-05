# Caixa 2 (motor): a base das placas, para imprimir. Versão 2 (04/12/2026).
# Desenho: docs/superpowers/specs/2026-11-20-sistema-no-portatil-design.md, "Base da caixa 2, versão 2".
#
# Pedido do Ivo (26/11: "vamos meter tudo na base, o conversor e os relés também"; 02/12: a base nova
# com lugar para os dois relés). Leva tudo, sem parafusos e sem peças soltas, em duas filas ao comprido:
#   fila do lado +y: placa ESP32 -> ficha USB-C do conversor -> conversor de 12 V -> plaquinha do motor;
#   fila do lado -y: relé LIGAR -> relé PARAR, com espaço à frente de cada borne para meter os fios.
# Os cabos saem todos pela ponta +x, por duas passagens no rebordo.
#
# Como se prende cada coisa:
#   - ESP32 e plaquinha (WCMCU-230): de PINOS PARA CIMA, enfiadas em espigões, com uma gota de cola, como
#     na versão 1 e na caixa 1 (as mesmas torres, sem mudar medida nenhuma);
#   - relés: cada módulo pousa pelas duas pontas, entre batentes e guias com folga, e leva uma
#     abraçadeira por cima do relé azul. Não usa os furos da placa: as medidas do módulo vêm da foto do
#     Ivo (±1,5 mm), e assim essa dúvida não conta;
#   - conversor: pousa no fundo e leva duas abraçadeiras. As medidas dele são POR CONFIRMAR (o Ivo ainda
#     não as deu): estão aqui as de um conversor parecido, e o sítio aguenta um corpo até 28 mm de largo.
#
# O que muda da versão 1 (impressa a 29/11, só com o ESP32 e a plaquinha): entram os relés e o
# conversor; a base passa de 104 x 60 para 210 x 66 mm; o berço do cabo USB sai (o cabo agora é o do
# conversor e fica todo dentro da base).
#
#   python caixa2_base.py <pasta de saída> [pasta para as peças soltas de verificação]
#
# Escreve caixa2-base.stl/.step. Verifica que nada bate em nada e diz as folgas. Precisa do cadquery.
#
# Medidas (mm). x ao comprido (a ficha USB da placa aponta para +x, que é a ponta por onde saem os
# cabos), y ao través (0 no eixo da base), z para cima.
import json
import os
import sys

import cadquery as cq

import caixa1_base as c1
from caixa1_base import caixa, cilindro, espigao, volume

sys.stdout.reconfigure(encoding='utf-8')

T, H_ESP, SOBRA = c1.T, c1.H_ESP, c1.SOBRA

# --- Plaquinha do barramento (WCMCU-230, chip VP230) -----------------------------------------------
# Medidas tiradas das fotos do Ivo de 25 e 26/11, com o passo dos pinos (2,54 mm) como régua: ±0,3 mm.
# Por isso os espigões são finos (0,3 mm de folga de cada lado) e a distância entre eles fica a meio
# das duas medidas prováveis (11,0 e 11,43 mm).
MOD_X, MOD_Y, MOD_ESP = 13.6, 15.5, 1.6          # ao comprido da base, ao través (o lado dos pinos), espessura
MOD_FURO = 3.0
MOD_FUROS = 11.2                                 # entre centros dos dois furos
MOD_FURO_BORDO = 2.2                             # do centro dos furos ao bordo da plaquinha
MOD_FURO_PINOS = 9.94                            # da linha dos furos à fila dos pinos
ESPIGAO_MOD, TORRE_MOD = 2.4, 5.2
H_MOD = 5.0                                      # do fundo à face de baixo da plaquinha: cabem as soldas e a ponte

# --- Módulo de relé (ARCELI, 1 relé de 3 V com optoacoplador; relé Songle SRD-03VDC-SL-C) ----------
# Medidas tiradas da foto do Ivo de 02/12, com o corpo azul do relé (19,0 x 15,5 mm) como régua. A
# régua está 15 mm acima da placa, por isso o erro é grande: ±1,5 mm ao comprido, ±1 ao través. O sítio
# aguenta isso: folgas largas, e quem segura o módulo é a abraçadeira.
REL_COMP, REL_LARG, REL_ESP = 70.0, 17.0, 1.6
REL_FOLGA_X, REL_FOLGA_Y = 1.25, 0.7             # folga em cada ponta e de cada lado
H_REL = 3.0                                      # do fundo à face de baixo: por baixo ficam as soldas (até 2,5)
REL_BORNE_RECUO, REL_BORNE_FUNDO, REL_BORNE_LARG, REL_BORNE_ALT = 4.3, 7.8, 15.2, 10.0
REL_CORPO_X = 43.0                               # da ponta dos fios da placa (GND, IN, VCC) ao centro do relé azul
REL_CORPO_COMP, REL_CORPO_LARG, REL_CORPO_ALT = 19.0, 15.5, 15.3
ASSENTO_REL = 4.0                                # o que cada assento entra por baixo da ponta (as primeiras soldas estão a 6,9)
BATENTE_REL = 1.6
GUIA_REL = 1.4
RANHURA_X, RANHURA_Y = 4.0, 2.2                  # ranhura de abraçadeira: ao comprido e ao través

# --- Conversor de 12 V para 5 V (DGXBY U1205-03) ---------------------------------------------------
# POR CONFIRMAR: são as medidas de um conversor parecido (46 x 27 x 14 mm de corpo, com uma orelha em
# cada ponta). Com as do Ivo acerta-se o sítio e a altura da tampa.
CONV_COMP, CONV_LARG, CONV_ALT, CONV_ORELHA = 46.0, 27.0, 14.0, 9.0

# --- Base ------------------------------------------------------------------------------------------
L, W = 210.0, 66.0
RAIO = 6.0
LABIO_RECUO, LABIO_ESP, LABIO_ALT = c1.LABIO_RECUO, c1.LABIO_ESP, c1.LABIO_ALT
R_DENTRO = LABIO_RECUO + LABIO_ESP
Y_REBORDO = W / 2 - R_DENTRO                     # face de dentro do rebordo
X_ESP0, Y_ESP = 9.0, 13.5                        # a ponta da antena do ESP32 e o eixo dele
X_ESP1 = X_ESP0 + c1.ESP_COMP                    # a ponta da ficha USB
DX, DY = X_ESP0 - c1.X_ESP0, Y_ESP               # do sítio do ESP32 na caixa 1 para o sítio dele aqui
X_CONV0, X_CONV1, Y_CONV = 102.0, 168.0, 12.8    # o sítio do conversor (com as orelhas) e o eixo dele
X_CONV = (X_CONV0 + X_CONV1) / 2
ATADURAS_CONV = (X_CONV - 14.0, X_CONV + 10.0)   # onde começam as duas abraçadeiras do conversor
X_MOD0, Y_MOD = 172.0, 13.0                      # o bordo dos furos da plaquinha e o eixo dela
X_FUROS_MOD = X_MOD0 + MOD_FURO_BORDO
X_PINOS_MOD = X_FUROS_MOD + MOD_FURO_PINOS
Y_REL = -17.5                                    # o eixo dos dois relés
X_REL = (21.25, 117.0)                           # a ponta dos fios da placa de cada relé (com o módulo a meio da folga)
NOMES_REL = ('LIGAR', 'PARAR')
X_AMARRA, Y_AMARRA_A, Y_AMARRA_B = 198.0, 22.0, Y_REL   # onde os fios que saem se prendem ao fundo
PASSAGENS = ((14.0, 27.0), (-25.0, -10.0))       # as duas passagens no rebordo da ponta dos cabos (de y a y)
ORELHAS_X = (-5.0, L + 5.0)                      # uma orelha em cada ponta, para não alargar a base


def aqui(peca):
    """Uma peça feita no sítio do ESP32 da caixa 1, posta no sítio dele nesta base."""
    return peca.translate((DX, DY, 0))


def junta(pecas):
    tudo = pecas[0]
    for p in pecas[1:]:
        tudo = tudo.union(p)
    return tudo


def furos_mod():
    return [(X_FUROS_MOD, Y_MOD + s * MOD_FUROS / 2) for s in (-1, 1)]


def torre_mod(x, y):
    z = T + H_MOD
    return cilindro(x, y, T, z, TORRE_MOD).union(espigao(x, y, z, z + MOD_ESP + SOBRA, ESPIGAO_MOD))


def amarra(b, x, yc, meia):
    """Sítio para uma abraçadeira de prender fios: duas ranhuras no fundo e um rasgo por baixo a uni-las."""
    for lado in (-1, 1):
        b = b.cut(caixa(x, x + 4.0, yc + lado * meia, yc + lado * (meia + 2.8), -1, T + 3))
    return b.cut(caixa(x, x + 4.0, yc - (meia + 2.8), yc + meia + 2.8, -0.1, 1.5))


def abraca(b, x, y0, y1):
    """Sítio para uma abraçadeira à volta de uma peça: uma ranhura encostada a cada lado dela (de y0 a
    y1, por fora) e um rasgo por baixo a uni-las, para a abraçadeira não levantar a base."""
    b = b.cut(caixa(x, x + RANHURA_X, y0, y0 + RANHURA_Y, -1, T + 1))
    b = b.cut(caixa(x, x + RANHURA_X, y1 - RANHURA_Y, y1, -1, T + 1))
    return b.cut(caixa(x, x + RANHURA_X, y0, y1, -0.1, 1.5))


def limites_rele(x_a):
    """As faces dos batentes (x0, x1) e das guias (ya, yb) do sítio de um relé."""
    return (x_a - REL_FOLGA_X, x_a + REL_COMP + REL_FOLGA_X,
            Y_REL - REL_LARG / 2 - REL_FOLGA_Y, Y_REL + REL_LARG / 2 + REL_FOLGA_Y)


def sitio_rele(x_a):
    """O sítio de um módulo de relé. Pousa pelas duas pontas (onde a placa só tem os furos e os nomes,
    sem soldas), entre dois batentes baixos, que não tapam a entrada dos fios nos bornes, e quatro guias
    nos cantos. Por baixo do meio do relé azul há um apoio 0,2 mm abaixo: é aí que a abraçadeira aperta."""
    z_baixo = T + H_REL
    z_cima = z_baixo + REL_ESP
    x0, x1, ya, yb = limites_rele(x_a)
    pecas = []
    for xf, s in ((x0, 1), (x1, -1)):
        pecas.append(caixa(xf, xf + s * ASSENTO_REL, ya, yb, T, z_baixo))                              # assento
        pecas.append(caixa(xf - s * BATENTE_REL, xf, ya - GUIA_REL, yb + GUIA_REL, T, z_cima + 1.0))   # batente
        for yf, sy in ((ya, -1), (yb, 1)):                                                             # guias de canto
            pecas.append(caixa(xf - s * BATENTE_REL, xf + s * 6.0, yf, yf + sy * GUIA_REL, T, z_cima + 1.5))
    pecas.append(cilindro(x_a + REL_CORPO_X, Y_REL, T, z_baixo - 0.2, 4.0))
    return junta(pecas)


def letras(texto, x, y, tam=5.0, rodado=True):
    t = cq.Workplane('XY').text(texto, tam, 0.6, font='Arial', kind='bold', halign='center', valign='center')
    if rodado:
        t = t.rotate((0, 0, 0), (0, 0, 1), 90)
    return t.translate((x, y, T))


def base():
    b = cq.Workplane('XY').box(L, W, T, centered=(False, True, False)).edges('|Z').fillet(RAIO)
    # orelhas de fixação, nas pontas
    for xo in ORELHAS_X:
        para = -1 if xo < 0 else 1
        x_bordo = 0.0 if xo < 0 else L
        b = b.union(caixa(x_bordo - para * 1.0, xo, -7.0, 7.0, 0, T))
        b = b.union(cilindro(xo, 0, 0, T, 14.0))
    # rebordo para a tampa
    fora = cq.Workplane('XY').box(L - 2 * LABIO_RECUO, W - 2 * LABIO_RECUO, LABIO_ALT, centered=(False, True, False)) \
        .translate((LABIO_RECUO, 0, T)).edges('|Z').fillet(RAIO - LABIO_RECUO)
    dentro = cq.Workplane('XY').box(L - 2 * R_DENTRO, W - 2 * R_DENTRO, LABIO_ALT + 2, centered=(False, True, False)) \
        .translate((R_DENTRO, 0, T - 1)).edges('|Z').fillet(RAIO - R_DENTRO)
    b = b.union(fora.cut(dentro))
    # passagens no rebordo, na ponta dos cabos: uma para os 12 V e o cabo do motor, outra para os fios dos botões
    for y0, y1 in PASSAGENS:
        b = b.cut(caixa(L - R_DENTRO - 1, L, y0, y1, T, T + LABIO_ALT + 1))
    # as torres e os batentes do ESP32 (os da caixa 1)
    for f in c1.furos_esp():
        b = b.union(aqui(c1.torre_esp(*f)))
    b = b.union(aqui(c1.batentes_esp()))
    # as torres da plaquinha e um batente por baixo do meio dela, 0,2 mm abaixo
    for x, y in furos_mod():
        b = b.union(torre_mod(x, y))
    b = b.union(caixa(X_FUROS_MOD + 4.0, X_FUROS_MOD + 7.0, Y_MOD - 5.0, Y_MOD + 5.0, T, T + H_MOD - 0.2).edges('|Z').fillet(1.0))
    # os sítios dos dois relés, com o nome de cada um à frente dos bornes dos fios da placa
    for x_a, nome in zip(X_REL, NOMES_REL):
        b = b.union(sitio_rele(x_a))
        x0 = limites_rele(x_a)[0]
        b = b.union(letras(nome, x0 - BATENTE_REL - 6.3, Y_REL))
    # o nome da peça, entre a ficha USB e o conversor
    b = b.union(letras('C2 v2', 94.5, Y_ESP))
    # furos e rasgos
    for xo in ORELHAS_X:
        b = b.cut(cilindro(xo, 0, -1, T + 1, 4.3))
    for x_a in X_REL:                                # a abraçadeira de cada relé, por cima do corpo azul
        _, _, ya, yb = limites_rele(x_a)
        b = abraca(b, x_a + REL_CORPO_X - RANHURA_X / 2, ya + REL_FOLGA_Y - 0.4 - RANHURA_Y, yb - REL_FOLGA_Y + 0.4 + RANHURA_Y)
    for x in ATADURAS_CONV:                          # as duas do conversor
        b = abraca(b, x, Y_CONV - CONV_LARG / 2 - 0.1 - RANHURA_Y, Y_CONV + CONV_LARG / 2 + 0.1 + RANHURA_Y)
    b = amarra(b, X_AMARRA, Y_AMARRA_A, 3.0)
    b = amarra(b, X_AMARRA, Y_AMARRA_B, 3.0)
    return b


def placa_esp():
    return {nome: aqui(peca) for nome, peca in c1.placa_esp().items()}


def placa_mod():
    """Maqueta da plaquinha no sítio: o chip e os pinos para cima, as soldas e a ponte para baixo."""
    z0 = T + H_MOD
    z1 = z0 + MOD_ESP
    pcb = caixa(X_MOD0, X_MOD0 + MOD_X, Y_MOD - MOD_Y / 2, Y_MOD + MOD_Y / 2, z0, z1)
    for x, y in furos_mod():
        pcb = pcb.cut(cilindro(x, y, z0 - 1, z1 + 1, MOD_FURO))
    xp = X_PINOS_MOD
    cima = caixa(xp - 1.27, xp + 1.27, Y_MOD - 7.62, Y_MOD + 7.62, z1, z1 + 2.5)                    # régua dos pinos
    cima = cima.union(caixa(xp - 0.32, xp + 0.32, Y_MOD - 7.62, Y_MOD + 7.62, z1 + 2.5, z1 + 8.5))  # pinos
    cima = cima.union(caixa(X_FUROS_MOD + 3.0, X_FUROS_MOD + 7.0, Y_MOD - 2.5, Y_MOD + 2.5, z1, z1 + 1.6))  # o chip
    fichas = caixa(xp - 1.27, xp + 1.27, Y_MOD - 7.62, Y_MOD + 7.62, z1 + 2.5, z1 + 16.5)          # fichas dos fios
    # por baixo: as soldas dos seis pinos e a ponte de fio (sai 12 mm para lá do bordo dos pinos)
    baixo = caixa(xp - 0.9, xp + 0.9, Y_MOD - 7.25, Y_MOD + 7.25, z0 - 1.5, z0)
    baixo = baixo.union(caixa(xp, X_MOD0 + MOD_X + 12.0, Y_MOD - 7.6, Y_MOD - 0.5, z0 - 2.0, z0))
    return {'pcb': pcb, 'cima': cima, 'fichas': fichas, 'baixo': baixo}


def placa_rele(x_a):
    """Maqueta de um módulo de relé no sítio (a meio da folga): a placa, os dois bornes verdes, o relé
    azul, as peças miúdas e, por baixo, todas as soldas que pode haver (os pinos dos bornes, os do relé
    nas duas maneiras de ele estar virado, e os das duas pontes, junto às beiras)."""
    z0 = T + H_REL
    z1 = z0 + REL_ESP
    pcb = caixa(x_a, x_a + REL_COMP, Y_REL - REL_LARG / 2, Y_REL + REL_LARG / 2, z0, z1)
    bornes, baixo = [], []
    for xb in (x_a + REL_BORNE_RECUO, x_a + REL_COMP - REL_BORNE_RECUO - REL_BORNE_FUNDO):
        bornes.append(caixa(xb, xb + REL_BORNE_FUNDO, Y_REL - REL_BORNE_LARG / 2, Y_REL + REL_BORNE_LARG / 2, z1, z1 + REL_BORNE_ALT))
        for dy in (-5.08, 0.0, 5.08):
            baixo.append(cilindro(xb + REL_BORNE_FUNDO / 2, Y_REL + dy, z0 - 2.5, z0, 2.6))
    xc = x_a + REL_CORPO_X
    corpo = caixa(xc - REL_CORPO_COMP / 2, xc + REL_CORPO_COMP / 2, Y_REL - REL_CORPO_LARG / 2, Y_REL + REL_CORPO_LARG / 2,
                  z1, z1 + REL_CORPO_ALT)
    for dx, dy in ((-7.1, -5.95), (-7.1, 5.95), (7.1, -5.95), (7.1, 5.95), (-8.1, 0.0), (8.1, 0.0)):
        baixo.append(cilindro(xc + dx, Y_REL + dy, z0 - 2.5, z0, 2.6))
    for lado in (-1, 1):
        baixo.append(caixa(x_a + 20.5, x_a + 28.2, Y_REL + lado * 5.6, Y_REL + lado * 8.2, z0 - 2.5, z0))
    miudas = caixa(x_a + 13.0, x_a + 32.5, Y_REL - 8.0, Y_REL + 8.0, z1, z1 + 3.0)
    return {'pcb': pcb, 'bornes': junta(bornes), 'corpo': corpo, 'baixo': junta(baixo), 'miudas': miudas}


def conversor():
    """Maqueta do conversor com as medidas POR CONFIRMAR: o corpo e uma orelha em cada ponta."""
    corpo = caixa(X_CONV - CONV_COMP / 2, X_CONV + CONV_COMP / 2, Y_CONV - CONV_LARG / 2, Y_CONV + CONV_LARG / 2, T, T + CONV_ALT)
    orelhas = caixa(X_CONV - CONV_COMP / 2 - CONV_ORELHA, X_CONV + CONV_COMP / 2 + CONV_ORELHA, Y_CONV - 7.0, Y_CONV + 7.0, T, T + 2.5)
    return {'corpo': corpo, 'orelhas': orelhas}


def main():
    saida = sys.argv[1]
    soltas = sys.argv[2] if len(sys.argv) > 2 else None
    os.makedirs(saida, exist_ok=True)
    b = base()
    esp, mod, conv = placa_esp(), placa_mod(), conversor()
    reles = [placa_rele(x) for x in X_REL]

    cx = b.val().BoundingBox()
    print(f'base: {cx.xlen:.1f} x {cx.ylen:.1f} x {cx.zlen:.1f} mm, {b.val().Volume() / 1000:.1f} cm3 de plástico maciço')
    print(f'ESP32: de x={X_ESP0:.2f} a {X_ESP1:.2f}, eixo em y={Y_ESP}; face de baixo a {H_ESP} mm do fundo')
    print(f'conversor (POR CONFIRMAR): sítio de x={X_CONV0} a {X_CONV1}, eixo em y={Y_CONV}; abraçadeiras em x={ATADURAS_CONV}')
    print(f'plaquinha: de x={X_MOD0:.2f} a {X_MOD0 + MOD_X:.2f}, eixo em y={Y_MOD}; pinos em x={X_PINOS_MOD:.2f}; face de baixo a {H_MOD} mm do fundo')
    for nome, x_a in zip(NOMES_REL, X_REL):
        x0, x1, ya, yb = limites_rele(x_a)
        print(f'relé {nome}: batentes em x={x0:.2f} e {x1:.2f} (cabe um módulo até {x1 - x0:.1f} mm), guias em y={ya:.2f} e {yb:.2f} '
              f'(até {yb - ya:.1f} mm de largo); face de baixo a {H_REL} mm do fundo; abraçadeira em x={x_a + REL_CORPO_X:.1f}')

    # --- verificações: nada pode bater em nada -----------------------------------------------------
    falhas = 0
    grupos = {
        'ESP32': [('placa do ESP32', esp['pcb']), ('peças de baixo do ESP32', esp['baixo']), ('pinos do ESP32', esp['reguas']),
                  ('fichas dos fios no ESP32', esp['fichas']), ('ficha do cabo USB', esp['usb'])],
        'plaquinha': [('plaquinha', mod['pcb']), ('peças de cima da plaquinha', mod['cima']),
                      ('fichas dos fios na plaquinha', mod['fichas']), ('soldas e ponte da plaquinha', mod['baixo'])],
        'conversor': [('corpo do conversor', conv['corpo']), ('orelhas do conversor', conv['orelhas'])],
    }
    for nome, r in zip(NOMES_REL, reles):
        grupos['relé ' + nome] = [(f'placa do relé {nome}', r['pcb']), (f'bornes do relé {nome}', r['bornes']),
                                  (f'relé azul {nome}', r['corpo']), (f'soldas do relé {nome}', r['baixo']),
                                  (f'peças miúdas do relé {nome}', r['miudas'])]
    for pecas in grupos.values():
        for nome, peca in pecas:
            v = volume(b, peca)
            if v > 1e-4:
                falhas += 1
                print(f'  BATE: a base com {nome}: {v:.3f} mm3')
    nomes = list(grupos)
    for i, ga in enumerate(nomes):
        for gb in nomes[i + 1:]:
            v = sum(volume(pa, pb) for _, pa in grupos[ga] for _, pb in grupos[gb])
            if v > 1e-4:
                falhas += 1
                print(f'  BATE: {ga} com {gb}: {v:.3f} mm3')
    # os relés encostados a cada ponta e a cada lado também não podem bater (nem as soldas nos assentos)
    for nome, r in zip(NOMES_REL, reles):
        for onde, dx, dy in (('à ponta dos fios da placa', -REL_FOLGA_X, 0), ('à ponta dos fios do motor', REL_FOLGA_X, 0),
                             ('a um lado', 0, REL_FOLGA_Y), ('ao outro lado', 0, -REL_FOLGA_Y)):
            for parte in ('pcb', 'baixo', 'bornes'):
                v = volume(b, r[parte].translate((dx * 0.98, dy * 0.98, 0)))
                if v > 1e-4:
                    falhas += 1
                    print(f'  BATE: o relé {nome} encostado {onde} ({parte}): {v:.3f} mm3')
    # as placas têm de pousar: a face de baixo de cada uma toca nos assentos (área de contacto)
    pousos = [('ESP32', esp['pcb'], 8), ('plaquinha', mod['pcb'], 12)] + [(f'relé {n}', r['pcb'], 60) for n, r in zip(NOMES_REL, reles)]
    for nome, peca, minimo in pousos:
        fatia = b.intersect(peca.translate((0, 0, -0.05)))          # a placa descida 0,05 mm
        area = fatia.val().Volume() / 0.05
        print(f'  {nome}: pousa em {area:.1f} mm2 de assento')
        if area < minimo:
            falhas += 1
            print(f'  FALHA: {nome} quase não tem onde pousar')
    # e os relés, mesmo encostados a uma ponta, continuam a pousar na outra
    for nome, r in zip(NOMES_REL, reles):
        for dx in (-REL_FOLGA_X, REL_FOLGA_X):
            fatia = b.intersect(r['pcb'].translate((dx * 0.98, 0, -0.05)))
            area = fatia.val().Volume() / 0.05
            if area < 60:
                falhas += 1
                print(f'  FALHA: o relé {nome} encostado a uma ponta só pousa em {area:.1f} mm2')
    alto = max(T + H_ESP + c1.ESP_ESP + 16.5, T + H_MOD + MOD_ESP + 16.5, T + H_REL + REL_ESP + REL_CORPO_ALT, T + CONV_ALT)
    print(f'o ponto mais alto (as fichas dos fios no ESP32): {alto:.1f} mm acima da mesa; relés a {T + H_REL + REL_ESP + REL_CORPO_ALT:.1f}, '
          f'conversor a {T + CONV_ALT:.1f} (por confirmar)')
    print(f'do ESP32 ao rebordo: {Y_REBORDO - (Y_ESP + c1.ESP_LARG / 2):.2f} mm; da ficha USB ao sítio do conversor: {X_CONV0 - (X_ESP1 + 26.3):.1f} mm; '
          f'da ponte da plaquinha ao rebordo da ponta: {L - R_DENTRO - (X_MOD0 + MOD_X + 12.0):.2f} mm')
    x0a, x1a, _, _ = limites_rele(X_REL[0])
    x0b, x1b, _, _ = limites_rele(X_REL[1])
    print(f'espaço para meter os fios: antes do LIGAR {x0a - BATENTE_REL - R_DENTRO:.1f} mm; entre os dois relés {x0b - x1a - 2 * BATENTE_REL:.1f} mm; '
          f'depois do PARAR {L - R_DENTRO - x1b - BATENTE_REL:.1f} mm')
    print('VERIFICAÇÃO: ' + ('tudo livre' if falhas == 0 else f'{falhas} problema(s)'))

    cq.exporters.export(b, os.path.join(saida, 'caixa2-base.step'))
    cq.exporters.export(b, os.path.join(saida, 'caixa2-base.stl'), tolerance=0.02, angularTolerance=0.2)
    if soltas:
        os.makedirs(soltas, exist_ok=True)
        tudo = {'base': b, 'esp_pcb': esp['pcb'], 'esp_baixo': esp['baixo'], 'esp_reguas': esp['reguas'], 'esp_usb': esp['usb'],
                'mod_pcb': mod['pcb'], 'mod_cima': mod['cima'], 'mod_baixo': mod['baixo'],
                'rele_pcb': junta([r['pcb'] for r in reles]), 'rele_bornes': junta([r['bornes'] for r in reles]),
                'rele_corpo': junta([r['corpo'] for r in reles]), 'rele_miudas': junta([r['miudas'] for r in reles]),
                'conv_corpo': conv['corpo'], 'conv_orelhas': conv['orelhas']}
        for nome, peca in tudo.items():
            cq.exporters.export(peca, os.path.join(soltas, nome + '.stl'), tolerance=0.02, angularTolerance=0.2)
        # os sítios das coisas, para as imagens e as legendas
        z_rele = T + H_REL + REL_ESP + REL_CORPO_ALT
        with open(os.path.join(soltas, 'sitios.json'), 'w', encoding='utf-8') as f:
            json.dump({'comprimento': L, 'largura': W,
                       'esp': [(X_ESP0 + X_ESP1) / 2, Y_ESP, T + H_ESP + c1.ESP_ESP],
                       'usb': [X_ESP1 + 14.0, Y_ESP, T + H_ESP],
                       'conversor': [X_CONV, Y_CONV, T + CONV_ALT],
                       'plaquinha': [X_MOD0 + MOD_X / 2, Y_MOD, T + H_MOD + MOD_ESP],
                       'ligar': [X_REL[0] + REL_CORPO_X, Y_REL, z_rele], 'parar': [X_REL[1] + REL_CORPO_X, Y_REL, z_rele],
                       'ligar_fios': [X_REL[0] + REL_BORNE_RECUO, Y_REL, T + H_REL + REL_ESP + REL_BORNE_ALT],
                       'parar_motor': [X_REL[1] + REL_COMP - REL_BORNE_RECUO, Y_REL, T + H_REL + REL_ESP + REL_BORNE_ALT],
                       'ataduras_conv': [[x + RANHURA_X / 2, Y_CONV, T + CONV_ALT] for x in ATADURAS_CONV],
                       'saida_a': [L, sum(PASSAGENS[0]) / 2, T + 3.0], 'saida_b': [L, sum(PASSAGENS[1]) / 2, T + 3.0],
                       'ponta0': [0.0, -W / 2, 0.0], 'ponta1': [L, -W / 2, 0.0], 'canto': [0.0, W / 2, 0.0]}, f)
    return 1 if falhas else 0


if __name__ == '__main__':
    sys.exit(main())
