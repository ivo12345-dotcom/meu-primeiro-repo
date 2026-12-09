'use strict'
// O plugin inteiro com um "app" falso, uma fonte a fingir e o GPS que o resto do servidor teria na árvore
// (a velocidade e o rumo no fundo vêm do B330, não das caixas): para os ensaios da velocidade e do vento real.
const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const criar = require('..')
const { escrever } = require('../lib/linhas')

const AGORA = 1_727_600_000_000
const NO = 1852 / 3600
const GRAU = Math.PI / 180

function appFalso () {
  const app = new EventEmitter()
  app.valores = {}
  app.self = {} // o que os outros puseram na árvore: caminho → { value, timestamp }
  app.estados = []
  app.erros = []
  app.handleMessage = (id, d) => {
    assert.equal(id, 'signalk-arlequin-caixas')
    for (const u of d.updates) {
      for (const v of u.values) {
        assert.notEqual(v.value, undefined, `${v.path} sem valor`)
        assert.ok(!(typeof v.value === 'number' && Number.isNaN(v.value)), `${v.path} é NaN`)
        if (!v.path.startsWith('notifications.')) app.valores[v.path] = v.value
      }
    }
  }
  app.getSelfPath = (caminho) => app.self[caminho]
  app.setPluginStatus = (s) => app.estados.push(s)
  app.setPluginError = (e) => app.erros.push(e)
  app.debug = () => {}
  app.error = () => {}
  return app
}

// O plugin a correr com a porta aberta. → { app, f (aoLinha, enviadas), p }
// comEsperas: o relógio do teste manda também nos setTimeout (os prazos das perguntas à caixa)
// abrirRede: a rede do piloto a fingir (lib/rede.js); jaComRelogio: o relógio do teste já está ligado
function arrancar (t, opcoes = {}, { comEsperas = false, abrirRede, jaComRelogio = false } = {}) {
  if (!jaComRelogio) t.mock.timers.enable({ apis: comEsperas ? ['setInterval', 'setTimeout', 'Date'] : ['setInterval', 'Date'], now: AGORA })
  const app = appFalso()
  const f = { aoLinha: null, aoEstado: null, enviadas: [] }
  const abrirFonte = ({ aoLinha, aoEstado }) => {
    f.aoLinha = aoLinha
    f.aoEstado = aoEstado
    return { fechar () {}, enviar (linha) { f.enviadas.push(linha); return true } }
  }
  const abrirB330 = () => ({ fechar () {}, estado: () => ({ desligado: true }) })
  const semRede = () => ({ aoTrama () {}, aoBatimento () {}, fechar () {}, estado: () => ({ modo: 'desligada' }) })
  const p = criar(app, { abrirFonte, abrirB330, abrirRede: abrirRede || semRede, lerChave: () => null })
  p.start(opcoes)
  f.aoEstado({ aberta: true, nome: 'COM7' })
  return { app, f, p }
}

const batimento = (caixa) => escrever('B', [caixa, 1000, '0.4.1', 0, caixa === 1 ? 0 : -58, 0])
const log = (ms, impulsos) => escrever('L', [ms, impulsos, 100000])
// o sensor de movimento com a bússola de confiança (estado 3) ou sem ela (estado 0)
const mov = (n, estado = 3) => escrever('M', [n, 10, 512, -2980, 9320, -12, 35, 4, 0, 0, 0, 10000, estado === 0 ? 31416 : 349, estado])
const VENTO = '$IIMWV,35.0,R,14.0,N,A*3E' // 14 nós a 35° por estibordo

// O GPS diz, com a hora de agora (cada frase nova traz uma hora nova)
function gps (app, { sogNos = null, cogGraus = null } = {}) {
  const timestamp = new Date(Date.now()).toISOString()
  if (sogNos === null) delete app.self['navigation.speedOverGround']
  else app.self['navigation.speedOverGround'] = { value: sogNos * NO, timestamp }
  if (cogGraus === null) delete app.self['navigation.courseOverGroundTrue']
  else app.self['navigation.courseOverGroundTrue'] = { value: cogGraus * GRAU, timestamp }
}

// Um segundo da caixa 1: os batimentos, duas linhas da roda (o tempo dela anda; os impulsos são os que
// o ensaio disser), o vento (se houver) e o sensor de movimento. Depois o relógio anda 1 s.
function segundo (t, f, c, { impulsosPorSegundo = 0, vento = true, bussola = 3 } = {}) {
  f.aoLinha(batimento(1))
  f.aoLinha(batimento(2))
  for (let i = 0; i < 2; i++) {
    c.ms += 500
    c.impulsos += impulsosPorSegundo / 2
    f.aoLinha(log(c.ms, Math.floor(c.impulsos)))
  }
  if (vento) f.aoLinha(VENTO)
  for (let i = 0; i < 10; i++) f.aoLinha(mov(c.n++, bussola))
  t.mock.timers.tick(1000)
}

const contador = () => ({ ms: 1000, impulsos: 100, n: 1 })
const perto = (v, esperado, folga = 1e-5) => assert.ok(typeof v === 'number' && Math.abs(v - esperado) < folga, `${v} não é ${esperado}`)

module.exports = { AGORA, NO, GRAU, arrancar, segundo, contador, gps, perto, VENTO, batimento, log, mov }
