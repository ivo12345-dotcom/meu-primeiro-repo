"""As marcas e os molhes da carta do ecrã, com elementos do OSM inventados (no formato do Overpass)."""

import gzip
import json

from shapely.geometry import box

import marcas


def no(tags, lat=38.69, lon=-9.29, ident=1):
    return {'type': 'node', 'id': ident, 'lat': lat, 'lon': lon, 'tags': {f'seamark:{k}': v for k, v in tags.items()}}


def linha(tags, pontos, ident=1):
    return {'type': 'way', 'id': ident, 'tags': tags, 'geometry': [{'lat': la, 'lon': lo} for la, lo in pontos]}


def luz(**k):
    return {f"seamark:light:{a.replace('_', ':')}": v for a, v in k.items()}


def test_a_sigla_da_luz_escreve_se_como_na_carta():
    assert marcas.sigla(luz(character='Fl', group='3', colour='red', period='15', height='22', range='14')) == 'Fl(3)R 15s 22m 14M'
    assert marcas.sigla(luz(character='Fl', colour='green', period='5')) == 'Fl G 5s'
    # a branca não leva letra
    assert marcas.sigla(luz(character='Fl', group='3', colour='white', period='15', height='22', range='14')) == 'Fl(3) 15s 22m 14M'
    assert marcas.sigla(luz(character='Iso', colour='white', period='6', height='154', range='21')) == 'Iso 6s 154m 21M'
    # só o que se sabe
    assert marcas.sigla(luz(character='Q', colour='white')) == 'Q'
    assert marcas.sigla(luz(character='F', colour='red', height='11')) == 'F R 11m'
    # os números sem zeros a mais; as meias unidades ficam
    assert marcas.sigla(luz(character='Fl', colour='red', period='4.0', range='3.0')) == 'Fl R 4s 3M'
    assert marcas.sigla(luz(character='Fl', colour='red', period='2.5')) == 'Fl R 2.5s'


def test_a_sigla_de_uma_luz_de_setores_junta_as_cores_e_fica_com_o_maior_alcance():
    tags = {**luz(**{'1_character': 'Oc', '1_colour': 'white', '1_period': '6', '1_height': '31', '1_range': '12'}),
            **luz(**{'2_character': 'Oc', '2_colour': 'red', '2_period': '6', '2_range': '9'}),
            **luz(**{'3_character': 'Oc', '3_colour': 'green', '3_range': '9'})}
    assert marcas.sigla(tags) == 'Oc WRG 6s 31m 12M'
    # um setor só, encarnado
    assert marcas.sigla(luz(**{'1_character': 'Oc', '1_colour': 'red', '1_period': '3', '1_height': '31'})) == 'Oc R 3s 31m'


def test_sem_caracter_da_luz_nao_ha_sigla():
    assert marcas.sigla({}) == ''
    assert marcas.sigla(luz(colour='red')) == ''
    assert marcas.sigla({'seamark:type': 'rock'}) == ''


def test_os_farois_sao_os_mais_importantes_e_as_luzes_dos_portos_so_as_que_tem_nome_e_alcance():
    farol = marcas.marca(no({'type': 'light_major', 'name': 'Bugio', 'light:character': 'Fl', 'light:colour': 'green',
                             'light:period': '5', 'light:height': '28', 'light:range': '9'}, lat=38.660412, lon=-9.298761))
    assert farol == {'t': 'farol', 'lat': 38.66041, 'lon': -9.29876, 'nome': 'Bugio', 'sigla': 'Fl G 5s 28m 9M', 'imp': 0}
    porto = marcas.marca(no({'type': 'light_minor', 'name': 'VTS Alges', 'light:character': 'Fl', 'light:group': '2',
                             'light:colour': 'red', 'light:period': '5', 'light:height': '7', 'light:range': '7'}))
    assert (porto['t'], porto['imp'], porto['sigla']) == ('luz', 1, 'Fl(2)R 5s 7m 7M')
    # com nome mas de pouco alcance, ou com alcance mas sem nome: só ao perto
    assert marcas.marca(no({'type': 'light_minor', 'name': 'Doca', 'light:character': 'F', 'light:colour': 'red', 'light:range': '2'}))['imp'] == 2
    sem_nome = marcas.marca(no({'type': 'light_minor', 'light:character': 'Fl', 'light:colour': 'green', 'light:range': '7'}))
    assert sem_nome == {'t': 'luz', 'lat': 38.69, 'lon': -9.29, 'sigla': 'Fl G 7M', 'imp': 2}


def test_o_nome_vem_do_seamark_ou_do_nome_do_osm():
    assert marcas.marca({'type': 'node', 'id': 1, 'lat': 38.6, 'lon': -9.3,
                         'tags': {'seamark:type': 'light_major', 'name': 'Cabo Raso'}})['nome'] == 'Cabo Raso'
    com_os_dois = {'type': 'node', 'id': 1, 'lat': 38.6, 'lon': -9.3,
                   'tags': {'seamark:type': 'light_major', 'name': 'Farol do Cabo Raso', 'seamark:name': 'Cabo Raso'}}
    assert marcas.marca(com_os_dois)['nome'] == 'Cabo Raso'


def test_as_boias_e_as_balizas_levam_a_cor():
    verde = marcas.marca(no({'type': 'buoy_lateral', 'name': 'No. 5', 'buoy_lateral:category': 'starboard',
                             'buoy_lateral:colour': 'green', 'light:character': 'Fl', 'light:colour': 'green', 'light:period': '3'}))
    assert verde == {'t': 'boia', 'lat': 38.69, 'lon': -9.29, 'nome': 'No. 5', 'sigla': 'Fl G 3s', 'imp': 2, 'cor': 'verde'}
    # sem a cor, vale o lado (IALA A: bombordo encarnado, estibordo verde)
    assert marcas.marca(no({'type': 'buoy_lateral', 'buoy_lateral:category': 'port'}))['cor'] == 'vermelha'
    assert marcas.marca(no({'type': 'beacon_lateral', 'beacon_lateral:category': 'starboard'})) == {'t': 'baliza', 'lat': 38.69, 'lon': -9.29, 'imp': 2, 'cor': 'verde'}
    # canal preferido: a cor de fora
    assert marcas.marca(no({'type': 'buoy_lateral', 'buoy_lateral:colour': 'red;green;red'}))['cor'] == 'vermelha'
    assert marcas.marca(no({'type': 'buoy_special_purpose', 'buoy_special_purpose:colour': 'yellow'}))['cor'] == 'amarela'
    assert marcas.marca(no({'type': 'buoy_special_purpose'}))['cor'] == 'amarela'
    # sem cor nem lado: fica sem cor
    assert 'cor' not in marcas.marca(no({'type': 'buoy_lateral'}))


def test_as_marcas_de_perigo_sem_nome_dizem_o_que_sao_e_veem_se_mais_longe():
    cardinal = marcas.marca(no({'type': 'buoy_cardinal', 'buoy_cardinal:category': 'east', 'light:character': 'Q', 'light:group': '3', 'light:colour': 'white', 'light:period': '10'}))
    assert cardinal == {'t': 'boia', 'lat': 38.69, 'lon': -9.29, 'nome': 'Cardinal E', 'sigla': 'Q(3) 10s', 'imp': 1, 'cor': 'preta'}
    assert marcas.marca(no({'type': 'beacon_cardinal', 'beacon_cardinal:category': 'west'}))['nome'] == 'Cardinal W'
    isolado = marcas.marca(no({'type': 'beacon_isolated_danger'}))
    assert (isolado['t'], isolado['nome'], isolado['imp'], isolado['cor']) == ('baliza', 'Perigo isolado', 1, 'preta')
    seguras = marcas.marca(no({'type': 'buoy_safe_water'}))
    assert (seguras['nome'], seguras['imp'], seguras['cor']) == ('Águas seguras', 1, 'vermelha')
    # com nome, fica o nome
    assert marcas.marca(no({'type': 'buoy_cardinal', 'name': 'Bóia do Bico', 'buoy_cardinal:category': 'south'}))['nome'] == 'Bóia do Bico'


def test_as_pedras_os_destrocos_e_as_obstrucoes():
    assert marcas.marca(no({'type': 'rock', 'rock:water_level': 'covers'})) == {'t': 'pedra', 'lat': 38.69, 'lon': -9.29, 'imp': 1}
    assert marcas.marca(no({'type': 'wreck', 'name': 'NRP Cacine'})) == {'t': 'destroco', 'lat': 38.69, 'lon': -9.29, 'nome': 'NRP Cacine', 'imp': 1}
    assert marcas.marca(no({'type': 'obstruction'}))['t'] == 'obstrucao'


def test_o_que_nao_e_marca_de_navegacao_fica_de_fora():
    for tipo in ('harbour', 'gate', 'mooring', 'small_craft_facility', 'landmark', 'crane', 'anchorage', 'building'):
        assert marcas.marca(no({'type': tipo})) is None, tipo
    assert marcas.marca({'type': 'node', 'id': 1, 'lat': 38.6, 'lon': -9.3, 'tags': {}}) is None
    # sem posição
    assert marcas.marca({'type': 'node', 'id': 1, 'tags': {'seamark:type': 'rock'}}) is None


def test_um_farol_desenhado_como_edificio_fica_no_meio_dele():
    edificio = linha({'man_made': 'lighthouse', 'seamark:type': 'light_major', 'seamark:name': 'Guia'},
                     [(38.6950, -9.4470), (38.6950, -9.4468), (38.6952, -9.4468), (38.6952, -9.4470), (38.6950, -9.4470)])
    m = marcas.marca(edificio)
    assert (m['t'], m['nome'], m['lat'], m['lon']) == ('farol', 'Guia', 38.6951, -9.4469)


def test_converter_ordena_pela_importancia_e_nao_repete_o_farol_que_vem_como_no_e_como_edificio():
    nos = [no({'type': 'buoy_lateral', 'buoy_lateral:category': 'port'}, lat=38.67, lon=-9.30, ident=1),
           no({'type': 'light_major', 'name': 'Guia', 'light:character': 'Iso', 'light:colour': 'white', 'light:period': '2'}, lat=38.69513, lon=-9.44692, ident=2),
           no({'type': 'harbour'}, ident=3),
           no({'type': 'rock'}, lat=38.70, lon=-9.40, ident=4)]
    linhas = [linha({'man_made': 'lighthouse', 'seamark:type': 'light_major'},
                    [(38.6950, -9.4470), (38.6950, -9.4468), (38.6952, -9.4468), (38.6952, -9.4470), (38.6950, -9.4470)], ident=9),
              # outro farol, longe do primeiro: fica
              linha({'man_made': 'lighthouse', 'seamark:type': 'light_major', 'name': 'Santa Marta'},
                    [(38.6905, -9.4215), (38.6905, -9.4213), (38.6907, -9.4213), (38.6905, -9.4215)], ident=10)]
    r = marcas.converter(nos, linhas)
    assert [(m['t'], m.get('nome')) for m in r['marcas']] == [('farol', 'Guia'), ('farol', 'Santa Marta'), ('pedra', None), ('boia', None)]
    assert r['marcas'][0]['sigla'] == 'Iso 2s'
    assert r['molhes'] == []


TERRA = box(-9.0, 38.0, -8.0, 39.0)   # o mar fica a oeste do meridiano 9° W


def test_os_molhes_so_os_que_estao_junto_ao_mar_simplificados_e_arredondados():
    linhas = [
        # um pontão que sai da costa para o mar, com um ponto a mais no meio da reta
        linha({'man_made': 'pier'}, [(38.5, -8.9999), (38.5, -9.0015), (38.5, -9.003)], ident=1),
        # um molhe encostado à costa (a terra do OSM já o traz, mas a linha fica por cima)
        linha({'man_made': 'breakwater'}, [(38.6, -8.99995), (38.601, -8.99995)], ident=2),
        # um cais num lago, longe do mar: fora
        linha({'man_made': 'pier'}, [(38.5, -8.5), (38.5, -8.499)], ident=3),
        # um esporão no mar
        linha({'man_made': 'groyne'}, [(38.7, -9.001), (38.7001, -9.002)], ident=4),
        # o que não é molhe, cais nem esporão: fora
        linha({'seamark:type': 'separation_zone'}, [(38.4, -9.2), (38.5, -9.2)], ident=5),
        # um ponto só, ou curto demais para se ver: fora
        linha({'man_made': 'pier'}, [(38.5, -9.001)], ident=6),
        linha({'man_made': 'pier'}, [(38.55, -9.001), (38.55001, -9.001)], ident=7)]
    r = marcas.converter([], linhas, terra=TERRA)
    # de norte para sul (como as marcas), para o ficheiro sair sempre igual
    assert r['molhes'] == [[[38.7, -9.001], [38.7001, -9.002]], [[38.6, -8.99995], [38.601, -8.99995]], [[38.5, -8.9999], [38.5, -9.003]]]
    # sem a terra, vão todos os que se veem
    assert len(marcas.converter([], linhas)['molhes']) == 4


def test_main_le_os_ficheiros_do_overpass_e_escreve_o_da_carta(tmp_path):
    nos = {'osm3s': {'timestamp_osm_base': '2026-12-06T01:49:13Z'},
           'elements': [no({'type': 'light_major', 'name': 'Bugio', 'light:character': 'Fl', 'light:colour': 'green', 'light:period': '5'}, lat=38.5, lon=-9.01)]}
    linhas = {'elements': [linha({'man_made': 'pier'}, [(38.5, -8.9999), (38.5, -9.003)]), linha({'man_made': 'pier'}, [(38.5, -8.5), (38.5, -8.499)])]}
    terra = {'type': 'FeatureCollection', 'features': [{'type': 'Feature', 'properties': {}, 'geometry': {
        'type': 'Polygon', 'coordinates': [[[-9.0, 38.0], [-8.0, 38.0], [-8.0, 39.0], [-9.0, 39.0], [-9.0, 38.0]]]}}]}
    (tmp_path / 'nos.json').write_text(json.dumps(nos), encoding='utf-8')
    (tmp_path / 'linhas.json').write_text(json.dumps(linhas), encoding='utf-8')
    (tmp_path / 'terra.geojson.gz').write_bytes(gzip.compress(json.dumps(terra).encode('utf-8')))
    saida = tmp_path / 'saida'
    assert marcas.main(['--nos', str(tmp_path / 'nos.json'), '--linhas', str(tmp_path / 'linhas.json'),
                        '--terra', str(tmp_path / 'terra.geojson.gz'), '--saida', str(saida)]) == 0
    d = json.loads(gzip.decompress((saida / 'carta-marcas.json.gz').read_bytes()))
    assert d['marcas'] == [{'t': 'farol', 'lat': 38.5, 'lon': -9.01, 'nome': 'Bugio', 'sigla': 'Fl G 5s', 'imp': 0}]
    assert d['molhes'] == [[[38.5, -8.9999], [38.5, -9.003]]]
    assert 'OpenStreetMap' in d['fonte'] and '2026-12-06' in d['fonte']


def farol_osm(tags, lat=38.78, lon=-9.50, ident=50, tipo='node'):
    return {'type': tipo, 'id': ident, 'lat': lat, 'lon': lon, 'tags': {'man_made': 'lighthouse', **tags}}


def test_os_farois_que_o_osm_so_marca_como_edificio_tambem_entram():
    # sem etiquetas de luz: um farol conhecido (com artigo na Wikipédia) vê-se de longe, sem sigla
    montedor = marcas.marca(farol_osm({'name': 'Farol de Montedor', 'wikidata': 'Q1'}, lat=41.7511, lon=-8.8735))
    assert montedor == {'t': 'farol', 'lat': 41.7511, 'lon': -8.8735, 'nome': 'Montedor', 'imp': 1}
    # marcado como "landmark" mas com o alcance de um farol de costa
    roca = marcas.marca(farol_osm({'name': 'Farol do Cabo da Roca', 'seamark:type': 'landmark', 'seamark:light:height': '22',
                                   'seamark:light:range': '25.92', 'wikipedia': 'pt:Farol do Cabo da Roca'}))
    assert (roca['t'], roca['nome'], roca['imp']) == ('farol', 'Cabo da Roca', 0)
    saudade = marcas.marca(farol_osm({'name': 'Farol do Penedo da Saudade', 'seamark:type': 'landmark', 'seamark:light:character': 'Fl',
                                      'seamark:light:group': '2', 'seamark:light:colour': 'white', 'seamark:light:period': '15', 'seamark:light:range': '30'}))
    assert (saudade['t'], saudade['nome'], saudade['sigla'], saudade['imp']) == ('farol', 'Penedo da Saudade', 'Fl(2) 15s 30M', 0)
    # uma luz de porto que é um farol a sério (edifício com artigo): farol, a ver-se mais longe
    mondego = marcas.marca(farol_osm({'name': 'Farol do Cabo Mondego', 'seamark:type': 'light_minor', 'seamark:light:character': 'Fl',
                                      'seamark:light:colour': 'white', 'wikidata': 'Q2'}))
    assert (mondego['t'], mondego['nome'], mondego['sigla'], mondego['imp']) == ('farol', 'Cabo Mondego', 'Fl', 1)
    # sem nome nem luz: um farolim qualquer, só ao perto
    assert marcas.marca(farol_osm({})) == {'t': 'luz', 'lat': 38.78, 'lon': -9.5, 'imp': 2}
    # os farolins ficam com o nome inteiro
    assert marcas.marca(farol_osm({'name': 'Farolim Molhe E'}))['nome'] == 'Farolim Molhe E'
    # os desativados e os antigos ficam de fora
    assert marcas.marca(farol_osm({'name': 'Viejo Faro de El Rompido', 'disused': 'yes'})) is None
    assert marcas.marca(farol_osm({'name': 'Faro Vello de Silleiro', 'wikidata': 'Q3'})) is None


def test_converter_nao_repete_o_mesmo_no_e_junta_o_edificio_do_farol_a_luz_que_ja_la_esta():
    guia = no({'type': 'light_major', 'name': 'Guia', 'light:character': 'Iso', 'light:colour': 'white', 'light:period': '2'}, lat=38.69561, lon=-9.44641, ident=7)
    sem_nome = no({'type': 'light_major'}, lat=41.37208, lon=-8.7678, ident=8)
    # duas luzes de uma doca, a 50 m uma da outra: são duas
    doca = [no({'type': 'light_minor', 'light:character': 'Fl', 'light:colour': 'red'}, lat=38.69058, lon=-9.29359, ident=20),
            no({'type': 'light_minor', 'light:character': 'Fl', 'light:colour': 'green'}, lat=38.69095, lon=-9.29325, ident=21)]
    edificios = [farol_osm({'name': 'Farol da Guia'}, lat=38.6956, lon=-9.4464, ident=70, tipo='way'),
                 farol_osm({'name': 'Farol de Regufe', 'wikidata': 'Q9'}, lat=41.3721, lon=-8.7679, ident=71, tipo='way')]
    r = marcas.converter([guia, sem_nome, *doca, guia, *edificios], [])
    assert [(m['t'], m.get('nome'), m.get('sigla')) for m in r['marcas']] == [
        ('farol', 'Regufe', None), ('farol', 'Guia', 'Iso 2s'), ('luz', None, 'Fl G'), ('luz', None, 'Fl R')]


def test_main_junta_o_ficheiro_dos_farois(tmp_path):
    (tmp_path / 'nos.json').write_text(json.dumps({'elements': []}), encoding='utf-8')
    (tmp_path / 'linhas.json').write_text(json.dumps({'elements': []}), encoding='utf-8')
    (tmp_path / 'farois.json').write_text(json.dumps({'elements': [
        {'type': 'way', 'id': 3, 'center': {'lat': 38.7819, 'lon': -9.4973}, 'nodes': [1, 2],
         'tags': {'man_made': 'lighthouse', 'name': 'Farol do Cabo da Roca', 'seamark:light:range': '25.92'}}]}), encoding='utf-8')
    saida = tmp_path / 'saida'
    assert marcas.main(['--nos', str(tmp_path / 'nos.json'), '--linhas', str(tmp_path / 'linhas.json'), '--farois', str(tmp_path / 'farois.json'),
                        '--terra', str(tmp_path / 'nao-ha.gz'), '--saida', str(saida)]) == 0
    d = json.loads(gzip.decompress((saida / 'carta-marcas.json.gz').read_bytes()))
    assert d['marcas'] == [{'t': 'farol', 'lat': 38.7819, 'lon': -9.4973, 'nome': 'Cabo da Roca', 'imp': 0}]
