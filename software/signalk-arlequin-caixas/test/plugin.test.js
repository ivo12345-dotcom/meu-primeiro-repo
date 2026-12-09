'use strict'
// O plugin inteiro com um "app" falso e uma fonte a fingir: linhas da caixa 1 → SignalK.
const test = require('node:test')
const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const criar = require('..')
const { escrever, soma } = require('../lib/linhas')
const { camposDaOrdem, LIGAR, PARAR, A_SECO } = require('../lib/assinatura')
const { RESULTADO, FIM, ESPERA, TENTATIVAS } = require('../lib/ordens')

// A linha do motor como a caixa a manda: com a soma de tudo o que está antes do "*".
const motor = (corpo) => `${corpo}*${soma(corpo)}`

const AGORA = 1_727_600_000_000
const SIMULADO = 'arlequin-simulador.caixas'
const GRAU = Math.PI / 180

function appFalso () {
  const app = new EventEmitter()
  app.valores = {}
  app.fontes = [] // o $source de cada atualização (undefined quando não leva)
  app.notificacoes = []
  app.estados = [] // o que foi para o setPluginStatus
  app.erros = [] // o que foi para o setPluginError
  app.registo = 0 // chamadas ao app.debug e ao app.error
  app.handleMessage = (id, d) => {
    assert.equal(id, 'signalk-arlequin-caixas')
    for (const u of d.updates) {
      app.fontes.push(u.$source)
      for (const v of u.values) {
        assert.notEqual(v.value, undefined, `${v.path} sem valor`)
        assert.ok(!(typeof v.value === 'number' && Number.isNaN(v.value)), `${v.path} é NaN`)
        if (v.path.startsWith('notifications.')) app.notificacoes.push({ path: v.path, ...v.value })
        else app.valores[v.path] = v.value
      }
    }
  }
  app.setPluginStatus = (s) => app.estados.push(s)
  app.setPluginError = (e) => app.erros.push(e)
  app.debug = () => { app.registo++ }
  app.error = () => { app.registo++ }
  return app
}

// Uma fonte a fingir: guarda o que o plugin lhe deu, para o teste lhe "mandar" linhas e estados, e o que
// o plugin mandou escrever no cabo (as ordens do motor); aceita: o que o cabo responde a cada escrita.
function fonteAFingir () {
  const f = { abertas: 0, fechadas: 0, porta: null, aoLinha: null, aoEstado: null, deps: null, enviadas: [], aceita: true }
  f.abrirFonte = ({ porta, aoLinha, aoEstado, deps }) => {
    f.abertas++
    f.porta = porta
    f.deps = deps
    f.aoLinha = aoLinha
    f.aoEstado = aoEstado
    return { fechar () { f.fechadas++ }, enviar (linha) { f.enviadas.push(linha); return f.aceita } }
  }
  return f
}

// A entrada do B330 a fingir: guarda o que o plugin lhe deu e responde ao estado() com o que o teste
// puser em oEstado. Por omissão está desligada, como nos ensaios.
function b330AFingir () {
  const b = { abertos: 0, fechados: 0, porta: null, vez: null, oEstado: { desligado: true } }
  b.abrirB330 = ({ porta, vez }) => {
    b.abertos++
    b.porta = porta
    b.vez = vez
    return { fechar () { b.fechados++ }, estado: () => b.oEstado }
  }
  return b
}

// O plugin a correr com a porta COM7 aberta (os relógios do teste já têm de estar ligados). A chave do
// motor nunca é a deste portátil: por omissão não há chave, e cada teste das ordens dá a sua.
function montar (opcoes = {}, { lerChave = () => null } = {}) {
  const app = appFalso()
  const f = fonteAFingir()
  const b = b330AFingir()
  const p = criar(app, { abrirFonte: f.abrirFonte, abrirB330: b.abrirB330, lerChave })
  p.start(opcoes)
  f.aoEstado({ aberta: true, nome: 'COM7' })
  return { app, f, p, b }
}

function arrancar (t, opcoes = {}, deps = {}) {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: AGORA })
  return montar(opcoes, deps)
}

const batimento = (caixa, { sim = 0, perdidos = 0 } = {}) => escrever('B', [caixa, 1000, '0.1.0', sim, caixa === 1 ? 0 : -58, perdidos])
const log = (ms, impulsos) => escrever('L', [ms, impulsos, 100000])
const mov = (n, q = [0, 1736, 0, 9848]) => escrever('M', [n, 10, 512, -2980, 9320, -12, 35, 4, ...q, 349, 3])
const VENTO = '$IIMWV,35.0,R,14.0,N,A*3E'

// Um segundo do que a caixa manda com tudo a funcionar: a 10 impulsos por segundo, vento de 14 nós a
// 35° por estibordo e o barco adornado 20° (q roda 20° em torno do eixo que aponta à proa).
function umSegundoBom (f, { q, n0 = 1042, sim = 0 } = {}) {
  f.aoLinha(batimento(1, { sim }))
  f.aoLinha(batimento(2))
  for (let i = 0; i < 5; i++) f.aoLinha(log(1000 + 500 * i, 100 + 5 * i))
  f.aoLinha(VENTO)
  for (let i = 0; i < 10; i++) f.aoLinha(mov(n0 + i, q))
}

const perto = (v, esperado, folga = 1e-5) => assert.ok(typeof v === 'number' && Math.abs(v - esperado) < folga, `${v} não é ${esperado}`)

function estado (p) {
  const rotas = {}
  p.registerWithRouter({ get: (r, h) => { rotas[r] = h }, post: () => {} })
  let e
  rotas['/estado']({}, { json: (j) => { e = j } })
  return e
}

test('linhas → valores, a 1 e a 2 por segundo', (t) => {
  const { app, f, p } = arrancar(t)
  assert.equal(f.porta, 'auto')
  umSegundoBom(f)
  t.mock.timers.tick(500)
  // ao meio segundo já saíram a atitude e a proa; o resto sai ao segundo
  perto(app.valores['navigation.attitude'].roll, 0.3490, 0.001)
  assert.equal('navigation.speedThroughWater' in app.valores, false)
  t.mock.timers.tick(500)
  perto(app.valores['navigation.speedThroughWater'], 1.028888)
  perto(app.valores['environment.wind.angleApparent'], 0.610865)
  perto(app.valores['environment.wind.speedApparent'], 7.202216)
  const a = app.valores['navigation.attitude']
  assert.deepEqual(Object.keys(a).sort(), ['pitch', 'roll', 'yaw'])
  perto(a.roll, 0.3490, 0.001)
  perto(a.pitch, 0, 0.001)
  const proa = app.valores['navigation.headingMagnetic']
  assert.ok(Math.min(proa, 2 * Math.PI - proa) < 1e-6, `proa ${proa}`)
  assert.equal(a.yaw, proa)
  assert.equal(app.valores['arlequin.caixas.log.impulsos'], 120)
  assert.equal(app.valores['arlequin.caixas.log.hz'], 10)
  assert.equal(app.valores['arlequin.caixas.vento.angulo'], 35)
  perto(app.valores['arlequin.caixas.vento.velocidade'], 7.202216)
  perto(app.valores['arlequin.caixas.atitude.precisao'], 0.0349)
  assert.equal(app.valores['arlequin.caixas.atitude.estado'], 3)
  assert.equal(app.valores['arlequin.caixas.1.estado'], 'a-receber')
  assert.equal(app.valores['arlequin.caixas.2.estado'], 'a-receber')
  assert.equal(app.valores['arlequin.caixas.1.fw'], '0.1.0')
  assert.equal(app.valores['arlequin.caixas.2.fw'], '0.1.0')
  assert.equal(app.valores['arlequin.caixas.1.perdidos'], 0)
  assert.equal(app.valores['arlequin.caixas.2.perdidos'], 0)
  assert.equal(app.valores['arlequin.caixas.2.rssi'], -58)
  const m = app.valores['arlequin.caixas.movimento']
  assert.deepEqual(m.n, [1042, 1043, 1044, 1045, 1046, 1047, 1048, 1049, 1050, 1051])
  assert.deepEqual(m.q[0], [0, 1736, 0, 9848])
  assert.deepEqual(m.a[9], [512, -2980, 9320])
  assert.ok(app.fontes.length > 0 && app.fontes.every(s => s === undefined), 'nenhuma atualização marcada como simulada')
  assert.equal(app.estados.at(-1), 'COM7 · caixa 1 a receber · caixa 2 a receber · 18 linhas · 0 inválidas · 0 leituras em falta')
  assert.deepEqual(app.erros, [])
  assert.deepEqual(app.notificacoes, [])
  p.stop()
})

test('o bloco do movimento sai uma vez por segundo, só com as leituras desse segundo', (t) => {
  const { app, f, p } = arrancar(t)
  const blocos = []
  const handle = app.handleMessage
  app.handleMessage = (id, d) => { for (const u of d.updates) for (const v of u.values) if (v.path === 'arlequin.caixas.movimento') blocos.push(v.value); handle(id, d) }
  umSegundoBom(f)
  t.mock.timers.tick(1000)
  f.aoLinha(batimento(1))
  for (let i = 0; i < 3; i++) f.aoLinha(mov(1052 + i))
  t.mock.timers.tick(1000)
  f.aoLinha(batimento(1))
  t.mock.timers.tick(1000) // um segundo sem leituras: não sai bloco nenhum
  p.stop()
  assert.deepEqual(blocos.map(b => b.n.length), [10, 3])
  assert.deepEqual(blocos[1].n, [1052, 1053, 1054])
})

test('a montagem e os desvios vêm da configuração', (t) => {
  const { app, f, p } = arrancar(t, { eixoProa: '+x', desvioProa: 5, nosPorHz: 0.25, desvioVento: -5, fatorVento: 1.1, desvioAdorno: 2, desvioCaimento: -1 })
  umSegundoBom(f, { q: [0, 0, 7071, 7071] }) // o sensor rodado 90° para a esquerda: o eixo x a apontar a norte
  t.mock.timers.tick(1000)
  p.stop()
  perto(app.valores['navigation.headingMagnetic'], 5 * GRAU)
  perto(app.valores['navigation.speedThroughWater'], 1.28611)
  perto(app.valores['environment.wind.angleApparent'], 30 * GRAU)
  perto(app.valores['environment.wind.speedApparent'], 7.202216 * 1.1)
  perto(app.valores['navigation.attitude'].roll, -2 * GRAU, 0.001)
  perto(app.valores['navigation.attitude'].pitch, 1 * GRAU, 0.001)
  // em bruto, o que a caixa mandou: sem desvios nem fatores
  assert.equal(app.valores['arlequin.caixas.vento.angulo'], 35)
  perto(app.valores['arlequin.caixas.vento.velocidade'], 7.202216)
})

const MEDIDAS = ['navigation.speedThroughWater', 'environment.wind.angleApparent', 'environment.wind.speedApparent', 'navigation.attitude', 'navigation.headingMagnetic']
const BRUTAS = ['arlequin.caixas.log.impulsos', 'arlequin.caixas.log.hz', 'arlequin.caixas.vento.angulo', 'arlequin.caixas.vento.velocidade', 'arlequin.caixas.atitude.precisao', 'arlequin.caixas.atitude.estado']

test('Review Focus 5: um sensor cala-se e o valor passa a null; volta sozinho', (t) => {
  const { app, f, p } = arrancar(t)
  umSegundoBom(f)
  t.mock.timers.tick(1000)
  for (let s = 0; s < 4; s++) { // até aos 5 s, só com batimentos: ainda vale tudo
    f.aoLinha(batimento(1))
    f.aoLinha(batimento(2))
    t.mock.timers.tick(1000)
  }
  for (const c of MEDIDAS) assert.notEqual(app.valores[c], null, `${c} aos 5 s`)
  f.aoLinha(batimento(1))
  f.aoLinha(batimento(2))
  t.mock.timers.tick(1000) // 6 s
  for (const c of [...MEDIDAS, ...BRUTAS]) assert.equal(app.valores[c], null, c)
  assert.equal(app.valores['arlequin.caixas.1.estado'], 'a-receber')
  assert.deepEqual(app.notificacoes, [])
  f.aoLinha(batimento(1))
  f.aoLinha(VENTO) // o mostrador do vento voltou
  t.mock.timers.tick(1000)
  p.stop()
  perto(app.valores['environment.wind.angleApparent'], 0.610865)
  perto(app.valores['environment.wind.speedApparent'], 7.202216)
  assert.equal(app.valores['arlequin.caixas.vento.angulo'], 35)
  for (const c of ['navigation.speedThroughWater', 'navigation.attitude', 'navigation.headingMagnetic', 'arlequin.caixas.log.hz', 'arlequin.caixas.atitude.estado']) assert.equal(app.valores[c], null, c)
})

test('Review Focus 5: o portátil acorda horas depois', (t) => {
  const { app, f, p } = arrancar(t)
  umSegundoBom(f)
  t.mock.timers.tick(1000)
  assert.notEqual(app.valores['navigation.speedThroughWater'], null)
  t.mock.timers.setTime(Date.now() + 3 * 3600 * 1000)
  t.mock.timers.tick(1000) // sem linhas
  for (const c of [...MEDIDAS, ...BRUTAS, 'arlequin.caixas.1.fw', 'arlequin.caixas.1.perdidos', 'arlequin.caixas.2.fw', 'arlequin.caixas.2.rssi']) assert.equal(app.valores[c], null, c)
  assert.equal(app.valores['arlequin.caixas.1.estado'], 'sem-ligacao')
  assert.equal(app.valores['arlequin.caixas.2.estado'], 'sem-ligacao')
  assert.equal(app.notificacoes.length, 1)
  const n = app.notificacoes[0]
  assert.equal(n.path, 'notifications.arlequin.caixas.caixa1')
  assert.equal(n.state, 'warn')
  assert.deepEqual(n.method, ['visual', 'sound'])
  assert.equal(n.apito, 'curto')
  assert.match(n.message, /^A caixa dos instrumentos \(vento, velocidade, proa\) deixou de falar: a caixa não fala há \d+ s$/)
  assert.match(app.erros.at(-1), /a caixa não fala há \d+ s/)
  // a caixa volta a falar: os valores voltam e o aviso apaga-se, uma vez
  umSegundoBom(f, { n0: 5000 })
  t.mock.timers.tick(1000)
  p.stop()
  assert.notEqual(app.valores['navigation.speedThroughWater'], null)
  assert.deepEqual(app.notificacoes.map(x => x.state), ['warn', 'normal'])
  assert.equal('apito' in app.notificacoes[1], false)
})

test('sem o batimento da caixa 1 não se sabe se ela finge: nada sai como medição', (t) => {
  const { app, f, p } = arrancar(t)
  for (let i = 0; i < 5; i++) f.aoLinha(log(1000 + 500 * i, 100 + 5 * i))
  f.aoLinha(VENTO)
  for (let i = 0; i < 10; i++) f.aoLinha(mov(1042 + i))
  t.mock.timers.tick(1000)
  for (const c of [...MEDIDAS, ...BRUTAS]) assert.equal(app.valores[c], null, c)
  assert.equal('arlequin.caixas.movimento' in app.valores, false)
  assert.equal(app.valores['arlequin.caixas.1.estado'], 'sem-ligacao')
  f.aoLinha(batimento(1)) // fala: o que chegou há menos de 5 s passa a valer
  t.mock.timers.tick(1000)
  p.stop()
  perto(app.valores['navigation.speedThroughWater'], 1.028888)
  perto(app.valores['environment.wind.angleApparent'], 0.610865)
  assert.equal(app.valores['arlequin.caixas.1.estado'], 'a-receber')
})

test('a fingir: tudo sai marcado como simulado', (t) => {
  const { app, f, p } = arrancar(t)
  app.fontes.length = 0
  umSegundoBom(f, { sim: 1 })
  f.aoLinha(motor('(12.345678) can1 0CF00400#FFFFFF004BFFFFFF'))
  t.mock.timers.tick(2000)
  assert.ok(app.fontes.length >= 4)
  assert.ok(app.fontes.every(s => s === SIMULADO), JSON.stringify(app.fontes))
  assert.match(app.estados.at(-1), / · A FINGIR$/)
  assert.equal(estado(p).sim, true)
  p.stop()

  // o ensaio em casa com a caixa verdadeira: ela não diz que finge, diz a configuração
  const b = montar({ ensaio: true })
  umSegundoBom(b.f)
  t.mock.timers.tick(6000) // a caixa cala-se: o aviso também sai marcado
  b.p.stop()
  assert.ok(b.app.fontes.length >= 8)
  assert.ok(b.app.fontes.every(s => s === SIMULADO), JSON.stringify(b.app.fontes))
  assert.deepEqual(b.app.notificacoes.map(x => x.state), ['warn', 'normal'])
})

// Revisão final (22/11/2026): a caixa do motor a fingir, com a dos instrumentos verdadeira.
test('a fingir: se só a caixa do motor finge, sai tudo marcado na mesma', (t) => {
  const { app, f, p } = arrancar(t)
  app.fontes.length = 0
  f.aoLinha(batimento(1))
  f.aoLinha(escrever('B', [2, 1000, '0.1.0', 1, -58, 0])) // a caixa 2 diz que finge
  f.aoLinha(motor('(12.345678) can1 0CF00400#FFFFFF004BFFFFFF'))
  for (let i = 0; i < 5; i++) f.aoLinha(log(1000 + 500 * i, 100 + 5 * i))
  t.mock.timers.tick(1000)
  p.stop()
  assert.ok(app.fontes.length >= 2)
  assert.ok(app.fontes.every(s => s === SIMULADO), JSON.stringify(app.fontes))
  assert.match(app.estados.at(-1), / · A FINGIR$/)
})

// Revisão final das caixas (23/11/2026): a caixa deixa de fingir (pararam os sinais a fingir, ou ela
// recomeçou) e o último vento e a última atitude a fingir ainda valem 5 s: saíam esses segundos como
// medição verdadeira, e a caixa negra gravava-os assim.
test('a fingir: depois de a caixa deixar de fingir, o que ela mandou a fingir continua marcado enquanto valer', (t) => {
  const { app, f, p } = arrancar(t)
  umSegundoBom(f, { sim: 1 })
  t.mock.timers.tick(1000)
  app.fontes.length = 0
  f.aoLinha(batimento(1)) // já não finge
  t.mock.timers.tick(1000)
  assert.ok(app.valores['environment.wind.speedApparent'] > 0, 'o vento a fingir ainda vale')
  assert.ok(app.fontes.length >= 2)
  assert.ok(app.fontes.every(s => s === SIMULADO), JSON.stringify(app.fontes))
  assert.match(app.estados.at(-1), / · A FINGIR$/)
  for (let i = 0; i < 7; i++) {
    f.aoLinha(batimento(1))
    t.mock.timers.tick(1000)
  }
  app.fontes.length = 0
  f.aoLinha(batimento(1))
  t.mock.timers.tick(1000)
  p.stop()
  assert.equal(app.valores['environment.wind.speedApparent'], null) // o vento a fingir já deixou de valer
  assert.ok(app.fontes.length >= 2)
  assert.ok(app.fontes.every(s => s === undefined), JSON.stringify(app.fontes))
  assert.doesNotMatch(app.estados.at(-1), /A FINGIR/)
})

// Revisão final (22/11/2026): a proa saía como boa com o chip a dizer que não era de fiar (na bancada,
// antes de a bússola dele se acertar, dava "erro estimado 180°" e confiança 0). O adornamento e o
// caimento vêm da gravidade e continuam a valer; a proa só sai com confiança e com o erro dentro do limite.
const movCom = (n, precisao, estado, q = [0, 1736, 0, 9848]) => escrever('M', [n, 10, 512, -2980, 9320, -12, 35, 4, ...q, precisao, estado])
function proaCom (t, opcoes, precisao, estado) {
  const { app, f, p } = arrancar(t, opcoes)
  f.aoLinha(batimento(1))
  for (let i = 0; i < 10; i++) f.aoLinha(movCom(1 + i, precisao, estado))
  t.mock.timers.tick(1000)
  p.stop()
  return app
}

test('a proa não se publica quando o sensor diz que a bússola não é de fiar', (t) => {
  const app = proaCom(t, {}, 31416, 0) // erro estimado 180°, confiança 0
  const v = app.valores
  assert.equal(v['navigation.headingMagnetic'], null)
  perto(v['navigation.attitude'].roll, 0.3490, 0.001)
  perto(v['navigation.attitude'].pitch, 0, 0.001)
  assert.equal(v['navigation.attitude'].yaw, null)
  assert.equal(v['arlequin.caixas.atitude.estado'], 0) // o que o sensor disse continua à vista
  perto(v['arlequin.caixas.atitude.precisao'], 3.1416)
  // e diz-se porquê, para ninguém ficar a olhar para um ecrã sem proa sem saber a razão
  assert.match(app.estados.at(-1), / · sem proa: o sensor ainda não confia na bússola dele$/)
})

test('a proa não se publica com o erro estimado acima do limite, mesmo com alguma confiança', (t) => {
  const app = proaCom(t, {}, 5000, 2) // 0,5 rad = 28,6°, acima dos 20° por omissão
  assert.equal(app.valores['navigation.headingMagnetic'], null)
  assert.equal(app.valores['navigation.attitude'].yaw, null)
  assert.match(app.estados.at(-1), / · sem proa: o sensor estima 29° de erro \(o limite é 20°\)$/)
})

test('a proa publica-se no limite do erro, sem queixa no estado', (t) => {
  const app = proaCom(t, {}, 3490, 1) // 0,349 rad = 20,0°, confiança baixa mas não nula
  assert.notEqual(app.valores['navigation.headingMagnetic'], null)
  assert.equal(app.valores['navigation.attitude'].yaw, app.valores['navigation.headingMagnetic'])
  assert.doesNotMatch(app.estados.at(-1), /sem proa/)
})

test('o limite do erro da proa vem da configuração', (t) => {
  const app = proaCom(t, { erroMaxProa: 45 }, 5000, 2)
  assert.notEqual(app.valores['navigation.headingMagnetic'], null)
})

test('sem leituras do sensor não há queixa da bússola: a proa falta por outra razão', (t) => {
  const { app, f, p } = arrancar(t)
  f.aoLinha(batimento(1))
  t.mock.timers.tick(1000)
  p.stop()
  assert.equal(app.valores['navigation.headingMagnetic'], null)
  assert.doesNotMatch(app.estados.at(-1), /sem proa/)
})

test('motor: a trama segue para o plugin do motor com a hora do portátil', (t) => {
  const { app, f, p } = arrancar(t)
  const tramas = []
  app.on('arlequin-j1939', (l) => tramas.push(l))
  f.aoLinha(motor('(12.345678) can1 0CF00400#FFFFFF004BFFFFFF'))
  t.mock.timers.tick(250)
  f.aoLinha(motor('(12.445678) can1 18FEEE00#7AFFFFFFFFFFFFFF') + '\r')
  p.stop()
  assert.deepEqual(tramas, [
    '(1727600000.000000) can1 0CF00400#FFFFFF004BFFFFFF',
    '(1727600000.250000) can1 18FEEE00#7AFFFFFFFFFFFFFF'
  ])
})

test('motor: uma linha sem soma, ou com a soma errada, não segue para o plugin do motor', (t) => {
  const { app, f, p } = arrancar(t)
  const tramas = []
  app.on('arlequin-j1939', (l) => tramas.push(l))
  f.aoLinha('(12.345678) can1 0CF00400#FFFFFF004BFFFFFF')
  f.aoLinha('(12.345678) can1 0CF00400#FFFFFF004BFFFFFF*00')
  f.aoLinha(motor('(12.345678) can1 0CF00400#FFFFFF004BFFFFFF').replace('4B', '4C')) // um byte trocado no cabo
  assert.deepEqual(tramas, [])
  assert.equal(estado(p).invalidas, 3)
  p.stop()
})

test('Review Focus 3: a caixa reinicia', (t) => {
  const { f, p } = arrancar(t)
  f.aoLinha(batimento(1))
  for (let i = 0; i < 10; i++) f.aoLinha(mov(5000 + i))
  for (let i = 0; i < 10; i++) f.aoLinha(mov(i)) // recomeçou: o número de ordem volta a zero
  t.mock.timers.tick(1000)
  assert.equal(estado(p).emFalta, 0)
  for (const n of [10, 11, 15]) f.aoLinha(mov(n)) // faltaram a 12, a 13 e a 14
  t.mock.timers.tick(1000)
  assert.equal(estado(p).emFalta, 3)
  assert.match(estado(p).caixas[1].estado, /a-receber/)
  p.stop()
})

test('Review Focus 4: lixo conta-se e não rebenta', (t) => {
  const { app, f, p } = arrancar(t)
  f.aoLinha(batimento(1))
  for (let i = 0; i < 50; i++) f.aoLinha(i % 2 ? `rst:0x1 (POWERON_RESET),boot:0x${i}` : `$AQL,${i},x,3*00`)
  t.mock.timers.tick(1000)
  const e = estado(p)
  p.stop()
  assert.equal(e.invalidas, 50)
  assert.equal(e.linhas, 1)
  assert.ok(app.registo <= 1, `${app.registo} mensagens no registo`)
  assert.match(app.estados.at(-1), /1 linhas · 50 inválidas/)
  assert.equal(e.ultimas.length, 20)
  assert.equal(e.ultimas.at(-1), 'rst:0x1 (POWERON_RESET),boot:0x49')
  assert.deepEqual(e.porta, { pedida: 'auto', aberta: true, nome: 'COM7' })
})

test('eixos paralelos: erro claro e a fonte não se abre', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: AGORA })
  for (const eixos of [{ eixoProa: '+z', eixoCima: '-z' }, { eixoProa: '+y', eixoCima: '+y' }, { eixoProa: 'proa' }]) {
    const app = appFalso()
    const f = fonteAFingir()
    const b = b330AFingir()
    const p = criar(app, { abrirFonte: f.abrirFonte, abrirB330: b.abrirB330 })
    p.start(eixos)
    t.mock.timers.tick(3000)
    p.stop()
    assert.deepEqual(app.erros, ['o eixo da proa e o eixo de cima têm de ser diferentes e perpendiculares'])
    assert.equal(f.abertas, 0)
    assert.equal(b.abertos, 0, 'nem a porta do B330')
    assert.deepEqual(app.fontes, [])
  }
})

test('stop: fecha a fonte e apaga o aviso aceso', (t) => {
  const { app, f, p } = arrancar(t)
  umSegundoBom(f)
  t.mock.timers.tick(1000)
  f.aoEstado({ aberta: false, nome: 'COM7', motivo: 'o cabo USB saiu ou a placa desligou-se' })
  t.mock.timers.tick(6000)
  assert.deepEqual(app.notificacoes.map(n => n.state), ['warn'])
  assert.equal(app.notificacoes[0].message, 'A caixa dos instrumentos (vento, velocidade, proa) deixou de falar: a porta COM7 não abre: o cabo USB saiu ou a placa desligou-se')
  assert.equal(app.erros.at(-1), 'Sem a caixa dos instrumentos: a porta COM7 não abre: o cabo USB saiu ou a placa desligou-se')
  p.stop()
  assert.equal(f.fechadas, 1)
  assert.deepEqual(app.notificacoes.map(n => `${n.path}:${n.state}`), ['notifications.arlequin.caixas.caixa1:warn', 'notifications.arlequin.caixas.caixa1:normal'])
  const quantas = app.fontes.length
  t.mock.timers.tick(5000)
  f.aoLinha(batimento(1)) // uma linha atrasada depois do stop não mexe em nada
  assert.equal(app.fontes.length, quantas)
  p.stop() // parar duas vezes não faz mal
  assert.equal(f.fechadas, 1)
})

test('arrancar outra vez começa do zero', (t) => {
  const { app, f, p } = arrancar(t)
  umSegundoBom(f)
  for (let i = 0; i < 3; i++) f.aoLinha('lixo')
  t.mock.timers.tick(1000)
  p.stop()
  p.start({ porta: 'COM9' })
  assert.equal(f.abertas, 2)
  assert.equal(f.porta, 'COM9')
  const e = estado(p)
  assert.deepEqual([e.linhas, e.invalidas, e.emFalta, e.ultimas.length], [0, 0, 0, 0])
  t.mock.timers.tick(1000)
  p.stop()
  assert.equal(app.valores['navigation.speedThroughWater'], null)
})

// Com a segurança do SignalK ligada (2.33), uma rota sem router.access só aceita admin; o ecrã entra
// com uma conta "read/write". Os GET pedem "readonly" (auditoria K-11, contrato C2).
test('K-11: as leituras registam-se readonly e as ordens do motor readwrite', () => {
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
  const p = criar(appFalso())
  assert.equal(p.id, 'signalk-arlequin-caixas')
  p.registerWithRouter(router)
  assert.deepEqual(direto, [], 'nenhuma rota sem nível (ficava só para admin)')
  assert.deepEqual(registos, [
    { m: 'GET', k: '/estado', nivel: 'readonly', h: 'function' },
    { m: 'GET', k: '/motor', nivel: 'readonly', h: 'function' },
    { m: 'GET', k: '/piloto', nivel: 'readonly', h: 'function' },
    { m: 'POST', k: '/piloto/tecla', nivel: 'readwrite', h: 'function' },
    { m: 'POST', k: '/motor/ligar', nivel: 'readwrite', h: 'function' },
    { m: 'POST', k: '/motor/parar', nivel: 'readwrite', h: 'function' },
    { m: 'POST', k: '/bussola/guardar', nivel: 'readwrite', h: 'function' } // guardar o acerto da bússola (06/12/2026)
  ])
})

test('a configuração: os valores por omissão do desenho', () => {
  const s = criar(appFalso()).schema.properties
  const omissao = Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.default]))
  assert.deepEqual(omissao, {
    porta: 'auto',
    portaB330: 'auto',
    redePiloto: 'desligada', // desligada até o módulo estar ligado à caixa 1 e ao cabo do piloto (09/12/2026)
    ensaio: false,
    motorASeco: false,
    barometro: false, // desligado até o sensor estar ligado à caixa 1 (05/12/2026)
    nosPorHz: 0.2,
    desvioVento: 0,
    fatorVento: 1,
    eixoProa: '+y',
    eixoCima: '+z',
    desvioProa: 0,
    desvioAdorno: 0,
    desvioCaimento: 0,
    erroMaxProa: 20,
    tabelaDesvios: [],
    posicaoSensor: { vante: 0, estibordo: 0, acima: 0 },
    acelerometro: { desvio: [0, 0, 0], escala: [1, 1, 1] }
  })
  assert.deepEqual(s.eixoProa.enum, ['+x', '-x', '+y', '-y', '+z', '-z'])
})

// --- O sensor de movimento dito pela caixa 1 (programa das caixas de 23/11) --------------------------
const batimentoComSensor = (sensor, { arranque = 1, rsts = 0 } = {}) => escrever('B', [1, 1000, '0.2.0', 0, 0, 0, sensor, arranque, rsts])

test('sensor: o estado, o motivo do arranque e os toques no RST vão para o SignalK', (t) => {
  const { app, f, p } = arrancar(t)
  f.aoLinha(batimentoComSensor(0, { arranque: 6, rsts: 2 }))
  t.mock.timers.tick(1000)
  assert.equal(app.valores['arlequin.caixas.1.sensor'], 'a-medir')
  assert.equal(app.valores['arlequin.caixas.1.arranque'], 6)
  assert.equal(app.valores['arlequin.caixas.1.sensorRsts'], 2)
  assert.deepEqual(app.notificacoes, [])
  p.stop()
})

test('sensor: "não volta" acende o aviso no ecrã e apaga-se quando volta a medir', (t) => {
  const { app, f, p } = arrancar(t)
  f.aoLinha(batimentoComSensor(3, { rsts: 5 }))
  t.mock.timers.tick(1000)
  assert.equal(app.valores['arlequin.caixas.1.sensor'], 'nao-volta')
  assert.deepEqual(app.notificacoes.map(n => [n.path, n.state]), [['notifications.arlequin.caixas.sensor', 'warn']])
  assert.match(app.notificacoes[0].message, /sensor de movimento não responde/)
  assert.equal(app.notificacoes[0].apito, 'curto')
  f.aoLinha(batimentoComSensor(0, { rsts: 6 }))
  t.mock.timers.tick(1000)
  assert.deepEqual(app.notificacoes.map(n => n.state), ['warn', 'normal'])
  p.stop()
})

test('sensor: uma caixa que não diz nada do sensor deixa os três caminhos a null, sem aviso', (t) => {
  const { app, f, p } = arrancar(t)
  umSegundoBom(f)
  t.mock.timers.tick(1000)
  assert.equal(app.valores['arlequin.caixas.1.sensor'], null)
  assert.equal(app.valores['arlequin.caixas.1.arranque'], null)
  assert.equal(app.valores['arlequin.caixas.1.sensorRsts'], null)
  assert.deepEqual(app.notificacoes, [])
  p.stop()
})

test('sensor: ao parar o plugin, um aviso do sensor aceso apaga-se', (t) => {
  const { app, f, p } = arrancar(t)
  f.aoLinha(batimentoComSensor(3))
  t.mock.timers.tick(1000)
  p.stop()
  assert.deepEqual(app.notificacoes.filter(n => n.path.endsWith('.sensor')).map(n => n.state), ['warn', 'normal'])
})

// --- As cópias da ponte USB das placas ---------------------------------------------------------------
// Visto a 23/11/2026 neste portátil, com duas bibliotecas de porta série: ao abrir a porta depois de uns
// segundos fechada, com a caixa a mandar poucas linhas, chegam até 200 KB de cópias das últimas linhas no
// primeiro segundo, mais depressa do que o fio consegue levar. São linhas válidas, só que repetidas.
test('cópias da ponte USB: uma linha igual à anterior, chegada logo a seguir, não conta', (t) => {
  const { app, f, p } = arrancar(t)
  f.aoLinha(batimento(1))
  for (let i = 0; i < 3000; i++) f.aoLinha(log(1000, 100))
  for (let i = 0; i < 2000; i++) f.aoLinha(mov(1042))
  t.mock.timers.tick(1000)
  const e = estado(p)
  assert.equal(e.linhas, 3, 'o batimento, uma linha do log e uma do movimento')
  assert.equal(e.repetidas, 4998)
  assert.equal(e.invalidas, 0)
  assert.equal(e.emFalta, 0)
  assert.deepEqual(app.valores['arlequin.caixas.movimento'].n, [1042], 'o bloco do movimento leva a leitura uma vez só')
  assert.match(app.estados.at(-1), / · 4998 cópias deitadas fora/)
  p.stop()
})

test('cópias da ponte USB: as cópias podem chegar espalhadas por um segundo inteiro', (t) => {
  const { f, p } = arrancar(t)
  f.aoLinha(batimento(1))
  for (let i = 0; i < 100; i++) { f.aoLinha(log(1000, 100)); t.mock.timers.tick(10) } // uma cópia de 10 em 10 ms
  assert.equal(estado(p).repetidas, 99)
  assert.equal(estado(p).linhas, 2)
  p.stop()
})

test('cópias da ponte USB: a mesma frase do vento um segundo depois é vento novo, não é cópia', (t) => {
  const { app, f, p } = arrancar(t)
  f.aoLinha(batimento(1))
  f.aoLinha(VENTO)
  t.mock.timers.tick(1000)
  f.aoLinha(batimento(1))
  f.aoLinha(VENTO)
  t.mock.timers.tick(100)
  f.aoLinha(VENTO) // 100 ms depois, sem outra linha pelo meio: o mostrador pode mandar assim
  t.mock.timers.tick(900)
  const e = estado(p)
  assert.equal(e.repetidas, 0)
  assert.equal(e.linhas, 5)
  perto(app.valores['environment.wind.angleApparent'], 0.610865)
  assert.doesNotMatch(app.estados.at(-1), /cópias/)
  p.stop()
})

// Para se saber, no barco, que cara têm as linhas que chegam estragadas (ensaio geral de 23/11/2026: 6 em
// 22 000, em grupos de 3, sem se saber de que tipo eram).
test('as últimas linhas inválidas ficam guardadas, com a hora, para se verem no /estado', (t) => {
  const { f, p } = arrancar(t)
  f.aoLinha(batimento(1))
  assert.deepEqual(estado(p).ultimasInvalidas, [])
  for (let i = 0; i < 14; i++) {
    f.aoLinha(`$AQM,${i},estragada*00`)
    t.mock.timers.tick(100)
  }
  const e = estado(p)
  assert.equal(e.invalidas, 14)
  assert.equal(e.ultimasInvalidas.length, 10, 'ficam as últimas 10')
  assert.deepEqual(e.ultimasInvalidas[0], { hora: new Date(AGORA + 400).toISOString(), linha: '$AQM,4,estragada*00' })
  assert.equal(e.ultimasInvalidas.at(-1).linha, '$AQM,13,estragada*00')
  f.aoLinha('x'.repeat(300)) // uma linha enorme guarda-se cortada
  assert.equal(estado(p).ultimasInvalidas.at(-1).linha.length, 120)
  p.stop()
})

// --- O B330 (AIS e GPS): o plugin das caixas é quem lhe procura a porta (lib/b330.js) --------------

const B330_ACHADO = { aberta: true, nome: 'COM5', motivo: '', aEscutar: true, maquina: '127.0.0.1', porto: 8767, motivoDoPorto: '', clientes: 1, frases: 10, deitadasFora: 0, copias: 0 }

test('o B330 abre-se com a porta da configuração e com a mesma vez da caixa 1, e fecha-se com o plugin', (t) => {
  const { f, p, b } = arrancar(t)
  assert.equal(b.abertos, 1)
  assert.equal(b.porta, 'auto', 'por omissão procura-o sozinho')
  assert.equal(typeof b.vez, 'function')
  assert.equal(f.deps.vez, b.vez, 'as duas procuras provam as portas uma de cada vez')
  p.stop()
  assert.equal(b.fechados, 1)
  p.stop()
  assert.equal(b.fechados, 1, 'parar duas vezes não o fecha duas vezes')

  const outro = montar({ portaB330: 'COM5' })
  assert.equal(outro.b.porta, 'COM5')
  outro.p.start({ portaB330: 'desligada' }) // arrancar de novo fecha o que estava e abre com os valores novos
  assert.deepEqual([outro.b.abertos, outro.b.fechados, outro.b.porta], [2, 1, 'desligada'])
  outro.p.stop()
})

test('o estado do plugin diz onde está o B330, ou porque não está', (t) => {
  const { app, f, p, b } = arrancar(t)
  const passo = (oEstado) => {
    b.oEstado = oEstado
    f.aoLinha(batimento(1))
    t.mock.timers.tick(1000)
    return app.estados.at(-1)
  }
  assert.doesNotMatch(passo({ desligado: true }), /AIS/, 'desligado na configuração: não se fala dele')
  assert.match(passo(B330_ACHADO), / · AIS em COM5$/)
  assert.match(passo({ ...B330_ACHADO, aberta: false, nome: 'auto', motivo: 'nenhuma porta com o B330 (vistas: COM3)' }), / · AIS: nenhuma porta com o B330 \(vistas: COM3\)$/)
  assert.match(passo({ ...B330_ACHADO, aberta: false, nome: 'auto', motivo: '' }), / · AIS: à procura$/)
  assert.match(passo({ ...B330_ACHADO, aEscutar: false, motivoDoPorto: 'a porta 8767 desta máquina está ocupada por outro programa' }), / · AIS: a porta 8767 desta máquina está ocupada por outro programa$/)
  // achado mas sem ninguém a lê-lo: a entrada "b330" do servidor não está virada para aqui
  assert.match(passo({ ...B330_ACHADO, clientes: 0 }), / · AIS em COM5, mas a entrada "b330" do servidor não o está a ler$/)

  // sem a caixa 1, o aviso também diz do AIS: são cabos diferentes
  b.oEstado = B330_ACHADO
  t.mock.timers.tick(6000)
  assert.match(app.erros.at(-1), /^Sem a caixa dos instrumentos: .+ · AIS em COM5$/)
  p.stop()
})

test('o /estado traz o B330 tal como ele se diz', (t) => {
  const { p, b } = arrancar(t)
  assert.deepEqual(estado(p).b330, { desligado: true })
  b.oEstado = B330_ACHADO
  assert.deepEqual(estado(p).b330, B330_ACHADO)
  p.stop()
  assert.deepEqual(estado(p).b330, { desligado: true }, 'parado, não há B330')
})

// --- As ordens do motor (LIGAR e PARAR): ecrã → este plugin → cabo → caixa 1 → rádio → caixa 2 -------

const BOTOES = 'arlequin.motor.botoes'
const CHAVE = Buffer.from('000102030405060708090a0b0c0d0e0f', 'hex') // uma chave só destes testes
const VEZ = 123456789
const PARADO = { ligar: true, parar: true, estado: 'Motor parado', ultima: null, ma: false, seco: false }

// O estado das ordens como a caixa 2 o diz ($AQO): por omissão com chave, o painel ligado e o motor parado.
const ordensDe = ({ vez = VEZ, vezUltima = 0, resultado = 0, rele = 0, seco = 0, fim = 0, faltaMs = 0, duracaoMs = 0, chave = 1, motor = 1, rpm = 0, rssi = -58 } = {}) =>
  escrever('O', [vez, vezUltima, resultado, rele, seco, fim, faltaMs, duracaoMs, chave, motor, rpm, rssi])

// O plugin com as duas caixas a falar e a caixa 2 a dizer o estado das ordens.
function arrancarOrdens (t, opcoes = {}, { lerChave = () => CHAVE, estado = {} } = {}) {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: AGORA })
  const m = montar(opcoes, { lerChave })
  m.f.aoLinha(batimento(1))
  m.f.aoLinha(batimento(2))
  m.f.aoLinha(ordensDe(estado))
  return m
}

// As rotas do plugin, pelo método e pelo caminho.
function rotasDe (p) {
  const rotas = {}
  const registo = { get: (k, h) => { rotas[`GET ${k}`] = h }, post: (k, h) => { rotas[`POST ${k}`] = h } }
  p.registerWithRouter({ ...registo, access: () => registo })
  return rotas
}

// Uma resposta HTTP a fingir: guarda o código e o corpo.
function respostaAFingir () {
  const r = { codigo: 200, corpo: undefined }
  r.status = (c) => { r.codigo = c; return r }
  r.json = (j) => { r.corpo = j; return r }
  return r
}

// Um pedido do ecrã: vem da página que o próprio servidor serviu.
const DO_ECRA = { headers: { host: '192.168.4.1:3000', origin: 'http://192.168.4.1:3000' }, body: {} }
const lerMotor = (p) => { const r = respostaAFingir(); rotasDe(p)['GET /motor']({ headers: {} }, r); return r.corpo }

test('ordens: o que a caixa 2 diz chega ao ecrã como botões', (t) => {
  const { app, p } = arrancarOrdens(t)
  t.mock.timers.tick(1000)
  assert.deepEqual(app.valores[BOTOES], PARADO)
  assert.deepEqual(lerMotor(p), PARADO, 'o GET /motor diz o mesmo')
  p.stop()
})

test('ordens: os botões saem de segundo a segundo e, pelo meio, só quando mudam', (t) => {
  const { app, f, p } = arrancarOrdens(t)
  let vezes = 0
  const handle = app.handleMessage
  app.handleMessage = (id, d) => { for (const u of d.updates) for (const v of u.values) if (v.path === BOTOES) vezes++; handle(id, d) }
  t.mock.timers.tick(1000)
  assert.equal(vezes, 1)
  f.aoLinha(batimento(2))
  f.aoLinha(ordensDe()) // o mesmo estado outra vez: nada de novo
  assert.equal(vezes, 1)
  f.aoLinha(ordensDe({ rpm: 900 })) // o motor pegou pelo botão do painel
  assert.equal(vezes, 2, 'uma mudança sai logo, sem esperar pelo segundo')
  assert.deepEqual(app.valores[BOTOES], { ...PARADO, ligar: false, estado: 'Motor a trabalhar' })
  t.mock.timers.tick(1000)
  assert.equal(vezes, 3)
  p.stop()
})

test('ordens: o POST /motor/ligar assina a ordem com a chave e manda-a pelo cabo', async (t) => {
  const { app, f, p } = arrancarOrdens(t)
  t.mock.timers.tick(1000)
  const r = respostaAFingir()
  const pedido = rotasDe(p)['POST /motor/ligar'](DO_ECRA, r)
  assert.deepEqual(f.enviadas, [escrever('C', ['ordem', ...camposDaOrdem(CHAVE, LIGAR, VEZ)])])
  assert.deepEqual(app.valores[BOTOES], { ...PARADO, ligar: false, parar: false, estado: 'A enviar a ordem…' }, 'o ecrã sabe logo que a ordem saiu')
  // a caixa 1 diz que a mandou pelo rádio, e a caixa 2 que a aceitou e fechou o relé
  f.aoLinha(escrever('R', ['ordem', 'enviada']))
  f.aoLinha(ordensDe({ vez: VEZ + 1, vezUltima: VEZ, resultado: RESULTADO.ACEITE, rele: LIGAR, faltaMs: 8000 }))
  await pedido
  assert.deepEqual([r.codigo, r.corpo], [200, { ok: true, texto: 'A dar ao arranque…', seco: false }])
  assert.deepEqual(app.valores[BOTOES], { ...PARADO, ligar: false, estado: 'A dar ao arranque…' })
  // o motor pegou: a caixa 2 largou o relé sozinha e diz como acabou
  f.aoLinha(ordensDe({ vez: VEZ + 1, vezUltima: VEZ, resultado: RESULTADO.ACEITE, fim: FIM.PEGOU, duracaoMs: 1400, rpm: 850 }))
  assert.deepEqual(app.valores[BOTOES], { ...PARADO, ligar: false, estado: 'Motor a trabalhar', ultima: 'Pegou em 1,4 s' })
  p.stop()
})

test('ordens: o que a caixa 2 ia recusar responde 409 com a frase e nem sai pelo cabo', async (t) => {
  const { f, p } = arrancarOrdens(t, {}, { estado: { rpm: 900 } })
  t.mock.timers.tick(1000)
  const r = respostaAFingir()
  await rotasDe(p)['POST /motor/ligar'](DO_ECRA, r)
  assert.deepEqual([r.codigo, r.corpo], [409, { erro: 'O motor já está a trabalhar', seco: false }])
  assert.deepEqual(f.enviadas, [])
  p.stop()
})

test('ordens: a recusa da caixa 2 e a da caixa 1 chegam ao ecrã por palavras', async (t) => {
  const { app, f, p } = arrancarOrdens(t)
  t.mock.timers.tick(1000)
  const rotas = rotasDe(p)
  let r = respostaAFingir()
  let pedido = rotas['POST /motor/parar'](DO_ECRA, r)
  f.aoLinha(ordensDe({ vez: VEZ + 1, vezUltima: VEZ, resultado: RESULTADO.ASSINATURA }))
  await pedido
  const frase = 'A caixa do motor não reconheceu a chave: é preciso dar-lha outra vez'
  assert.deepEqual([r.codigo, r.corpo], [409, { erro: frase, seco: false }])
  assert.deepEqual(app.valores[BOTOES], { ...PARADO, ultima: frase, ma: true })
  // a caixa 1 com o rádio desligado: a ordem nem sai dela
  r = respostaAFingir()
  pedido = rotas['POST /motor/parar'](DO_ECRA, r)
  f.aoLinha(escrever('R', ['ordem', 'sem-radio']))
  await pedido
  assert.deepEqual([r.codigo, r.corpo], [409, { erro: 'O rádio da caixa dos instrumentos está desligado', seco: false }])
  p.stop()
})

test('ordens: sem resposta, a ordem repete-se e ao fim desiste', async (t) => {
  const { app, f, p } = arrancarOrdens(t)
  t.mock.timers.tick(1000)
  const r = respostaAFingir()
  const pedido = rotasDe(p)['POST /motor/parar'](DO_ECRA, r)
  for (let i = 0; i < TENTATIVAS; i++) t.mock.timers.tick(ESPERA)
  await pedido
  assert.equal(f.enviadas.length, TENTATIVAS)
  assert.deepEqual([r.codigo, r.corpo], [409, { erro: 'A caixa do motor não respondeu à ordem', seco: false }])
  assert.deepEqual([app.valores[BOTOES].ultima, app.valores[BOTOES].ma], ['A caixa do motor não respondeu à ordem', true], 'e fica à vista no ecrã')
  p.stop()
})

test('ordens: o cabo que não aceita a escrita, e a caixa 1 calada', async (t) => {
  const { app, f, p } = arrancarOrdens(t)
  t.mock.timers.tick(1000)
  const rotas = rotasDe(p)
  f.aceita = false
  let r = respostaAFingir()
  await rotas['POST /motor/parar'](DO_ECRA, r)
  assert.deepEqual([r.codigo, r.corpo], [409, { erro: 'O cabo da caixa dos instrumentos não aceitou a ordem', seco: false }])
  f.aceita = true
  f.enviadas.length = 0
  t.mock.timers.tick(6000) // as caixas calaram-se; a falha de há 6 s ainda está à vista
  assert.deepEqual(app.valores[BOTOES], {
    ligar: false,
    parar: false,
    estado: 'Sem a caixa dos instrumentos (o cabo USB da caixa 1)',
    ultima: 'O cabo da caixa dos instrumentos não aceitou a ordem',
    ma: true,
    seco: false
  })
  r = respostaAFingir()
  await rotas['POST /motor/ligar'](DO_ECRA, r)
  assert.deepEqual([r.codigo, r.corpo], [409, { erro: 'A caixa do motor não responde', seco: false }])
  assert.deepEqual(f.enviadas, [], 'com o estado velho, nenhuma ordem sai')
  p.stop()
})

test('ordens: a seco pela configuração, pelo ensaio, por uma caixa a fingir ou a pedido', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: AGORA })
  const SECA = escrever('C', ['ordem', ...camposDaOrdem(CHAVE, PARAR | A_SECO, VEZ)])
  const casos = [
    { nome: 'motorASeco', opcoes: { motorASeco: true }, noBotao: true },
    { nome: 'ensaio', opcoes: { ensaio: true }, noBotao: true },
    { nome: 'a caixa do motor a fingir', opcoes: {}, sim2: 1, noBotao: true },
    { nome: 'a pedido', opcoes: {}, corpo: { seco: true }, noBotao: false }
  ]
  for (const c of casos) {
    const { app, f, p } = montar(c.opcoes, { lerChave: () => CHAVE })
    f.aoLinha(batimento(1))
    f.aoLinha(batimento(2, { sim: c.sim2 || 0 }))
    f.aoLinha(ordensDe())
    t.mock.timers.tick(1000)
    assert.equal(app.valores[BOTOES].seco, c.noBotao, `${c.nome}: o ecrã sabe se as ordens vão a seco`)
    const r = respostaAFingir()
    const pedido = rotasDe(p)['POST /motor/parar']({ ...DO_ECRA, body: c.corpo || {} }, r)
    assert.deepEqual(f.enviadas, [SECA], c.nome)
    f.aoLinha(ordensDe({ vez: VEZ + 1, vezUltima: VEZ, resultado: RESULTADO.ACEITE, rele: PARAR, seco: 1, faltaMs: 4000 }))
    await pedido
    assert.deepEqual([r.codigo, r.corpo], [200, { ok: true, texto: 'A parar…', seco: true }], c.nome)
    assert.equal(app.valores[BOTOES].seco, true, `${c.nome}: com o relé a seco, o ecrã di-lo`)
    p.stop()
  }
})

test('ordens: sem nada a seco, a ordem sai a valer', async (t) => {
  const { f, p } = arrancarOrdens(t)
  t.mock.timers.tick(1000)
  const pedido = rotasDe(p)['POST /motor/parar']({ ...DO_ECRA, body: { seco: 'sim' } }, respostaAFingir())
  assert.deepEqual(f.enviadas, [escrever('C', ['ordem', ...camposDaOrdem(CHAVE, PARAR, VEZ)])], 'só o true do corpo pede a seco')
  p.stop()
  await pedido
})

test('ordens: um pedido vindo de outra página é recusado', async (t) => {
  const { f, p } = arrancarOrdens(t)
  t.mock.timers.tick(1000)
  const rotas = rotasDe(p)
  for (const origin of ['http://outro.example', 'http://192.168.4.1:8080', 'null', 'lixo']) {
    const r = respostaAFingir()
    await rotas['POST /motor/ligar']({ headers: { host: '192.168.4.1:3000', origin }, body: {} }, r)
    assert.deepEqual([r.codigo, r.corpo], [403, { erro: 'Pedido vindo de outra página: recusado' }], origin)
  }
  assert.deepEqual(f.enviadas, [], 'nenhuma ordem saiu')
  // sem o cabeçalho (um programa do portátil, como os ensaios) passa; e sem corpo também
  const pedido = rotas['POST /motor/parar']({ headers: { host: '127.0.0.1:3000' } }, respostaAFingir())
  assert.equal(f.enviadas.length, 1)
  p.stop()
  await pedido
})

test('ordens: a chave do portátil relê-se do ficheiro sem reiniciar o servidor', (t) => {
  let chave = null
  let leituras = 0
  const { app, f, p } = arrancarOrdens(t, {}, { lerChave: () => { leituras++; return chave } })
  t.mock.timers.tick(1000)
  assert.deepEqual(app.valores[BOTOES], { ...PARADO, ligar: false, parar: false, estado: 'O portátil ainda não tem a chave do motor' })
  chave = CHAVE // o ensaio/chave.js acabou de a criar
  for (let i = 0; i < 3; i++) {
    f.aoLinha(batimento(1))
    f.aoLinha(batimento(2))
    f.aoLinha(ordensDe())
    t.mock.timers.tick(1000)
  }
  assert.deepEqual(app.valores[BOTOES], PARADO)
  assert.ok(leituras >= 2 && leituras <= 4, `o ficheiro não se lê a cada desenho (${leituras} leituras em 4 s)`)
  p.stop()
})

test('ordens: parar o plugin acaba a ordem a caminho e tira os botões do ecrã', async (t) => {
  const { app, p } = arrancarOrdens(t)
  t.mock.timers.tick(1000)
  const rotas = rotasDe(p)
  const r = respostaAFingir()
  const pedido = rotas['POST /motor/parar'](DO_ECRA, r)
  p.stop()
  await pedido
  assert.deepEqual([r.codigo, r.corpo], [409, { erro: 'O programa das caixas parou', seco: false }])
  assert.equal(app.valores[BOTOES], null)
  // parado, as rotas dizem-no
  assert.deepEqual(lerMotor(p), { ...PARADO, ligar: false, parar: false, estado: 'O programa das caixas está parado' })
  const r2 = respostaAFingir()
  await rotas['POST /motor/ligar'](DO_ECRA, r2)
  assert.deepEqual([r2.codigo, r2.corpo], [503, { erro: 'O programa das caixas está parado' }])
})

test('ordens: arrancar outra vez não herda o estado das ordens de antes', (t) => {
  const { app, f, p } = arrancarOrdens(t)
  t.mock.timers.tick(1000)
  p.stop()
  p.start({})
  f.aoEstado({ aberta: true, nome: 'COM7' })
  f.aoLinha(batimento(1))
  f.aoLinha(batimento(2))
  t.mock.timers.tick(1000)
  assert.deepEqual(app.valores[BOTOES], { ...PARADO, ligar: false, parar: false, estado: 'À espera da caixa do motor…' })
  p.stop()
})

// --- O barómetro da caixa 1 (05/12/2026) -----------------------------------------------------------------
const { bytesDeFabrica1, bytesDeFabrica2, bytesDaLeitura } = require('./apoio-barometro')
// o exemplo da folha do fabricante: 25,08 °C e 100653,27 Pa
const FOLHA = { T: [27504, 26435, -1000], P: [36477, -10685, 3024, 2855, 140, -7, 15500, -14600, 6000], H1: 75 }
const HUM = { H2: 362, H3: 0, H4: 315, H5: 50, H6: 30 }
const baro = (n, chip = 0x60, adcH = 30000) => escrever('P', [n, chip, bytesDeFabrica1(FOLHA), bytesDeFabrica2(HUM), bytesDaLeitura({ adcP: 415148, adcT: 519888, adcH })])
const pedidosDeBarometro = (f) => f.enviadas.filter(l => /^\$AQC,barometro,/.test(l))

test('barómetro desligado na configuração (como sai de fábrica): nada sobre a pressão, e nenhum comando para a caixa', (t) => {
  const { app, f } = arrancar(t)
  for (let s = 0; s < 30; s++) {
    umSegundoBom(f, { n0: 1042 + 10 * s })
    f.aoLinha(baro(s + 1)) // mesmo que a caixa a mandasse
    t.mock.timers.tick(1000)
  }
  assert.equal('environment.outside.pressure' in app.valores, false)
  assert.equal('environment.inside.temperature' in app.valores, false)
  assert.equal('environment.inside.relativeHumidity' in app.valores, false)
  assert.deepEqual(pedidosDeBarometro(f), [])
})

test('barómetro ligado: a linha da caixa dá a pressão, a temperatura e a humidade; 5 s sem linhas e ficam a null', (t) => {
  const { app, f } = arrancar(t, { barometro: true })
  umSegundoBom(f)
  f.aoLinha(baro(1))
  t.mock.timers.tick(1000)
  perto(app.valores['environment.outside.pressure'], 100653.27, 0.5)
  perto(app.valores['environment.inside.temperature'], 273.15 + 25.08, 0.005)
  perto(app.valores['environment.inside.relativeHumidity'], 0.543, 0.005)
  assert.equal(app.valores['arlequin.caixas.barometro'], 'a-medir')
  assert.equal(app.fontes.includes(SIMULADO), false)
  // um BMP280 (sem humidade): a pressão sai, a humidade fica a null
  umSegundoBom(f, { n0: 1052 })
  f.aoLinha(baro(2, 0x58))
  t.mock.timers.tick(1000)
  perto(app.valores['environment.outside.pressure'], 100653.27, 0.5)
  assert.equal(app.valores['environment.inside.relativeHumidity'], null)
  // a caixa continua viva mas o barómetro cala-se: ao fim de 5 s nunca um valor velho
  for (let s = 0; s < 6; s++) { umSegundoBom(f, { n0: 1062 + 10 * s }); t.mock.timers.tick(1000) }
  assert.equal(app.valores['environment.outside.pressure'], null)
  assert.equal(app.valores['environment.inside.temperature'], null)
  assert.equal(app.valores['environment.inside.relativeHumidity'], null)
  assert.notEqual(app.valores['arlequin.caixas.barometro'], 'a-medir')
})

test('barómetro ligado: uma leitura que não vale (o sensor ainda não mediu) não dá valores, e a caixa a fingir marca-os de simulados', (t) => {
  const { app, f } = arrancar(t, { barometro: true })
  umSegundoBom(f)
  f.aoLinha(escrever('P', [1, 0x60, bytesDeFabrica1(FOLHA), bytesDeFabrica2(HUM), bytesDaLeitura({ adcP: 0x80000, adcT: 0x80000 })]))
  t.mock.timers.tick(1000)
  assert.equal(app.valores['environment.outside.pressure'], null)
  umSegundoBom(f, { n0: 1052, sim: 1 })
  f.aoLinha(baro(2))
  t.mock.timers.tick(1000)
  perto(app.valores['environment.outside.pressure'], 100653.27, 0.5)
  assert.equal(app.fontes.at(-1), SIMULADO)
})

test('barómetro ligado e a caixa calada dele: o portátil manda-a ligá-lo, de 10 em 10 s, só com a caixa 1 viva, e para quando as leituras chegam', (t) => {
  const { app, f } = arrancar(t, { barometro: true })
  // sem a caixa 1 a dar sinal de vida não se manda nada
  for (let s = 0; s < 15; s++) t.mock.timers.tick(1000)
  assert.deepEqual(pedidosDeBarometro(f), [])
  // a caixa aparece: sai o primeiro pedido, com a soma certa
  for (let s = 0; s < 3; s++) { umSegundoBom(f, { n0: 1042 + 10 * s }); t.mock.timers.tick(1000) }
  assert.deepEqual(pedidosDeBarometro(f), [escrever('C', ['barometro', 1])])
  assert.equal(app.valores['arlequin.caixas.barometro'], 'a-ligar')
  // continua calada: mais um pedido a cada 10 s, não mais
  for (let s = 3; s < 25; s++) { umSegundoBom(f, { n0: 1042 + 10 * s }); t.mock.timers.tick(1000) }
  assert.equal(pedidosDeBarometro(f).length, 3)
  // a caixa diz que não encontra o sensor: o estado di-lo, e continua a tentar
  f.aoLinha(escrever('R', ['barometro', 'sem-sensor']))
  umSegundoBom(f, { n0: 2000 })
  t.mock.timers.tick(1000)
  assert.equal(app.valores['arlequin.caixas.barometro'], 'sem-sensor')
  assert.match(app.estados.at(-1), /barómetro: a caixa 1 não encontra o barómetro/)
  // as leituras chegam: acabam-se os pedidos e o estado limpa-se
  const antes = pedidosDeBarometro(f).length
  for (let s = 0; s < 30; s++) { umSegundoBom(f, { n0: 3000 + 10 * s }); f.aoLinha(baro(s + 1)); t.mock.timers.tick(1000) }
  assert.equal(pedidosDeBarometro(f).length, antes)
  assert.equal(app.valores['arlequin.caixas.barometro'], 'a-medir')
  assert.doesNotMatch(app.estados.at(-1), /barómetro/)
})

test('barómetro ligado numa caixa com o programa antigo: o estado diz que é preciso gravá-la, sem mexer no resto', (t) => {
  const { app, f } = arrancar(t, { barometro: true })
  umSegundoBom(f)
  t.mock.timers.tick(1000)
  f.aoLinha(escrever('R', ['barometro', 'desconhecido']))
  umSegundoBom(f, { n0: 1052 })
  t.mock.timers.tick(1000)
  assert.equal(app.valores['arlequin.caixas.barometro'], 'programa-antigo')
  assert.match(app.estados.at(-1), /barómetro: .*programa antigo/)
  // o resto continua a sair
  perto(app.valores['navigation.speedThroughWater'], 1.028888)
  assert.equal(app.erros.length, 0)
})

test('barómetro: o cabo a recusar a escrita não rebenta nem enche o registo; a resposta do barómetro não mexe nas ordens do motor', (t) => {
  const { app, f } = arrancar(t, { barometro: true })
  f.aceita = false
  for (let s = 0; s < 25; s++) { umSegundoBom(f, { n0: 1042 + 10 * s }); t.mock.timers.tick(1000) }
  assert.ok(pedidosDeBarometro(f).length >= 2)
  assert.equal(app.registo, 0)
  f.aoLinha(escrever('R', ['barometro', 'ok']))
  umSegundoBom(f, { n0: 5000 })
  t.mock.timers.tick(1000)
  assert.equal(app.valores['arlequin.motor.botoes'].ultima, null)
})
