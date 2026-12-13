'use strict'
// Sem roda do log (sem sinal, ou a zero com o barco a andar), a velocidade que conta para o "estável"
// é a do GPS: na viagem Oeiras–Figueira de 12/12/2026 a roda não contou e nenhuma linha ensinou nada.
const test = require('node:test')
const assert = require('node:assert')
const estavel = require('../lib/estavel')

const NO = 1852 / 3600

test('velocidade para o estável: a da água quando a roda conta; a do GPS quando não há sinal ou está a zero', () => {
  assert.strictEqual(estavel.velocidade(2.5, 3), 2.5)
  assert.strictEqual(estavel.velocidade(undefined, 3), 3)
  assert.strictEqual(estavel.velocidade(null, 3), 3)
  assert.strictEqual(estavel.velocidade(0, 3), 3)
  assert.strictEqual(estavel.velocidade(0, 0), 0)
  assert.strictEqual(estavel.velocidade(undefined, undefined), undefined)
})

test('2 min a direito só com a velocidade do GPS já dão um troço estável', () => {
  const j = estavel.novaJanela()
  for (let s = 0; s <= 120; s++) estavel.juntar(j, { t: s * 1000, proa: 0.5, stw: estavel.velocidade(undefined, 5 * NO), tws: 4 })
  assert.strictEqual(estavel.estavel(j, { longeDoPorto: true }), true)
})

test('parado pelo GPS e sem roda: não é estável', () => {
  const j = estavel.novaJanela()
  for (let s = 0; s <= 120; s++) estavel.juntar(j, { t: s * 1000, proa: 0.5, stw: estavel.velocidade(undefined, 0.2 * NO), tws: 4 })
  assert.strictEqual(estavel.estavel(j, { longeDoPorto: true }), false)
})
