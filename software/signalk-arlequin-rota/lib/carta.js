'use strict'
// A carta da página Carta do ecrã (pedido do Ivo de 05/12/2026: enquanto o ecrã não tem as cartas
// oficiais, a nossa costa, os perigos que conhecemos, os portos e as marcas, o mais parecido possível
// com a carta). Aqui só os dados de uma janela; o ecrã desenha-os (arlequin-ecra/public/lib/carta.js).
//
// NÃO É UMA CARTA OFICIAL: a costa é a do OpenStreetMap, os baixios e os separadores são os de
// dados/zonas.json (aproximados, por confirmar) e não há sondas. Serve para ver onde se está em relação
// à costa, aos portos e à rota; a navegação faz-se pela carta oficial.
//
// montarCarta({ aneis, zonas, destinos, marcas, molhes, rota }, janela, opcoes) →
//   { janela, terra: [[[lat, lon], …], …], zonas: [{ nome, tipo, pontos }], portos: [{ id, nome, lat, lon }],
//     marcas: [{ t, lat, lon, nome, sigla, imp, … }], molhes: [[[lat, lon], …], …],
//     rota: { pontos: [[lat, lon], …], destino } | null, fonte }
//   aneis: a terra em anéis GeoJSON [[lon, lat], …] — a fina (dados/carta-terra.geojson.gz, ~8 m; gerada
//     por ferramentas/costa/gerar.py --carta) ou, sem ela, a das rotas (costa.aneis, ~50 m);
//   zonas e destinos: os de lib/costa.js; o porto desenha-se no cais (o fim da aproximação);
//   marcas: faróis, luzes, boias, pedras, destroços… com a importância (imp: 0 os faróis de costa, 1 as
//     luzes dos portos e os perigos isolados, 2 o resto). Ao longe só vão as mais importantes;
//   molhes: linhas (molhes, cais, pontões) que a terra do OSM não traz; só vão ao perto;
//   rota: a do plano ativo ({ pontos: [{ lat, lon }], destino }), inteira;
//   opcoes.vistaMn: as milhas que se veem no ecrã (o ecrã pede uma janela maior do que mostra, para o
//     barco poder andar sem pedir outra): o pormenor da costa e as marcas afinam-se por elas.
// A terra recorta-se e simplifica-se com o lib/mapa.js (o mesmo do mini-mapa), com uma tolerância de
// cerca de um ponto do ecrã para a janela pedida.

const fs = require('node:fs')
const path = require('node:path')
const zlib = require('node:zlib')
const c = require('./costa')
const { montarMapa } = require('./mapa')

const FICHEIRO_TERRA = 'carta-terra.geojson.gz'
// as marcas (faróis, luzes, boias, pedras, destroços…) e os molhes; o ficheiro pode não existir
const FICHEIRO_MARCAS = 'carta-marcas.json.gz'
const FONTE = 'Costa e marcas: © OpenStreetMap. Baixios aproximados, sem sondas: não substitui a carta oficial.'
// a janela, em graus: nem um ponto, nem meio mundo
const SPAN_MIN = 0.002
const SPAN_MAX = 12
const PADRAO = Object.freeze({ maxPontos: 6000, toleranciaMinMn: 0.004, toleranciaMaxMn: 0.25, pontosDoEcra: 800 })
// a maior medida da janela (MN) acima da qual só vão as marcas mais importantes, e os molhes deixam de ir
const LONGE_MN = 100
const MEDIO_MN = 20

const num = (x) => (typeof x === 'number' ? x : typeof x === 'string' && x.trim() !== '' ? Number(x) : NaN)

// Os 4 limites da janela (texto do endereço ou números) → { janela } ou { erro }.
function lerJanela (q) {
  const j = { latMin: num(q?.latMin), latMax: num(q?.latMax), lonMin: num(q?.lonMin), lonMax: num(q?.lonMax) }
  if (!Object.values(j).every(Number.isFinite)) return { erro: 'faltam os limites da janela (latMin, latMax, lonMin, lonMax, em graus)' }
  if (j.latMin < -90 || j.latMax > 90 || j.lonMin < -180 || j.lonMax > 180) return { erro: 'janela fora do mundo' }
  if (j.latMax <= j.latMin || j.lonMax <= j.lonMin) return { erro: 'limites trocados: o mínimo tem de ser menor do que o máximo' }
  const menor = Math.min(j.latMax - j.latMin, j.lonMax - j.lonMin)
  const maior = Math.max(j.latMax - j.latMin, j.lonMax - j.lonMin)
  if (menor < SPAN_MIN) return { erro: 'janela pequena demais' }
  if (maior > SPAN_MAX) return { erro: 'janela grande demais' }
  return { janela: j }
}

// A maior medida da janela, em MN.
function maiorMn (j) {
  const largura = (j.lonMax - j.lonMin) * 60 * Math.cos((j.latMin + j.latMax) / 2 * Math.PI / 180)
  return Math.max(largura, (j.latMax - j.latMin) * 60)
}

// As milhas que se veem no ecrã (o ?vista= do pedido): um número acima de zero, ou null (sem ele vale a
// janela pedida, que o ecrã pede maior do que o que mostra).
function lerVista (q) {
  const v = num(q?.vista)
  return Number.isFinite(v) && v > 0 ? v : null
}

// A tolerância da simplificação (MN): cerca de um ponto de um ecrã de 800 pontos — do que se vê (vistaMn)
// ou, sem isso, da janela pedida —, com mínimo (~7 m: o pormenor da terra fina) e máximo.
function tolerancia (j, o = PADRAO, vistaMn = null) {
  const base = Number.isFinite(vistaMn) && vistaMn > 0 ? vistaMn : maiorMn(j)
  return Math.min(o.toleranciaMaxMn, Math.max(o.toleranciaMinMn, base / o.pontosDoEcra))
}

// A terra fina da carta → { aneis: [[[lon, lat], …], …], fina: true }; sem o ficheiro, { aneis: null, fina: false }
// (o plugin desenha então com a terra das rotas).
function carregarTerraFina (pasta = c.PASTA_DADOS) {
  const f = path.join(pasta, FICHEIRO_TERRA)
  if (!fs.existsSync(f)) return { aneis: null, fina: false }
  const terra = JSON.parse(zlib.gunzipSync(fs.readFileSync(f)))
  const aneis = []
  for (const feat of terra?.features || []) {
    const g = feat.geometry
    const polys = g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : []
    for (const poly of polys) for (const anel of poly) aneis.push(anel)
  }
  return { aneis, fina: true }
}

// As marcas e os molhes da carta → { marcas: [{ t, lat, lon, nome, sigla, imp }], molhes: [[[lat, lon], …], …] }.
// Sem o ficheiro, vazio (a carta fica sem marcas); só passa o que tem posição (marcas) e 2 pontos ou mais
// (molhes). Um ficheiro estragado lança: quem chama diz que não leu.
function carregarMarcas (pasta = c.PASTA_DADOS) {
  const f = path.join(pasta, FICHEIRO_MARCAS)
  if (!fs.existsSync(f)) return { marcas: [], molhes: [] }
  const d = JSON.parse(zlib.gunzipSync(fs.readFileSync(f)))
  const ponto = (p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])
  return {
    marcas: (Array.isArray(d?.marcas) ? d.marcas : []).filter(x => x && typeof x === 'object' && Number.isFinite(x.lat) && Number.isFinite(x.lon)),
    molhes: (Array.isArray(d?.molhes) ? d.molhes : []).filter(l => Array.isArray(l) && l.length >= 2 && l.every(ponto))
  }
}

const dentro = (j, lat, lon) => Number.isFinite(lat) && Number.isFinite(lon) && lat >= j.latMin && lat <= j.latMax && lon >= j.lonMin && lon <= j.lonMax

// O cais de um destino: o fim da aproximação (os destinos do Ivo "aqui" e "por coordenadas" também a têm);
// sem ela, a posição do próprio destino.
function cais (d) {
  const p = Array.isArray(d?.aproximacao) && d.aproximacao.length ? d.aproximacao.at(-1) : null
  if (Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])) return { lat: p[0], lon: p[1] }
  return Number.isFinite(d?.lat) && Number.isFinite(d?.lon) ? { lat: d.lat, lon: d.lon } : null
}

function montarCarta (dados, j, opcoes = {}) {
  const o = { ...PADRAO, ...opcoes }
  const vista = Number.isFinite(o.vistaMn) && o.vistaMn > 0 ? o.vistaMn : null
  const tol = tolerancia(j, o, vista)
  const cantos = [[j.latMin, j.lonMin], [j.latMin, j.lonMax], [j.latMax, j.lonMin], [j.latMax, j.lonMax]]
  const m = montarMapa({ aneis: dados.aneis || [], zonas: dados.zonas || [] }, { pontos: cantos },
    { margem: 0, spanMin: 0, toleranciaMn: tol, toleranciaMaxMn: Math.max(tol * 6, o.toleranciaMaxMn), maxPontos: o.maxPontos, log: o.log })
  // o que conta para as marcas é o que se vê (sem isso, a janela pedida)
  const maior = vista ?? maiorMn(j)
  const impMax = maior > LONGE_MN ? 0 : maior > MEDIO_MN ? 1 : 2
  const portos = []
  for (const d of dados.destinos || []) {
    const p = cais(d)
    if (p && typeof d.nome === 'string' && dentro(j, p.lat, p.lon)) portos.push({ id: d.id ?? null, nome: d.nome, lat: p.lat, lon: p.lon })
  }
  const marcas = (dados.marcas || []).filter(x => dentro(j, x?.lat, x?.lon) && (x.imp ?? 2) <= impMax)
  // um molhe vai se algum ponto dele estiver na janela (são curtos: vão inteiros)
  const molhes = impMax < 2 ? [] : (dados.molhes || []).filter(l => Array.isArray(l) && l.length >= 2 && l.some(p => dentro(j, p?.[0], p?.[1])))
  const pontosRota = (dados.rota?.pontos || []).filter(p => Number.isFinite(p?.lat) && Number.isFinite(p?.lon)).map(p => [p.lat, p.lon])
  return {
    janela: j,
    terra: m?.terra || [],
    zonas: m?.zonas || [],
    portos,
    marcas,
    molhes,
    rota: pontosRota.length >= 2 ? { pontos: pontosRota, destino: dados.rota.destino ?? null } : null,
    fonte: FONTE
  }
}

module.exports = { FICHEIRO_TERRA, FICHEIRO_MARCAS, FONTE, PADRAO, lerJanela, lerVista, tolerancia, maiorMn, carregarTerraFina, carregarMarcas, montarCarta }
