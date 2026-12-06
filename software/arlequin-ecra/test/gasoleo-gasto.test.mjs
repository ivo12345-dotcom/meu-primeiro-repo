// O gasóleo gasto (pedido do Ivo de 06/12/2026): "ficava o consumo tipo estimado instantâneo e no fim ficava um
// apanhado de quanto é que gastou até aquele momento". O motor não mede o gasóleo: o plugin do motor estima os
// litros por hora pelas rotações (propulsion.main.fuel.rate, com a origem em …rateOrigem) e soma-os num contador
// guardado no portátil (propulsion.main.fuel.used, m³, e desde quando em …usedDesde). O ecrã mostra:
//   página Motor: "Consumo estimado" no momento e, por baixo, o gasto nesta viagem e desde que o contador existe;
//   página Viagem: o gasóleo gasto na viagem, a dizer que é estimado.
// O gasto da viagem é a diferença do contador do portátil (conta também com o ecrã fechado); sem contador,
// soma-se no ecrã como até aqui.
import test from 'node:test'
import assert from 'node:assert/strict'
import { lerFonte } from './ajuda-fonte.mjs'
import { novaViagem, acumular, lerViagem } from '../public/lib/viagem.js'
import motor from '../public/paginas/motor.js'
import viagem from '../public/paginas/viagem.js'

const NO = 1852 / 3600
const LH = 1 / 3600 / 1000 // 1 L/h em m³/s
const texto = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&middot;/g, '·').replace(/\s+/g, ' ')

function ctx (valores = {}, extra = {}) {
  return {
    v: (p) => valores[p],
    idade: (p) => (p in valores ? 0 : Infinity),
    notificacoes: [],
    alvos: [],
    estado: {},
    polar: null,
    baro: null,
    viagem: novaViagem(0),
    agora: Date.parse('2026-12-06T15:00:00Z'),
    demo: false,
    pedir: () => new Promise(() => {}),
    logbook: async () => {},
    refrescar: () => {},
    ...extra
  }
}
const A_TRABALHAR = { 'propulsion.main.revolutions': 40, 'propulsion.main.ligacao': 'a-receber', 'propulsion.main.fuel.rate': 2 * LH, 'navigation.speedOverGround': 5 * NO }

test('viagem: com o contador do portátil, o gasóleo da viagem é a diferença dele (conta também o que se gastou com o ecrã fechado)', () => {
  let v = novaViagem(0)
  v = acumular(v, { t: 1000, sog: 5 * NO, motor: true, fuelRate: 2 * LH, usadoL: 10 })
  assert.equal(v.gasoleoL, 0)
  v = acumular(v, { t: 2000, sog: 5 * NO, motor: true, fuelRate: 2 * LH, usadoL: 10.0006 })
  assert.ok(Math.abs(v.gasoleoL - 0.0006) < 1e-9, String(v.gasoleoL))
  // o ecrã fechado 20 minutos: a soma do ecrã não conta um buraco destes, o contador traz o que se gastou
  v = acumular(v, { t: 1202000, sog: 5 * NO, motor: true, fuelRate: 2 * LH, usadoL: 10.67 })
  assert.ok(Math.abs(v.gasoleoL - 0.67) < 1e-9, String(v.gasoleoL))
})

test('viagem: sem o contador soma-se no ecrã como até aqui; quando o contador aparece continua de onde ia, sem salto', () => {
  let v = novaViagem(0)
  for (let s = 1; s <= 3601; s++) v = acumular(v, { t: s * 1000, sog: 5 * NO, motor: true, fuelRate: 2 * LH })
  assert.ok(Math.abs(v.gasoleoL - 2) < 1e-6, String(v.gasoleoL))
  v = acumular(v, { t: 3602000, sog: 5 * NO, motor: true, fuelRate: 2 * LH, usadoL: 50 })
  assert.ok(Math.abs(v.gasoleoL - 2) < 1e-6, String(v.gasoleoL))
  v = acumular(v, { t: 3603000, sog: 5 * NO, motor: true, fuelRate: 2 * LH, usadoL: 50.5 })
  assert.ok(Math.abs(v.gasoleoL - 2.5) < 1e-6, String(v.gasoleoL))
  // o contador deixa de vir (o plugin parou): volta a somar-se no ecrã
  v = acumular(v, { t: 3604000, sog: 5 * NO, motor: true, fuelRate: 3.6 * LH, usadoL: null })
  assert.ok(Math.abs(v.gasoleoL - 2.501) < 1e-6, String(v.gasoleoL))
  // e quando volta, continua daí
  v = acumular(v, { t: 3605000, sog: 5 * NO, motor: true, fuelRate: 2 * LH, usadoL: 51 })
  v = acumular(v, { t: 3606000, sog: 5 * NO, motor: true, fuelRate: 2 * LH, usadoL: 51.2 })
  assert.ok(Math.abs(v.gasoleoL - 2.701) < 1e-6, String(v.gasoleoL))
})

test('viagem: se o contador do portátil recomeçar (marca menos do que marcava), o gasto da viagem não anda para trás', () => {
  let v = novaViagem(0)
  v = acumular(v, { t: 1000, motor: true, usadoL: 10 })
  v = acumular(v, { t: 2000, motor: true, usadoL: 10.5 })
  v = acumular(v, { t: 3000, motor: true, usadoL: 0.1 })
  assert.ok(Math.abs(v.gasoleoL - 0.5) < 1e-9, String(v.gasoleoL))
  v = acumular(v, { t: 4000, motor: true, usadoL: 0.3 })
  assert.ok(Math.abs(v.gasoleoL - 0.7) < 1e-9, String(v.gasoleoL))
})

test('viagem guardada: o ponto de partida do contador guarda-se e lê-se; estragado, volta a acertar-se sozinho', () => {
  let v = novaViagem(5)
  assert.equal(v.baseUsadoL, null)
  v = acumular(v, { t: 1000, motor: true, usadoL: 10 })
  v = acumular(v, { t: 2000, motor: true, usadoL: 11 })
  const lida = lerViagem(JSON.parse(JSON.stringify(v)), 99)
  assert.equal(lida.baseUsadoL, 10)
  assert.equal(lida.gasoleoL, 1)
  assert.equal(lerViagem({ ...v, baseUsadoL: 'x' }, 99).baseUsadoL, null)
})

test('o app.js manda ao resumo da viagem o contador do portátil, em litros', () => {
  assert.match(lerFonte('app.js'), /usadoL:[^\n]*propulsion\.main\.fuel\.used/)
})

test('Motor: o consumo no momento diz que é estimado e, por baixo, o gasto: nesta viagem e desde que o contador existe', () => {
  const c = ctx({ ...A_TRABALHAR, 'propulsion.main.fuel.rateOrigem': 'estimado', 'propulsion.main.fuel.used': 0.0123, 'propulsion.main.fuel.usedDesde': '2026-12-06T10:00:00.000Z' },
    { viagem: { ...novaViagem(0), gasoleoL: 2.44 } })
  const t = texto(motor.render(c))
  assert.match(t, /Consumo estimado 2,0 L\/h · 0,40 L\/MN/)
  assert.match(t, /Gasto 2,4 L nesta viagem · 12,3 L desde 06\/12/)
})

test('Motor: medido pelo motor não diz "estimado"; com o motor parado o consumo fica com um traço e o gasto continua à vista', () => {
  const medido = texto(motor.render(ctx({ ...A_TRABALHAR, 'propulsion.main.fuel.rateOrigem': 'medido', 'propulsion.main.fuel.used': 0.0123, 'propulsion.main.fuel.usedDesde': '2026-12-06T10:00:00.000Z' })))
  assert.match(medido, /Consumo 2,0 L\/h/)
  assert.doesNotMatch(medido, /Consumo estimado/)
  const parado = texto(motor.render(ctx({ 'propulsion.main.revolutions': 0, 'propulsion.main.ligacao': 'a-receber', 'propulsion.main.fuel.rate': 0, 'propulsion.main.fuel.rateOrigem': 'estimado', 'propulsion.main.fuel.used': 0.0123, 'propulsion.main.fuel.usedDesde': '2026-12-06T10:00:00.000Z' },
    { viagem: { ...novaViagem(0), gasoleoL: 2.44 } })))
  assert.match(parado, /Consumo estimado —/)
  assert.match(parado, /Gasto 2,4 L nesta viagem · 12,3 L desde 06\/12/)
})

test('Motor: sem o contador do portátil (caixas desligadas, plugin antigo), o total aparece com um traço', () => {
  const t = texto(motor.render(ctx({})))
  assert.match(t, /Gasto 0,0 L nesta viagem · — L/)
})

test('Viagem: o gasóleo gasto diz que é estimado pelas rotações (o motor não o mede); medido, não diz', () => {
  const v = { ...novaViagem(Date.parse('2026-12-06T14:00:00Z')), gasoleoL: 2.44 }
  assert.match(texto(viagem.render(ctx({ ...A_TRABALHAR, 'propulsion.main.fuel.rateOrigem': 'estimado' }, { viagem: v }))), /Gasóleo gasto 2,4 L estimado pelas rotações/)
  assert.doesNotMatch(texto(viagem.render(ctx({ ...A_TRABALHAR, 'propulsion.main.fuel.rateOrigem': 'medido' }, { viagem: v }))), /estimado pelas rotações/)
})
