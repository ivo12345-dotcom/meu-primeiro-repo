# Caixa 1: o berço da plaquinha azul B (a da rede do piloto automático), para imprimir. 10/12/2026.
#
# Pedido do Ivo: ter o sítio da plaquinha pronto antes de ir para o barco. É uma peça à parte, pequena,
# que se aparafusa (ou cola) ao lado da caixa 1, do lado do ESP32 (longe do sensor da bússola): assim
# não é preciso tirar nenhuma placa da base que já está montada e a funcionar.
#
# Leva:
#   - a plaquinha (WCMCU-230) de pinos para cima, enfiada em dois espigões pelos dois furos, como na
#     caixa 2 (as mesmas medidas, de caixa2_base.py); um apoio por baixo, junto aos pinos, aguenta a
#     força de meter as fichas dos fios;
#   - um berço para o cabo que vem da rede do piloto, com o sítio de uma abraçadeira: quem aguenta os
#     puxões é o cabo no berço, não os três fios finos nos pinos;
#   - dois furos para parafusos de LATÃO (o aço engana a bússola), ou fita de dupla face por baixo.
#
#   python caixa1_piloto.py <pasta de saída> [pasta para as peças soltas de verificação]
#
# Escreve caixa1-piloto.stl/.step e verifica que nada bate em nada. Precisa do cadquery.
# Medidas (mm). x ao comprido (0 na ponta da plaquinha), y ao través (0 no eixo), z para cima.
import os
import sys

import cadquery as cq

import caixa1_base as c1
import caixa2_base as c2

sys.stdout.reconfigure(encoding='utf-8')

caixa, cilindro, espigao = c1.caixa, c1.cilindro, c1.espigao
MOD_X, MOD_Y, MOD_ESP = c2.MOD_X, c2.MOD_Y, c2.MOD_ESP
MOD_FUROS, MOD_FURO_BORDO, MOD_FURO_PINOS = c2.MOD_FUROS, c2.MOD_FURO_BORDO, c2.MOD_FURO_PINOS
ESPIGAO_MOD, TORRE_MOD, SOBRA = c2.ESPIGAO_MOD, c2.TORRE_MOD, c2.SOBRA

L, W, T = 58.0, 30.0, 3.0                        # comprimento, largura, espessura do fundo
RAIO = 4.0
H_MOD = 4.0                                      # do fundo à face de baixo da plaquinha (as soldas têm 1,5)
X_MOD0 = 5.0                                     # o bordo dos furos da plaquinha
X_FUROS = X_MOD0 + MOD_FURO_BORDO
X_PINOS = X_FUROS + MOD_FURO_PINOS
APOIO = (X_FUROS + 4.2, X_PINOS - 2.2)           # apoio por baixo da plaquinha, entre os furos e as soldas
FOLGA_APOIO = 0.2                                # fica este bocadinho abaixo: só toca quando se carrega
X_PARAFUSOS, Y_PARAFUSOS = 27.5, 10.0            # os dois furos de fixação
FURO_PARAFUSO, CABECA = 3.6, 7.5                 # parafuso de latão de 3 ou 3,5 mm
CABO = 6.0                                       # diâmetro do cabo da rede do piloto (o fino, de derivação)
FOLGA_CABO = 0.5
X_BERCO = (36.0, 39.0, 50.0, 53.0)               # as duas paredes do berço do cabo
X_ABRACADEIRA = 42.5                             # onde começa a ranhura da abraçadeira (4 mm ao comprido)
Z_CABO = T + 1.0 + CABO / 2                      # eixo do cabo: fica 1 mm acima do fundo


def furos_mod():
    return [(X_FUROS, s * MOD_FUROS / 2) for s in (-1, 1)]


def base():
    b = cq.Workplane('XY').box(L, W, T, centered=(False, True, False)).edges('|Z').fillet(RAIO)
    # a plaquinha: duas torres com espigão e o apoio junto aos pinos
    for x, y in furos_mod():
        z = T + H_MOD
        b = b.union(cilindro(x, y, T, z, TORRE_MOD)).union(espigao(x, y, z, z + MOD_ESP + SOBRA, ESPIGAO_MOD))
    b = b.union(caixa(APOIO[0], APOIO[1], -MOD_Y / 2 + 0.5, MOD_Y / 2 - 0.5, T, T + H_MOD - FOLGA_APOIO))
    # o berço do cabo: duas paredes com meia-cana
    r = (CABO + FOLGA_CABO) / 2
    for x0, x1 in (X_BERCO[0:2], X_BERCO[2:4]):
        parede = caixa(x0, x1, -(r + 2.4), r + 2.4, T, Z_CABO + 0.6)
        cana = cq.Workplane('YZ').circle(r).extrude(x1 - x0 + 2).translate((x0 - 1, 0, Z_CABO))
        b = b.union(parede.cut(cana).cut(caixa(x0 - 1, x1 + 1, -r, r, Z_CABO, Z_CABO + 5)))
    # a abraçadeira do cabo: uma ranhura de cada lado dele e um rasgo por baixo a uni-las
    b = c2.abraca(b, X_ABRACADEIRA, -(r + 0.4 + c2.RANHURA_Y), r + 0.4 + c2.RANHURA_Y)
    # os furos dos parafusos, com rebaixo para a cabeça não ficar de fora
    for s in (-1, 1):
        b = b.cut(cilindro(X_PARAFUSOS, s * Y_PARAFUSOS, -1, T + 1, FURO_PARAFUSO))
        b = b.cut(cilindro(X_PARAFUSOS, s * Y_PARAFUSOS, T - 1.2, T + 1, CABECA))
    # o nome, em baixo-relevo, entre a plaquinha e os parafusos
    nome = cq.Workplane('XY').text('PILOTO', 4.2, 0.6, kind='bold', halign='center', valign='center') \
        .rotate((0, 0, 0), (0, 0, 1), 90).translate((X_PINOS + 5.2, 0, T - 0.6))
    return b.cut(nome)


def placa_mod():
    """Maqueta da plaquinha no sítio: os pinos e as fichas dos fios para cima, as soldas para baixo."""
    z0 = T + H_MOD
    z1 = z0 + MOD_ESP
    pcb = caixa(X_MOD0, X_MOD0 + MOD_X, -MOD_Y / 2, MOD_Y / 2, z0, z1)
    for x, y in furos_mod():
        pcb = pcb.cut(cilindro(x, y, z0 - 1, z1 + 1, c2.MOD_FURO))
    cima = caixa(X_PINOS - 1.27, X_PINOS + 1.27, -7.62, 7.62, z1, z1 + 2.5)
    cima = cima.union(caixa(X_PINOS - 0.32, X_PINOS + 0.32, -7.62, 7.62, z1 + 2.5, z1 + 8.5))
    cima = cima.union(caixa(X_FUROS + 3.0, X_FUROS + 7.0, -2.5, 2.5, z1, z1 + 1.6))
    fichas = caixa(X_PINOS - 1.27, X_PINOS + 1.27, -7.62, 7.62, z1 + 2.5, z1 + 16.5)
    baixo = caixa(X_PINOS - 0.9, X_PINOS + 0.9, -7.25, 7.25, z0 - 1.5, z0)
    return {'pcb': pcb, 'cima': cima, 'fichas': fichas, 'baixo': baixo}


def cabo():
    return cq.Workplane('YZ').circle(CABO / 2).extrude(L - X_BERCO[0] + 12).translate((X_BERCO[0] - 2, 0, Z_CABO))


def volume_comum(a, b):
    try:
        return a.intersect(b).val().Volume()
    except Exception:
        return 0.0


def main():
    saida = sys.argv[1]
    soltas = sys.argv[2] if len(sys.argv) > 2 else None
    os.makedirs(saida, exist_ok=True)
    b = base()
    mod = placa_mod()
    fio = cabo()
    # nada bate em nada: a placa pousa nas torres e os espigões passam pelos furos dela sem lhe tocar
    falhas = []
    for nome, peca in (('placa', mod['pcb']), ('pinos e chip', mod['cima']), ('fichas dos fios', mod['fichas']), ('soldas', mod['baixo'])):
        v = volume_comum(b, peca)
        if v > 0.01:
            falhas.append(f'{nome} bate na base ({v:.3f} mm³)')
    v = volume_comum(b, fio)
    if v > 0.01:
        falhas.append(f'o cabo bate no berço ({v:.3f} mm³)')
    caixa_total = b.val().BoundingBox()
    print(f'peça: {caixa_total.xlen:.1f} x {caixa_total.ylen:.1f} x {caixa_total.zlen:.1f} mm; volume {b.val().Volume() / 1000:.2f} cm³')
    print(f'plaquinha: de x={X_MOD0:.2f} a {X_MOD0 + MOD_X:.2f}; furos em x={X_FUROS:.2f}, y=±{MOD_FUROS / 2:.2f}; pinos em x={X_PINOS:.2f}; face de baixo a {H_MOD} mm do fundo')
    print(f'apoio junto aos pinos: de x={APOIO[0]:.2f} a {APOIO[1]:.2f}, {FOLGA_APOIO} mm abaixo da placa; das soldas ao apoio: {X_PINOS - 0.9 - APOIO[1]:.2f} mm')
    print(f'cabo de {CABO} mm no berço (meia-cana de {CABO + FOLGA_CABO} mm), eixo a {Z_CABO - T:.1f} mm do fundo; parafusos em x={X_PARAFUSOS}, y=±{Y_PARAFUSOS}')
    if not b.val().isValid() or len(b.solids().vals()) != 1:
        falhas.append(f'a peça não é um sólido só ({len(b.solids().vals())})')
    if falhas:
        print('FALHOU: ' + '; '.join(falhas))
        sys.exit(1)
    cq.exporters.export(b, os.path.join(saida, 'caixa1-piloto.stl'), tolerance=0.02, angularTolerance=0.1)
    cq.exporters.export(b, os.path.join(saida, 'caixa1-piloto.step'))
    if soltas:
        os.makedirs(soltas, exist_ok=True)
        for nome, peca in {'piloto_base': b, 'piloto_pcb': mod['pcb'], 'piloto_cima': mod['cima'], 'piloto_fichas': mod['fichas'],
                           'piloto_baixo': mod['baixo'], 'piloto_cabo': fio}.items():
            cq.exporters.export(peca, os.path.join(soltas, nome + '.stl'), tolerance=0.02, angularTolerance=0.1)
    print('está bem: nada bate em nada')


if __name__ == '__main__':
    main()
