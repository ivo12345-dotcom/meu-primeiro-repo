"""As marcas (faróis, luzes, boias, balizas, pedras, destroços) e os molhes da carta do ecrã, a partir do
OpenStreetMap (as etiquetas seamark:* do OpenSeaMap), para signalk-arlequin-rota/dados/carta-marcas.json.gz.

Os dados vêm do Overpass (https://overpass-api.de/api/interpreter) para uma pasta FORA do repositório
(Documents/dados-osm/marcas-AAAAMMDD), na caixa da costa continental (36,8°–42,2° N × 10,5°–6,9° W):

    nós:     node["seamark:type"](36.8,-10.5,42.2,-6.9); out;
    linhas:  ( way["man_made"~"^(breakwater|groyne|pier)$"](…); way["seamark:type"](…); ); out tags geom;
    faróis:  ( node["man_made"="lighthouse"](…); way["man_made"="lighthouse"](…); ); out body center;
             (muitos faróis de costa, como o do Cabo da Roca, só lá estão como edifício, sem seamark:type)

Depois, no portátil (os ficheiros descarregados são dados de fora: o Python corre isolado, com -I):

    cd software/ferramentas/costa
    python -I marcas.py --nos PASTA/marcas-nos.json --linhas PASTA/molhes-linhas.json --farois PASTA2/farois.json
    python -m pytest -q                  # os testes, com elementos inventados

O ficheiro escrito: { fonte, marcas: [{ t, lat, lon, nome?, sigla?, imp, cor? }], molhes: [[[lat, lon], …], …] }
  t:     farol | luz | boia | baliza | pedra | destroco | obstrucao (os símbolos que o ecrã sabe desenhar);
  sigla: a da luz, como na carta: "Fl(3)R 15s 22m 14M" (a luz branca não leva letra);
  imp:   0 os faróis de costa (light_major, ou 15 M ou mais de alcance); 1 os outros faróis (edifícios com
         nome e artigo na Wikipédia), as luzes dos portos com nome e 5 M ou mais de alcance, as marcas de perigo
         (cardinais, perigo isolado, águas seguras), as pedras, os destroços e as obstruções; 2 o resto;
  cor:   a das boias e balizas (vermelha | verde | amarela | preta);
  molhes: os molhes, esporões e cais que estão no mar ou a menos de 30 m da costa (a terra da carta,
         carta-terra.geojson.gz, diz onde é o mar): os dos lagos e dos rios acima da costa do OSM ficam de fora.

NÃO É UMA CARTA OFICIAL: é o que os voluntários do OpenStreetMap lá puseram; há marcas que faltam, outras
fora do sítio e luzes que mudaram. © OpenStreetMap contributors, licença ODbL.
"""

import argparse
import gzip
import json
import math
import re
import sys
from pathlib import Path

# com `python -I` a pasta do programa não entra sozinha no caminho dos módulos
sys.path.insert(0, str(Path(__file__).resolve().parent))

import numpy as np  # noqa: E402
import shapely  # noqa: E402
from shapely.geometry import LineString, shape  # noqa: E402

from utm import de_utm, para_utm  # noqa: E402

SAIDA = Path(__file__).resolve().parents[2] / 'signalk-arlequin-rota' / 'dados'
FICHEIRO = 'carta-marcas.json.gz'
TERRA = 'carta-terra.geojson.gz'
JUNTO_AO_MAR_M = 30.0      # um molhe conta se estiver no mar ou a menos disto da costa
SIMPLIFICAR_M = 2.0
COMPRIMENTO_MIN_M = 5.0    # abaixo disto não se vê
MESMO_FAROL_M = 60.0       # um farol que vem como nó e como edifício é o mesmo
ALCANCE_PORTO_M = 5.0      # milhas: uma luz de porto com nome e este alcance vê-se mais longe
ALCANCE_COSTA_M = 15.0     # milhas: daqui para cima é um farol de costa
# "Farol do Cabo da Roca" → "Cabo da Roca" (os farolins ficam com o nome inteiro)
PREFIXO_FAROL = re.compile(r'^Faro[l]? (?:d[aeo]s? )?(?=\S)', re.I)
ANTIGO = re.compile(r'\b(vello|viejo|velho|antigo)\b', re.I)

TIPOS = {
    'light_major': 'farol', 'light_minor': 'luz', 'light_vessel': 'farol', 'light_float': 'luz',
    'rock': 'pedra', 'wreck': 'destroco', 'obstruction': 'obstrucao',
}
CORES = {'red': 'vermelha', 'green': 'verde', 'yellow': 'amarela', 'black': 'preta', 'orange': 'amarela', 'amber': 'amarela'}
LETRAS = {'white': 'W', 'red': 'R', 'green': 'G', 'yellow': 'Y', 'amber': 'Y', 'orange': 'Y', 'blue': 'Bu', 'violet': 'Vi'}
# IALA A (a nossa): bombordo encarnado, estibordo verde
LADOS = {'port': 'vermelha', 'starboard': 'verde', 'preferred_channel_starboard': 'vermelha', 'preferred_channel_port': 'verde'}
# o que as marcas de perigo sem nome dizem de si: (nome, cor)
PERIGOS = {'cardinal': ('Cardinal', 'preta'), 'isolated_danger': ('Perigo isolado', 'preta'), 'safe_water': ('Águas seguras', 'vermelha')}
PONTOS_CARDEAIS = {'north': 'N', 'south': 'S', 'east': 'E', 'west': 'W'}
MOLHES = ('breakwater', 'groyne', 'pier')


def _numero(texto):
    """'4.0' → 4.0; 'x', None → None."""
    try:
        v = float(str(texto).strip().replace(',', '.'))
    except (TypeError, ValueError):
        return None
    return v if math.isfinite(v) else None


def _curto(v):
    """4.0 → '4'; 2.5 → '2.5'."""
    return str(int(v)) if float(v).is_integer() else f'{v:g}'


def _luzes(tags):
    """As luzes de uma marca: a simples (seamark:light:*) ou, se a tem repartida, os setores (seamark:light:N:*),
    pela ordem deles."""
    simples, setores = {}, {}
    for k, v in tags.items():
        m = re.fullmatch(r'seamark:light:(?:(\d+):)?([a-z_]+)', k)
        if not m:
            continue
        (setores.setdefault(int(m.group(1)), {}) if m.group(1) else simples)[m.group(2)] = v
    return [setores[n] for n in sorted(setores)] if setores else ([simples] if simples else [])


def sigla(tags):
    """A sigla da luz como na carta: carácter, grupo, cores (a branca sozinha não se escreve), período, altura
    e alcance (o maior dos setores): 'Fl(3)R 15s 22m 14M'. Sem carácter conhecido, ''."""
    luzes = _luzes(tags or {})
    com_caracter = [l for l in luzes if str(l.get('character', '')).strip()]
    if not com_caracter:
        return ''
    primeira = com_caracter[0]
    caracter = str(primeira['character']).strip()
    grupo = str(primeira.get('group', '')).strip()
    letras = []
    for l in luzes:
        for cor in str(l.get('colour', '')).split(';'):
            letra = LETRAS.get(cor.strip().lower())
            if letra and letra not in letras:
                letras.append(letra)
    cores = '' if letras == ['W'] else ''.join(letras)
    cabeca = caracter + (f'({grupo})' if grupo else '')
    if cores:
        cabeca += cores if grupo else f' {cores}'

    def primeiro(chave):
        for l in luzes:
            v = _numero(l.get(chave))
            if v is not None and v > 0:
                return v
        return None

    partes = [cabeca]
    periodo, altura = primeiro('period'), primeiro('height')
    alcances = [v for v in (_numero(l.get('range')) for l in luzes) if v is not None and v > 0]
    if periodo is not None:
        partes.append(f'{_curto(periodo)}s')
    if altura is not None:
        partes.append(f'{_curto(altura)}m')
    if alcances:
        partes.append(f'{_curto(max(alcances))}M')
    return ' '.join(partes)


def _posicao(el):
    """(lat, lon) de um nó, ou o meio da caixa de uma linha (out geom / out center); None sem posição."""
    if _numero(el.get('lat')) is not None and _numero(el.get('lon')) is not None:
        return float(el['lat']), float(el['lon'])
    centro = el.get('center')
    if isinstance(centro, dict) and _numero(centro.get('lat')) is not None and _numero(centro.get('lon')) is not None:
        return float(centro['lat']), float(centro['lon'])
    pts = [(p['lat'], p['lon']) for p in el.get('geometry') or []
           if isinstance(p, dict) and _numero(p.get('lat')) is not None and _numero(p.get('lon')) is not None]
    if not pts:
        return None
    lats, lons = [p[0] for p in pts], [p[1] for p in pts]
    return (min(lats) + max(lats)) / 2, (min(lons) + max(lons)) / 2


def _cor(tags, tipo, familia):
    """A cor de uma boia ou baliza: a primeira da etiqueta (a de fora); sem ela, a do lado ou a da família."""
    primeira = str(tags.get(f'seamark:{tipo}:colour', '')).split(';')[0].strip().lower()
    if familia in PERIGOS:
        return PERIGOS[familia][1]
    if primeira in CORES:
        return CORES[primeira]
    if familia == 'lateral':
        return LADOS.get(str(tags.get(f'seamark:{tipo}:category', '')).strip().lower())
    if familia == 'special_purpose':
        return 'amarela'
    return None


def marca(el):
    """Um elemento do OSM → a marca da carta ({ t, lat, lon, nome?, sigla?, imp, cor? }), ou None se não é
    marca de navegação (portos, comportas, amarrações, guindastes…) ou não tem posição."""
    tags = el.get('tags') if isinstance(el, dict) else None
    if not isinstance(tags, dict):
        return None
    tipo = str(tags.get('seamark:type', '')).strip()
    m = re.fullmatch(r'(buoy|beacon)_(lateral|cardinal|isolated_danger|safe_water|special_purpose|installation)', tipo)
    t = ('boia' if m.group(1) == 'buoy' else 'baliza') if m else TIPOS.get(tipo)
    nome = str(tags.get('seamark:name') or tags.get('name') or '').strip()
    alcance = max((v for v in (_numero(l.get('range')) for l in _luzes(tags)) if v is not None), default=0)
    # os faróis que o OSM só tem como edifício (man_made=lighthouse), com ou sem etiquetas de luz
    if tags.get('man_made') == 'lighthouse' and not m:
        if str(tags.get('disused', '')).strip().lower() == 'yes' or 'disused:man_made' in tags or ANTIGO.search(nome):
            return None
        conhecido = bool(nome) and ('wikidata' in tags or 'wikipedia' in tags)
        if t is None:
            t = 'farol' if conhecido or alcance >= ALCANCE_COSTA_M else 'luz'
        elif t == 'luz' and conhecido:
            t = 'farol'
    if not t:
        return None
    pos = _posicao(el)
    if pos is None:
        return None
    if t in ('farol', 'luz'):
        nome = PREFIXO_FAROL.sub('', nome)
    familia = m.group(2) if m else None
    if not nome and familia in PERIGOS:
        nome = PERIGOS[familia][0]
        if familia == 'cardinal':
            ponto = PONTOS_CARDEAIS.get(str(tags.get(f'seamark:{tipo}:category', '')).strip().lower())
            nome = f'{nome} {ponto}' if ponto else nome
    s = sigla(tags)
    if t == 'farol':
        imp = 0 if tipo in ('light_major', 'light_vessel') or alcance >= ALCANCE_COSTA_M else 1
    elif t == 'luz':
        imp = 1 if nome and alcance >= ALCANCE_PORTO_M else 2
    elif t in ('pedra', 'destroco', 'obstrucao') or familia in PERIGOS:
        imp = 1
    else:
        imp = 2
    out = {'t': t, 'lat': round(pos[0], 5), 'lon': round(pos[1], 5)}
    if nome:
        out['nome'] = nome
    if s:
        out['sigla'] = s
    out['imp'] = imp
    if m:
        cor = _cor(tags, tipo, familia)
        if cor:
            out['cor'] = cor
    return out


def _metros(lat, lon):
    x, y = para_utm(np.asarray(lat, dtype=float), np.asarray(lon, dtype=float))
    return np.column_stack([x, y])


def _terra_em_metros(terra):
    """A terra (shapely, em lon/lat) → em metros (UTM 29N)."""
    return shapely.transform(terra, lambda xy: np.column_stack(para_utm(xy[:, 1], xy[:, 0])))


def _molhe(el, terra_m, costa_m):
    """Uma linha do OSM (molhe, esporão ou cais) → [[lat, lon], …] simplificada, ou None se não é molhe, se é
    curta demais ou se está longe do mar (com a terra dada)."""
    tags = el.get('tags') if isinstance(el, dict) else None
    if not isinstance(tags, dict) or tags.get('man_made') not in MOLHES:
        return None
    pts = [(float(p['lat']), float(p['lon'])) for p in el.get('geometry') or []
           if isinstance(p, dict) and _numero(p.get('lat')) is not None and _numero(p.get('lon')) is not None]
    if len(pts) < 2:
        return None
    xy = _metros([p[0] for p in pts], [p[1] for p in pts])
    l = LineString(xy)
    if l.length < COMPRIMENTO_MIN_M:
        return None
    if terra_m is not None and shapely.covers(terra_m, l) and not shapely.dwithin(l, costa_m, JUNTO_AO_MAR_M):
        return None
    s = np.asarray(l.simplify(SIMPLIFICAR_M, preserve_topology=False).coords)
    lat, lon = de_utm(s[:, 0], s[:, 1])
    return [[round(float(a), 5), round(float(b), 5)] for a, b in zip(lat, lon)]


def _perto(a, b, metros):
    pa, pb = _metros([a['lat']], [a['lon']])[0], _metros([b['lat']], [b['lon']])[0]
    return math.hypot(pa[0] - pb[0], pa[1] - pb[1]) < metros


def converter(nos, linhas, terra=None):
    """Os elementos do Overpass (nós e linhas) → { marcas, molhes }. `terra`: a terra em lon/lat (shapely), para
    deixar de fora os molhes longe do mar; sem ela vão todos.
    O mesmo elemento (que vem em dois ficheiros) entra uma vez. Um farol que vem como edifício (uma linha, ou
    man_made=lighthouse) junta-se à luz que já lá está a menos de 60 m: fica um só, farol, com o nome e a
    sigla que houver. As luzes vizinhas que são nós soltos (as duas de uma doca) ficam as duas."""
    lista, vistos = [], set()
    for el in [*(nos or []), *(linhas or [])]:
        x = marca(el)
        if not x:
            continue
        chave = (el.get('type'), el.get('id'))
        if chave[1] is not None:
            if chave in vistos:
                continue
            vistos.add(chave)
        luz = x['t'] in ('farol', 'luz')
        if el.get('type') != 'node' or el['tags'].get('man_made') == 'lighthouse':
            igual = next((y for y in lista if (y['t'] in ('farol', 'luz') if luz else y['t'] == x['t']) and _perto(x, y, MESMO_FAROL_M)), None)
            if igual is not None:
                if luz:
                    if x['t'] == 'farol':
                        igual['t'] = 'farol'
                    igual['imp'] = min(igual['imp'], x['imp'])
                    for k in ('nome', 'sigla'):
                        if k in x and k not in igual:
                            igual[k] = x[k]
                continue
        lista.append(x)
    # as chaves sempre pela mesma ordem (o nome e a sigla podem ter chegado depois)
    lista = [{k: x[k] for k in ('t', 'lat', 'lon', 'nome', 'sigla', 'imp', 'cor') if k in x} for x in lista]
    lista.sort(key=lambda x: (x['imp'], -x['lat'], x['lon']))
    terra_m = costa_m = None
    if terra is not None:
        terra_m = _terra_em_metros(terra)
        costa_m = terra_m.boundary
        shapely.prepare(terra_m)
        shapely.prepare(costa_m)
    molhes = [x for x in (_molhe(el, terra_m, costa_m) for el in linhas or []) if x]
    molhes.sort(key=lambda l: (-l[0][0], l[0][1]))
    return {'marcas': lista, 'molhes': molhes}


def ler_terra(caminho):
    """carta-terra.geojson.gz → a terra em lon/lat (shapely)."""
    gj = json.loads(gzip.decompress(Path(caminho).read_bytes()))
    return shapely.union_all([shape(f['geometry']) for f in gj.get('features', [])])


def escrever_json_gz(caminho, dados):
    caminho = Path(caminho)
    tmp = caminho.with_name(caminho.name + '.tmp')
    tmp.write_bytes(gzip.compress(json.dumps(dados, separators=(',', ':'), ensure_ascii=False).encode('utf-8'), mtime=0))
    tmp.replace(caminho)


def main(argv=None):
    ap = argparse.ArgumentParser(description='Gera carta-marcas.json.gz (marcas e molhes do OpenStreetMap) para a carta do ecrã.')
    ap.add_argument('--nos', required=True, help='o JSON do Overpass com os nós seamark:type')
    ap.add_argument('--linhas', required=True, help='o JSON do Overpass com as linhas (molhes, esporões, cais; out geom)')
    ap.add_argument('--farois', help='o JSON do Overpass com os man_made=lighthouse (out body center), se o houver')
    ap.add_argument('--terra', default=str(SAIDA / TERRA), help='a terra da carta (para saber onde é o mar)')
    ap.add_argument('--saida', default=str(SAIDA))
    a = ap.parse_args(argv)
    nos = json.loads(Path(a.nos).read_text(encoding='utf-8'))
    linhas = json.loads(Path(a.linhas).read_text(encoding='utf-8'))
    terra = ler_terra(a.terra) if Path(a.terra).exists() else None
    if terra is None:
        print(f'sem a terra da carta ({a.terra}): os molhes vão todos, mesmo os longe do mar', file=sys.stderr)
    farois = json.loads(Path(a.farois).read_text(encoding='utf-8')).get('elements', []) if a.farois else []
    r = converter([*nos.get('elements', []), *farois], linhas.get('elements', []), terra)
    data = str((nos.get('osm3s') or {}).get('timestamp_osm_base', ''))[:10]
    fonte = '© OpenStreetMap contributors (ODbL)' + (f', dados de {data}' if re.fullmatch(r'\d{4}-\d{2}-\d{2}', data) else '')
    saida = Path(a.saida)
    saida.mkdir(parents=True, exist_ok=True)
    escrever_json_gz(saida / FICHEIRO, {'fonte': fonte, **r})
    por_tipo = {}
    for x in r['marcas']:
        por_tipo[x['t']] = por_tipo.get(x['t'], 0) + 1
    print(f"{FICHEIRO}: {len(r['marcas'])} marcas {por_tipo}, {len(r['molhes'])} molhes "
          f"({sum(len(l) for l in r['molhes'])} pontos), {(saida / FICHEIRO).stat().st_size / 1e3:.0f} kB")
    return 0


if __name__ == '__main__':
    sys.exit(main())
