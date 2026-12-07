'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { litrosHora, CURVA } = require('../lib/consumo')
const { novoEstadoMotor, avaliarMotor } = require('../lib/motor')
const { novaDescoberta, registar, alarmesDoMapa } = require('../lib/descoberta')

const MIN = 60000
const K = 273.15
const T0 = 1_727_600_000_000

test('consumo: pontos da curva Volvo Penta e interpolação', () => {
  assert.equal(litrosHora(2400), 2.0)
  assert.equal(litrosHora(1800), 1.0)
  assert.equal(litrosHora(3200), 4.6)
  assert.ok(Math.abs(litrosHora(2500) - 2.2) < 1e-9)
  assert.equal(litrosHora(3500), 4.6) // acima do nominal: prende
  assert.equal(litrosHora(700), 0.4) // ralenti (extrapolado)
  assert.equal(litrosHora(100), 0) // parado
  assert.ok(Math.abs(litrosHora(2400, 1.1) - 2.2) < 1e-9) // fator de calibração
  assert.equal(CURVA[0][0], 850)
})

function correr (passos) {
  let e = novoEstadoMotor()
  const todas = []
  const estados = []
  for (const [agora, l] of passos) {
    const r = avaliarMotor(e, l, agora)
    e = r.estado
    todas.push(...r.notificacoes.map(n => ({ ...n, agora })))
    if (r.estadoMudou) estados.push(r.estadoMudou)
  }
  return { e, todas, estados }
}

test('estado ligado/parado com histerese (300/200 rpm)', () => {
  const { estados } = correr([
    [T0, { rpm: 0 }], [T0 + 1000, { rpm: 250 }], [T0 + 2000, { rpm: 850 }],
    [T0 + 3000, { rpm: 250 }], [T0 + 4000, { rpm: 150 }]
  ])
  assert.deepEqual(estados, ['started', 'stopped'])
})

// Uma leitura por segundo, como o plugin faz: [rotações, °C] (°C null = sem leitura nesse segundo).
const porSegundo = (lista) => lista.map(([rpm, c], i) => [T0 + i * 1000, { rpm, temp: c === null ? null : c + K }])
const vezes = (n, x) => Array.from({ length: n }, () => x)
const sobre = (passos) => correr(passos).todas.filter(n => n.id === 'overTemperature')
const quando = (t) => t.map(n => [n.state, (n.agora - T0) / 1000])

// O sobreaquecimento só é alarme com 15 s seguidos a 95 °C ou mais (ida a Cascais de 06/12/2026: carregar
// no STOP fez a leitura saltar de 90 para 110 °C durante 4 s, e o apito contínuo tocou por nada). Os 15 s
// passam o máximo que o relé de parar da caixa 2 pode ficar fechado (10 s). Um motor a aquecer a sério
// sobe graus por minuto e fica lá: esperar 15 s não lhe faz diferença.
test('sobreaquecimento: alarme com 15 s seguidos a 95 °C ou mais, limpa abaixo de 92 °C', () => {
  const t = sobre(porSegundo([[2400, 94], ...vezes(16, [2400, 95]), [2400, 93], [2400, 91]]))
  assert.deepEqual(quando(t), [['alarm', 16], ['normal', 18]])
  assert.deepEqual(t[0].method, ['visual', 'sound'])
  assert.match(t[0].message, /95 °C/)
  // 14 s seguidos não chegam
  assert.deepEqual(sobre(porSegundo([[2400, 94], ...vezes(15, [2400, 95]), [2400, 94]])), [])
})

test('06/12, 15:24: carregar no STOP faz a leitura saltar de 90 para 110 °C durante 4 s e voltar — não é alarme', () => {
  // o que a caixa negra gravou, segundo a segundo, das 15:24:17 às 15:24:28
  const passos = porSegundo([
    [973, 90], [973, 90], [762, 90], [245, 110], [229, 110], [0, 110], [0, 111], [0, 90], [0, 90], [0, 90], [0, 90], [0, 89]
  ])
  assert.deepEqual(sobre(passos), [])
  assert.deepEqual(correr(passos).estados, ['started', 'stopped'])
})

test('o relé de parar da caixa 2 pode ficar fechado 10 s: a leitura falsa esse tempo todo, e mais 2 s, não é alarme', () => {
  assert.deepEqual(sobre(porSegundo([[973, 90], ...vezes(13, [0, 110]), [0, 90]])), [])
})

test('uma leitura abaixo dos 95 °C a meio: a contagem recomeça', () => {
  const t = sobre(porSegundo([...vezes(10, [2400, 96]), [2400, 94], ...vezes(16, [2400, 96])]))
  assert.deepEqual(quando(t), [['alarm', 26]])
})

// O que NÃO pode deixar de dar alarme.
test('a correia partida (as rotações a zero e a bomba de água parada): o sobreaquecimento é alarme mesmo com o motor dado como parado', () => {
  const t = sobre(porSegundo([[2400, 90], ...vezes(17, [0, 98])]))
  assert.deepEqual(quando(t), [['alarm', 16]])
  assert.match(t[0].message, /98 °C/)
})

test('com leituras a falhar (uma de 6 em 6 s), o sobreaquecimento a sério dá alarme na mesma', () => {
  const t = sobre(porSegundo(Array.from({ length: 19 }, (_, i) => [2400, i % 6 === 0 ? 97 : null])))
  assert.deepEqual(quando(t), [['alarm', 18]])
})

test('um buraco de mais de 30 s sem leitura: a contagem recomeça (outra vez 15 s seguidos)', () => {
  const t = sobre(porSegundo([[2400, 97], ...vezes(40, [2400, null]), ...vezes(17, [2400, 97])]))
  assert.deepEqual(quando(t), [['alarm', 56]])
})

// Auditoria I-07 (decisão n.º 2, contrato C1): o motor a sobreaquecer é perigo imediato → apito
// contínuo; os outros alarmes do MDI levam apito curto; os avisos não precisam do campo.
test('C1: o sobreaquecimento leva apito contínuo; o aviso do alternador não leva o campo', () => {
  const { todas } = correr(Array.from({ length: 121 }, (_, i) => [T0 + i * 1000, { rpm: 2000, temp: 96 + K, volt: 12.4 }]))
  assert.equal(todas.find(n => n.id === 'overTemperature').apito, 'continuo')
  assert.equal(todas.find(n => n.id === 'alternadorNaoCarrega').apito, undefined)
})

test('C1: os alarmes do mapa do MDI levam apito curto; um sobreaquecimento do mapa, contínuo; os avisos, nada', () => {
  const mapa = [
    { byte: 0, bit: 0, id: 'lowOilPressure', mensagem: 'Pressão de óleo baixa' },
    { byte: 0, bit: 1, id: 'lowSystemVoltage', mensagem: 'Carga da bateria', estado: 'warn' },
    { byte: 0, bit: 2, id: 'overTemperature', mensagem: 'Temperatura do motor (MDI)' }
  ]
  const r = alarmesDoMapa(mapa, Uint8Array.from([0x07, 0, 0, 0, 0, 0, 0, 0]), {})
  assert.deepEqual(r.notificacoes.map(n => [n.id, n.state, n.apito]), [
    ['lowOilPressure', 'alarm', 'curto'], ['lowSystemVoltage', 'warn', undefined], ['overTemperature', 'alarm', 'continuo']
  ])
})

test('alternador não carrega: só com o motor ligado há 2 min e < 13,0 V', () => {
  const { todas } = correr([
    [T0, { rpm: 2000, volt: 12.4 }],
    [T0 + MIN, { rpm: 2000, volt: 12.4 }],
    [T0 + 2 * MIN, { rpm: 2000, volt: 12.4 }],
    [T0 + 3 * MIN, { rpm: 2000, volt: 13.1 }],
    [T0 + 4 * MIN, { rpm: 2000, volt: 13.4 }]
  ])
  const a = todas.filter(n => n.id === 'alternadorNaoCarrega')
  assert.deepEqual(a.map(n => [n.state, (n.agora - T0) / MIN]), [['warn', 2], ['normal', 4]])
  assert.match(a[0].message, /12,4 V/)
})

test('alternador: parar o motor limpa o aviso', () => {
  const { todas } = correr([
    [T0, { rpm: 2000, volt: 12.4 }], [T0 + 2 * MIN, { rpm: 2000, volt: 12.4 }], [T0 + 3 * MIN, { rpm: 0, volt: 12.4 }]
  ])
  assert.deepEqual(todas.filter(n => n.id === 'alternadorNaoCarrega').map(n => n.state), ['warn', 'normal'])
})

const hex = (s) => Uint8Array.from(s.match(/../g).map(h => parseInt(h, 16)))

test('descoberta: regista só as mudanças da 65417 e diz que bits mudaram', () => {
  let d = novaDescoberta()
  const mudancas = []
  for (const [t, b, rpm] of [[1, '0300000000000000', 0], [2, '0300000000000000', 0], [3, '0000000000000000', 900], [4, '0000000000000000', 900]]) {
    const r = registar(d, { t, pgn: 65417, origem: 0, dados: hex(b) }, rpm)
    d = r.d
    if (r.mudou) mudancas.push(r.mudou)
  }
  assert.equal(mudancas.length, 2)
  assert.equal(mudancas[0].bytes, '03 00 00 00 00 00 00 00')
  assert.deepEqual(mudancas[1].bitsMudados, ['byte0.bit0 1→0', 'byte0.bit1 1→0'])
  assert.equal(mudancas[1].rpm, 900)
  assert.equal(d.vistas[65417].n, 4)
})

test('descoberta: conta todas as PGN vistas, mas só guarda mudanças das proprietárias', () => {
  let d = novaDescoberta()
  const r1 = registar(d, { t: 1, pgn: 61444, origem: 0, dados: hex('FFFFFF803EFFFFFF') }, 2000)
  d = r1.d
  const r2 = registar(d, { t: 2, pgn: 61444, origem: 0, dados: hex('FFFFFF003FFFFFFF') }, 2016)
  assert.equal(r2.mudou, null)
  assert.equal(r2.d.vistas[61444].n, 2)
})

test('mapa de bits → alarmes do MDI', () => {
  const mapa = [{ byte: 0, bit: 0, id: 'lowOilPressure', mensagem: 'Pressão de óleo baixa' }, { byte: 0, bit: 1, id: 'lowSystemVoltage', mensagem: 'Carga da bateria', estado: 'warn' }]
  const r1 = alarmesDoMapa(mapa, hex('0300000000000000'), {})
  assert.deepEqual(r1.notificacoes.map(n => [n.id, n.state]), [['lowOilPressure', 'alarm'], ['lowSystemVoltage', 'warn']])
  const r2 = alarmesDoMapa(mapa, hex('0200000000000000'), r1.ativos)
  assert.deepEqual(r2.notificacoes.map(n => [n.id, n.state]), [['lowOilPressure', 'normal']])
  assert.deepEqual(alarmesDoMapa(mapa, hex('0200000000000000'), r2.ativos).notificacoes, [])
})

// Contrato C11: o plugin diz o estado da ligação. 'calado' (a ignição desligada): o motor está parado e os
// alarmes calculados voltam a normal. 'sem-ligacao' ou null (ainda não se sabe): nada muda — nem um alarme
// ativo se dá por resolvido, nem um novo se acende.
test('C11: com o MDI calado o sobreaquecimento e o alternador voltam a normal; sem ligação (ou sem saber) ficam', () => {
  let e = novoEstadoMotor()
  let r = { estado: e }
  for (let s = 0; s <= 120; s++) r = avaliarMotor(r.estado, { rpm: 2000, temp: 96 + K, volt: 12.4, ligacao: 'a-receber' }, T0 + s * 1000)
  assert.deepEqual(Object.keys(r.estado.ativos).sort(), ['alternadorNaoCarrega', 'overTemperature'])
  e = r.estado
  for (const ligacao of ['sem-ligacao', null]) {
    const x = avaliarMotor(e, { rpm: 0, temp: null, volt: null, ligacao }, T0 + 3 * MIN)
    assert.deepEqual(x.notificacoes, [], String(ligacao))
    assert.deepEqual(x.estado, e, String(ligacao))
  }
  const c = avaliarMotor(e, { rpm: 0, temp: null, volt: null, ligacao: 'calado' }, T0 + 3 * MIN)
  assert.deepEqual(c.notificacoes.map(n => [n.id, n.state]).sort(), [['alternadorNaoCarrega', 'normal'], ['overTemperature', 'normal']])
  assert.deepEqual(c.estado.ativos, {})
  assert.equal(c.estado.ligado, false)
  assert.equal(c.estadoMudou, 'stopped')
  // sem ligação, um sobreaquecimento novo também não se acende (não há leitura)
  assert.deepEqual(avaliarMotor(novoEstadoMotor(), { rpm: 2000, temp: 99 + K, ligacao: 'sem-ligacao' }, T0).notificacoes, [])
})
