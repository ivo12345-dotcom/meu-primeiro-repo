'use strict'
// Os dados da página Carta do ecrã (pedido do Ivo de 05/12/2026): a costa, os perigos que conhecemos,
// os portos e as marcas, para uma janela.
const test = require('node:test')
const assert = require('node:assert/strict')
const c = require('../lib/costa')
const carta = require('../lib/carta')

const costa = c.carregarCosta()
const fina = carta.carregarTerraFina()
// a barra do Tejo, de Cascais a Algés
const BARRA = { latMin: 38.6, latMax: 38.75, lonMin: -9.45, lonMax: -9.15 }
const dados = (extra = {}) => ({ aneis: fina.aneis, zonas: costa.zonas, destinos: costa.destinos, ...extra })
const emTerra = (m, p) => m.terra.reduce((n, anel) => n + (c.dentroAnel(p, anel) ? 1 : 0), 0) % 2 === 1
const larguraMn = (j) => (j.lonMax - j.lonMin) * 60 * Math.cos((j.latMin + j.latMax) / 2 * Math.PI / 180)

test('lerJanela: os 4 limites em graus, em texto (do endereço) ou em número', () => {
  assert.deepEqual(carta.lerJanela({ latMin: '38.6', latMax: '38.75', lonMin: '-9.45', lonMax: '-9.15' }), { janela: BARRA })
  assert.deepEqual(carta.lerJanela(BARRA), { janela: BARRA })
})

test('lerJanela: recusa o que falta, o que não é número, os limites trocados, fora do mundo, e janelas minúsculas ou enormes', () => {
  const com = (o) => carta.lerJanela({ ...BARRA, ...o }).erro
  assert.match(com({ latMin: undefined }), /faltam os limites da janela/)
  assert.match(com({ lonMax: 'abc' }), /faltam os limites da janela/)
  assert.match(com({ lonMax: '' }), /faltam os limites da janela/)
  assert.match(com({ latMin: 38.8 }), /limites trocados/)
  assert.match(com({ lonMin: -9.1 }), /limites trocados/)
  assert.match(com({ latMax: 91 }), /fora do mundo/)
  assert.match(com({ lonMin: -181 }), /fora do mundo/)
  assert.match(com({ latMax: 38.6005 }), /janela pequena demais/)
  assert.match(com({ latMin: 20, latMax: 60 }), /janela grande demais/)
  assert.match(carta.lerJanela(null).erro, /faltam os limites da janela/)
})

test('tolerancia: um ponto do ecrã, mais ou menos — cresce com a janela e tem mínimo e máximo', () => {
  const j = (mn) => ({ latMin: 38.6, latMax: 38.6 + mn / 60, lonMin: -9.4, lonMax: -9.4 + mn / 60 })
  assert.equal(carta.tolerancia(j(0.5)), 0.004)
  assert.ok(Math.abs(carta.tolerancia(j(16)) - 0.02) < 1e-9)
  assert.equal(carta.tolerancia(j(600)), 0.25)
})

test('a terra fina carrega-se do ficheiro da carta e tem mais pormenor do que a das rotas', () => {
  assert.equal(fina.fina, true)
  const pontos = (aneis) => aneis.reduce((n, a) => n + a.length, 0)
  assert.ok(pontos(fina.aneis) > 2 * pontos(costa.aneis), `${pontos(fina.aneis)} / ${pontos(costa.aneis)}`)
  // sem o ficheiro (uma pasta vazia), não rebenta: diz que não há e o plugin usa a das rotas
  assert.deepEqual(carta.carregarTerraFina(__dirname), { aneis: null, fina: false })
})

test('montarCarta na barra do Tejo: a janela pedida, a terra recortada a ela, os Cachopos e os portos lá dentro', () => {
  const m = carta.montarCarta(dados(), BARRA)
  assert.deepEqual(m.janela, BARRA)
  assert.ok(m.terra.length >= 1)
  for (const anel of m.terra) {
    for (const [lat, lon] of anel) assert.ok(lat >= BARRA.latMin - 1e-4 && lat <= BARRA.latMax + 1e-4 && lon >= BARRA.lonMin - 1e-4 && lon <= BARRA.lonMax + 1e-4, `${lat} ${lon}`)
  }
  const pontos = m.terra.reduce((n, a) => n + a.length, 0)
  assert.ok(pontos > 300 && pontos <= 6000, String(pontos))
  // mar e terra onde devem estar: o meio do rio ao largo de Algés, o mar ao largo de Cascais; Sintra e a Trafaria em terra
  assert.equal(emTerra(m, { lat: 38.685, lon: -9.235 }), false)
  assert.equal(emTerra(m, { lat: 38.65, lon: -9.42 }), false)
  assert.equal(emTerra(m, { lat: 38.74, lon: -9.3 }), true)
  assert.equal(emTerra(m, { lat: 38.63, lon: -9.19 }), true)
  assert.deepEqual(m.zonas.map(z => z.nome).sort(), ['Cachopo do Norte (barra do Tejo)', 'Cachopo do Sul e Banco do Bugio (barra do Tejo)'])
  assert.ok(m.zonas.every(z => z.tipo === 'baixio' && z.pontos.length >= 4))
  const nomes = m.portos.map(p => p.nome)
  for (const n of ['Cascais', 'Oeiras', 'Algés (CNA)']) assert.ok(nomes.includes(n), nomes.join())
  assert.ok(!nomes.includes('Peniche') && !nomes.includes('Sesimbra'))
  for (const p of m.portos) assert.ok(p.lat >= BARRA.latMin && p.lat <= BARRA.latMax && p.lon >= BARRA.lonMin && p.lon <= BARRA.lonMax, JSON.stringify(p))
  // o porto fica no cais (o fim da aproximação)
  const oeiras = costa.destinos.find(d => d.id === 'oeiras').aproximacao.at(-1)
  assert.deepEqual(m.portos.find(p => p.id === 'oeiras'), { id: 'oeiras', nome: 'Oeiras', lat: oeiras[0], lon: oeiras[1] })
  assert.match(m.fonte, /Costa e marcas: © OpenStreetMap/)
  assert.match(m.fonte, /não substitui a carta oficial/i)
})

test('montarCarta: ao perto vê-se o porto de recreio de Oeiras (a bacia é mar, os molhes são terra à volta)', () => {
  const j = { latMin: 38.670, latMax: 38.682, lonMin: -9.326, lonMax: -9.308 }
  const m = carta.montarCarta(dados(), j)
  assert.ok(larguraMn(j) < 1)
  const cais = costa.destinos.find(d => d.id === 'oeiras').aproximacao.at(-1)
  assert.equal(emTerra(m, { lat: cais[0], lon: cais[1] }), false, 'o cais fica na água')
  assert.equal(emTerra(m, { lat: 38.681, lon: -9.317 }), true, 'a norte, a vila')
  assert.equal(emTerra(m, { lat: 38.671, lon: -9.317 }), false, 'a sul, o rio')
})

test('montarCarta no mar alto: sem terra, sem zonas e sem portos, e não rebenta', () => {
  const m = carta.montarCarta(dados(), { latMin: 38, latMax: 38.5, lonMin: -11, lonMax: -10.5 })
  assert.deepEqual([m.terra, m.zonas, m.portos, m.marcas, m.molhes], [[], [], [], [], []])
})

test('montarCarta longe: a costa inteira cabe (com menos pormenor) e traz o separador de tráfego e as Berlengas', () => {
  const j = { latMin: 36.5, latMax: 42.2, lonMin: -11, lonMax: -7 }
  const m = carta.montarCarta(dados(), j)
  const pontos = m.terra.reduce((n, a) => n + a.length, 0)
  assert.ok(pontos > 200 && pontos <= 6000, String(pontos))
  const nomes = m.zonas.map(z => z.nome)
  assert.ok(nomes.includes('Berlengas') && nomes.includes('Separador de tráfego do Cabo da Roca'), nomes.join())
  assert.equal(m.portos.length, costa.destinos.length)
})

test('as marcas (faróis, boias, pedras…) e os molhes: só os da janela; ao longe só as mais importantes', () => {
  const marcas = [
    { t: 'farol', lat: 38.66, lon: -9.3, nome: 'Bugio', sigla: 'Fl G 5s', imp: 0 },
    { t: 'luz', lat: 38.676, lon: -9.3166, nome: 'Molhe sul', sigla: 'Fl R 3s', imp: 1 },
    { t: 'boia', lat: 38.67, lon: -9.33, nome: 'N.º 2', sigla: 'Fl R 4s', imp: 2 },
    { t: 'farol', lat: 39.36, lon: -9.4, nome: 'Carvoeiro', sigla: 'Fl(3)R 15s', imp: 0 }
  ]
  const molhes = [[[38.6765, -9.3165], [38.677, -9.3148]], [[39.35, -9.37], [39.351, -9.372]]]
  const nomes = (j) => carta.montarCarta(dados({ marcas, molhes }), j).marcas.map(x => x.nome)
  assert.deepEqual(nomes(BARRA), ['Bugio', 'Molhe sul', 'N.º 2'])
  // ~47 MN de largura: sem as boias; ~190 MN: só os faróis
  assert.deepEqual(nomes({ latMin: 38.3, latMax: 39, lonMin: -9.8, lonMax: -8.8 }), ['Bugio', 'Molhe sul'])
  assert.deepEqual(nomes({ latMin: 37, latMax: 40, lonMin: -11, lonMax: -7 }), ['Bugio', 'Carvoeiro'])
  const perto = carta.montarCarta(dados({ marcas, molhes }), BARRA)
  assert.deepEqual(perto.molhes, [[[38.6765, -9.3165], [38.677, -9.3148]]])
  assert.deepEqual(perto.marcas[0], { t: 'farol', lat: 38.66, lon: -9.3, nome: 'Bugio', sigla: 'Fl G 5s', imp: 0 })
  // ao longe os molhes não se veem: não vão
  assert.deepEqual(carta.montarCarta(dados({ marcas, molhes }), { latMin: 37, latMax: 40, lonMin: -11, lonMax: -7 }).molhes, [])
})

test('a rota do plano ativo vai inteira (o ecrã corta-a à janela), com o nome do destino', () => {
  const rota = [{ lat: 38.676, lon: -9.317 }, { lat: 38.67, lon: -9.34 }, { lat: 38.69, lon: -9.41 }]
  const m = carta.montarCarta(dados({ rota: { pontos: rota, destino: 'Cascais' } }), BARRA)
  assert.deepEqual(m.rota, { pontos: [[38.676, -9.317], [38.67, -9.34], [38.69, -9.41]], destino: 'Cascais' })
  assert.equal(carta.montarCarta(dados(), BARRA).rota, null)
  assert.equal(carta.montarCarta(dados({ rota: { pontos: [{ lat: 38.6, lon: -9.3 }], destino: 'X' } }), BARRA).rota, null, 'um ponto só não é rota')
})

// ---------- o pedido do ecrã: GET /carta?latMin&latMax&lonMin&lonMax ----------
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const zlib = require('node:zlib')
const { appFalso, plugin, calcular } = require('./ajuda')

// como o chamar das ajudas, mas com o que vem no endereço (query)
const pedirCarta = (r, query) => new Promise((resolve) => {
  const res = { code: 200, status (x) { this.code = x; return this }, json (j) { resolve({ code: this.code, ...j }) } }
  r.get['/carta']({ query, params: {}, body: undefined }, res)
})
const TEXTO = { latMin: '38.6', latMax: '38.75', lonMin: '-9.45', lonMax: '-9.15' }

test('GET /carta: antes de arrancar 503; a janela mal pedida 400 com o motivo; bem pedida, a carta da janela com a costa fina', async () => {
  const app = appFalso()
  const { p, r } = plugin(app)
  assert.equal((await pedirCarta(r, TEXTO)).code, 503)
  p.start({ pasta: path.join(app.dir, 'dados') })
  const mau = await pedirCarta(r, { ...TEXTO, lonMax: 'abc' })
  assert.equal(mau.code, 400)
  assert.equal(mau.ok, false)
  assert.match(mau.erro, /faltam os limites da janela/)
  assert.equal((await pedirCarta(r, undefined)).code, 400)
  const x = await pedirCarta(r, TEXTO)
  assert.equal(x.code, 200)
  assert.deepEqual(x.janela, BARRA)
  assert.equal(x.fina, true)
  // é a mesma carta que o lib/carta.js monta com a costa fina, as zonas, os destinos e as marcas do plugin
  const esperado = carta.montarCarta(dados(carta.carregarMarcas()), BARRA)
  assert.deepEqual(x.terra, esperado.terra)
  assert.deepEqual(x.zonas, esperado.zonas)
  assert.deepEqual(x.portos, esperado.portos)
  assert.deepEqual([x.marcas, x.molhes, x.rota], [esperado.marcas, esperado.molhes, null])
  // com o ficheiro das marcas do repositório, na barra do Tejo estão o Bugio e as boias do canal
  assert.ok(x.marcas.some(m => m.t === 'farol' && m.nome === 'Bugio'), 'falta o farol do Bugio')
  assert.ok(x.marcas.some(m => m.t === 'boia' && m.cor === 'verde') && x.marcas.some(m => m.t === 'boia' && m.cor === 'vermelha'), 'faltam as boias do canal')
  assert.ok(x.molhes.length > 10, 'faltam os molhes')
  assert.match(x.fonte, /não substitui a carta oficial/)
  p.stop()
})

test('GET /carta: sem o ficheiro da costa fina (ou com ele estragado) desenha com a costa das rotas e di-lo; não rebenta', async () => {
  for (const terraCarta of [() => ({ aneis: null, fina: false }), () => { throw new Error('ficheiro estragado') }]) {
    const app = appFalso()
    const { p, r } = plugin(app, { terraCarta })
    p.start({ pasta: path.join(app.dir, 'dados') })
    const x = await pedirCarta(r, TEXTO)
    assert.equal(x.code, 200)
    assert.equal(x.fina, false)
    assert.deepEqual(x.terra, carta.montarCarta({ aneis: costa.aneis, zonas: costa.zonas, destinos: costa.destinos }, BARRA).terra)
    assert.ok(x.terra.length >= 1)
    p.stop()
  }
})

test('GET /carta: um destino guardado pelo Ivo também aparece; a rota do plano ativo vai com o nome do destino e sai quando o plano termina', async () => {
  const app = appFalso()
  const { p, r } = plugin(app)
  p.start({ pasta: path.join(app.dir, 'dados') })
  const { chamar } = require('./ajuda')
  const novo = await chamar(r.post['/destinos'], { body: { nome: 'Fundeadouro de teste', lat: 38.66, lon: -9.3, conhecido: false, abrigo: false } })
  assert.equal(novo.code, 201, novo.erro)
  assert.ok((await pedirCarta(r, TEXTO)).portos.some(d => d.nome === 'Fundeadouro de teste'))
  assert.equal((await pedirCarta(r, TEXTO)).rota, null)
  const { id, resultado } = await calcular(r, { destino: 'alges', tripulacao: 'acompanhado', pessoas: 2 })
  const a = await chamar(r.post['/ativar'], { body: { id, alternativa: 0 } })
  assert.equal(a.code, 200, a.erro)
  const x = await pedirCarta(r, TEXTO)
  assert.equal(x.rota.destino, 'Algés (CNA)')
  assert.deepEqual(x.rota.pontos, resultado.alternativas[0].pontosRota.map(q => [q.lat, q.lon]))
  assert.ok(x.rota.pontos.length >= 2)
  const fim = await chamar(r.post['/plano-ativo/terminar'], { body: {} })
  assert.equal(fim.code, 200, fim.erro)
  assert.equal((await pedirCarta(r, TEXTO)).rota, null)
  p.stop()
})

test('o ficheiro das marcas do repositório (OpenStreetMap, 06/12/2026): os faróis da nossa costa com a sigla, e só símbolos que o ecrã sabe desenhar', () => {
  const { marcas, molhes } = carta.carregarMarcas()
  assert.ok(marcas.length > 500 && molhes.length > 1000, `${marcas.length} marcas, ${molhes.length} molhes`)
  const farol = (nome) => marcas.find(m => m.t === 'farol' && m.nome === nome)
  for (const nome of ['Cabo da Roca', 'Cabo Raso', 'Guia', 'Bugio', 'Cabo Espichel', 'Cabo Carvoeiro', 'Berlenga', 'Cabo De Sao Vicente']) assert.equal(farol(nome)?.imp, 0, nome)
  assert.equal(farol('Cabo Carvoeiro').sigla, 'Fl(3)R 15s 57m 15M')
  assert.equal(farol('Guia').sigla, 'Iso WR 2s 58m 19M')
  for (const m of marcas) {
    assert.ok(['farol', 'luz', 'boia', 'baliza', 'pedra', 'destroco', 'obstrucao'].includes(m.t), JSON.stringify(m))
    assert.ok([0, 1, 2].includes(m.imp), JSON.stringify(m))
    assert.ok(m.cor === undefined || ['vermelha', 'verde', 'amarela', 'preta'].includes(m.cor), JSON.stringify(m))
    // dentro da caixa da costa continental
    assert.ok(m.lat > 36.8 && m.lat < 42.2 && m.lon > -10.5 && m.lon < -6.9, JSON.stringify(m))
  }
})

test('as marcas e os molhes da carta leem-se de um ficheiro que pode não existir (sem ele, carta sem marcas); estragado, diz que não leu', () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'carta-marcas-'))
  assert.deepEqual(carta.carregarMarcas(pasta), { marcas: [], molhes: [] })
  const conteudo = { marcas: [{ t: 'farol', lat: 38.66, lon: -9.3, nome: 'Bugio', sigla: 'Fl G 5s', imp: 0 }, { t: 'boia', lat: 'x', lon: -9.3 }, null], molhes: [[[38.6765, -9.3165], [38.677, -9.3148]], [[38.6, -9.3]], 'lixo'] }
  fs.writeFileSync(path.join(pasta, carta.FICHEIRO_MARCAS), zlib.gzipSync(JSON.stringify(conteudo)))
  // só o que tem posição (as marcas) e pelo menos dois pontos (os molhes)
  assert.deepEqual(carta.carregarMarcas(pasta), { marcas: [conteudo.marcas[0]], molhes: [conteudo.molhes[0]] })
  fs.writeFileSync(path.join(pasta, carta.FICHEIRO_MARCAS), 'isto não é gzip')
  assert.throws(() => carta.carregarMarcas(pasta))
  fs.rmSync(pasta, { recursive: true, force: true })
})

test('GET /carta: com o ficheiro das marcas, os faróis e os molhes da janela vão na resposta; estragado, a carta vai sem marcas', async () => {
  const marcas = [{ t: 'farol', lat: 38.66, lon: -9.3, nome: 'Bugio', sigla: 'Fl G 5s', imp: 0 }, { t: 'farol', lat: 39.36, lon: -9.4, nome: 'Carvoeiro', sigla: 'Fl(3)R 15s', imp: 0 }]
  const molhes = [[[38.6765, -9.3165], [38.677, -9.3148]]]
  const app = appFalso()
  const { p, r } = plugin(app, { marcasCarta: () => ({ marcas, molhes }) })
  p.start({ pasta: path.join(app.dir, 'dados') })
  const x = await pedirCarta(r, TEXTO)
  assert.deepEqual(x.marcas, [marcas[0]])
  assert.deepEqual(x.molhes, molhes)
  p.stop()
  const app2 = appFalso()
  const q = plugin(app2, { marcasCarta: () => { throw new Error('estragado') } })
  q.p.start({ pasta: path.join(app2.dir, 'dados') })
  const y = await pedirCarta(q.r, TEXTO)
  assert.equal(y.code, 200)
  assert.deepEqual([y.marcas, y.molhes], [[], []])
  assert.ok(app2.erros.some(m => /carta: não li as marcas/.test(m)), JSON.stringify(app2.erros))
  q.p.stop()
})

test('com as milhas que se veem no ecrã (vista), o pormenor da costa e as marcas afinam-se por elas e não pela janela pedida, que é maior do que o ecrã', async () => {
  assert.equal(carta.lerVista({ vista: '20.48' }), 20.48)
  assert.equal(carta.lerVista({ vista: 5 }), 5)
  for (const lixo of [undefined, null, {}, { vista: 'abc' }, { vista: '0' }, { vista: '-3' }, { vista: '' }, { vista: 'Infinity' }]) assert.equal(carta.lerVista(lixo), null, JSON.stringify(lixo))
  const larga = { latMin: 38.3, latMax: 39.0, lonMin: -9.8, lonMax: -8.8 } // ~47 MN de largura
  assert.ok(Math.abs(carta.tolerancia(larga, carta.PADRAO, 20) - 0.025) < 1e-9)
  assert.equal(carta.tolerancia(larga, carta.PADRAO, 1), 0.004, 'o mínimo continua a valer')
  const pontos = (m) => m.terra.reduce((n, a) => n + a.length, 0)
  const semVista = carta.montarCarta(dados(), larga)
  const comVista = carta.montarCarta(dados(), larga, { vistaMn: 10 })
  assert.ok(pontos(comVista) > 1.5 * pontos(semVista), `${pontos(comVista)} / ${pontos(semVista)}`)
  // as boias (imp 2) só ao perto: com 10 MN à vista aparecem, ainda que a janela pedida tenha 47 MN
  const marcas = [{ t: 'boia', lat: 38.67, lon: -9.33, nome: 'N.º 2', sigla: 'Fl R 4s', imp: 2 }]
  assert.deepEqual(carta.montarCarta(dados({ marcas }), larga).marcas, [])
  assert.deepEqual(carta.montarCarta(dados({ marcas }), larga, { vistaMn: 10 }).marcas, marcas)
  // e o pedido do ecrã leva-as (&vista=)
  const app = appFalso()
  const { p, r } = plugin(app)
  p.start({ pasta: path.join(app.dir, 'dados') })
  const texto = { latMin: '38.3', latMax: '39', lonMin: '-9.8', lonMax: '-8.8' }
  const a = await pedirCarta(r, texto)
  const b = await pedirCarta(r, { ...texto, vista: '10' })
  assert.deepEqual(b.terra, comVista.terra)
  assert.ok(pontos(b) > 1.5 * pontos(a))
  p.stop()
})
