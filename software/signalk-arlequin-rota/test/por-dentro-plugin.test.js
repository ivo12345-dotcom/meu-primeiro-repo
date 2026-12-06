'use strict'
// A rota por dentro (06/12/2026) vista do plugin: o que sai na Melhor rota, a opção "rotaPorDentro" da
// configuração (desligada, fica a rota de antes, pelo largo comum) e o plano ativo a segui-la até ao cais.
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { appFalso, plugin, chamar, calcular, caisDe } = require('./ajuda')

const MIN = 60000
const NO = 1852 / 3600
const NOTA = 'por dentro, sem ir ao largo: o troço de ligação está por confirmar na carta'

test('Melhor rota em Cascais para Algés: sai por dentro (9 a 10 MN, com o aviso "por confirmar na carta"); com "rotaPorDentro" desligado sai a de antes, pelo largo (≈ 15 MN)', async () => {
  const app = appFalso()
  const pl = plugin(app)
  pl.p.start({ pasta: path.join(app.dir, 'dados') })
  const { resultado } = await calcular(pl.r, { destino: 'alges', tripulacao: 'so' })
  assert.ok(resultado.alternativas.length >= 1)
  for (const a of resultado.alternativas) {
    assert.equal(a.direto, true)
    assert.ok(a.milhas > 9 && a.milhas < 10, `${a.milhas} MN`)
    assert.ok(a.avisosRota.includes(NOTA), JSON.stringify(a.avisosRota))
  }
  pl.p.stop()

  const app2 = appFalso()
  const pl2 = plugin(app2)
  pl2.p.start({ pasta: path.join(app2.dir, 'dados'), rotaPorDentro: false })
  const antes = (await calcular(pl2.r, { destino: 'alges', tripulacao: 'so' })).resultado
  assert.ok(antes.alternativas.length >= 1)
  for (const a of antes.alternativas) {
    assert.equal(a.direto, true)
    assert.ok(a.milhas > 14 && a.milhas < 16, `${a.milhas} MN`)
    assert.ok(!a.avisosRota.includes(NOTA))
  }
  pl2.p.stop()
})

test('a opção está na configuração do plugin, ligada por omissão', () => {
  const { p } = plugin(appFalso())
  assert.equal(p.schema.properties.rotaPorDentro.type, 'boolean')
  assert.equal(p.schema.properties.rotaPorDentro.default, true)
})

test('o plano ativo segue a rota por dentro: sai de Cascais, anda pelo rasto e dá a chegada no cais de Algés', async () => {
  const app = appFalso()
  const pl = plugin(app, { agendarCiclo: () => 1, pararCiclo: () => {} })
  pl.p.start({ pasta: path.join(app.dir, 'dados') })
  const { id, resultado } = await calcular(pl.r, { destino: 'alges', tripulacao: 'so' })
  const alt = resultado.alternativas[0]
  assert.ok(alt.avisosRota.includes(NOTA))
  const a = await chamar(pl.r.post['/ativar'], { body: { id, alternativa: 0 } })
  assert.equal(a.code, 200, a.erro)
  assert.equal(pl.p.planoAtivo().estado, 'à espera de sair')
  const por = (p, sogNos = 4.3) => { app.self['navigation.position'] = { latitude: p.lat, longitude: p.lon }; app.self['navigation.speedOverGround'] = sogNos * NO }
  const ciclo = async (ms = MIN) => { pl.avancar(ms); await pl.p.cicloNavegar() }
  // sai à hora do plano e anda pelo rasto dele
  pl.acertar(Date.parse(alt.partida))
  por(alt.rasto[2])
  await ciclo(20 * MIN)
  await ciclo(0)
  assert.equal(pl.p.planoAtivo().estado, 'a navegar')
  for (let k = 3; k < alt.rasto.length; k++) { por(alt.rasto[k]); await ciclo() }
  // a meio caminho nunca houve "pausado" nem chegada antes do cais
  assert.equal(pl.p.planoAtivo().estado, 'a navegar')
  // parado no cais de Algés: chegou
  por(caisDe('alges'), 0)
  for (let m = 0; m < 20 && pl.p.planoAtivo().estado !== 'chegado'; m++) await ciclo()
  assert.equal(pl.p.planoAtivo().estado, 'chegado')
  pl.p.stop()
})
