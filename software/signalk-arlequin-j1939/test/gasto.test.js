'use strict'
// O contador do gasóleo gasto (pedido do Ivo de 06/12/2026: além do consumo no momento, "um apanhado de quanto
// é que gastou até aquele momento"). O motor não mede o gasóleo: os litros são os da estimativa pelas rotações
// (ou os medidos, se o MDI mandar a PGN 65266), somados segundo a segundo e guardados no portátil.
const test = require('node:test')
const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { novoGasto, somar, lerGasto } = require('../lib/gasto')
const criar = require('..')
const { linhaCandump } = require('../lib/j1939')

const T0 = 1_796_550_000_000 // 06/12/2026
const hex = (s) => Uint8Array.from(s.match(/../g).map(h => parseInt(h, 16)))

function appFalso () {
  const app = new EventEmitter()
  app.dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arlequin-gasto-'))
  app.valores = {}
  app.getDataDirPath = () => app.dir
  app.handleMessage = (id, d) => { for (const u of d.updates) for (const v of u.values) if (!v.path.startsWith('notifications.')) app.valores[v.path] = v.value }
  app.setPluginStatus = () => {}
  app.setPluginError = () => {}
  app.debug = () => {}
  return app
}
const enviar = (app, pgn, dados) => app.emit('arlequin-j1939', linhaCandump({ t: Date.now(), pgn, dados: hex(dados) }))
const A_2400_RPM = 'FFFFFF004BFFFFFF' // 2400 rpm: 2,0 L/h na curva da Volvo
const litros = (app) => app.valores['propulsion.main.fuel.used'] * 1000

test('somar: uma hora a 2 L/h são 2 litros', () => {
  let g = novoGasto(T0)
  for (let s = 0; s <= 3600; s++) g = somar(g, { lh: 2, agora: T0 + s * 1000 })
  assert.ok(Math.abs(g.litros - 2) < 1e-9, String(g.litros))
  assert.equal(g.desde, T0)
})

test('somar: um buraco de mais de 5 s não conta (o programa esteve parado), e sem consumo (motor parado, sem leitura) não soma', () => {
  let g = novoGasto(T0)
  g = somar(g, { lh: 2, agora: T0 })
  g = somar(g, { lh: 2, agora: T0 + 3600_000 }) // uma hora depois, de uma vez: não se sabe o que se passou
  assert.equal(g.litros, 0)
  g = somar(g, { lh: 2, agora: T0 + 3601_000 })
  assert.ok(Math.abs(g.litros - 2 / 3600) < 1e-12)
  const antes = g.litros
  for (const lh of [0, null, undefined, NaN, -1]) g = somar(g, { lh, agora: g.ultimo + 1000 })
  assert.equal(g.litros, antes)
  // o relógio a andar para trás também não soma
  g = somar(g, { lh: 2, agora: g.ultimo - 5000 })
  assert.equal(g.litros, antes)
})

test('lerGasto: o guardado volta; estragado ou negativo, começa um contador novo agora', () => {
  assert.deepEqual(lerGasto({ litros: 12.5, desde: T0 }, T0 + 99), { litros: 12.5, desde: T0, ultimo: null })
  for (const mau of [null, 'x', [], {}, { litros: -1, desde: T0 }, { litros: 'a', desde: T0 }, { litros: 3 }, { litros: 3, desde: 'ontem' }]) {
    assert.deepEqual(lerGasto(mau, T0 + 99), { litros: 0, desde: T0 + 99, ultimo: null }, JSON.stringify(mau))
  }
})

test('plugin: com o motor a 2400 rpm publica os litros gastos (propulsion.main.fuel.used, em m³) e desde quando; guarda-os e continua depois de reiniciar', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: T0 })
  const app = appFalso()
  const p = criar(app)
  p.start({ fonte: 'simulador' })
  for (let s = 0; s < 1800; s++) { enviar(app, 61444, A_2400_RPM); t.mock.timers.tick(1000) }
  // meia hora a 2 L/h: 1 litro
  assert.ok(Math.abs(litros(app) - 1.0) < 0.01, String(litros(app)))
  assert.equal(app.valores['propulsion.main.fuel.usedDesde'], new Date(T0).toISOString())
  p.stop()
  const guardado = JSON.parse(fs.readFileSync(path.join(app.dir, 'gasoleo-gasto.json'), 'utf8'))
  assert.ok(Math.abs(guardado.litros - 1.0) < 0.01, JSON.stringify(guardado))
  assert.equal(guardado.desde, T0)
  // o portátil reinicia: o contador continua de onde ia, com a mesma data
  const p2 = criar(app)
  p2.start({ fonte: 'simulador' })
  for (let s = 0; s < 1800; s++) { enviar(app, 61444, A_2400_RPM); t.mock.timers.tick(1000) }
  assert.ok(Math.abs(litros(app) - 2.0) < 0.02, String(litros(app)))
  assert.equal(app.valores['propulsion.main.fuel.usedDesde'], new Date(T0).toISOString())
  p2.stop()
})

test('plugin: com o motor parado o contador não anda; e guarda-se de minuto a minuto (se o portátil se desligar de repente perde-se um minuto, não a viagem)', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: T0 })
  const app = appFalso()
  const p = criar(app)
  p.start({ fonte: 'simulador' })
  for (let s = 0; s < 600; s++) { enviar(app, 61444, 'FFFFFF0000FFFFFF'); t.mock.timers.tick(1000) } // 0 rpm
  assert.equal(litros(app), 0)
  for (let s = 0; s < 180; s++) { enviar(app, 61444, A_2400_RPM); t.mock.timers.tick(1000) }
  const aMeio = JSON.parse(fs.readFileSync(path.join(app.dir, 'gasoleo-gasto.json'), 'utf8'))
  assert.ok(aMeio.litros > 0.05 && aMeio.litros <= litros(app), JSON.stringify(aMeio))
  p.stop()
})

test('plugin: sem estimativa (estimarConsumo: false) e sem o consumo medido não se publica contador nenhum', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: T0 })
  const app = appFalso()
  const p = criar(app)
  p.start({ fonte: 'simulador', estimarConsumo: false })
  for (let s = 0; s < 60; s++) { enviar(app, 61444, A_2400_RPM); t.mock.timers.tick(1000) }
  p.stop()
  assert.equal('propulsion.main.fuel.used' in app.valores, false)
})

test('GET /consumo traz o gasto: os litros e desde quando', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: T0 })
  const app = appFalso()
  const p = criar(app)
  const rotas = {}
  p.registerWithRouter({ get: (k, h) => { rotas[k] = h } })
  p.start({ fonte: 'simulador' })
  for (let s = 0; s < 1800; s++) { enviar(app, 61444, A_2400_RPM); t.mock.timers.tick(1000) }
  let resposta = null
  rotas['/consumo']({}, { json: (x) => { resposta = x } })
  p.stop()
  assert.ok(Math.abs(resposta.gasto.litros - 1.0) < 0.01, JSON.stringify(resposta.gasto))
  assert.equal(resposta.gasto.desde, new Date(T0).toISOString())
})
