'use strict'
// O plugin inteiro com um "app" falso: tramas → SignalK, alarmes, diagnóstico.
const test = require('node:test')
const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const criar = require('..')
const { linhaCandump } = require('../lib/j1939')

const hex = (s) => Uint8Array.from(s.match(/../g).map(h => parseInt(h, 16)))

function appFalso () {
  const app = new EventEmitter()
  app.dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arlequin-j1939-'))
  app.valores = {}
  app.notificacoes = []
  app.getDataDirPath = () => app.dir
  app.handleMessage = (id, d) => {
    for (const u of d.updates) {
      for (const v of u.values) {
        if (v.path.startsWith('notifications.')) app.notificacoes.push({ path: v.path, ...v.value })
        else app.valores[v.path] = v.value
      }
    }
  }
  app.setPluginStatus = () => {}
  app.setPluginError = (e) => { throw new Error(e) }
  app.debug = () => {}
  return app
}

const enviar = (app, pgn, dados) => app.emit('arlequin-j1939', linhaCandump({ t: Date.now(), pgn, dados: hex(dados) }))
// O sobreaquecimento só é alarme com 15 s seguidos a 95 °C ou mais (lib/motor.js): a trama segundo a segundo.
const aquecer = (t, app, outras = []) => { for (let s = 0; s < 16; s++) { enviar(app, 65262, '87FFFFFFFFFFFFFF'); for (const [pgn, dados] of outras) enviar(app, pgn, dados); t.mock.timers.tick(1000) } }

// Auditoria K-11 (contrato C2): com a segurança do SignalK ligada (2.33), uma rota sem router.access só
// aceita admin; o ecrã (página Motor) entra com uma conta "read/write". Os GET pedem "readonly".
test('K-11: com a segurança do SignalK (router.access) os GET registam-se "readonly"; nada fica só para admin', () => {
  const direto = []
  const registos = []
  const router = {
    get: (k) => direto.push(`GET ${k}`),
    post: (k) => direto.push(`POST ${k}`),
    access: (nivel) => ({
      get: (k, h) => registos.push({ m: 'GET', k, nivel, h: typeof h }),
      post: (k, h) => registos.push({ m: 'POST', k, nivel, h: typeof h })
    })
  }
  criar(appFalso()).registerWithRouter(router)
  assert.deepEqual(direto, [], 'nenhuma rota sem nível (ficava só para admin)')
  assert.deepEqual(Object.fromEntries(registos.map(x => [`${x.m} ${x.k}`, x.nivel])), {
    'GET /diagnostico': 'readonly',
    'GET /consumo': 'readonly',
    'GET /pagina': 'readonly'
  })
  assert.ok(registos.every(x => x.h === 'function'))
})

test('tramas do simulador → valores SignalK a 1 Hz, estado e consumo estimado', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: 1_727_600_000_000 })
  const app = appFalso()
  const p = criar(app)
  p.start({ fonte: 'simulador' })
  enviar(app, 61444, 'FFFFFF004BFFFFFF') // 0x4B00 × 0,125 = 2400 rpm
  enviar(app, 65262, '7AFFFFFFFFFFFFFF') // 82 °C
  enviar(app, 65271, 'FFFFFFFFFFFF1C01') // 14,2 V
  enviar(app, 65253, '26610000FFFFFFFF') // 1243,5 h
  t.mock.timers.tick(1000)
  p.stop()
  assert.equal(app.valores['propulsion.main.revolutions'], 40)
  assert.equal(app.valores['propulsion.main.temperature'], 82 + 273.15)
  assert.ok(Math.abs(app.valores['propulsion.main.alternatorVoltage'] - 14.2) < 1e-9)
  assert.equal(app.valores['propulsion.main.runTime'], 1243.5 * 3600)
  assert.equal(app.valores['propulsion.main.state'], 'started')
  assert.ok(Math.abs(app.valores['propulsion.main.fuel.rate'] * 3600 * 1000 - 2.0) < 1e-9) // 2400 rpm → 2,0 L/h
  assert.equal(app.valores['propulsion.main.fuel.rateOrigem'], 'estimado')
})

test('origem do consumo: "medido" com a PGN 65266 do MDI, "estimado" pela curva; sem nenhum dos dois não se publica', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: 1_727_600_000_000 })
  const app = appFalso()
  const p = criar(app)
  p.start({ fonte: 'simulador' })
  enviar(app, 61444, 'FFFFFF0040FFFFFF') // 2048 rpm
  t.mock.timers.tick(1000)
  assert.equal(app.valores['propulsion.main.fuel.rateOrigem'], 'estimado')
  enviar(app, 65266, '2800FFFFFFFFFFFF') // 2,0 L/h medidos
  t.mock.timers.tick(1000)
  p.stop()
  assert.equal(app.valores['propulsion.main.fuel.rateOrigem'], 'medido')
  assert.ok(Math.abs(app.valores['propulsion.main.fuel.rate'] * 3600 * 1000 - 2.0) < 1e-9)
  const app2 = appFalso()
  const p2 = criar(app2)
  p2.start({ fonte: 'simulador', estimarConsumo: false })
  enviar(app2, 61444, 'FFFFFF0040FFFFFF')
  t.mock.timers.tick(1000)
  p2.stop()
  assert.equal('propulsion.main.fuel.rate' in app2.valores, false)
  assert.equal('propulsion.main.fuel.rateOrigem' in app2.valores, false)
})

test('consumo "medido" só dura enquanto a PGN 65266 for recente; sem ela há 5 s, volta a "estimado"', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: 1_727_600_000_000 })
  const app = appFalso()
  const p = criar(app)
  p.start({ fonte: 'simulador' })
  enviar(app, 61444, 'FFFFFF0040FFFFFF') // 2048 rpm
  enviar(app, 65266, '2800FFFFFFFFFFFF') // 2,0 L/h medidos
  t.mock.timers.tick(1000)
  assert.equal(app.valores['propulsion.main.fuel.rateOrigem'], 'medido')
  for (let s = 0; s < 6; s++) t.mock.timers.tick(1000) // 6 s sem nova 65266
  p.stop()
  assert.equal(app.valores['propulsion.main.fuel.rateOrigem'], 'estimado')
})

test('sem EEC1 há 5 s: rotações desconhecidas (null) e motor parado (ignição desligada ou CAN em baixo)', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: 1_727_600_000_000 })
  const app = appFalso()
  const p = criar(app)
  p.start({ fonte: 'simulador' })
  enviar(app, 61444, 'FFFFFF004BFFFFFF')
  t.mock.timers.tick(1000)
  assert.equal(app.valores['propulsion.main.state'], 'started')
  for (let s = 0; s < 6; s++) t.mock.timers.tick(1000)
  assert.equal(app.valores['propulsion.main.revolutions'], null)
  assert.equal(app.valores['propulsion.main.state'], 'stopped')
  enviar(app, 61444, 'FFFFFF004BFFFFFF') // as tramas voltam: rotações reais outra vez
  t.mock.timers.tick(1000)
  p.stop()
  assert.equal(app.valores['propulsion.main.revolutions'], 40)
})

test('sem nenhuma EEC1 desde o arranque as rotações publicam-se como null, nunca 0', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: 1_727_600_000_000 })
  const app = appFalso()
  const p = criar(app)
  p.start({ fonte: 'simulador' })
  const vistos = []
  const handle = app.handleMessage
  app.handleMessage = (id, d) => { for (const u of d.updates) for (const v of u.values) if (v.path === 'propulsion.main.revolutions') vistos.push(v.value); handle(id, d) }
  for (let s = 0; s < 3; s++) t.mock.timers.tick(1000)
  p.stop()
  assert.deepEqual(vistos, [null, null, null])
  assert.equal(app.valores['propulsion.main.state'], 'stopped')
})

// Auditoria K-07: com o CAN em baixo (adaptador USB-CAN solto, candump parado, ignição desligada) nenhum
// valor velho pode continuar a sair como se fosse atual.
test('K-07: sem as PGN há 5 s, a temperatura, o óleo, a pressão e a tensão passam a null (nunca o valor velho)', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: 1_727_600_000_000 })
  const app = appFalso()
  const p = criar(app)
  p.start({ fonte: 'simulador' })
  enviar(app, 61444, 'FFFFFF004BFFFFFF') // 2400 rpm
  enviar(app, 65262, '7AFF2029FFFFFFFF') // água 82 °C, óleo 56 °C
  enviar(app, 65263, 'FFFFFF57FFFFFFFF') // 348 kPa
  enviar(app, 65271, 'FFFFFFFFFFFF1C01') // 14,2 V
  t.mock.timers.tick(1000)
  assert.equal(app.valores['propulsion.main.temperature'], 82 + 273.15)
  assert.equal(app.valores['propulsion.main.oilPressure'], 0x57 * 4000)
  for (let s = 0; s < 6; s++) t.mock.timers.tick(1000) // o adaptador soltou-se: nenhuma trama
  p.stop()
  for (const c of ['revolutions', 'temperature', 'oilTemperature', 'oilPressure', 'alternatorVoltage']) {
    assert.equal(app.valores[`propulsion.main.${c}`], null, c)
  }
  assert.equal(app.valores['propulsion.main.state'], 'stopped')
})

test('K-07: um campo "sem dado" numa PGN que continua a chegar também passa a null; os outros campos ficam', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: 1_727_600_000_000 })
  const app = appFalso()
  const p = criar(app)
  p.start({ fonte: 'simulador' })
  enviar(app, 65262, '7AFF2029FFFFFFFF') // água 82 °C, óleo 56 °C
  t.mock.timers.tick(1000)
  for (let s = 0; s < 6; s++) {
    enviar(app, 65262, 'FFFF2029FFFFFFFF') // a água deixa de vir ("sem dado"); o óleo continua
    t.mock.timers.tick(1000)
  }
  p.stop()
  assert.equal(app.valores['propulsion.main.temperature'], null)
  assert.ok(Math.abs(app.valores['propulsion.main.oilTemperature'] - (56 + 273.15)) < 1e-9)
})

test('K-07: as horas do motor não se republicam velhas (a hora delas na árvore envelhece) e não passam a null', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: 1_727_600_000_000 })
  const app = appFalso()
  const p = criar(app)
  const horas = []
  const handle = app.handleMessage
  app.handleMessage = (id, d) => { for (const u of d.updates) for (const v of u.values) if (v.path === 'propulsion.main.runTime') horas.push(v.value); handle(id, d) }
  p.start({ fonte: 'simulador' })
  enviar(app, 65253, '26610000FFFFFFFF') // 1243,5 h
  t.mock.timers.tick(1000)
  for (let s = 0; s < 10; s++) t.mock.timers.tick(1000) // ignição desligada
  p.stop()
  assert.ok(horas.length >= 1 && horas.length <= 6, `publicadas ${horas.length} vezes`)
  assert.ok(horas.every(h => h === 1243.5 * 3600), JSON.stringify(horas))
})

// F6b (contrato C11): com o MDI calado e a ligação de pé ("calado": a ignição desligada) o sobreaquecimento
// também volta a normal (antes ficava ativo, a apitar em contínuo até alguém o silenciar); com a ligação
// perdida ("sem-ligacao") fica — ver os testes do C11 mais abaixo.
test('K-07: os alarmes do mapa do MDI (65417) limpam quando a PGN deixa de chegar; com o MDI calado (C11) o sobreaquecimento também', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: 1_727_600_000_000 })
  const app = appFalso()
  const p = criar(app)
  p.start({ fonte: 'simulador', mapaAlarmes: [{ byte: 0, bit: 0, id: 'lowOilPressure', mensagem: 'Pressão de óleo baixa' }] })
  aquecer(t, app, [[65417, '0100000000000000']]) // 95 °C
  for (let s = 0; s < 7; s++) t.mock.timers.tick(1000) // ignição desligada: o MDI cala-se
  const seq = (id) => app.notificacoes.filter(n => n.path === `notifications.propulsion.main.${id}`).map(n => n.state)
  assert.deepEqual(seq('lowOilPressure'), ['alarm', 'normal'])
  assert.deepEqual(seq('overTemperature'), ['alarm', 'normal'])
  p.stop()
})

// Auditoria I-21: um alarme ativo quando o plugin para (reinício pelo Admin UI) ficava na árvore para
// sempre, com o apito; e um que ficou preso de antes nunca saía.
test('I-21: ao parar, os alarmes ativos (calculados e do mapa do MDI) passam a normal', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: 1_727_600_000_000 })
  const app = appFalso()
  const p = criar(app)
  p.start({ fonte: 'simulador', mapaAlarmes: [{ byte: 0, bit: 0, id: 'lowOilPressure', mensagem: 'Pressão de óleo baixa' }] })
  aquecer(t, app, [[65417, '0100000000000000']]) // 95 °C
  p.stop()
  const ultimo = Object.fromEntries(app.notificacoes.map(n => [n.path.split('.').pop(), n.state]))
  assert.deepEqual(ultimo, { overTemperature: 'normal', lowOilPressure: 'normal' })
})

test('I-21: ao arrancar, as notificações deste plugin presas na árvore passam a normal', () => {
  const app = appFalso()
  const presas = { 'notifications.propulsion.main.overTemperature': 'alarm', 'notifications.propulsion.main.lowOilPressure': 'alarm', 'notifications.propulsion.main.alternadorNaoCarrega': 'normal' }
  app.getSelfPath = (p) => (p in presas ? { value: { state: presas[p], method: [], message: 'x' } } : undefined)
  const p = criar(app)
  p.start({ fonte: 'simulador', mapaAlarmes: [{ byte: 0, bit: 0, id: 'lowOilPressure', mensagem: 'Pressão de óleo baixa' }] })
  p.stop()
  assert.deepEqual(app.notificacoes.map(n => `${n.path}:${n.state}`).sort(), [
    'notifications.propulsion.main.lowOilPressure:normal', 'notifications.propulsion.main.overTemperature:normal'
  ])
})

test('M-61: uma 65417 curta não limpa (nem acende) os alarmes do mapa do MDI', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: 1_727_600_000_000 })
  const app = appFalso()
  const p = criar(app)
  p.start({ fonte: 'simulador', mapaAlarmes: [{ byte: 0, bit: 0, id: 'lowOilPressure', mensagem: 'Pressão de óleo baixa' }, { byte: 5, bit: 0, id: 'noCharge', mensagem: 'Sem carga' }] })
  enviar(app, 65417, '0100000000010000') // óleo e carga
  enviar(app, 65417, '01000000') // só 4 bytes: o byte 5 não veio
  t.mock.timers.tick(1000)
  const estados = app.notificacoes.map(n => `${n.path.split('.').pop()}:${n.state}`)
  p.stop()
  assert.deepEqual(estados, ['lowOilPressure:alarm', 'noCharge:alarm'])
})

test('sobreaquecimento vira notificação; o mapa do MDI também', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: 1_727_600_000_000 })
  const app = appFalso()
  const p = criar(app)
  p.start({ fonte: 'simulador', mapaAlarmes: [{ byte: 0, bit: 0, id: 'lowOilPressure', mensagem: 'Pressão de óleo baixa' }] })
  aquecer(t, app, [[65417, '0100000000000000']]) // 95 °C
  p.stop()
  const caminhos = app.notificacoes.map(n => `${n.path}:${n.state}`)
  assert.ok(caminhos.includes('notifications.propulsion.main.overTemperature:alarm'), caminhos.join(' '))
  assert.ok(caminhos.includes('notifications.propulsion.main.lowOilPressure:alarm'), caminhos.join(' '))
  // contrato C1: o apito vai no valor publicado (dos alarmes; o "normal" do fim não o leva)
  const apito = Object.fromEntries(app.notificacoes.filter(n => n.state === 'alarm').map(n => [n.path.split('.').pop(), n.apito]))
  assert.deepEqual(apito, { overTemperature: 'continuo', lowOilPressure: 'curto' })
})

// Ida a Cascais de 06/12/2026, 15:24: ao carregar no STOP a leitura do MDI saltou de 90 para 110 °C durante
// 4 s e voltou; o apito contínuo tocou por nada. As tramas como a caixa negra as deixou, segundo a segundo.
test('06/12, 15:24: a paragem do motor como o MDI a disse (110 °C durante 4 s) não dá alarme; a leitura mostra-se como veio', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: 1_727_600_000_000 })
  const app = appFalso()
  const p = criar(app)
  p.start({ fonte: 'simulador' })
  // [rotações × 8 (os dois bytes, o baixo primeiro), °C + 40]: 973, 973, 762, 245, 229 e 0 rpm; 90, 110, 111, 90 e 89 °C
  const passos = [['681E', '82'], ['681E', '82'], ['D017', '82'], ['A807', '96'], ['2807', '96'], ['0000', '96'], ['0000', '97'], ['0000', '82'], ['0000', '82'], ['0000', '82'], ['0000', '82'], ['0000', '81']]
  const mostrada = []
  for (const [rpm, temp] of passos) {
    enviar(app, 61444, `FFFFFF${rpm}FFFFFF`)
    enviar(app, 65262, `${temp}FFFFFFFFFFFFFF`)
    t.mock.timers.tick(1000)
    mostrada.push(Math.round(app.valores['propulsion.main.temperature'] - 273.15))
  }
  p.stop()
  assert.deepEqual(app.notificacoes.filter(n => n.state !== 'normal'), [])
  assert.deepEqual(mostrada, [90, 90, 90, 110, 110, 110, 111, 90, 90, 90, 90, 89])
  assert.equal(app.valores['propulsion.main.state'], 'stopped')
})

test('diagnóstico: PGN vistas e mudanças da 65417 gravadas', async (t) => {
  const app = appFalso()
  const p = criar(app)
  p.start({ fonte: 'simulador' })
  enviar(app, 65417, '0300000000000000')
  enviar(app, 65417, '0300000000000000')
  enviar(app, 65417, '0000000000000000')
  const rotas = {}
  p.registerWithRouter({ get: (r, h) => { rotas[r] = h } })
  let d
  rotas['/diagnostico']({}, { json: (j) => { d = j } })
  let html
  rotas['/pagina']({}, { type: () => ({ send: (h) => { html = h } }) })
  p.stop()
  assert.equal(d.vistas.find(v => v.pgn === 65417).n, 3)
  assert.equal(d.mudancas.length, 2)
  assert.deepEqual(d.mudancas[0].bitsMudados, ['byte0.bit0 1→0', 'byte0.bit1 1→0'])
  assert.match(html, /byte0\.bit0 1→0/)
})

// Auditoria I-31 (decisão n.º 22): os textos dos plugins usam sempre a hora de Lisboa, seja qual for o
// fuso do sistema (o Pi pode estar em UTC).
test('I-31: a página de diagnóstico mostra a hora de Lisboa, mesmo com o sistema em UTC', (t) => {
  const tz = process.env.TZ
  process.env.TZ = 'UTC'
  t.after(() => { if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz })
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-07-01T12:00:05Z') })
  const app = appFalso()
  const p = criar(app)
  p.start({ fonte: 'simulador' })
  enviar(app, 65417, '0300000000000000')
  const rotas = {}
  p.registerWithRouter({ get: (r, h) => { rotas[r] = h } })
  let html
  rotas['/pagina']({}, { type: () => ({ send: (h) => { html = h } }) })
  p.stop()
  assert.match(html, /<td>13:00:05<\/td><td>65417<\/td>/)
})

test('curva aprendida: regime estável a andar entra na faixa certa e aparece em /consumo', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: 1_727_600_000_000 })
  const app = appFalso()
  app.getSelfPath = (p) => p === 'navigation.speedThroughWater' ? { value: 5.2 * 1852 / 3600, timestamp: new Date(Date.now()).toISOString() } : undefined
  const p = criar(app)
  p.start({ fonte: 'simulador' })
  for (let s = 0; s < 120; s++) {
    enviar(app, 61444, 'FFFFFF004BFFFFFF') // 2400 rpm
    t.mock.timers.tick(1000)
  }
  const rotas = {}
  p.registerWithRouter({ get: (r, h) => { rotas[r] = h } })
  let c
  rotas['/consumo']({}, { json: (j) => { c = j } })
  p.stop()
  assert.equal(c.faixas.length, 1)
  assert.equal(c.faixas[0].de, 2400)
  assert.ok(Math.abs(c.faixas[0].nos - 5.2) < 1e-6)
  assert.ok(Math.abs(c.faixas[0].lmn - 2.0 / 5.2) < 1e-6)
  assert.equal(c.melhor.de, 2400)
  assert.match(c.consumo, /estimado/)
})

// --- A fonte 'caixa' (o sistema no portátil) -------------------------------------------------------
// As tramas chegam pelo evento, como no simulador; o estado da leitura vem do que o plugin das caixas
// publica (arlequin.caixas.N.estado), visto como o SignalK o mostra a quem pergunta: { value, timestamp }.
function comCaixas (t, estados) {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 1_727_600_000_000 })
  const app = appFalso()
  app.caixas = estados // { 1: 'a-receber', 2: 'a-receber' }; muda-se a meio do teste
  app.idade = 0 // há quantos ms o plugin das caixas publicou
  app.getSelfPath = (p) => {
    const m = /^arlequin\.caixas\.([12])\.estado$/.exec(p)
    if (!m || !app.caixas[m[1]]) return undefined
    return { value: app.caixas[m[1]], timestamp: new Date(Date.now() - app.idade).toISOString() }
  }
  app.erros = []
  app.estados = []
  app.setPluginError = (e) => app.erros.push(e)
  app.setPluginStatus = (s) => app.estados.push(s)
  app.lancados = 0
  app.interfacesLidas = 0
  const lancar = () => { app.lancados++; throw new Error('a fonte caixa não lança o candump') }
  const lerInterface = () => { app.interfacesLidas++; return { existe: false, ativa: false, estado: null } }
  const p = criar(app, { spawn: lancar, lerInterface })
  t.after(() => p.stop()) // mesmo que o teste falhe a meio, não fica nada a correr
  p.start({ fonte: 'caixa' })
  return { app, p }
}
const avisos = (app) => app.notificacoes.filter(n => n.path === 'notifications.propulsion.main.semLigacao')
const SEM_MOTOR = 'Sem leitura do motor (J1939): a caixa do motor não dá sinal (sem corrente ou fora do alcance do rádio)'
const SEM_CAIXA1 = 'Sem leitura do motor (J1939): a caixa dos instrumentos não está ligada ao portátil'

test('fonte caixa: tramas pelo evento dão rotações e estado, como no simulador', (t) => {
  const { app, p } = comCaixas(t, { 1: 'a-receber', 2: 'a-receber' })
  enviar(app, 61444, 'FFFFFF004BFFFFFF') // 2400 rpm
  enviar(app, 65262, '7AFFFFFFFFFFFFFF') // 82 °C
  enviar(app, 65271, 'FFFFFFFFFFFF1C01') // 14,2 V
  enviar(app, 65253, '26610000FFFFFFFF') // 1243,5 h
  t.mock.timers.tick(1000)
  p.stop()
  assert.equal(app.valores['propulsion.main.revolutions'], 40)
  assert.equal(app.valores['propulsion.main.temperature'], 82 + 273.15)
  assert.ok(Math.abs(app.valores['propulsion.main.alternatorVoltage'] - 14.2) < 1e-9)
  assert.equal(app.valores['propulsion.main.runTime'], 1243.5 * 3600)
  assert.equal(app.valores['propulsion.main.state'], 'started')
  assert.equal(app.valores['propulsion.main.ligacao'], 'a-receber')
  assert.match(app.estados.at(-1), /^caixa · 4 tramas · 2400 rpm/)
  assert.deepEqual(app.erros, [])
})

test('fonte caixa: a caixa 2 viva e sem tramas é "calado"', (t) => {
  const { app, p } = comCaixas(t, { 1: 'a-receber', 2: 'a-receber' })
  for (let s = 0; s < 4; s++) t.mock.timers.tick(1000)
  assert.equal('propulsion.main.ligacao' in app.valores, false, 'nos primeiros 5 s ainda não se diz')
  assert.equal(app.estados.at(-1), 'caixa · à escuta…')
  for (let s = 0; s < 2; s++) t.mock.timers.tick(1000)
  p.stop()
  assert.equal(app.valores['propulsion.main.ligacao'], 'calado')
  assert.equal(app.valores['propulsion.main.state'], 'stopped')
  assert.deepEqual(avisos(app), [])
  assert.deepEqual(app.erros, [])
})

test('fonte caixa: sem a caixa 2 é "sem-ligacao" logo, com o motivo certo; o aviso só apita se durar 20 s seguidos', (t) => {
  const { app, p } = comCaixas(t, { 1: 'a-receber', 2: 'sem-ligacao' })
  for (let s = 0; s < 4; s++) t.mock.timers.tick(1000)
  assert.equal('propulsion.main.ligacao' in app.valores, false, 'nos primeiros 5 s ainda não se diz')
  for (let s = 0; s < 2; s++) t.mock.timers.tick(1000)
  assert.equal(app.valores['propulsion.main.ligacao'], 'sem-ligacao', 'o estado diz a verdade logo')
  assert.equal(app.valores['propulsion.main.state'], null)
  assert.equal(app.erros.at(-1), SEM_MOTOR)
  assert.deepEqual(avisos(app), [], 'uns segundos sem a caixa são normais: ainda não apita')
  for (let s = 0; s < 19; s++) t.mock.timers.tick(1000)
  assert.deepEqual(avisos(app), [], 'com 19 s seguidos ainda não')
  t.mock.timers.tick(1000)
  assert.deepEqual(avisos(app).map(n => [n.state, n.apito, n.message]), [['warn', 'curto', SEM_MOTOR]])
  for (let s = 0; s < 30; s++) t.mock.timers.tick(1000)
  assert.equal(avisos(app).length, 1, 'um aviso só, não um por segundo')
  assert.equal(app.erros.at(-1), SEM_MOTOR)
  app.caixas = { 1: 'sem-ligacao', 2: 'sem-ligacao' } // o cabo USB da caixa 1 saiu
  t.mock.timers.tick(1000)
  assert.equal(app.erros.at(-1), SEM_CAIXA1)
  app.caixas = {} // o plugin das caixas parou: os caminhos dele desaparecem
  t.mock.timers.tick(1000)
  assert.equal(app.erros.at(-1), SEM_CAIXA1)
  // tudo volta e chega uma trama: o aviso apaga-se
  app.caixas = { 1: 'a-receber', 2: 'a-receber' }
  enviar(app, 61444, 'FFFFFF004BFFFFFF')
  t.mock.timers.tick(1000)
  p.stop()
  assert.deepEqual(avisos(app).map(n => n.state), ['warn', 'normal'])
  assert.equal(app.valores['propulsion.main.ligacao'], 'a-receber')
})

// Revisão final (22/11/2026): guardar uma calibração no plugin das caixas com o motor desligado fazia
// apitar "Sem leitura do motor". O servidor apaga os caminhos de um plugin que para, e o das caixas
// ainda tem de voltar a procurar a porta (3 s por cada porta USB que experimenta).
test('fonte caixa: o plugin das caixas a reiniciar (os caminhos dele somem-se 12 s) não faz apitar', (t) => {
  const { app, p } = comCaixas(t, { 1: 'a-receber', 2: 'a-receber' })
  for (let s = 0; s < 8; s++) t.mock.timers.tick(1000)
  assert.equal(app.valores['propulsion.main.ligacao'], 'calado')
  app.caixas = {} // o servidor apagou os caminhos do plugin das caixas
  for (let s = 0; s < 12; s++) t.mock.timers.tick(1000)
  assert.equal(app.valores['propulsion.main.ligacao'], 'sem-ligacao', 'o estado diz a verdade logo')
  assert.equal(app.erros.at(-1), SEM_CAIXA1)
  app.caixas = { 1: 'a-receber', 2: 'sem-ligacao' } // a caixa 1 já fala; a 2 ainda não deu o batimento
  t.mock.timers.tick(1000)
  assert.equal(app.erros.at(-1), SEM_MOTOR)
  app.caixas = { 1: 'a-receber', 2: 'a-receber' }
  for (let s = 0; s < 3; s++) t.mock.timers.tick(1000)
  p.stop()
  assert.equal(app.valores['propulsion.main.ligacao'], 'calado')
  assert.deepEqual(avisos(app), [])
})

// Revisão final (22/11/2026): com várias portas USB no portátil, a caixa 1 pode demorar a ser achada.
test('fonte caixa: um arranque lento (a caixa 1 só aparece aos 16 s) não faz apitar', (t) => {
  const { app, p } = comCaixas(t, {})
  for (let s = 0; s < 16; s++) t.mock.timers.tick(1000)
  assert.equal(app.valores['propulsion.main.ligacao'], 'sem-ligacao')
  assert.equal(app.erros.at(-1), SEM_CAIXA1)
  app.caixas = { 1: 'a-receber', 2: 'a-receber' }
  enviar(app, 61444, 'FFFFFF004BFFFFFF')
  t.mock.timers.tick(1000)
  p.stop()
  assert.equal(app.valores['propulsion.main.ligacao'], 'a-receber')
  assert.deepEqual(avisos(app), [])
})

// O tempo sem ligação conta-se seguido: uma falha curta, a leitura a voltar e outra falha curta não somam.
test('fonte caixa: duas falhas curtas separadas não somam para o aviso', (t) => {
  const { app, p } = comCaixas(t, { 1: 'a-receber', 2: 'a-receber' })
  for (let s = 0; s < 6; s++) t.mock.timers.tick(1000)
  for (let volta = 0; volta < 2; volta++) {
    app.caixas = { 1: 'a-receber', 2: 'sem-ligacao' }
    for (let s = 0; s < 12; s++) t.mock.timers.tick(1000)
    assert.equal(app.valores['propulsion.main.ligacao'], 'sem-ligacao')
    app.caixas = { 1: 'a-receber', 2: 'a-receber' }
    for (let s = 0; s < 2; s++) t.mock.timers.tick(1000)
    assert.equal(app.valores['propulsion.main.ligacao'], 'calado')
  }
  p.stop()
  assert.deepEqual(avisos(app), [])
})

test('fonte caixa: o estado da caixa 2 com mais de 5 s não vale', (t) => {
  const { app, p } = comCaixas(t, { 1: 'a-receber', 2: 'a-receber' })
  app.idade = 5000
  for (let s = 0; s < 6; s++) t.mock.timers.tick(1000)
  assert.equal(app.valores['propulsion.main.ligacao'], 'calado', 'com 5 s ainda vale')
  app.idade = 5001
  t.mock.timers.tick(1000)
  p.stop()
  assert.equal(app.valores['propulsion.main.ligacao'], 'sem-ligacao')
  assert.equal(app.erros.at(-1), SEM_CAIXA1)
})

test('fonte caixa: nunca lança o candump nem lê a interface CAN', (t) => {
  const { app, p } = comCaixas(t, { 1: 'a-receber', 2: 'sem-ligacao' })
  for (let s = 0; s < 8; s++) t.mock.timers.tick(1000)
  enviar(app, 61444, 'FFFFFF004BFFFFFF')
  t.mock.timers.tick(1000)
  p.stop()
  assert.equal(app.lancados, 0)
  assert.equal(app.interfacesLidas, 0)
  assert.deepEqual(criar(appFalso()).schema.properties.fonte.enum, ['candump', 'simulador', 'caixa'])
})
