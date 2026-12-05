# Tira as imagens da base da caixa 2 (versão 2) a partir das peças soltas que o caixa2_base.py escreve.
#
#   python caixa2_imagens.py <pasta das peças soltas> <pasta de saída>
#
# Precisa do vtk. As placas, os relés e o conversor aparecem só para se ver o conjunto; não se imprimem.
# Os fios não se desenham (só o princípio do cabo USB do conversor). Ao lado de cada imagem fica um
# .json com o sítio, em pixels, de cada coisa, para as legendas da folha (caixa2_base_folha.py).
import json
import os
import sys

import caixa1_imagens as c1

c1.CORES.update({
    'mod_pcb': (0.10, 0.22, 0.60), 'mod_cima': (0.18, 0.18, 0.20), 'mod_baixo': (0.80, 0.12, 0.10),
    'rele_pcb': (0.09, 0.10, 0.11), 'rele_bornes': (0.22, 0.62, 0.42), 'rele_corpo': (0.22, 0.50, 0.82),
    'rele_miudas': (0.27, 0.27, 0.29), 'conv_corpo': (0.17, 0.17, 0.19), 'conv_orelhas': (0.17, 0.17, 0.19),
})
PLACAS = ['esp_pcb', 'esp_baixo', 'esp_reguas', 'esp_usb', 'mod_pcb', 'mod_cima', 'mod_baixo',
          'rele_pcb', 'rele_bornes', 'rele_corpo', 'rele_miudas', 'conv_corpo', 'conv_orelhas']


def main():
    pecas, saida = sys.argv[1], sys.argv[2]
    os.makedirs(saida, exist_ok=True)
    with open(os.path.join(pecas, 'sitios.json'), encoding='utf-8') as f:
        sitios = json.load(f)
    marcas = {nome: p for nome, p in sitios.items() if isinstance(p, list) and len(p) == 3 and not isinstance(p[0], list)}
    for i, p in enumerate(sitios['ataduras_conv']):
        marcas[f'atadura_conv{i}'] = p
    meio = sitios['comprimento'] / 2

    def conjunto():
        cabo = c1.tubo([(86.0, 13.5, 7.4), (93.0, 13.5, 7.6), (99.0, 13.3, 10.0), (105.0, 13.0, 11.5), (112.5, 12.8, 11.0)],
                       2.0, (0.30, 0.31, 0.33))
        return [c1.ator(pecas, n) for n in ['base'] + PLACAS] + [cabo]

    # 1. o conjunto montado, visto do lado dos relés
    c1.imagem(os.path.join(saida, 'caixa2-conjunto.png'), conjunto(), olho=(meio, -300, 265), alvo=(meio, 2, 8), marcas=marcas)
    # 2. só a base, como sai da impressora
    c1.imagem(os.path.join(saida, 'caixa2-base.png'), [c1.ator(pecas, 'base')], olho=(meio, -300, 265), alvo=(meio, 2, 8), marcas=marcas)
    # 3. por cima, para se ver onde fica cada coisa
    c1.imagem(os.path.join(saida, 'caixa2-por-cima.png'), conjunto(), olho=(meio, -1, 600), alvo=(meio, 0, 0), altura=640,
              angulo=10.5, cima=(0, 1, 0), marcas=marcas)


if __name__ == '__main__':
    main()
