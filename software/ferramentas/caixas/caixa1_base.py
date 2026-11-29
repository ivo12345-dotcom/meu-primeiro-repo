# Caixa 1 (instrumentos): a base e a peça de ensaio, para imprimir. Versão 3 (29/11/2026).
# Desenho: docs/superpowers/specs/2026-11-20-sistema-no-portatil-design.md, "Caixa 1: instrumentos".
#
# A base leva a placa ESP32, o sensor BNO085 e a plaquinha do vento e da roda, sem parafusos e sem
# peças soltas. As três ficam de PINOS PARA CIMA, para os fios se ligarem por cima, à vista. O ESP32
# e o sensor enfiam-se em quatro espigões maciços que saem da base e atravessam os seus furos;
# prendem-se com uma gota de cola em cima de cada espigão (sai com um x-ato quando a placa tiver de
# sair). A plaquinha pousa em seis apoios, entra por baixo de duas unhas numa ponta e leva uma gota
# de cola na outra.
#
# O que mudou da versão 2 (pedido do Ivo a 29/11, com tudo ligado na bancada):
#   - o ESP32 fica 2,5 cm mais perto do sensor (12,5 cm em vez de 15): o sensor novo liga-se com
#     fios de encaixe de 20 cm, que não chegam mais longe;
#   - a plaquinha (placa de furos de 5 x 7 cm, inteira) passa a ter o seu sítio, entre o sensor e o
#     ESP32; por isso a base alarga de 52 para 60 mm;
#   - o berço do cabo USB afasta-se da placa (o cabo de 5 m tem a ficha mais comprida);
#   - a seta PROA passa para a ponta dos cabos, onde continua à vista.
# O que mudou da versão 1 para a 2, pelo ensaio do Ivo com as placas verdadeiras: os apoios de furo
# fendido partiam ao meter as estacas, e com o ESP32 de pinos para baixo não havia espaço para as
# fichas dos fios. A ideia dos espigões é dele.
#
#   python caixa1_base.py <pasta de saída> [pasta para as peças soltas de verificação]
#
# Escreve: caixa1-base.stl/.step e caixa1-ensaio.stl. Verifica que nada bate em nada (placas, peças de
# baixo, pinos, fichas dos fios, ficha USB) e diz as folgas. Precisa do cadquery.
#
# Medidas (mm). x ao comprido da base (0 na ponta do sensor), y ao través (0 no eixo), z para cima.
import json
import os
import sys

import cadquery as cq

sys.stdout.reconfigure(encoding='utf-8')

# --- Placa ESP32 ELEGOO "ESP32 DEVKIT V1 TYPEC" ---------------------------------------------------
# Tiradas da fotografia do anúncio, usando o passo dos pinos (2,54 mm) como régua. A distância entre
# furos ficou confirmada pela peça de ensaio da versão 1 (as placas entraram). As posições das peças
# do lado de baixo vêm da mesma fotografia (±0,2 mm): por isso as folgas junto aos botões são largas.
ESP_COMP, ESP_LARG, ESP_ESP = 51.10, 27.90, 1.6
ESP_FURO = 3.0
ESP_FUROS_X, ESP_FUROS_Y = 46.39, 23.47         # entre centros dos furos, ao comprido e ao través
ESP_PINO1 = 3.49                                 # do centro do furo ao primeiro pino, ao comprido
ESP_FILAS = 25.42                                # entre as duas filas de pinos

# --- Sensor Adafruit BNO085 (ref. 4754) ------------------------------------------------------------
# Do desenho do fabricante (1,00 x 0,90 pol.; furos a 0,80 x 0,70 pol.).
SEN_COMP, SEN_LARG, SEN_ESP = 25.40, 22.86, 1.6
SEN_FURO = 2.5
SEN_FUROS_X, SEN_FUROS_Y = 20.32, 17.78

# --- Plaquinha do vento e da roda ------------------------------------------------------------------
# Placa de furos de 5 x 7 cm (18 filas x 24 colunas, passo de 2,54 mm), inteira, como o Ivo a soldou
# a 28/11. As peças ficam nas filas 1 a 9 e os fios saem para cima. Os furos dos cantos são pequenos
# de mais para espigões, por isso a placa não se enfia: pousa.
PLQ_COMP, PLQ_LARG, PLQ_ESP = 70.0, 50.0, 1.6
PLQ_BEIRA_FILA, PLQ_BEIRA_COLUNA = 3.41, 5.79   # da beira comprida à fila 1; da beira curta à coluna A
PLQ_FIOS = ('D3', 'H4', 'N5', 'N4', 'N3', 'Q9', 'T7', 'T3', 'V3', 'W9')   # os dez fios, do 1 ao 10

# --- Base ------------------------------------------------------------------------------------------
L, W, T = 280.0, 60.0, 3.0                       # comprimento, largura, espessura do fundo
RAIO = 6.0                                       # cantos
LABIO_RECUO, LABIO_ESP, LABIO_ALT = 2.6, 1.6, 5.0  # rebordo onde encaixa a tampa (que vem depois)
XS = 25.0                                        # centro do sensor
AFASTAMENTO = 125.0                              # do centro do sensor à ponta mais próxima do ESP32.
                                                 # A corrente e o aço da placa enganam a bússola: eram
                                                 # 150; os fios de encaixe de 20 cm só chegam a 125
H_SEN = 4.0                                      # do fundo à face de baixo do sensor
H_ESP = 6.0                                      # do fundo à face de baixo do ESP32 (a das peças): cabe
                                                 # a ficha do cabo USB, que fica por baixo da placa
SOBRA = 2.5                                      # o que o espigão passa acima da placa (para a cola)
ORELHAS_X = (95.0, 252.0)                        # orelhas para fixar a caixa (parafusos de latão)
AMARRAS_X = (46.0, 139.0)                        # onde os fios se podem prender ao fundo
BERCO = 45.0                                     # da ponta do ESP32 ao berço do cabo USB (eram 30)

X_ESP0 = XS + AFASTAMENTO                        # ponta do ESP32 virada para o sensor (a da antena)
X_ESP1 = X_ESP0 + ESP_COMP                       # ponta da ficha USB
MARGEM_X = (ESP_COMP - ESP_FUROS_X) / 2
XH1 = X_ESP0 + MARGEM_X                          # linha dos furos do lado da antena
XH2 = XH1 + ESP_FUROS_X                          # linha dos furos do lado do USB
YH = ESP_FUROS_Y / 2
BORDO_Y = (ESP_LARG - ESP_FUROS_Y) / 2           # do centro do furo ao bordo comprido da placa

# --- Sítio da plaquinha ----------------------------------------------------------------------------
PLQ_X0 = 62.0                                    # ponta virada para o sensor (24 mm depois da placa dele)
PLQ_X1 = PLQ_X0 + PLQ_COMP                       # ponta virada para o ESP32 (18 mm antes da antena)
H_PLQ = 4.5                                      # do fundo à face de baixo: por baixo ficam as soldaduras
FOLGA_PLQ_X, FOLGA_PLQ_Y = 0.4, 0.35             # folga em cada ponta e de cada lado
ASSENTO_PLQ = 2.0                                # o que cada apoio do lado entra por baixo da placa (a
                                                 # primeira fila de soldaduras começa a 2,5 mm da beira)
UNHA = 1.2                                       # o que a unha avança por cima da placa
Y_REBORDO = W / 2 - LABIO_RECUO - LABIO_ESP      # face de dentro do rebordo
Y_REBORDO_FORA = W / 2 - LABIO_RECUO             # face de fora

# --- Torres do ESP32 --------------------------------------------------------------------------------
# A placa pousa pelos quatro cantos: um quarto de anel à volta de cada furo, do lado de fora (para a
# ponta e para o bordo), onde a placa não tem peças. O pé largo fica abaixo dos botões.
ESPIGAO_ESP = 2.6                                # no furo de 3,0: 0,2 de folga de cada lado
PE_ESP = 6.0                                     # diâmetro do pé
ASSENTO_ESP = 2.8                                # raio do quarto de anel onde o canto da placa pousa
ABAIXO_BOTOES = 2.6                              # o pé acaba a esta distância da placa (os botões têm 2,0)
# Dois batentes por baixo das duas peças mais fortes da placa (a tampa de metal do módulo e a tomada
# USB), 0,3 mm abaixo delas: não tocam, só seguram a placa quando se carrega nas fichas dos fios.
ALT_TAMPA, ALT_TOMADA, FOLGA_BATENTE = 3.10, 3.26, 0.3

# --- Torres do sensor -------------------------------------------------------------------------------
ESPIGAO_SEN = 2.1                                # no furo de 2,5: 0,2 de folga de cada lado
TORRE_SEN, PE_SEN, ALT_PE_SEN = 4.6, 8.0, 1.2    # o sensor pousa no anel todo à volta de cada furo


def caixa(x0, x1, y0, y1, z0, z1):
    x0, x1 = min(x0, x1), max(x0, x1)
    y0, y1 = min(y0, y1), max(y0, y1)
    return cq.Workplane('XY').box(x1 - x0, y1 - y0, z1 - z0, centered=False).translate((x0, y0, z0))


def cilindro(x, y, z0, z1, d):
    return cq.Workplane('XY').circle(d / 2).extrude(z1 - z0).translate((x, y, z0))


def prisma(pontos, z0, z1):
    return cq.Workplane('XY').polyline(pontos).close().extrude(z1 - z0).translate((0, 0, z0))


def perfil(pontos, y0, y1):
    """Um perfil desenhado de lado, em (x, z), estendido de y0 a y1."""
    return cq.Workplane('XZ').polyline(pontos).close().extrude(y1 - y0).translate((0, y1, 0))


def espigao(x, y, z0, z1, d):
    """Espigão maciço com a ponta afiada 0,6 mm, para a placa entrar à primeira."""
    corpo = cilindro(x, y, z0, z1 - 0.6, d)
    ponta = cq.Workplane('XY').circle(d / 2).workplane(offset=0.6).circle(d / 2 - 0.45).loft().translate((x, y, z1 - 0.6))
    return corpo.union(ponta)


def furos_esp():
    """(x, y, para que lado fica a ponta da placa, para que lado fica o bordo)"""
    return [(XH1, YH, -1, 1), (XH1, -YH, -1, -1), (XH2, YH, 1, 1), (XH2, -YH, 1, -1)]


def furos_sen(xs=XS):
    return [(xs + sx * SEN_FUROS_X / 2, sy * SEN_FUROS_Y / 2) for sx in (-1, 1) for sy in (-1, 1)]


def torre_esp(x, y, sx, sy):
    z_placa = T + H_ESP
    z_pe = z_placa - ABAIXO_BOTOES
    t = cilindro(x, y, T, z_pe, PE_ESP)
    quarto = cilindro(x, y, z_pe, z_placa, 2 * ASSENTO_ESP).intersect(
        caixa(x, x + sx * 5, y, y + sy * 5, z_pe - 0.1, z_placa + 0.1))
    return t.union(quarto).union(espigao(x, y, z_pe, z_placa + ESP_ESP + SOBRA, ESPIGAO_ESP))


def batentes_esp():
    z_placa = T + H_ESP
    tampa = caixa(X_ESP0 + 9.0, X_ESP0 + 21.5, -5.5, 5.5, T, z_placa - ALT_TAMPA - FOLGA_BATENTE).edges('|Z').fillet(1.5)
    tomada = caixa(X_ESP1 - 5.2, X_ESP1 - 0.6, -3.2, 3.2, T, z_placa - ALT_TOMADA - FOLGA_BATENTE).edges('|Z').fillet(1.0)
    return tampa.union(tomada)


def torre_sen(x, y):
    z_placa = T + H_SEN
    t = cilindro(x, y, T, T + ALT_PE_SEN, PE_SEN).union(cilindro(x, y, T + ALT_PE_SEN, z_placa, TORRE_SEN))
    return t.union(espigao(x, y, z_placa, z_placa + SEN_ESP + SOBRA, ESPIGAO_SEN))


def apoios_plq():
    """O sítio da plaquinha. Pousa em seis apoios: dois de cada lado, colados ao rebordo (entram só
    2 mm por baixo da beira, antes das soldaduras), e dois em cada ponta, por baixo das ilhas
    compridas da beira, que não levam solda. De lado guiam-na quatro ameias do rebordo. Na ponta do
    sensor há duas unhas em rampa: a placa entra inclinada por baixo delas, encosta e baixa-se. Na
    ponta do ESP32 há dois batentes lisos: é aí que vai a gota de cola."""
    z_baixo = T + H_PLQ
    z_cima = z_baixo + PLQ_ESP
    meia = PLQ_LARG / 2
    pecas = []
    for x0 in (PLQ_X0 + 12.0, PLQ_X1 - 18.0):
        for lado in (-1, 1):
            pecas.append(caixa(x0, x0 + 6.0, lado * (meia - ASSENTO_PLQ), lado * (Y_REBORDO + 0.3), T, z_baixo))
            pecas.append(caixa(x0, x0 + 6.0, lado * (meia + FOLGA_PLQ_Y), lado * Y_REBORDO_FORA, z_baixo - 0.2, z_cima + 0.5))
    xs = PLQ_X0 - FOLGA_PLQ_X                      # face do batente da ponta do sensor
    xe = PLQ_X1 + FOLGA_PLQ_X                      # face do batente da ponta do ESP32
    for y in (-13.0, 13.0):
        pecas.append(caixa(xs - 2.6, xs, y - 4, y + 4, T, z_cima + 2.0))
        pecas.append(caixa(xs - 0.1, PLQ_X0 + 2.6, y - 4, y + 4, T, z_baixo))
        pecas.append(perfil([(xs - 0.1, z_cima + 0.1), (xs + UNHA, z_cima + 0.2 + UNHA), (xs + UNHA, z_cima + 2.0),
                             (xs - 0.1, z_cima + 2.0)], y - 4, y + 4))
        pecas.append(caixa(xe, xe + 2.6, y - 4, y + 4, T, z_cima + 1.0))
        pecas.append(caixa(PLQ_X1 - 2.6, xe + 0.1, y - 4, y + 4, T, z_baixo))
    tudo = pecas[0]
    for p in pecas[1:]:
        tudo = tudo.union(p)
    return tudo


def amarra(b, x, meia):
    """Sítio para uma abraçadeira: duas ranhuras no fundo e um rasgo por baixo a uni-las, para a
    abraçadeira passar por baixo sem levantar a base."""
    for lado in (-1, 1):
        b = b.cut(caixa(x, x + 4.0, lado * meia, lado * (meia + 2.8), -1, T + 3))
    return b.cut(caixa(x, x + 4.0, -(meia + 2.8), meia + 2.8, -0.1, 1.5))


def base():
    b = cq.Workplane('XY').box(L, W, T, centered=(False, True, False)).edges('|Z').fillet(RAIO)
    # orelhas de fixação
    for xo in ORELHAS_X:
        for lado in (-1, 1):
            yb = lado * W / 2
            b = b.union(caixa(xo - 7, xo + 7, yb - lado * 1.0, yb + lado * 5.0, 0, T))
            b = b.union(cilindro(xo, yb + lado * 5.0, 0, T, 14.0))
    # rebordo para a tampa
    fora = cq.Workplane('XY').box(L - 2 * LABIO_RECUO, W - 2 * LABIO_RECUO, LABIO_ALT, centered=(False, True, False)) \
        .translate((LABIO_RECUO, 0, T)).edges('|Z').fillet(RAIO - LABIO_RECUO)
    r = LABIO_RECUO + LABIO_ESP
    dentro = cq.Workplane('XY').box(L - 2 * r, W - 2 * r, LABIO_ALT + 2, centered=(False, True, False)) \
        .translate((r, 0, T - 1)).edges('|Z').fillet(RAIO - r)
    b = b.union(fora.cut(dentro))
    # as torres, os batentes e o sítio da plaquinha
    for x, y, sx, sy in furos_esp():
        b = b.union(torre_esp(x, y, sx, sy))
    b = b.union(batentes_esp())
    for x, y in furos_sen():
        b = b.union(torre_sen(x, y))
    b = b.union(apoios_plq())
    # seta em relevo com a palavra PROA: diz só para que lado a caixa aponta (o sítio da caixa é o
    # cubículo da cabine de popa). Aponta para a ponta dos cabos, para o sensor ficar do lado da
    # popa, mais longe do motor. Se no barco tiver de ficar de outra maneira, acerta-se no programa.
    # Fica na ponta dos cabos, ao lado do cabo USB: o meio da base é agora da plaquinha.
    xa = X_ESP1 + BERCO
    x_seta0, x_seta1 = X_ESP1 + 8.0, L - 15.0
    xm = (x_seta0 + x_seta1) / 2
    b = b.union(cq.Workplane('XY').workplane(offset=T).center(xm, 19.0)
                .text('PROA', 7.0, 0.6, font='Arial', kind='bold', halign='center', valign='center'))
    b = b.union(caixa(x_seta0, x_seta1, 11.0, 12.2, T, T + 0.6))
    b = b.union(prisma([(x_seta1, 8.4), (x_seta1 + 9, 11.6), (x_seta1, 14.8)], T, T + 0.6))
    b = b.union(cq.Workplane('XY').workplane(offset=T).center(xm, -17.0)
                .text('C1 v3', 5.0, 0.6, font='Arial', kind='bold', halign='center', valign='center'))
    # berço do cabo USB, com abraçadeira, para a ficha não trabalhar na tomada com o balanço
    z_cabo = T + H_ESP - 1.63                                # eixo da ficha USB (fica por baixo da placa)
    berco = caixa(xa, xa + 4.0, -4.5, 4.5, T, z_cabo - 2.2 + 1.2).edges('|Z').fillet(1.0)
    berco = berco.cut(cq.Workplane('YZ').polyline([(-2.6, 0.1), (0, -1.2), (2.6, 0.1)]).close()
                      .extrude(6).translate((xa - 1, 0, z_cabo - 2.2 + 1.2)))
    b = b.union(berco)
    # furos e rasgos
    for xo in ORELHAS_X:
        for lado in (-1, 1):
            b = b.cut(cilindro(xo, lado * (W / 2 + 5.0), -1, T + 1, 4.3))
    b = amarra(b, xa, 5.0)
    for x in AMARRAS_X:
        b = amarra(b, x, 2.4)
    # marcas: o eixo nas duas pontas, e o sítio do sensor nos dois lados
    b = b.cut(prisma([(-0.1, -1.5), (1.5, 0), (-0.1, 1.5)], -1, T + 1))
    b = b.cut(prisma([(L + 0.1, -1.5), (L - 1.5, 0), (L + 0.1, 1.5)], -1, T + 1))
    for lado in (-1, 1):
        yb = lado * (W / 2 + 0.1)
        b = b.cut(prisma([(XS - 1.5, yb), (XS, yb - lado * 1.6), (XS + 1.5, yb)], -1, T + 1))
    return b


def ensaio(b):
    """Peça de ensaio: os dois bocados da base onde o ESP32 e o sensor assentam, cortados da própria
    base e postos lado a lado. Serve para ver, com as placas verdadeiras, se os espigões entram e se
    as placas pousam bem, antes de imprimir a base inteira."""
    da_esp = b.intersect(caixa(X_ESP0 - 5, X_ESP1 + 5, -17.5, 17.5, -1, 40))
    do_sen = b.intersect(caixa(XS - 16, XS + 16, -13.5, 13.5, -1, 40))
    do_sen = do_sen.translate((X_ESP1 + 5 + 16 + 3 - XS, 0, 0))
    ponte = caixa(X_ESP1 + 4, X_ESP1 + 9, -5, 5, 0, T)
    return da_esp.union(ponte).union(do_sen).translate((-(X_ESP0 - 5), 17.5, 0))


def placa_esp():
    """Maqueta do ESP32 no sítio, de pinos para cima, com tudo o que pode bater: as peças (que ficam
    para baixo), a ficha do cabo USB, os pinos e as fichas dos fios. As posições das peças vêm da
    fotografia do anúncio; ao virar a placa trocam de lado, mas a maqueta é igual dos dois lados."""
    z0 = T + H_ESP                                # face de baixo da placa (a das peças)
    z1 = z0 + ESP_ESP
    pcb = cq.Workplane('XY').box(ESP_COMP, ESP_LARG, ESP_ESP, centered=(False, True, False)) \
        .translate((X_ESP0, 0, z0)).edges('|Z').fillet(2.0)
    for x, y, _, _ in furos_esp():
        pcb = pcb.cut(cilindro(x, y, z0 - 1, z1 + 1, ESP_FURO))
    xp0 = XH1 + ESP_PINO1 - 1.27
    xp1 = xp0 + 15 * 2.54
    baixo = caixa(X_ESP0 + 0.5, X_ESP0 + 6.3, -9.0, 9.0, z0 - 0.8, z0)                        # antena do módulo
    baixo = baixo.union(caixa(X_ESP0 + 6.3, X_ESP0 + 24.2, -8.0, 8.0, z0 - ALT_TAMPA, z0))   # tampa do módulo
    baixo = baixo.union(caixa(X_ESP0 + 25.0, X_ESP1 - 7.0, -11.0, 11.0, z0 - 2.6, z0))       # peças miúdas
    baixo = baixo.union(caixa(X_ESP1 - 6.05, X_ESP1 + 1.3, -4.47, 4.47, z0 - ALT_TOMADA, z0))  # tomada USB-C
    reguas = fichas = None
    for lado in (-1, 1):
        baixo = baixo.union(caixa(XH2 - 2.0, XH2 + 1.1, lado * (YH - 1.7), lado * (YH - 4.4), z0 - 2.0, z0))   # botões
        baixo = baixo.union(caixa(XH2 - 3.6, XH2 - 1.6, lado * (YH - 1.6), lado * (YH + 0.6), z0 - 0.8, z0))  # peça junto ao furo
        yf = lado * ESP_FILAS / 2
        baixo = baixo.union(caixa(xp0, xp1, yf - 0.5, yf + 0.5, z0 - 1.5, z0))                # soldaduras dos pinos
        regua = caixa(xp0, xp1, yf - 1.27, yf + 1.27, z1, z1 + 2.5).union(caixa(xp0, xp1, yf - 0.32, yf + 0.32, z1 + 2.5, z1 + 8.5))
        ficha = caixa(xp0, xp1, yf - 1.27, yf + 1.27, z1 + 2.5, z1 + 16.5)
        reguas = regua if reguas is None else reguas.union(regua)
        fichas = ficha if fichas is None else fichas.union(ficha)
    zc = z0 - 1.63
    usb = caixa(X_ESP1 + 1.3, X_ESP1 + 26.3, -6.2, 6.2, zc - 3.5, zc + 3.5)                   # ficha do cabo USB-C
    return {'pcb': pcb, 'baixo': baixo, 'reguas': reguas, 'fichas': fichas, 'usb': usb}


def placa_sen():
    """Maqueta do sensor: o lado do chip para cima, com os dois pentes de pinos também para cima
    (como o Ivo os soldou); por baixo só as soldaduras dos pinos."""
    z0 = T + H_SEN
    z1 = z0 + SEN_ESP
    pcb = cq.Workplane('XY').box(SEN_COMP, SEN_LARG, SEN_ESP, centered=(True, True, False)) \
        .translate((XS, 0, z0)).edges('|Z').fillet(2.0)
    for x, y in furos_sen():
        pcb = pcb.cut(cilindro(x, y, z0 - 1, z1 + 1, SEN_FURO))
    cima = caixa(XS - 2.6, XS + 2.6, -1.9, 1.9, z1, z1 + 1.1)                          # o chip
    baixo = None
    for s in (-1, 1):
        cima = cima.union(caixa(XS + s * SEN_COMP / 2, XS + s * (SEN_COMP / 2 - 4.3), -3.0, 3.0, z1, z1 + 2.9))  # fichas pequenas
        yf = s * SEN_FUROS_Y / 2
        cima = cima.union(caixa(XS - 7.62, XS + 7.62, yf - 1.27, yf + 1.27, z1, z1 + 2.5))                      # pentes de pinos
        cima = cima.union(caixa(XS - 7.62, XS + 7.62, yf - 0.32, yf + 0.32, z1 + 2.5, z1 + 8.5))
        solda = caixa(XS - 7.25, XS + 7.25, yf - 0.9, yf + 0.9, z0 - 1.0, z0)
        baixo = solda if baixo is None else baixo.union(solda)
    return {'pcb': pcb, 'cima': cima, 'baixo': baixo}


def furo_plq(nome):
    """Centro de um furo da plaquinha no sítio dela: a coluna A do lado do sensor, a fila 1 do lado +y."""
    coluna, fila = ord(nome[0]) - ord('A'), int(nome[1:])
    return PLQ_X0 + PLQ_BEIRA_COLUNA + coluna * 2.54, PLQ_LARG / 2 - PLQ_BEIRA_FILA - (fila - 1) * 2.54


def placa_plq():
    """Maqueta da plaquinha no sítio: a placa, tudo o que pode haver por baixo (o campo dos furos
    inteiro, com 3,5 mm de soldaduras e pontas de fio) e, por cima, o suporte do optoacoplador e as
    fichas dos dez fios. Serve qualquer das duas maneiras de a pousar: os apoios são iguais."""
    z0 = T + H_PLQ
    z1 = z0 + PLQ_ESP
    pcb = cq.Workplane('XY').box(PLQ_COMP, PLQ_LARG, PLQ_ESP, centered=(False, True, False)) \
        .translate((PLQ_X0, 0, z0)).edges('|Z').fillet(1.5)
    campo_x = PLQ_BEIRA_COLUNA - 1.2
    campo_y = PLQ_LARG / 2 - PLQ_BEIRA_FILA + 0.9
    baixo = caixa(PLQ_X0 + campo_x, PLQ_X1 - campo_x, -campo_y, campo_y, z0 - 3.5, z0)
    xa, ya = furo_plq('J3')
    xb, yb = furo_plq('M6')
    cima = caixa(xa - 1.5, xb + 1.5, ya + 1.5, yb - 1.5, z1, z1 + 4.5)                 # suporte do optoacoplador
    for nome in PLQ_FIOS:
        x, y = furo_plq(nome)
        cima = cima.union(caixa(x - 1.27, x + 1.27, y - 1.27, y + 1.27, z1, z1 + 14.0))
    return {'pcb': pcb, 'baixo': baixo, 'cima': cima}


def volume(a, b):
    """Volume em que duas peças se sobrepõem (0 se não se tocam)."""
    try:
        return a.intersect(b).val().Volume()
    except Exception:
        return 0.0


def main():
    saida = sys.argv[1]
    soltas = sys.argv[2] if len(sys.argv) > 2 else None
    os.makedirs(saida, exist_ok=True)
    b = base()
    esp, sen, plq = placa_esp(), placa_sen(), placa_plq()
    ens = ensaio(b)

    cx = b.val().BoundingBox()
    ce = ens.val().BoundingBox()
    print(f'base: {cx.xlen:.1f} x {cx.ylen:.1f} x {cx.zlen:.1f} mm, {b.val().Volume() / 1000:.1f} cm3 de plástico maciço')
    print(f'ensaio: {ce.xlen:.1f} x {ce.ylen:.1f} x {ce.zlen:.1f} mm, {ens.val().Volume() / 1000:.2f} cm3')
    print(f'ESP32: de x={X_ESP0:.2f} a {X_ESP1:.2f}; furos em x={XH1:.2f} e {XH2:.2f}, y=±{YH:.3f}; face de baixo a {H_ESP} mm do fundo')
    print(f'sensor: centro em x={XS}; furos em x={XS - SEN_FUROS_X / 2:.2f} e {XS + SEN_FUROS_X / 2:.2f}, y=±{SEN_FUROS_Y / 2:.2f}; face de baixo a {H_SEN} mm do fundo')
    print(f'plaquinha: de x={PLQ_X0:.1f} a {PLQ_X1:.1f}, y=±{PLQ_LARG / 2:.1f}; face de baixo a {H_PLQ} mm do fundo; '
          f'o rebordo fica a ±{Y_REBORDO:.1f}')
    print(f'do centro do sensor à tampa de metal do módulo do ESP32: {X_ESP0 + 6.3 - XS:.1f} mm; '
          f'à beira da plaquinha: {PLQ_X0 - XS:.1f} mm; à primeira peça dela (coluna D): {furo_plq("D1")[0] - XS:.1f} mm')
    print(f'da plaquinha à antena do ESP32: {X_ESP0 - PLQ_X1:.1f} mm; da ficha do cabo USB ao berço: {BERCO - 26.3:.1f} mm; '
          f'do berço à ponta da base: {L - (X_ESP1 + BERCO + 4.0):.1f} mm')

    # --- verificações: nada pode bater em nada -----------------------------------------------------
    falhas = 0
    pares = [('placa do ESP32', esp['pcb']), ('peças de baixo do ESP32', esp['baixo']), ('pinos do ESP32', esp['reguas']),
             ('fichas dos fios no ESP32', esp['fichas']), ('ficha do cabo USB', esp['usb']), ('placa do sensor', sen['pcb']),
             ('peças de cima do sensor', sen['cima']), ('soldaduras de baixo do sensor', sen['baixo']),
             ('plaquinha', plq['pcb']), ('soldaduras de baixo da plaquinha', plq['baixo']),
             ('peças e fichas de cima da plaquinha', plq['cima'])]
    for nome, peca in pares:
        v = volume(b, peca)
        if v > 1e-4:
            falhas += 1
            print(f'  BATE: a base com {nome}: {v:.3f} mm3')
    # a plaquinha encostada a cada uma das pontas e a cada um dos lados também não pode bater
    for nome, dx, dy in (('à ponta do sensor', -FOLGA_PLQ_X, 0), ('à ponta do ESP32', FOLGA_PLQ_X, 0),
                         ('a um lado', 0, FOLGA_PLQ_Y), ('ao outro lado', 0, -FOLGA_PLQ_Y)):
        v = volume(b, plq['pcb'].translate((dx * 0.98, dy * 0.98, 0)))
        if v > 1e-4:
            falhas += 1
            print(f'  BATE: a plaquinha encostada {nome}: {v:.3f} mm3')
    # as placas têm de pousar: a face de baixo de cada uma toca nos assentos (área de contacto)
    for nome, peca, minimo in (('ESP32', esp['pcb'], 8), ('sensor', sen['pcb'], 8), ('plaquinha', plq['pcb'], 60)):
        fatia = b.intersect(peca.translate((0, 0, -0.05)))          # a placa descida 0,05 mm
        area = fatia.val().Volume() / 0.05
        print(f'  {nome}: pousa em {area:.1f} mm2 de assento')
        if area < minimo:
            falhas += 1
            print(f'  FALHA: o {nome} quase não tem onde pousar')
    # a plaquinha não pode sair para cima pela ponta das unhas: levantada 1,5 mm, tem de bater nelas
    presa = volume(b, plq['pcb'].translate((0, 0, 1.5)))
    print(f'  plaquinha levantada 1,5 mm: bate nas unhas em {presa:.2f} mm3' + ('' if presa > 0.05 else '  FALHA: as unhas não a seguram'))
    if presa <= 0.05:
        falhas += 1
    print(f'folga do espigão nos furos: ESP32 {(ESP_FURO - ESPIGAO_ESP) / 2:.2f} mm de cada lado; sensor {(SEN_FURO - ESPIGAO_SEN) / 2:.2f} mm')
    print(f'espigão acima da placa, para a cola: {SOBRA} mm; espigão do ESP32 livre abaixo da placa: {ABAIXO_BOTOES} mm, encostado ao quarto de anel')
    print(f'do espigão ao botão mais próximo: {1.7 - ESPIGAO_ESP / 2:.2f} mm; do pé da torre ao botão, em altura: {ABAIXO_BOTOES - 2.0:.1f} mm')
    print(f'da ficha do cabo USB ao fundo: {H_ESP - 1.63 - 3.5:.2f} mm; dos batentes às peças: {FOLGA_BATENTE} mm')
    print(f'do apoio do sensor à soldadura mais próxima: {3.81 - TORRE_SEN / 2 - 0.9:.2f} mm')
    print(f'plaquinha: folga de {FOLGA_PLQ_X} mm em cada ponta e de {FOLGA_PLQ_Y} mm de cada lado; os apoios do lado entram '
          f'{ASSENTO_PLQ} mm por baixo da beira (a primeira fila de soldaduras começa a {PLQ_BEIRA_FILA - 0.9:.2f} mm); '
          f'as unhas avançam {UNHA - FOLGA_PLQ_X:.1f} mm por cima dela com a placa a meio, {UNHA:.1f} mm com ela encostada')
    print('VERIFICAÇÃO: ' + ('tudo livre' if falhas == 0 else f'{falhas} problema(s)'))

    cq.exporters.export(b, os.path.join(saida, 'caixa1-base.step'))
    cq.exporters.export(b, os.path.join(saida, 'caixa1-base.stl'), tolerance=0.02, angularTolerance=0.2)
    cq.exporters.export(ens, os.path.join(saida, 'caixa1-ensaio.stl'), tolerance=0.01, angularTolerance=0.15)
    if soltas:
        os.makedirs(soltas, exist_ok=True)
        tudo = {'base': b, 'ensaio': ens, 'esp_pcb': esp['pcb'], 'esp_baixo': esp['baixo'], 'esp_reguas': esp['reguas'],
                'esp_usb': esp['usb'], 'sen_pcb': sen['pcb'], 'sen_cima': sen['cima'],
                'plq_pcb': plq['pcb'], 'plq_cima': plq['cima']}
        for nome, peca in tudo.items():
            cq.exporters.export(peca, os.path.join(soltas, nome + '.stl'), tolerance=0.02, angularTolerance=0.2)
        # o cabo USB, só para as imagens: da ficha, pelo berço, para fora da caixa
        zc = T + H_ESP - 1.63
        with open(os.path.join(soltas, 'cabo.json'), 'w', encoding='utf-8') as f:
            json.dump({'usb': [(X_ESP1 + 24.0, 0, zc), (X_ESP1 + BERCO + 2.0, 0, zc), (L + 18.0, 0, zc)],
                       'esp': [X_ESP0, X_ESP1], 'plaquinha': [PLQ_X0, PLQ_X1], 'sensor': XS, 'comprimento': L}, f)
    return 1 if falhas else 0


if __name__ == '__main__':
    sys.exit(main())
