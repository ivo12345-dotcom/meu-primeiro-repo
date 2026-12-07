'use strict'
// A genoa em rizos (as 3 bolinhas da genoa do Arlequin: Ivo, 06/12/2026) e a borboleta: o estado
// (lib/velas.js), a tabela (lib/tabela.js) e o plugin (pedidos, caminhos, velas.json antigo).
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const zlib = require('node:zlib')
const { EventEmitter } = require('node:events')
const disco = require('../lib/disco')
const velas = require('../lib/velas')
const tabela = require('../lib/tabela')
const criar = require('..')
// os ensaios não perguntam nada ao Windows deste computador (o aviso do portátil tem os seus: portatil.test.js)
require('../lib/portatil').ler = async () => null

const GRAU = Math.PI / 180
const EU = 'vessels.urn:mrn:signalk:uuid:arlequin'
const INICIO = Date.UTC(2026, 11, 6, 15, 0, 0)
disco.usoDisco = () => ({ total: 256e9, livre: 128e9, usadoPct: 50 })

// ── o estado ────────────────────────────────────────────────────────────────────────────────────

test('estado novo: grande inteira, genoa toda (0 rizos), sem borboleta; já não há percentagem no estado', () => {
  const e = velas.novoEstadoVelas()
  assert.equal(e.grandeRizos, 0)
  assert.equal(e.genoaRizos, 0)
  assert.equal(e.borboleta, false)
  assert.ok(!('genoaPct' in e))
  assert.deepEqual(velas.GENOA, [0, 1, 2, 3, -1])
})

test('genoa: toda, 1, 2 ou 3 rizos, ou enrolada (−1); o resto dá um erro que diz o que vale', () => {
  let e = velas.novoEstadoVelas()
  for (const r of [1, 2, 3, -1, 0]) {
    e = velas.mudar(e, { genoaRizos: r }, 1000, 6)
    assert.equal(e.genoaRizos, r)
  }
  assert.equal(e.grandeRizos, 0, 'a grande não mexe')
  for (const mau of [4, -2, 1.5, NaN, '1']) {
    assert.throws(() => velas.mudar(e, { genoaRizos: mau }, 0, 6), /Genoa: 0 \(toda\), 1, 2, 3 rizos ou -1 \(enrolada\)/, String(mau))
  }
})

test('a percentagem nominal de cada rizo (para a coluna genoaPct e a AI): 100, 70, 50, 30 e 0 enrolada', () => {
  assert.deepEqual([0, 1, 2, 3, -1].map(velas.pctNominal), [100, 70, 50, 30, 0])
})

test('um pedido antigo em percentagem (página antiga aberta no telemóvel) converte-se em rizos', () => {
  const de = (pct) => velas.mudar(velas.novoEstadoVelas(), { genoaPct: pct }, 0, 6).genoaRizos
  // os quatro botões de antes
  assert.deepEqual([100, 70, 50, 0].map(de), [0, 1, 2, -1])
  // outros valores: ≥ 85 toda, ≥ 60 um rizo, ≥ 40 dois, acima de 0 três
  assert.deepEqual([90, 85, 84, 60, 59, 40, 39, 1].map(de), [0, 0, 1, 1, 2, 2, 3, 3])
  for (const mau of [150, -5, NaN]) assert.throws(() => de(mau), /Genoa: percentagem de 0 a 100/, String(mau))
  // com os dois no mesmo pedido mandam os rizos
  assert.equal(velas.mudar(velas.novoEstadoVelas(), { genoaRizos: 3, genoaPct: 100 }, 0, 6).genoaRizos, 3)
})

test('velas.json antigo (com genoaPct) migra ao ler; o novo passa igual; lixo fica na omissão', () => {
  const antigo = { grandeRizos: 1, genoaPct: 70, mudouEm: 123, twsNaMudanca: 5, lembradoEm: null }
  assert.deepEqual(velas.lido(antigo), { grandeRizos: 1, genoaRizos: 1, borboleta: false, mudouEm: 123, twsNaMudanca: 5, lembradoEm: null })
  assert.deepEqual([100, 70, 50, 0].map(p => velas.lido({ genoaPct: p }).genoaRizos), [0, 1, 2, -1])
  const novo = { grandeRizos: 2, genoaRizos: 3, borboleta: true, mudouEm: 9, twsNaMudanca: 4, lembradoEm: 8 }
  assert.deepEqual(velas.lido(novo), novo)
  assert.deepEqual(velas.lido({}), velas.novoEstadoVelas())
  const lixo = velas.lido({ grandeRizos: 'x', genoaRizos: 7, borboleta: 'sim' })
  assert.deepEqual([lixo.grandeRizos, lixo.genoaRizos, lixo.borboleta], [0, 0, false])
  // uma borboleta guardada com uma vela recolhida não faz sentido: sai
  assert.equal(velas.lido({ grandeRizos: -1, genoaRizos: 0, borboleta: true }).borboleta, false)
})

test('borboleta: liga e desliga com as duas velas em cima; rizar não a tira; recolher uma vela tira-a', () => {
  let e = velas.mudar(velas.novoEstadoVelas(), { borboleta: true }, 1000, 6)
  assert.equal(e.borboleta, true)
  assert.equal(e.mudouEm, 1000, 'conta como mudança nas velas (o lembrete recomeça)')
  e = velas.mudar(e, { genoaRizos: 2 }, 2000, 6)
  assert.equal(e.borboleta, true, 'rizar a genoa não tira a borboleta')
  e = velas.mudar(e, { grandeRizos: 1 }, 3000, 6)
  assert.equal(e.borboleta, true)
  assert.equal(velas.mudar(e, { genoaRizos: -1 }, 4000, 6).borboleta, false, 'genoa enrolada')
  assert.equal(velas.mudar(e, { grandeRizos: -1 }, 4000, 6).borboleta, false, 'grande arriada')
  assert.equal(velas.mudar(e, { borboleta: false }, 4000, 6).borboleta, false)
})

test('borboleta com uma vela recolhida não se liga, e diz porquê; só vale true ou false', () => {
  const semGenoa = velas.mudar(velas.novoEstadoVelas(), { genoaRizos: -1 }, 0, 6)
  assert.throws(() => velas.mudar(semGenoa, { borboleta: true }, 0, 6), /Borboleta: só com a grande e a genoa em cima/)
  const semGrande = velas.mudar(velas.novoEstadoVelas(), { grandeRizos: -1 }, 0, 6)
  assert.throws(() => velas.mudar(semGrande, { borboleta: true }, 0, 6), /Borboleta: só com a grande e a genoa em cima/)
  assert.throws(() => velas.mudar(velas.novoEstadoVelas(), { genoaRizos: -1, borboleta: true }, 0, 6), /Borboleta: só com a grande e a genoa em cima/)
  assert.throws(() => velas.mudar(velas.novoEstadoVelas(), { borboleta: 'sim' }, 0, 6), /Borboleta: true ou false/)
  // desligar com uma vela recolhida é sempre possível
  assert.equal(velas.mudar(semGenoa, { borboleta: false }, 0, 6).borboleta, false)
})

test('a borboleta desliga-se sozinha com o vento aparente à frente dos 110° 2 min seguidos', () => {
  const S = 1000
  let m = { borboleta: true, aFrenteDesde: null }
  // pela popa: fica
  m = velas.borboletaComVento(m, 170 * GRAU, 0)
  assert.deepEqual(m, { borboleta: true, aFrenteDesde: null })
  // o vento passa para os 100°: começa a contar, e só aos 2 min sai
  m = velas.borboletaComVento(m, 100 * GRAU, 10 * S)
  assert.deepEqual(m, { borboleta: true, aFrenteDesde: 10 * S })
  m = velas.borboletaComVento(m, 95 * GRAU, 129 * S)
  assert.equal(m.borboleta, true, 'ainda não passaram 2 min')
  m = velas.borboletaComVento(m, 95 * GRAU, 130 * S)
  assert.deepEqual(m, { borboleta: false, aFrenteDesde: null })
  // desligada, não volta a ligar sozinha
  assert.deepEqual(velas.borboletaComVento(m, 175 * GRAU, 200 * S), { borboleta: false, aFrenteDesde: null })
})

test('borboleta e vento: por bombordo (ângulo negativo, ou acima de 180°) conta igual; o limite são mesmo os 110°', () => {
  const frente = (awa) => velas.borboletaComVento({ borboleta: true, aFrenteDesde: null }, awa, 5).aFrenteDesde !== null
  assert.equal(frente(-100 * GRAU), true)
  assert.equal(frente(260 * GRAU), true, '260° é −100°')
  assert.equal(frente(-170 * GRAU), false)
  assert.equal(frente(109 * GRAU), true)
  assert.equal(frente(110 * GRAU), false)
  assert.equal(frente(0), true, 'aproado ao vento')
})

test('borboleta e vento: uma guinada curta não a tira (voltou para a popa: a contagem recomeça)', () => {
  const S = 1000
  let m = { borboleta: true, aFrenteDesde: null }
  m = velas.borboletaComVento(m, 90 * GRAU, 0)
  m = velas.borboletaComVento(m, 90 * GRAU, 60 * S)
  m = velas.borboletaComVento(m, 160 * GRAU, 61 * S) // voltou para a popa
  assert.deepEqual(m, { borboleta: true, aFrenteDesde: null })
  m = velas.borboletaComVento(m, 90 * GRAU, 62 * S)
  m = velas.borboletaComVento(m, 90 * GRAU, 181 * S)
  assert.equal(m.borboleta, true, 'só 119 s seguidos')
  assert.equal(velas.borboletaComVento(m, 90 * GRAU, 182 * S).borboleta, false)
})

test('borboleta e vento: sem leitura do vento não mexe, e o que estava contado deixa de valer', () => {
  const S = 1000
  let m = { borboleta: true, aFrenteDesde: null }
  m = velas.borboletaComVento(m, 90 * GRAU, 0)
  for (const semLeitura of [undefined, null, NaN]) {
    assert.deepEqual(velas.borboletaComVento(m, semLeitura, 500 * S), { borboleta: true, aFrenteDesde: null }, String(semLeitura))
  }
})

// ── a tabela ────────────────────────────────────────────────────────────────────────────────────

const ANTES = ['t', 'lat', 'lon', 'proa', 'cog', 'sog', 'stw', 'tws', 'twa', 'twd', 'aws', 'awa', 'rajada',
  'adorno', 'caimento', 'pressao', 'rpm', 'litrosHora', 'grandeRizos', 'genoaPct', 'profundidade', 'soc',
  'simulado', 'estavel', 'consumoMedido']

test('tabela: genoaRizos e borboleta acrescentam-se NO FIM; as 25 colunas de antes ficam onde estavam', () => {
  assert.deepEqual(tabela.COLUNAS.slice(0, 25), ANTES)
  assert.deepEqual(tabela.COLUNAS.slice(25), ['genoaRizos', 'borboleta'])
})

test('tabela: a linha leva os rizos da genoa, a percentagem nominal e a borboleta (1/0; em branco sem estado)', () => {
  const linha = (valores) => {
    const texto = tabela.linha({ v: (c) => valores[c], agora: INICIO, rajadaMs: null, simulado: false, estavel: false })
    assert.equal(texto.split(',').length, tabela.COLUNAS.length)
    return Object.fromEntries(tabela.COLUNAS.map((c, i) => [c, texto.split(',')[i]]))
  }
  const a = linha({ 'sails.grande.rizos': 1, 'sails.genoa.rizos': 2, 'sails.genoa.percentagem': 50, 'sails.borboleta': true })
  assert.deepEqual([a.grandeRizos, a.genoaPct, a.genoaRizos, a.borboleta], ['1', '50', '2', '1'])
  const b = linha({ 'sails.grande.rizos': 0, 'sails.genoa.rizos': -1, 'sails.genoa.percentagem': 0, 'sails.borboleta': false })
  assert.deepEqual([b.genoaPct, b.genoaRizos, b.borboleta], ['0', '-1', '0'])
  const c = linha({})
  assert.deepEqual([c.genoaPct, c.genoaRizos, c.borboleta], ['', '', ''])
})

// ── o plugin ────────────────────────────────────────────────────────────────────────────────────

function appFalso (dir) {
  const app = { valores: {}, notificacoes: [], estado: '', signalk: new EventEmitter(), selfContext: EU }
  app.dir = dir || fs.mkdtempSync(path.join(os.tmpdir(), 'arlequin-cn-velas-'))
  app.getDataDirPath = () => path.join(app.dir, 'plugin')
  app.handleMessage = (id, d) => { for (const u of d.updates) for (const v of u.values) { if (v.path.startsWith('notifications.')) app.notificacoes.push({ path: v.path, ...v.value }); else app.valores[v.path] = v.value } }
  app.setPluginStatus = (s) => { app.estado = s }
  app.error = () => {}
  return app
}
const rotas = (p) => { const r = { get: {}, post: {} }; p.registerWithRouter({ get: (k, h) => { r.get[k] = h }, post: (k, h) => { r.post[k] = h } }); return r }
const chamar = (h, body, query = {}) => new Promise((resolve) => { const res = { code: 200, status (c) { this.code = c; return this }, json (j) { resolve({ code: this.code, ...j }) } }; h({ body, query }, res) })
// awa: o vento aparente em graus; undefined = a caixa não manda vento
function enviar (app, { tws = 6, awa } = {}) {
  const values = [
    { path: 'navigation.position', value: { latitude: 39.0, longitude: -9.6 } },
    { path: 'navigation.headingTrue', value: 0.5 },
    { path: 'navigation.speedThroughWater', value: 2.5 },
    { path: 'navigation.speedOverGround', value: 2.5 },
    { path: 'environment.wind.speedTrue', value: tws }
  ]
  if (awa !== undefined) values.push({ path: 'environment.wind.angleApparent', value: awa * GRAU })
  app.signalk.emit('unfilteredDelta', { context: EU, updates: [{ $source: 'nmea0183.GP', timestamp: new Date().toISOString(), values }] })
}
function correr (t, app, n, opc) { for (let i = 0; i < n; i++) { enviar(app, opc); t.mock.timers.tick(1000) } }
const csv = (f) => zlib.gunzipSync(fs.readFileSync(f)).toString('utf8').trim().split('\n').map(l => l.split(','))
const pastaDados = (app) => path.join(app.dir, 'dados')
const velasJson = (app) => JSON.parse(fs.readFileSync(path.join(app.getDataDirPath(), 'velas.json'), 'utf8'))

test('plugin: ao arrancar publica os rizos da genoa, a percentagem nominal e a borboleta', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: INICIO })
  const app = appFalso()
  const p = criar(app)
  p.start({ pasta: pastaDados(app) })
  assert.equal(app.valores['sails.grande.rizos'], 0)
  assert.equal(app.valores['sails.genoa.rizos'], 0)
  assert.equal(app.valores['sails.genoa.percentagem'], 100)
  assert.equal(app.valores['sails.borboleta'], false)
  p.stop()
})

test('plugin: POST com rizos da genoa e borboleta muda, publica, responde com o estado novo e sobrevive a um reinício', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: INICIO })
  const app = appFalso()
  const p = criar(app)
  p.start({ pasta: pastaDados(app) })
  const r = rotas(p)
  const a = await chamar(r.post['/velas'], { genoaRizos: 2 })
  assert.deepEqual(a, { code: 200, ok: true, grandeRizos: 0, genoaRizos: 2, borboleta: false })
  assert.equal(app.valores['sails.genoa.rizos'], 2)
  assert.equal(app.valores['sails.genoa.percentagem'], 50)
  const b = await chamar(r.post['/velas'], { borboleta: true })
  assert.deepEqual(b, { code: 200, ok: true, grandeRizos: 0, genoaRizos: 2, borboleta: true })
  assert.equal(app.valores['sails.borboleta'], true)
  assert.deepEqual(await chamar(r.get['/velas'], {}), { code: 200, grandeRizos: 0, genoaRizos: 2, borboleta: true })
  const mau = await chamar(r.post['/velas'], { genoaRizos: 5 })
  assert.equal(mau.code, 400)
  assert.match(mau.erro, /Genoa: 0 \(toda\)/)
  assert.equal(app.valores['sails.genoa.rizos'], 2, 'um pedido recusado não muda nada')
  const guardado = velasJson(app)
  assert.deepEqual([guardado.grandeRizos, guardado.genoaRizos, guardado.borboleta], [0, 2, true])
  assert.ok(!('genoaPct' in guardado))
  p.stop()
  const app2 = appFalso(app.dir)
  const p2 = criar(app2)
  p2.start({ pasta: pastaDados(app) })
  assert.equal(app2.valores['sails.genoa.rizos'], 2)
  assert.equal(app2.valores['sails.borboleta'], true)
  const est = await chamar(rotas(p2).get['/estado'], {})
  assert.deepEqual(est.velas, { grandeRizos: 0, genoaRizos: 2, borboleta: true })
  p2.stop()
})

test('plugin: recolher uma vela tira a borboleta; pedi-la com uma vela recolhida dá 400 com o motivo', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: INICIO })
  const app = appFalso()
  const p = criar(app)
  p.start({ pasta: pastaDados(app) })
  const r = rotas(p)
  await chamar(r.post['/velas'], { borboleta: true })
  const a = await chamar(r.post['/velas'], { grandeRizos: -1 })
  assert.equal(a.borboleta, false)
  assert.equal(app.valores['sails.borboleta'], false)
  const mau = await chamar(r.post['/velas'], { borboleta: true })
  assert.equal(mau.code, 400)
  assert.match(mau.erro, /só com a grande e a genoa em cima/)
  const texto = await chamar(r.post['/velas'], { borboleta: 'talvez' })
  assert.equal(texto.code, 400)
  assert.match(texto.erro, /Borboleta: true ou false/)
  p.stop()
})

test('plugin: o pedido antigo em percentagem (página antiga ainda aberta) continua a valer, em rizos', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: INICIO })
  const app = appFalso()
  const p = criar(app)
  p.start({ pasta: pastaDados(app) })
  const r = rotas(p)
  const a = await chamar(r.post['/velas'], { genoaPct: 50 })
  assert.deepEqual(a, { code: 200, ok: true, grandeRizos: 0, genoaRizos: 2, borboleta: false })
  assert.equal((await chamar(r.post['/velas'], { genoaPct: '0' })).genoaRizos, -1)
  assert.equal(app.valores['sails.genoa.percentagem'], 0)
  p.stop()
})

test('plugin: um velas.json de antes (com genoaPct) lê-se em rizos ao arrancar', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: INICIO })
  const app = appFalso()
  const dir = app.getDataDirPath()
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'velas.json'), JSON.stringify({ grandeRizos: 1, genoaPct: 70, mudouEm: 1, twsNaMudanca: 5, lembradoEm: null }))
  const p = criar(app)
  p.start({ pasta: pastaDados(app) })
  assert.equal(app.valores['sails.grande.rizos'], 1)
  assert.equal(app.valores['sails.genoa.rizos'], 1)
  assert.equal(app.valores['sails.genoa.percentagem'], 70)
  assert.equal(app.valores['sails.borboleta'], false)
  const est = await chamar(rotas(p).get['/estado'], {})
  assert.deepEqual(est.velas, { grandeRizos: 1, genoaRizos: 1, borboleta: false })
  assert.equal(est.erros, 0)
  p.stop()
})

test('plugin: a tabela grava os rizos da genoa, a percentagem nominal e a borboleta, com as colunas novas no fim', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: INICIO })
  const app = appFalso()
  const p = criar(app)
  p.start({ pasta: pastaDados(app) })
  correr(t, app, 20, { awa: 170 })
  await chamar(rotas(p).post['/velas'], { genoaRizos: 3 })
  await chamar(rotas(p).post['/velas'], { borboleta: true })
  correr(t, app, 40, { awa: 170 })
  p.stop()
  const linhas = csv(path.join(pastaDados(app), 'tabela', '2026-12-06.csv.gz'))
  const cab = linhas[0]
  assert.deepEqual(cab.slice(-3), ['consumoMedido', 'genoaRizos', 'borboleta'])
  const de = (l, c) => l[cab.indexOf(c)]
  const primeira = linhas[1]
  assert.deepEqual([de(primeira, 'genoaPct'), de(primeira, 'genoaRizos'), de(primeira, 'borboleta')], ['100', '0', '0'])
  const ultima = linhas.at(-1)
  assert.deepEqual([de(ultima, 'genoaPct'), de(ultima, 'genoaRizos'), de(ultima, 'borboleta')], ['30', '3', '1'])
  for (const l of linhas) assert.equal(l.length, cab.length)
})

test('plugin: em borboleta, com o vento aparente a passar para a frente dos 110° 2 min seguidos, a borboleta sai sozinha (publicada e guardada)', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: INICIO })
  const app = appFalso()
  const p = criar(app)
  p.start({ pasta: pastaDados(app) })
  await chamar(rotas(p).post['/velas'], { borboleta: true })
  correr(t, app, 180, { awa: -172 }) // 3 min à popa: fica
  assert.equal(app.valores['sails.borboleta'], true)
  correr(t, app, 115, { awa: 60 }) // orçou: ainda não passaram os 2 min
  assert.equal(app.valores['sails.borboleta'], true)
  correr(t, app, 10, { awa: 60 })
  assert.equal(app.valores['sails.borboleta'], false)
  assert.equal(velasJson(app).borboleta, false)
  const est = await chamar(rotas(p).get['/estado'], {})
  assert.deepEqual(est.velas, { grandeRizos: 0, genoaRizos: 0, borboleta: false })
  p.stop()
})

test('plugin: em borboleta sem leitura do vento (a caixa calada) nada mexe', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: INICIO })
  const app = appFalso()
  const p = criar(app)
  p.start({ pasta: pastaDados(app) })
  await chamar(rotas(p).post['/velas'], { borboleta: true })
  correr(t, app, 100, { awa: 60 }) // 100 s com o vento à frente …
  correr(t, app, 300, {}) // … e a caixa cala-se 5 min: o vento caduca
  assert.equal(app.valores['sails.borboleta'], true)
  correr(t, app, 100, { awa: 60 }) // volta: a contagem começou do zero
  assert.equal(app.valores['sails.borboleta'], true)
  correr(t, app, 30, { awa: 60 })
  assert.equal(app.valores['sails.borboleta'], false)
  p.stop()
})

test('plugin: o lembrete de 1 h diz as velas por palavras (rizos da genoa e borboleta), nunca em percentagem', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: INICIO })
  const app = appFalso()
  const p = criar(app)
  p.start({ pasta: pastaDados(app) })
  correr(t, app, 130, { tws: 5, awa: 170 })
  await chamar(rotas(p).post['/velas'], { grandeRizos: 1, genoaRizos: 1 })
  await chamar(rotas(p).post['/velas'], { borboleta: true })
  correr(t, app, 3700, { tws: 8, awa: 170 })
  p.stop()
  const lembrete = app.notificacoes.filter(n => n.path === 'notifications.arlequin.caixanegra.velas' && n.state === 'warn')
  assert.equal(lembrete.length, 1)
  assert.equal(lembrete[0].message, 'As velas continuam assim? Grande 1 rizo, genoa com 1 rizo, em borboleta')
  assert.doesNotMatch(lembrete[0].message, /%/)
})
