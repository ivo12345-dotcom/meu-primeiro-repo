'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const zlib = require('node:zlib')
const c = require('../lib/costa')
const prev = require('../lib/previsao')
const m = require('../lib/mare')

const H = 3600000
const MIN = 60000
const T = 12.42 * H

test('preia-mares de uma sinusoide horária: as horas certas a menos de 1 min, a altura a 1 cm', () => {
  const hw0 = Date.UTC(2026, 8, 29, 3, 17, 30)
  const t = []; const y = []
  for (let i = 0; i < 72; i++) { t.push(Date.UTC(2026, 8, 29) + i * H); y.push(0.1 + 1.5 * Math.cos(2 * Math.PI * (t[i] - hw0) / T)) }
  const pms = m.preiaMares(t, y)
  assert.equal(pms.length, 6)
  pms.forEach((p, k) => {
    assert.ok(Math.abs(p.t - (hw0 + k * T)) < MIN, `preia-mar ${k}: ${(p.t - hw0 - k * T) / MIN} min`)
    assert.ok(Math.abs(p.altura - 1.6) < 0.01)
  })
  // nulls e ruído: um máximo pequeno a 2 h de um maior não conta; buracos saltam-se
  const y2 = y.slice(); y2[20] = null; y2[21] = null
  assert.equal(m.preiaMares(t, y2).length, 6)
  assert.deepEqual(m.preiaMares([0, H, 2 * H, 3 * H, 4 * H], [0, 1, 0.5, 0.9, 0]).map(p => Math.round(p.t / MIN)), [60 + 10]) // parábola por (0; 1; 0,5): 10 min depois
})

test('preia-mares de Cascais na previsão real de 29/09 (Open-Meteo, nível do mar)', () => {
  const f = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'fixtures', 'previsao-2026-09-29.json.gz'))))
  const p = prev.interpretar(f.pontos.map(c.P), f.forecast, f.marine, f.obtidaSimulada)
  const n = prev.nivelDoMar(p)
  const pms = m.preiaMares(n.t, n.nivel)
  assert.deepEqual(pms.map(x => new Date(x.t).toISOString().slice(0, 16)), [
    '2026-09-29T03:06', '2026-09-29T15:23', '2026-09-30T03:45', '2026-09-30T16:05', '2026-10-01T04:27', '2026-10-01T16:55'
  ])
  // a tabela de marés dava 16:37 locais (15:37 UTC) para a da tarde de 29/09: 14 min de diferença
  assert.ok(Math.abs(pms[1].t - Date.parse('2026-09-29T15:37Z')) < 20 * MIN)
  for (let i = 1; i < pms.length; i++) assert.ok(pms[i].t - pms[i - 1].t > 12 * H && pms[i].t - pms[i - 1].t < 13 * H)
})

test('preia-mares: um pico exatamente no extremo da série (primeira/última hora) não é reportado, um interior é', () => {
  // índice 0 (10) e índice 5 (8) são picos "de extremo" — sem os 3 pontos para a parábola,
  // não há como confirmar que são mesmo o máximo (podiam continuar a subir fora da janela)
  const t = [0, H, 2 * H, 3 * H, 4 * H, 5 * H]
  const y = [10, 3, 1, 5, 2, 8]
  const pms = m.preiaMares(t, y, { separacaoH: 1 })
  assert.equal(pms.length, 1) // só o pico interior em t[3]
  assert.ok(pms[0].t > t[2] && pms[0].t < t[4])
})

test('corrente na barra: estofo 45 min depois da preia-mar, vazante para 250°, enchente para 70°, só a leste de 9°24\'W', () => {
  const pm = Date.UTC(2026, 8, 29, 15, 37)
  const mare = m.criarMareTejo([{ t: pm }])
  const estofo = pm + 45 * MIN
  assert.ok(mare(38.67, -9.3, estofo).v < 1e-9)
  const v1 = mare(38.67, -9.3, estofo + T / 4)
  assert.ok(Math.abs(v1.v - 1.8) < 1e-9); assert.equal(v1.dir, 250)
  const v3 = mare(38.67, -9.3, estofo + 3 * T / 4)
  assert.ok(Math.abs(v3.v - 1.8) < 1e-9); assert.equal(v3.dir, 70)
  // antes da preia-mar (fim da enchente): entra
  assert.equal(mare(38.67, -9.3, pm - H).dir, 70)
  assert.deepEqual(mare(38.67, -9.45, estofo + T / 4), { v: 0, dir: 0 })
  assert.deepEqual(m.criarMareTejo([])(38.67, -9.3, pm), { v: 0, dir: 0 })
  // com uma só preia-mar é exatamente a fórmula do simular.mjs
  for (let t = pm - 5 * H; t < pm + 20 * H; t += 7 * MIN) {
    const fase = 2 * Math.PI * (t - (pm + 45 * MIN)) / (12.42 * 3600000)
    const v = 1.8 * Math.sin(fase)
    assert.deepEqual(mare(38.68, -9.35, t), v >= 0 ? { v, dir: 250 } : { v: -v, dir: 70 })
  }
})

test('corrente com várias preia-mares: cada ciclo dura de um estofo ao seguinte', () => {
  const pms = [{ t: 0 }, { t: 12 * H }, { t: 25 * H }]
  const mare = m.criarMareTejo(pms)
  const e = (i) => pms[i].t + 45 * MIN
  assert.ok(Math.abs(mare(38.67, -9.3, e(0) + 3 * H).v - 1.8) < 1e-9) // 1/4 de um ciclo de 12 h
  assert.ok(Math.abs(mare(38.67, -9.3, e(1) + 3.25 * H).v - 1.8) < 1e-9) // 1/4 de um ciclo de 13 h
  assert.ok(mare(38.67, -9.3, e(1)).v < 1e-9)
  assert.equal(mare(38.67, -9.3, e(2) + 9 * H).dir, 70) // depois da última: 12,42 h
})

test('a corrente da barra só vale na barra e no estuário do Tejo (C1): no resto da costa é 0', () => {
  const pm = Date.UTC(2026, 8, 29, 15, 37)
  const mare = m.criarMareTejo([{ t: pm }])
  const forte = pm + 45 * MIN + T / 4 // a vazante no máximo (1,8 nó na barra)
  // a barra (Cachopos, Bugio, Barra Norte) e o estuário até Lisboa: a corrente
  for (const [lat, lon] of [[38.67, -9.3], [38.66, -9.35], [38.65, -9.39], [38.69, -9.2], [38.70, -9.1]]) {
    assert.ok(Math.abs(mare(lat, lon, forte).v - 1.8) < 1e-9, `${lat} ${lon}`)
  }
  // M-12 (decisão do Ivo n.º 8): a entrada da marina de Cascais fica de fora (o limite oeste passa para
  // leste dela): os pontos da aproximação de Cascais, do largo ao cais
  const cascais = require('../dados/destinos.json').find(d => d.id === 'cascais')
  for (const [lat, lon] of cascais.aproximacao) assert.deepEqual(mare(lat, lon, forte), { v: 0, dir: 0 }, `Cascais ${lat} ${lon}`)
  // fora da caixa: Viana, Leixões, Figueira, Nazaré, Peniche, Sesimbra, Setúbal, Sines, Lagos, Vilamoura, VRSA
  for (const [lat, lon] of [[41.68, -8.84], [41.18, -8.70], [40.14, -8.87], [39.59, -9.08], [39.35, -9.38], [38.44, -9.10], [38.52, -8.89], [37.95, -8.87], [37.10, -8.67], [37.07, -8.12], [37.17, -7.41]]) {
    assert.deepEqual(mare(lat, lon, forte), { v: 0, dir: 0 }, `${lat} ${lon}`)
  }
  // os limites da caixa (PADRAO) e configuráveis
  assert.deepEqual({ latMin: m.PADRAO.latMin, latMax: m.PADRAO.latMax, lonMin: m.PADRAO.lonMin, lonMax: m.PADRAO.lonMax }, { latMin: 38.60, latMax: 38.72, lonMin: -9.40, lonMax: -9.00 })
  assert.deepEqual(mare(38.75, -9.3, forte), { v: 0, dir: 0 }) // a norte da caixa
  assert.deepEqual(mare(38.58, -9.3, forte), { v: 0, dir: 0 }) // a sul
  assert.deepEqual(mare(38.67, -8.95, forte), { v: 0, dir: 0 }) // a leste
  const larga = m.criarMareTejo([{ t: pm }], { latMax: 40 })
  assert.ok(Math.abs(larga(39.35, -9.38, forte).v - 1.8) < 1e-9)
})

// ---------- a maré que se mostra (05/12/2026: o Ivo decide "rio ou mar" pelo estado da maré) ----------
// uma maré a fingir: preia-mar no domingo 06/12 às 12:15, série horária de 3 dias
const HW0 = Date.UTC(2026, 11, 6, 12, 15)
const serie = () => {
  const t = []; const y = []
  for (let i = 0; i < 72; i++) { t.push(Date.UTC(2026, 11, 5) + i * H); y.push(0.1 + 1.5 * Math.cos(2 * Math.PI * (t[i] - HW0) / T)) }
  return { t, y }
}
const JANELA = { desde: Date.UTC(2026, 11, 6, 0), ate: Date.UTC(2026, 11, 7, 6) }

test('resumo da maré: as preia-mares e as baixa-mares de Cascais por ordem, só as da janela pedida', () => {
  const { t, y } = serie()
  const r = m.resumoMare(t, y, JANELA)
  assert.equal(r.local, 'Cascais')
  assert.equal(r.aproximada, true)
  assert.deepEqual(r.eventos.map(e => e.tipo), ['baixa-mar', 'preia-mar', 'baixa-mar', 'preia-mar'])
  const horas = [HW0 - T / 2, HW0, HW0 + T / 2, HW0 + T]
  r.eventos.forEach((e, k) => assert.ok(Math.abs(e.t - horas[k]) < MIN, `${e.tipo} ${k}: ${(e.t - horas[k]) / MIN} min`))
  assert.ok(Math.abs(r.eventos[1].altura - 1.6) < 0.01, `preia-mar ${r.eventos[1].altura}`)
  assert.ok(Math.abs(r.eventos[0].altura + 1.4) < 0.01, `baixa-mar ${r.eventos[0].altura}`)
  for (const e of r.eventos) assert.ok(Number.isInteger(e.t) && e.t >= JANELA.desde && e.t <= JANELA.ate)
})

test('resumo da maré: as viragens da corrente na barra são as do modelo das contas (estofo 45 min depois da preia-mar)', () => {
  const { t, y } = serie()
  const r = m.resumoMare(t, y, JANELA)
  const estofo = HW0 + 45 * MIN
  assert.deepEqual(r.viragens.map(v => v.para), ['vazante', 'enchente', 'vazante', 'enchente', 'vazante'])
  const horas = [estofo - T, estofo - T / 2, estofo, estofo + T / 2, estofo + T]
  r.viragens.forEach((v, k) => assert.ok(Math.abs(v.t - horas[k]) < 2 * MIN, `viragem ${k}: ${(v.t - horas[k]) / MIN} min`))
  // a prova: a corrente das contas, num ponto da barra, é ~0 na viragem e vai para o lado dito logo a seguir
  const corrente = m.criarMareTejo(m.preiaMares(t, y))
  for (const v of r.viragens) {
    assert.ok(corrente(38.68, -9.30, v.t).v < 0.05, `na viragem: ${corrente(38.68, -9.30, v.t).v} nó`)
    assert.equal(corrente(38.68, -9.30, v.t + 20 * MIN).dir, v.para === 'vazante' ? 250 : 70)
    assert.equal(corrente(38.68, -9.30, v.t - 20 * MIN).dir, v.para === 'vazante' ? 70 : 250)
  }
})

test('resumo da maré: antes da primeira preia-mar e depois da última as viragens seguem o ciclo de 12,42 h, como a corrente das contas', () => {
  // uma só preia-mar conhecida
  const pm = [{ t: HW0, altura: 1.6 }]
  const v = m.viragensCorrente(pm, HW0 - 14 * H, HW0 + 14 * H)
  const estofo = HW0 + 45 * MIN
  assert.deepEqual(v.map(x => [Math.round((x.t - estofo) / MIN), x.para]), [
    [-Math.round(T / MIN), 'vazante'], [-Math.round(T / 2 / MIN), 'enchente'], [0, 'vazante'], [Math.round(T / 2 / MIN), 'enchente'], [Math.round(T / MIN), 'vazante']
  ])
  const corrente = m.criarMareTejo(pm)
  for (const x of v) assert.equal(corrente(38.68, -9.30, x.t + 20 * MIN).dir, x.para === 'vazante' ? 250 : 70)
  assert.deepEqual(m.viragensCorrente([], HW0 - 14 * H, HW0 + 14 * H), [])
})

test('resumo da maré: sem série do nível do mar (ou só com buracos) não há resumo; buracos a meio não rebentam', () => {
  assert.equal(m.resumoMare(null, null, JANELA), null)
  assert.equal(m.resumoMare([], [], JANELA), null)
  const { t, y } = serie()
  assert.equal(m.resumoMare(t, y.map(() => null), JANELA), null)
  const furada = y.slice(); furada[33] = null; furada[34] = null // domingo às 09:00 e 10:00: a meio da enchente
  assert.equal(m.resumoMare(t, furada, JANELA).eventos.length, 4)
  // um buraco em cima de uma maré esconde essa maré (não se inventa): a baixa-mar das 06:02 deixa de vir
  const semBaixa = y.slice(); semBaixa[30] = null
  assert.deepEqual(m.resumoMare(t, semBaixa, JANELA).eventos.map(e => e.tipo), ['preia-mar', 'baixa-mar', 'preia-mar'])
  // sem janela válida: nada
  assert.equal(m.resumoMare(t, y, {}), null)
  assert.equal(m.resumoMare(t, y, { desde: JANELA.ate, ate: JANELA.desde }), null)
})
