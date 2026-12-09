import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { lerPolar, velocidadeAlvo, percentagem, angulosOtimos, anguloAparente, melhoresAngulos } from '../public/lib/polar.js'

const csv = readFileSync(new URL('../public/polar-arlequin.csv', import.meta.url), 'utf8')
const NO = 1852 / 3600
const rad = (g) => g * Math.PI / 180

test('lê o CSV da polar (ignora comentários)', () => {
  const p = lerPolar(csv)
  assert.deepEqual(p.tws, [6, 10, 14, 20])
  assert.equal(p.twa.length, 10)
  assert.equal(p.v[2][2], 6.6) // TWA 60, TWS 14
})

test('velocidade alvo exata num ponto da tabela', () => {
  const p = lerPolar(csv)
  assert.ok(Math.abs(velocidadeAlvo(p, rad(60), 14 * NO) - 6.6 * NO) < 1e-9)
})

test('interpolação bilinear entre pontos', () => {
  const p = lerPolar(csv)
  // TWA 67,5 (meio de 60 e 75), TWS 12 (meio de 10 e 14): média dos 4 cantos
  const esperado = (5.9 + 6.15 + 6.6 + 6.8) / 4
  assert.ok(Math.abs(velocidadeAlvo(p, rad(67.5), 12 * NO) / NO - esperado) < 1e-9)
})

test('fora da tabela: prende aos limites; ângulo negativo (BB) = positivo', () => {
  const p = lerPolar(csv)
  assert.ok(Math.abs(velocidadeAlvo(p, rad(-60), 30 * NO) / NO - 6.85) < 1e-9)
  assert.equal(velocidadeAlvo(p, rad(20), 14 * NO), 0) // dentro do ângulo morto
})

test('percentagem da polar', () => {
  const p = lerPolar(csv)
  const r = percentagem(p, 5.676 * NO, rad(60), 14 * NO)
  assert.equal(Math.round(r * 100), 86)
  assert.equal(percentagem(p, 5 * NO, rad(20), 14 * NO), null)
})

test('ângulos ótimos de VMG para 14 nós', () => {
  const p = lerPolar(csv)
  const a = angulosOtimos(p, 14 * NO)
  const bolina = a.bolina * 180 / Math.PI
  const popa = a.popa * 180 / Math.PI
  assert.ok(bolina >= 42 && bolina <= 55, `bolina ${bolina}`)
  assert.ok(popa >= 140 && popa <= 180, `popa ${popa}`)
  assert.ok(a.vmgBolina > 4 * NO)
})

// 09/12/2026, com o piloto a chegar: o piloto segura o ângulo ao vento que o mostrador dá (o aparente); a polar
// fala em vento real. O ecrã diz os dois: o melhor ângulo real e o que o mostrador mostra nesse ângulo.
test('ângulo aparente: o vento que o barco faz ao andar puxa o vento para a proa', () => {
  // 10 nós a 90° com o barco a 10 nós: o aparente vem a 45°
  assert.ok(Math.abs(anguloAparente(rad(90), 10 * NO, 10 * NO) - rad(45)) < 1e-9)
  // parado, o aparente é o real; por bombordo o sinal mantém-se
  assert.ok(Math.abs(anguloAparente(rad(60), 10 * NO, 0) - rad(60)) < 1e-9)
  assert.ok(Math.abs(anguloAparente(rad(-90), 10 * NO, 10 * NO) + rad(45)) < 1e-9)
  assert.equal(anguloAparente(null, 10 * NO, 1), null)
})

test('melhores ângulos com 10 nós: bolina 42° real (28° no mostrador), popa 168° real (160° no mostrador)', () => {
  const p = lerPolar(csv)
  const m = melhoresAngulos(p, 10 * NO)
  const g = (r) => Math.round(r * 180 / Math.PI)
  assert.deepEqual([g(m.bolina.real), g(m.bolina.aparente), g(m.popa.real), g(m.popa.aparente)], [42, 28, 168, 160])
})

test('melhores ângulos: com vento abaixo da tabela (menos de 6 nós) a polar não sabe: null; sem polar ou sem vento, null', () => {
  const p = lerPolar(csv)
  assert.equal(melhoresAngulos(p, 4 * NO), null)
  assert.equal(melhoresAngulos(p, null), null)
  assert.equal(melhoresAngulos(null, 10 * NO), null)
  assert.notEqual(melhoresAngulos(p, 6 * NO), null)
})
