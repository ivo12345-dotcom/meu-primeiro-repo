// A carta da página Carta (pedido do Ivo de 05/12/2026): a nossa costa, os perigos conhecidos, os portos,
// a rota, o AIS e o barco, enquanto o ecrã não tem as cartas oficiais.
import test from 'node:test'
import assert from 'node:assert/strict'
import { ZOOMS, ZOOM_PADRAO, CASA, zoomValido, mudarZoom, pedido, precisaPedir, endereco, passoGrelha, grau, escala, desenharCarta } from '../public/lib/carta.js'
import carta from '../public/paginas/carta.js'

const ECRA = { largura: 1024, altura: 600 }
const OEIRAS = { lat: 38.676, lon: -9.317 }
const MN_LAT = 1 / 60
const cos = Math.cos(OEIRAS.lat * Math.PI / 180)
// a resposta do plugin da rota para a barra do Tejo (encurtada)
const DADOS = {
  janela: { latMin: 38.5, latMax: 38.85, lonMin: -9.6, lonMax: -9.0 },
  terra: [[[38.85, -9.6], [38.85, -9.0], [38.7, -9.0], [38.69, -9.3], [38.72, -9.48], [38.85, -9.6]]],
  zonas: [
    { nome: 'Cachopo do Norte (barra do Tejo)', tipo: 'baixio', pontos: [[38.672, -9.325], [38.672, -9.285], [38.655, -9.285], [38.655, -9.325]] },
    { nome: 'Separador de tráfego do Cabo da Roca', tipo: 'separador', pontos: [[38.8, -9.59], [38.8, -9.55], [38.6, -9.55], [38.6, -9.59]] }
  ],
  portos: [{ id: 'oeiras', nome: 'Oeiras', lat: 38.6766, lon: -9.3176 }, { id: 'cascais', nome: 'Cascais', lat: 38.6935, lon: -9.416 }],
  marcas: [{ t: 'farol', lat: 38.6603, lon: -9.2989, nome: 'Bugio', sigla: 'Fl G 5s 27m 15M', imp: 0 }, { t: 'pedra', lat: 38.69, lon: -9.4, nome: '', sigla: '', imp: 1 }],
  molhes: [[[38.6765, -9.3165], [38.677, -9.3148]]],
  rota: { pontos: [[38.676, -9.317], [38.67, -9.34], [38.69, -9.41]], destino: 'Cascais' },
  fonte: 'Costa e marcas: © OpenStreetMap. Baixios aproximados, sem sondas: não substitui a carta oficial.',
  fina: true,
  zoom: 50,
  centro: OEIRAS,
  em: 1000
}
// o valor de um atributo numérico (cx, y2…) de um pedaço de SVG
const at = (s, nome) => Number(s.match(new RegExp('\\b' + nome + '="(-?[\\d.]+)"'))[1])

test('o zoom é em pontos do ecrã por milha: 9 níveis, o do meio por omissão; + e − param nas pontas; um valor estragado volta ao padrão', () => {
  assert.deepEqual(ZOOMS, [2, 5, 10, 20, 50, 100, 200, 500, 1000])
  assert.equal(ZOOM_PADRAO, 50)
  assert.equal(zoomValido(200), 200)
  assert.equal(zoomValido('200'), 200)
  for (const lixo of [undefined, null, 'abc', 37, -1, NaN, {}]) assert.equal(zoomValido(lixo), 50, String(lixo))
  assert.equal(mudarZoom(50, 1), 100)
  assert.equal(mudarZoom(50, -1), 20)
  assert.equal(mudarZoom(1000, 1), 1000)
  assert.equal(mudarZoom(2, -1), 2)
})

test('pedido: uma janela centrada no barco com o dobro do ecrã para cada lado, e as milhas que se veem (para o pormenor da costa)', () => {
  const p = pedido({ centro: OEIRAS, zoom: 50, ecra: ECRA })
  // 1024 px a 50 px/MN = 20,48 MN à vista; pede-se o dobro: ±20,48 MN de largura e ±12 MN de altura
  assert.ok(Math.abs((p.latMax - p.latMin) / 2 - 12 * MN_LAT) < 1e-4, JSON.stringify(p))
  assert.ok(Math.abs((p.lonMax - p.lonMin) / 2 - 20.48 * MN_LAT / cos) < 1e-4, JSON.stringify(p))
  assert.ok(Math.abs((p.latMin + p.latMax) / 2 - OEIRAS.lat) < 1e-4 && Math.abs((p.lonMin + p.lonMax) / 2 - OEIRAS.lon) < 1e-4)
  assert.equal(p.vista, 20.48)
  // um ecrã que não se conhece conta como 1024 × 600
  assert.deepEqual(pedido({ centro: OEIRAS, zoom: 50 }), p)
})

test('pedido: ao longe a janela nunca passa do que o plugin aceita (12° de lado), nem sai do mundo', () => {
  const p = pedido({ centro: OEIRAS, zoom: 2, ecra: { largura: 1920, altura: 1080 } })
  assert.ok(p.latMax - p.latMin <= 11.9 && p.lonMax - p.lonMin <= 11.9, JSON.stringify(p))
  const polo = pedido({ centro: { lat: 89.5, lon: 179.9 }, zoom: 5, ecra: ECRA })
  assert.ok(polo.latMax <= 90 && polo.lonMax <= 180 && polo.latMin < polo.latMax && polo.lonMin < polo.lonMax, JSON.stringify(polo))
})

test('endereco: o pedido ao plugin da rota, com 5 casas (cerca de 1 m) e as milhas à vista', () => {
  assert.equal(endereco({ latMin: 38.4760001, latMax: 38.876, lonMin: -9.7541, lonMax: -8.88, vista: 20.48 }),
    '/plugins/signalk-arlequin-rota/carta?latMin=38.476&latMax=38.876&lonMin=-9.7541&lonMax=-8.88&vista=20.48')
})

test('precisaPedir: sem carta, com outro zoom, de minuto a minuto (a rota do plano pode ter mudado) e quando o barco chega perto da borda; nunca duas vezes em 5 s', () => {
  const base = { dados: { ...DADOS, janela: pedido({ centro: OEIRAS, zoom: 50, ecra: ECRA }) }, centro: OEIRAS, zoom: 50, ecra: ECRA, agora: 1000 + 20000 }
  assert.equal(precisaPedir({ ...base, dados: null }), true)
  assert.equal(precisaPedir(base), false)
  assert.equal(precisaPedir({ ...base, zoom: 100 }), true)
  assert.equal(precisaPedir({ ...base, agora: 1000 + 61000 }), true)
  // o barco andou 5 MN para oeste: ainda cabe (a folga é um ecrã inteiro para cada lado)
  const andou = (mn) => ({ lat: OEIRAS.lat, lon: OEIRAS.lon - mn * MN_LAT / cos })
  assert.equal(precisaPedir({ ...base, centro: andou(5) }), false)
  // andou 11 MN: o que se vê (±10,24 MN) já passa a borda (±20,48 MN)
  assert.equal(precisaPedir({ ...base, centro: andou(11) }), true)
  // logo a seguir a um pedido (5 s) não se pede outra vez por o barco andar; com outro zoom pede-se (é o dedo que manda)
  assert.equal(precisaPedir({ ...base, centro: andou(11), agora: 1000 + 3000 }), false)
  assert.equal(precisaPedir({ ...base, zoom: 100, agora: 1000 + 3000 }), true)
})

test('a grelha: linhas a cada 100 px, mais ou menos, em minutos redondos; os rótulos como na carta (38°40′N, 009°19,5′W)', () => {
  assert.deepEqual([2, 5, 10, 20, 50, 100, 200, 500, 1000].map(passoGrelha), [60, 20, 10, 5, 2, 1, 0.5, 0.2, 0.1])
  assert.equal(grau(38 + 40 / 60, 'lat', 1), '38°40′N')
  assert.equal(grau(-(9 + 19.5 / 60), 'lon', 0.5), '009°19,5′W')
  assert.equal(grau(-33.5, 'lat', 10), '33°30′S')
  assert.equal(grau(9.999999, 'lon', 1), '010°00′E')
  assert.equal(grau(38.6766666, 'lat', 0.1), '38°40,6′N')
})

test('a escala: o maior número redondo de milhas que cabe em 140 px', () => {
  assert.deepEqual(escala(50), { mn: 2, px: 100, texto: '2 MN' })
  assert.deepEqual(escala(1000), { mn: 0.1, px: 100, texto: '0,1 MN' })
  assert.deepEqual(escala(2), { mn: 50, px: 100, texto: '50 MN' })
  assert.deepEqual(escala(200), { mn: 0.5, px: 100, texto: '0,5 MN' })
})

test('desenharCarta: o mar, a terra, os baixios com o nome e "PA" (posição aproximada), o separador, os portos, a grelha e a escala', () => {
  const svg = desenharCarta({ dados: DADOS, centro: OEIRAS, zoom: 50, ecra: ECRA })
  assert.match(svg, /^<svg class="carta-svg"/)
  assert.match(svg, /<rect class="c-mar" width="100%" height="100%"/)
  assert.match(svg, /<path class="c-terra" d="M[^"]+Z" fill-rule="evenodd"\/>/)
  assert.match(svg, /<polygon class="c-zona baixio" points="[^"]+"\/>/)
  assert.match(svg, /<polygon class="c-zona separador" points="[^"]+"\/>/)
  // o nome sem o "(barra do Tejo)", e PA porque o contorno é aproximado
  assert.match(svg, /<text class="c-rot agua"[^>]*>Cachopo do Norte<\/text>/)
  assert.match(svg, /<text class="c-rot agua pa"[^>]*>PA<\/text>/)
  assert.ok(!svg.includes('(barra do Tejo)'))
  assert.match(svg, /<text class="c-rot porto"[^>]*>Oeiras<\/text>/)
  assert.match(svg, /<text class="c-rot porto"[^>]*>Cascais<\/text>/)
  assert.match(svg, /<line class="c-grelha"/)
  assert.match(svg, /38°40′N/)
  assert.match(svg, /009°20′W/)
  assert.match(svg, /<text class="c-escala"[^>]*>2 MN<\/text>/)
  assert.ok(!/NaN|undefined|null|Infinity/.test(svg), svg.match(/NaN|undefined|null|Infinity/)?.[0])
})

test('desenharCarta: o que fica a norte desenha-se para cima e o que fica a oeste para a esquerda, à escala (50 px por milha)', () => {
  const svg = desenharCarta({ dados: { ...DADOS, zonas: [], marcas: [], molhes: [], rota: null, portos: [{ id: 'n', nome: 'Norte', lat: OEIRAS.lat + 2 * MN_LAT, lon: OEIRAS.lon }, { id: 'o', nome: 'Oeste', lat: OEIRAS.lat, lon: OEIRAS.lon - 3 * MN_LAT / cos }] }, centro: OEIRAS, zoom: 50, ecra: ECRA })
  const porto = (nome) => { const c = svg.match(new RegExp(`<circle class="c-porto" ([^>]*)/><text class="c-rot porto"[^>]*>${nome}<`))[1]; return [at(c, 'cx'), at(c, 'cy')] }
  const [xn, yn] = porto('Norte')
  const [xo, yo] = porto('Oeste')
  assert.ok(Math.abs(xn) < 0.2 && Math.abs(yn + 100) < 0.2, `${xn} ${yn}`)
  assert.ok(Math.abs(xo + 150) < 0.2 && Math.abs(yo) < 0.2, `${xo} ${yo}`)
})

test('desenharCarta: o barco no centro, virado para a proa, com a linha do rumo no fundo (6 minutos); sem proa usa o rumo; sem nada, um círculo', () => {
  const com = (barco) => desenharCarta({ dados: DADOS, centro: OEIRAS, zoom: 50, ecra: ECRA, barco: { ...OEIRAS, ...barco } })
  const a = com({ proa: Math.PI / 2, cog: Math.PI, sog: 5 * 1852 / 3600 })
  assert.match(a, /<g class="c-barco" transform="translate\(0 0\) rotate\(90\)">/)
  // 5 nós em 6 min = 0,5 MN = 25 px, para sul (para baixo)
  const v = a.match(/<line class="c-vetor" ([^>]*)\/>/)[1]
  assert.deepEqual([at(v, 'x1'), at(v, 'y1'), at(v, 'x2'), at(v, 'y2')], [0, 0, 0, 25])
  assert.match(com({ cog: Math.PI, sog: 3 }), /<g class="c-barco" transform="translate\(0 0\) rotate\(180\)">/)
  const parado = com({})
  assert.match(parado, /<circle class="c-barco sem-proa"/)
  assert.ok(!parado.includes('c-vetor'))
  // sem posição não há barco
  assert.ok(!desenharCarta({ dados: DADOS, centro: OEIRAS, zoom: 50, ecra: ECRA }).includes('c-barco'))
})

test('desenharCarta: a rota do plano ativo com o destino; os alvos do AIS virados para o rumo deles, a vermelho os de perigo (com o nome)', () => {
  const alvos = [
    { mmsi: '1', name: 'CARGUEIRO', position: { latitude: OEIRAS.lat + MN_LAT, longitude: OEIRAS.lon }, cog: Math.PI / 2, sog: 6, classe: 'perigo' },
    { mmsi: '2', name: 'PESCA <1>', position: { latitude: OEIRAS.lat - MN_LAT, longitude: OEIRAS.lon }, cog: null, sog: 0, classe: 'seguro' },
    { mmsi: '3', name: 'SEM POSICAO', position: null, classe: 'seguro' }
  ]
  const svg = desenharCarta({ dados: DADOS, centro: OEIRAS, zoom: 50, ecra: ECRA, barco: OEIRAS, alvos })
  assert.match(svg, /<polyline class="c-rota" points="[^"]+"\/>/)
  assert.match(svg, /<text class="c-rot destino"[^>]*>Cascais<\/text>/)
  assert.match(svg, /<g class="c-ais perigo" transform="translate\(0 -50\) rotate\(90\)">/)
  assert.match(svg, /<text class="c-rot ais perigo"[^>]*>CARGUEIRO<\/text>/)
  // parado ou sem rumo: um losango, sem rodar; o nome só aparece ao perto (≥ 100 px por milha) ou em perigo
  assert.match(svg, /<g class="c-ais seguro parado" transform="translate\(0 50\)">/)
  assert.ok(!svg.includes('PESCA'))
  const perto = desenharCarta({ dados: DADOS, centro: OEIRAS, zoom: 100, ecra: ECRA, barco: OEIRAS, alvos })
  assert.match(perto, /PESCA &lt;1&gt;/)
  assert.equal((svg.match(/class="c-ais /g) || []).length, 2)
})

test('desenharCarta: as marcas com a sigla da carta (farol com a luz a magenta, pedra com a cruz) e os molhes', () => {
  const svg = desenharCarta({ dados: DADOS, centro: OEIRAS, zoom: 50, ecra: ECRA })
  assert.match(svg, /<g class="c-marca farol"/)
  assert.match(svg, /<text class="c-rot sigla"[^>]*>Fl G 5s 27m 15M<\/text>/)
  assert.match(svg, /<text class="c-rot marca"[^>]*>Bugio<\/text>/)
  assert.match(svg, /<g class="c-marca pedra"/)
  assert.match(svg, /<polyline class="c-molhe" points="[^"]+"\/>/)
})

test('desenharCarta: quando o barco anda, a carta guardada desloca-se (não se pede nem se refaz) e o barco fica no centro', () => {
  const andou = { lat: OEIRAS.lat + 2 * MN_LAT, lon: OEIRAS.lon }
  const svg = desenharCarta({ dados: DADOS, centro: andou, zoom: 50, ecra: ECRA, barco: andou })
  // a camada fixa (feita em relação ao centro do pedido) desce 100 px
  assert.match(svg, /<g class="c-fixa" transform="translate\(0 100\)">/)
  assert.match(svg, /<circle class="c-barco sem-proa" cx="0" cy="0"/)
})

test('desenharCarta: sem carta ainda (ou com uma resposta estragada) não rebenta: o mar e a escala', () => {
  for (const dados of [null, undefined, {}, { janela: null, terra: 'x', zonas: [null], portos: [{}], marcas: [null, { t: 'farol' }], molhes: [null, [[1]]], rota: { pontos: [[1]] } }]) {
    const svg = desenharCarta({ dados, centro: OEIRAS, zoom: 50, ecra: ECRA, barco: OEIRAS })
    assert.match(svg, /<rect class="c-mar"/)
    assert.match(svg, /c-escala/)
    assert.ok(!/NaN|undefined|Infinity/.test(svg), String(svg.match(/NaN|undefined|Infinity/)?.[0]))
  }
  assert.equal(typeof desenharCarta(), 'string')
})

// ---------- a página ----------
function contexto (extra = {}) {
  const valores = { 'navigation.position': { latitude: OEIRAS.lat, longitude: OEIRAS.lon }, 'navigation.headingTrue': 1, 'navigation.courseOverGroundTrue': 1.1, 'navigation.speedOverGround': 2.5, ...(extra.valores || {}) }
  const guardados = { ...(extra.guardados || {}) }
  const pedidos = []
  const ctx = {
    v: (p) => valores[p],
    idade: () => 500,
    alvos: [],
    notificacoes: [],
    polar: null,
    demo: false,
    opencpn: false,
    noite: false,
    ecra: ECRA,
    estado: {},
    guardado: (k, padrao) => (k in guardados ? guardados[k] : padrao),
    guardar: (k, v) => { guardados[k] = v },
    pedir: (url) => { pedidos.push(url); return extra.resposta ? extra.resposta(url) : new Promise(() => {}) },
    refrescar: () => { ctx.refrescos = (ctx.refrescos || 0) + 1 },
    ...extra.ctx
  }
  return { ctx, pedidos, guardados }
}
const assentar = () => new Promise(resolve => setTimeout(resolve, 0))

test('página Carta: no portátil e no telemóvel (sem OpenCPN ao lado) pede a carta ao plugin da rota e desenha-a ao lado do painel, com os botões + e −', async () => {
  const { ctx, pedidos } = contexto({ resposta: async () => ({ ...DADOS, zoom: undefined, centro: undefined, em: undefined }) })
  const antes = carta.render(ctx)
  assert.match(antes, /<div class="carta-pag"><div class="carta-nossa">/)
  assert.match(antes, /A carregar a carta/)
  assert.match(antes, /Vento aparente/, 'o painel continua lá')
  assert.equal(pedidos.length, 1)
  assert.match(pedidos[0], /^\/plugins\/signalk-arlequin-rota\/carta\?latMin=/)
  carta.render(ctx)
  assert.equal(pedidos.length, 1, 'enquanto espera não pede outra vez')
  await assentar()
  assert.equal(ctx.refrescos, 1, 'quando a carta chega, desenha logo')
  const html = carta.render(ctx)
  assert.match(html, /<svg class="carta-svg"/)
  assert.match(html, /c-terra/)
  assert.match(html, /<button class="acao" data-acao="carta-menos"[^>]*>−<\/button>/)
  assert.match(html, /<button class="acao" data-acao="carta-mais"[^>]*>\+<\/button>/)
  assert.match(html, /não substitui a carta oficial/i)
  assert.match(html, /<g class="c-barco"/)
  assert.ok(!html.includes('A carregar a carta'))
})

test('página Carta: com o OpenCPN ao lado (no Pi), em demonstração, ou sem se saber ainda, não desenha a nossa carta nem a pede', () => {
  for (const [nome, extra] of [['OpenCPN', { opencpn: true }], ['ainda não se sabe', { opencpn: null }], ['demo', { demo: true }]]) {
    const { ctx, pedidos } = contexto({ ctx: extra })
    const html = carta.render(ctx)
    assert.ok(!html.includes('carta-nossa'), nome)
    assert.equal(pedidos.length, 0, nome)
    assert.match(html, /Vento aparente/, nome)
  }
  assert.match(carta.render(contexto({ ctx: { demo: true } }).ctx), /carta-demo/)
})

test('página Carta: + e − mudam o zoom, guardam-no no ecrã e pedem a carta outra vez; nas pontas o botão fica apagado', async () => {
  const { ctx, pedidos, guardados } = contexto({ resposta: async () => ({ ...DADOS }) })
  carta.render(ctx)
  await assentar()
  await carta.acao('carta-mais', {}, ctx)
  assert.equal(guardados['arlequin.carta.zoom'], 100)
  carta.render(ctx)
  assert.equal(pedidos.length, 2)
  assert.match(pedidos[1], /vista=10\.24$/)
  const fim = contexto({ guardados: { 'arlequin.carta.zoom': 1000 } })
  assert.match(carta.render(fim.ctx), /data-acao="carta-mais" disabled/)
  await carta.acao('carta-mais', {}, fim.ctx)
  assert.equal(fim.guardados['arlequin.carta.zoom'], 1000)
  const lixo = contexto({ guardados: { 'arlequin.carta.zoom': 'abc' } })
  carta.render(lixo.ctx)
  assert.match(lixo.pedidos[0], /vista=20\.48$/)
})

test('página Carta: sem posição do GPS a carta fica centrada em Oeiras e di-lo; sem resposta do plugin diz porquê e tenta outra vez mais tarde', async () => {
  const sem = contexto({ valores: { 'navigation.position': undefined }, resposta: async () => ({ ...DADOS }) })
  carta.render(sem.ctx)
  await assentar()
  const html = carta.render(sem.ctx)
  assert.match(html, /Sem posição do GPS: carta centrada em Oeiras/)
  assert.ok(!html.includes('c-barco'))
  const p = new URL(sem.pedidos[0], 'http://x').searchParams
  assert.ok(Math.abs((Number(p.get('latMin')) + Number(p.get('latMax'))) / 2 - CASA.lat) < 1e-4)
  const falha = contexto({ resposta: async () => { throw new Error('o plugin da rota não está ligado') } })
  carta.render(falha.ctx)
  await assentar()
  const h2 = carta.render(falha.ctx)
  assert.match(h2, /Sem carta: o plugin da rota não está ligado/)
  assert.equal(falha.pedidos.length, 1, 'não insiste de segundo a segundo')
  assert.match(h2, /Vento aparente/)
})

test('08/12, página Carta no cais: abaixo de meio nó o COG é um traço, e amarrado em porto a Polar diz "parado"', () => {
  const { ctx } = contexto({ valores: { 'navigation.speedOverGround': 0.15 }, ctx: { amarradoEmPorto: true } })
  const html = carta.render(ctx)
  assert.match(html, /COG · SOG<\/div><div class="[^"]*">— · 0,3</)
  assert.match(html, /Polar<\/div><div class="[^"]*"><span class="amarelo">parado<\/span>/)
  const andar = carta.render(contexto().ctx)
  assert.match(andar, /COG · SOG<\/div><div class="[^"]*">063° · 4,9</)
})
