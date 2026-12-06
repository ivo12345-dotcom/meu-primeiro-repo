'use strict'
// O cenário destes ensaios é a rota de ANTES de 06/12/2026: Cascais → Algés pelo largo comum (com o gancho do
// largo; agora excluída pelo vento do mar, a melhor sai amanhã às 09:30). Por isso o plugin arranca aqui com
// "rotaPorDentro" desligado. A rota por dentro ensaia-se em test/por-dentro.test.js e test/por-dentro-plugin.test.js.
// Só testes (a viagem acelerada do dev, software/dev/viagem-acelerada.js): com horaSimulada, o relógio
// do plugin é o navigation.datetime do SignalK e o ciclo a navegar corre de cicloSegundos em
// cicloSegundos; sem navigation.datetime o ciclo não corre (nada de saltos para a hora real a meio).
// O GET /plano-ativo diz a hora do plugin (agora), para o ecrã contar "daqui a X min" com ela.
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { appFalso, plugin, chamar, calcular, AGORA, H } = require('./ajuda')

test('horaSimulada: o relógio vem do navigation.datetime; o ciclo de cicloSegundos; sem datetime o ciclo não corre', async () => {
  const app = appFalso()
  const agendados = []
  const { p, r } = plugin(app, { agendarCiclo: (fn, ms) => { agendados.push(ms); return 1 }, pararCiclo: () => {} })
  p.start({ pasta: path.join(app.dir, 'dados'), rotaPorDentro: false, modoTeste: true, horaSimulada: true, cicloSegundos: 1 })
  assert.deepEqual(agendados, [1000])
  const { id } = await calcular(r, { destino: 'alges', tripulacao: 'so' })
  const simulada = AGORA + 5 * H
  app.self['navigation.datetime'] = new Date(simulada).toISOString()
  await chamar(r.post['/ativar'], { body: { id, alternativa: 0 } })
  assert.equal(p.planoAtivo().ativadoEm, new Date(simulada).toISOString())
  await p.cicloNavegar()
  const g = await chamar(r.get['/plano-ativo'])
  assert.equal(g.agora, new Date(simulada).toISOString())
  // sem datetime: o ciclo não corre
  delete app.self['navigation.datetime']
  const n = app.deltas.length
  app.self['environment.outside.pressure'] = 101000
  await p.cicloNavegar()
  assert.equal(app.deltas.length, n)
  p.stop()
  // sem horaSimulada: o relógio do plugin (e o ciclo de 60 s)
  const q = plugin(appFalso(), { agendarCiclo: (fn, ms) => { agendados.push(ms); return 1 }, pararCiclo: () => {} })
  q.p.start({ pasta: path.join(app.dir, 'dados2'), rotaPorDentro: false })
  assert.equal(agendados.at(-1), 60000)
  q.p.stop()
})

test('7: as opções só de testes (horaSimulada, cicloSegundos) só contam com modoTeste: true (desligado por omissão); o ciclo nunca abaixo de 1 s', async () => {
  const agendados = []
  const deps = { agendarCiclo: (fn, ms) => { agendados.push(ms); return 1 }, pararCiclo: () => {} }
  // sem modoTeste: ignoradas (o relógio do plugin e o ciclo de 60 s)
  const app = appFalso()
  const { p, r } = plugin(app, deps)
  assert.equal(p.schema.properties.modoTeste.default, false)
  p.start({ pasta: path.join(app.dir, 'dados'), rotaPorDentro: false, horaSimulada: true, cicloSegundos: 1 })
  assert.equal(agendados.at(-1), 60000)
  app.self['navigation.datetime'] = new Date(AGORA + 5 * H).toISOString()
  const { id } = await calcular(r, { destino: 'alges', tripulacao: 'so' })
  await chamar(r.post['/ativar'], { body: { id, alternativa: 0 } })
  assert.equal(p.planoAtivo().ativadoEm, new Date(AGORA).toISOString(), 'a hora do plugin, não a simulada')
  p.stop()
  // com modoTeste: o ciclo nunca abaixo de 1 s
  const q = plugin(appFalso(), deps)
  q.p.start({ pasta: path.join(app.dir, 'dados2'), rotaPorDentro: false, modoTeste: true, cicloSegundos: 0.01 })
  assert.equal(agendados.at(-1), 1000)
  q.p.stop()
})

test('re-revisão M-4: com o modoTeste ligado, o estado do plugin começa por "MODO DE TESTE (hora simulada…)" (vê-se no Plugin Config); desligado, não', async () => {
  const deps = { agendarCiclo: () => 1, pararCiclo: () => {} }
  const app = appFalso()
  const { p, r } = plugin(app, deps)
  p.start({ pasta: path.join(app.dir, 'dados'), rotaPorDentro: false, modoTeste: true, horaSimulada: true, cicloSegundos: 1 })
  assert.match(app.estado, /^MODO DE TESTE \(hora simulada, ciclo de 1 s\) · Pronto · \d+ destinos$/)
  // também depois de um cálculo
  await calcular(r, { destino: 'alges', tripulacao: 'so' })
  // (auditoria M-17: uma só resposta)
  assert.equal(app.estado, 'MODO DE TESTE (hora simulada, ciclo de 1 s) · Última rota: Espera até amanhã às 09:30')
  p.stop()
  const b = appFalso()
  const q = plugin(b, deps)
  q.p.start({ pasta: path.join(b.dir, 'dados'), rotaPorDentro: false, modoTeste: true })
  assert.match(b.estado, /^MODO DE TESTE \(hora real, ciclo de 60 s\) · Pronto/)
  q.p.stop()
  // desligado (o barco): sem o aviso, mesmo com as outras opções
  const x = appFalso()
  const k = plugin(x, deps)
  k.p.start({ pasta: path.join(x.dir, 'dados'), rotaPorDentro: false, horaSimulada: true, cicloSegundos: 1 })
  assert.match(x.estado, /^Pronto · \d+ destinos$/)
  k.p.stop()
})

test('auditoria M-30: no modo de teste com a hora simulada, um getSelfPath que rebenta ao ler o navigation.datetime não dá uma rejeição por tratar: o ciclo regista o erro e o seguinte corre', async () => {
  const app = appFalso()
  const { p } = plugin(app, { agendarCiclo: () => 1, pararCiclo: () => {} })
  p.start({ pasta: path.join(app.dir, 'dados'), rotaPorDentro: false, modoTeste: true, horaSimulada: true, cicloSegundos: 1 })
  const getSelfPath = app.getSelfPath
  app.getSelfPath = () => { throw new Error('rebentou') }
  await assert.doesNotReject(p.cicloNavegar())
  assert.match(app.erros.at(-1), /^a navegar: rebentou$/)
  app.getSelfPath = getSelfPath
  app.self['navigation.datetime'] = new Date(AGORA).toISOString()
  await assert.doesNotReject(p.cicloNavegar())
  p.stop()
})
