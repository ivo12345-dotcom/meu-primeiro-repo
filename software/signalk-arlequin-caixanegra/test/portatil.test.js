'use strict'
// O portátil que corre o sistema. A 06/12/2026 o conversor deixou de dar às 14:31, o portátil passou a
// bateria sem ninguém dar por isso e, uma hora depois, o Windows adormeceu-o: a gravação parou a meio.
// O programa não pode mudar a definição do Windows; pode vê-la e dizê-lo no ecrã.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { EventEmitter } = require('node:events')
const disco = require('../lib/disco')
const portatil = require('../lib/portatil')
const criar = require('..')

// A resposta verdadeira do "powercfg /query SCHEME_CURRENT SUB_SLEEP STANDBYIDLE" deste Windows (em português)
const POWERCFG = (ac, dc) => `Power Scheme GUID: 381b4222-f694-41f0-9685-ff5bb260df2e  (Equilibrado)
  Subgroup GUID: 238c9fa8-0aad-41ed-83f4-97be242c8f20  (Suspender)
    GUID Alias: SUB_SLEEP
    Power Setting GUID: 29f6c1db-86da-48c5-9fdb-f2b67b1f44da  (Suspender após)
      GUID Alias: STANDBYIDLE
      Minimum Possible Setting: 0x00000000
      Maximum Possible Setting: 0xffffffff
      Possible Settings increment: 0x00000001
      Possible Settings units: Segundos
    Current AC Power Setting Index: 0x${ac.toString(16).padStart(8, '0')}
    Current DC Power Setting Index: 0x${dc.toString(16).padStart(8, '0')}
`.replace(/\n/g, '\r\n')

test('os prazos do powercfg: na corrente e a bateria, em segundos (0 = nunca)', () => {
  assert.deepEqual(portatil.prazos(POWERCFG(0, 3600)), { ac: 0, dc: 3600 })
  assert.deepEqual(portatil.prazos(POWERCFG(1800, 180)), { ac: 1800, dc: 180 })
  assert.equal(portatil.prazos(''), null)
  assert.equal(portatil.prazos(null), null)
  assert.equal(portatil.prazos('Invalid Parameters -- try "/?" for help'), null)
})

test('o estado da bateria: na corrente ou não, e a carga', () => {
  assert.deepEqual(portatil.bateria('Online;100\r\n'), { naCorrente: true, carga: 1 })
  assert.deepEqual(portatil.bateria('Offline;87'), { naCorrente: false, carga: 0.87 })
  assert.equal(portatil.bateria('Unknown;255'), null)
  assert.equal(portatil.bateria(''), null)
  assert.equal(portatil.bateria(null), null)
})

test('ler: junta a bateria ao menor dos dois prazos a bateria (suspender e hibernar); só no Windows', async () => {
  const pedidos = []
  const correr = (ficheiro, args) => {
    pedidos.push([ficheiro, ...args].join(' '))
    if (ficheiro === 'powershell.exe') return Promise.resolve('Offline;64\r\n')
    return Promise.resolve(args.includes('STANDBYIDLE') ? POWERCFG(0, 3600) : POWERCFG(0, 1800))
  }
  assert.deepEqual(await portatil.ler({ correr, plataforma: 'win32' }), { naCorrente: false, carga: 0.64, adormeceApos: 1800 })
  // só perguntas: nada que mude uma definição
  for (const p of pedidos.filter(x => x.startsWith('powercfg'))) assert.match(p, /^powercfg\.exe \/query SCHEME_CURRENT SUB_SLEEP (STANDBYIDLE|HIBERNATEIDLE)$/)
  assert.equal(pedidos.length, 3)
  // "nunca" nos dois: 0; hibernar nunca e suspender aos 60 min: 3600
  const com = (s, h) => portatil.ler({ plataforma: 'win32', correr: (f, a) => Promise.resolve(f === 'powershell.exe' ? 'Online;100' : a.includes('STANDBYIDLE') ? s : h) })
  assert.equal((await com(POWERCFG(0, 0), POWERCFG(0, 0))).adormeceApos, 0)
  assert.equal((await com(POWERCFG(0, 3600), POWERCFG(0, 0))).adormeceApos, 3600)
  // o powercfg não respondeu: o prazo não se sabe (null), a bateria sabe-se
  assert.deepEqual(await com(null, null), { naCorrente: true, carga: 1, adormeceApos: null })
  // sem o estado da bateria não se diz nada; fora do Windows (o Pi) nem se pergunta
  assert.equal(await portatil.ler({ plataforma: 'win32', correr: () => Promise.resolve(null) }), null)
  let chamou = false
  assert.equal(await portatil.ler({ plataforma: 'linux', correr: () => { chamou = true; return Promise.resolve('Online;100') } }), null)
  assert.equal(chamou, false)
})

test('o aviso: a bateria apita; na corrente com o Windows a adormecer fica à vista; senão nada', () => {
  assert.equal(portatil.aviso({ naCorrente: true, carga: 1, adormeceApos: 0 }), null)
  assert.equal(portatil.aviso({ naCorrente: true, carga: 1, adormeceApos: null }), null)
  assert.deepEqual(portatil.aviso({ naCorrente: true, carga: 1, adormeceApos: 3600 }), {
    state: 'alert', method: ['visual'], chave: 'alert|3600',
    message: 'O Windows adormece o portátil ao fim de 60 min a bateria: põe "Nunca"'
  })
  assert.match(portatil.aviso({ naCorrente: true, carga: 1, adormeceApos: 180 }).message, /ao fim de 3 min a bateria/)
  assert.deepEqual(portatil.aviso({ naCorrente: false, carga: 0.87, adormeceApos: 0 }), {
    state: 'warn', method: ['visual', 'sound'], apito: 'curto', chave: 'warn|9|0',
    message: 'Portátil a bateria (87 %): vê o conversor'
  })
  assert.deepEqual(portatil.aviso({ naCorrente: false, carga: 0.87, adormeceApos: 3600 }), {
    state: 'warn', method: ['visual', 'sound'], apito: 'curto', chave: 'warn|9|3600',
    message: 'Portátil a bateria (87 %): adormece ao fim de 60 min sem lhe mexerem'
  })
  // de 10 em 10 % volta a dizer-se (a chave muda); dentro dos mesmos 10 % não
  assert.equal(portatil.aviso({ naCorrente: false, carga: 0.81, adormeceApos: 0 }).chave, 'warn|9|0')
  assert.equal(portatil.aviso({ naCorrente: false, carga: 0.80, adormeceApos: 0 }).chave, 'warn|8|0')
  // aos 20 % passa a alarme
  assert.deepEqual(portatil.aviso({ naCorrente: false, carga: 0.2, adormeceApos: 0 }), {
    state: 'alarm', method: ['visual', 'sound'], apito: 'curto', chave: 'alarm|2|0',
    message: 'Portátil a bateria (20 %): liga-o à corrente ou desliga-se'
  })
})

// ---------- o plugin ----------
disco.usoDisco = () => ({ total: 256e9, livre: 128e9, usadoPct: 50 })
const INICIO = Date.UTC(2026, 11, 6, 14, 0, 0)
function appFalso () {
  const app = { valores: {}, notificacoes: [], signalk: new EventEmitter(), selfContext: 'vessels.urn:mrn:signalk:uuid:arlequin' }
  app.dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arlequin-cn-portatil-'))
  app.getDataDirPath = () => path.join(app.dir, 'plugin')
  app.handleMessage = (id, d) => { for (const u of d.updates) for (const v of u.values) { if (v.path.startsWith('notifications.')) app.notificacoes.push({ path: v.path, ...v.value }); else app.valores[v.path] = v.value } }
  app.setPluginStatus = () => {}
  app.error = () => {}
  return app
}
const assentar = () => new Promise(resolve => setImmediate(resolve))
async function andar (t, segundos) { for (let i = 0; i < segundos; i++) { t.mock.timers.tick(1000); await assentar() } }
const doPortatil = (app) => app.notificacoes.filter(n => n.path === 'notifications.arlequin.caixanegra.portatil')

test('06/12: o conversor deixa de dar — em 30 s o ecrã diz que o portátil está a bateria, e apita', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: INICIO })
  let agora = { naCorrente: true, carga: 1, adormeceApos: 0 }
  let leituras = 0
  portatil.ler = async () => { leituras++; return agora }
  const app = appFalso()
  const p = criar(app)
  p.start({ pasta: path.join(app.dir, 'dados') })
  await andar(t, 31)
  assert.ok(leituras >= 1)
  assert.equal(app.valores['arlequin.portatil.naCorrente'], true)
  assert.equal(app.valores['arlequin.portatil.carga'], 1)
  assert.equal(app.valores['arlequin.portatil.adormeceApos'], 0)
  assert.deepEqual(doPortatil(app), [])

  agora = { naCorrente: false, carga: 0.97, adormeceApos: 0 }
  await andar(t, 30)
  assert.equal(app.valores['arlequin.portatil.naCorrente'], false)
  assert.deepEqual(doPortatil(app).map(n => [n.state, n.message, n.method, n.apito]), [['warn', 'Portátil a bateria (97 %): vê o conversor', ['visual', 'sound'], 'curto']])

  // o mesmo aviso não se repete de 30 em 30 s (cada publicação nova era um apito novo no ecrã)
  agora = { naCorrente: false, carga: 0.95, adormeceApos: 0 }
  await andar(t, 120)
  assert.equal(doPortatil(app).length, 1)
  // dez por cento abaixo, lembra
  agora = { naCorrente: false, carga: 0.9, adormeceApos: 0 }
  await andar(t, 30)
  assert.deepEqual(doPortatil(app).map(n => n.message).slice(1), ['Portátil a bateria (90 %): vê o conversor'])

  // a corrente volta: o aviso sai
  agora = { naCorrente: true, carga: 0.9, adormeceApos: 0 }
  await andar(t, 30)
  assert.equal(doPortatil(app).at(-1).state, 'normal')
  p.stop()
})

test('na corrente, com o Windows a adormecer a bateria: fica à vista, sem som, até o Ivo pôr "Nunca"', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: INICIO })
  let agora = { naCorrente: true, carga: 1, adormeceApos: 3600 }
  portatil.ler = async () => agora
  const app = appFalso()
  const p = criar(app)
  p.start({ pasta: path.join(app.dir, 'dados') })
  await andar(t, 31)
  assert.deepEqual(doPortatil(app).map(n => [n.state, n.method, n.message]), [['alert', ['visual'], 'O Windows adormece o portátil ao fim de 60 min a bateria: põe "Nunca"']])
  assert.equal(app.valores['arlequin.portatil.adormeceApos'], 3600)
  agora = { naCorrente: true, carga: 1, adormeceApos: 0 }
  await andar(t, 30)
  assert.equal(doPortatil(app).at(-1).state, 'normal')
  assert.equal(doPortatil(app).length, 2)
  p.stop()
})

test('sem leitura (o Pi, ou o Windows não respondeu): não se publica nada nem se apaga o que estava', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: INICIO })
  let agora = { naCorrente: false, carga: 0.5, adormeceApos: 0 }
  portatil.ler = async () => agora
  const app = appFalso()
  const p = criar(app)
  p.start({ pasta: path.join(app.dir, 'dados') })
  await andar(t, 31)
  assert.equal(doPortatil(app).length, 1)
  agora = null
  await andar(t, 60)
  assert.equal(doPortatil(app).length, 1)
  portatil.ler = async () => { throw new Error('rebentou') }
  await andar(t, 60)
  assert.equal(doPortatil(app).length, 1)
  // ao parar, o aviso sai da árvore, como os outros do plugin
  p.stop()
  assert.equal(doPortatil(app).at(-1).state, 'normal')
})

test('uma leitura que demora não se acumula: enquanto não responde, não se pergunta outra vez', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: INICIO })
  let pendentes = 0
  let responder = null
  portatil.ler = () => { pendentes++; return new Promise(resolve => { responder = resolve }) }
  const app = appFalso()
  const p = criar(app)
  p.start({ pasta: path.join(app.dir, 'dados') })
  await andar(t, 200)
  assert.equal(pendentes, 1)
  p.stop()
  // a resposta chega depois de parado: não se publica nada
  responder({ naCorrente: false, carga: 0.5, adormeceApos: 0 })
  await assentar()
  assert.deepEqual(doPortatil(app), [])
  assert.equal(app.valores['arlequin.portatil.naCorrente'], undefined)
})
