'use strict'
// A velocidade na água e o vento real (06/12/2026, depois da ida a Cascais): a roda do log contou zero
// voltas o dia todo, a 5 e a 8 nós. O ecrã dizia "0,0 nós na água" e o vento real saía igual ao aparente
// (a conta fazia-se com a roda a zero). Agora:
//   - a roda parada com o GPS a dizer 3 nós ou mais, 2 min seguidos, é "roda sem sinal": a velocidade na
//     água sai a null (um traço no ecrã), e fica assim até ao primeiro impulso;
//   - o vento real faz-se aqui: com a roda a contar, pela roda; se não, pela velocidade do GPS; sem GPS e
//     com a roda parada (e sem a dar por avariada), barco parado: real igual ao aparente;
//   - a direção do vento real: pela bússola quando o sensor confia nela (e há declinação); se não, pelo
//     rumo do GPS, a partir de 1,5 nós.
const test = require('node:test')
const assert = require('node:assert/strict')
const contas = require('../lib/contas')
const { NO, GRAU, arrancar, segundo, contador, gps, perto } = require('./apoio-plugin')

const AWS = 14 * NO
const AWA = 35 * GRAU
const real = (v) => {
  const u = AWS * Math.cos(AWA) - v
  const w = AWS * Math.sin(AWA)
  return { speedTrue: Math.hypot(u, w), angleTrue: Math.atan2(w, u) }
}
const volta = (r) => ((r % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)

test('contas: o vento real pelo aparente e pela velocidade do barco', () => {
  // de proa: 10 m/s aparentes com o barco a 3 → 7 de vento real, de proa
  let r = contas.ventoReal({ angleApparent: 0, speedApparent: 10 }, 3)
  perto(r.speedTrue, 7)
  perto(r.angleTrue, 0)
  // de popa (a ida a Cascais): 6,5 nós aparentes pela popa com o barco a 5,2 → 11,7 nós reais, pela popa
  r = contas.ventoReal({ angleApparent: Math.PI, speedApparent: 6.5 * NO }, 5.2 * NO)
  perto(r.speedTrue, 11.7 * NO)
  perto(Math.abs(r.angleTrue), Math.PI)
  // pelo través de estibordo, com o barco à velocidade do vento aparente: real a 135° por estibordo
  r = contas.ventoReal({ angleApparent: Math.PI / 2, speedApparent: 5 }, 5)
  perto(r.speedTrue, Math.hypot(5, 5))
  perto(r.angleTrue, 135 * GRAU)
  // por bombordo o ângulo é negativo
  r = contas.ventoReal({ angleApparent: -Math.PI / 2, speedApparent: 5 }, 5)
  perto(r.angleTrue, -135 * GRAU)
})

test('contas: a roda parada com o barco a andar pelo GPS 2 min seguidos é "sem-sinal", até ao primeiro impulso', () => {
  let e = contas.novaRoda()
  const passo = (hz, sogNos, agora) => { e = contas.avaliarRoda(e, { hz, sog: sogNos === null ? null : sogNos * NO, agora }); return e.diz }
  assert.equal(passo(null, 5, 0), null) // sem linhas da roda não se diz nada
  assert.equal(passo(4, 5, 1000), 'a-contar')
  assert.equal(passo(0, 0.2, 2000), 'parada') // no cais: parada, e está certo
  assert.equal(passo(0, 5, 10_000), 'parada')
  assert.equal(passo(0, 5, 129_000), 'parada') // 119 s a andar: ainda não
  assert.equal(passo(0, 5, 130_000), 'sem-sinal') // 120 s
  assert.equal(passo(0, 0, 200_000), 'sem-sinal') // parou o barco: a roda continua por provar
  assert.equal(passo(0, null, 201_000), 'sem-sinal')
  assert.equal(passo(2, 3, 300_000), 'a-contar') // um impulso: afinal conta
  assert.equal(passo(0, 0, 301_000), 'parada')
})

test('contas: a roda — abaixo de 3 nós, ou com o GPS calado, o tempo recomeça', () => {
  let e = contas.novaRoda()
  const passo = (hz, sogNos, agora) => { e = contas.avaliarRoda(e, { hz, sog: sogNos === null ? null : sogNos * NO, agora }); return e.diz }
  passo(0, 5, 0)
  assert.equal(passo(0, 5, 100_000), 'parada')
  assert.equal(passo(0, 2.9, 101_000), 'parada') // à deriva na corrente, devagar: não prova nada
  assert.equal(passo(0, 5, 102_000), 'parada')
  assert.equal(passo(0, 5, 221_000), 'parada') // 119 s desde que voltou a andar
  assert.equal(passo(0, null, 222_000), 'parada') // o GPS calou-se: recomeça
  assert.equal(passo(0, 5, 223_000), 'parada')
  assert.equal(passo(0, 5, 342_000), 'parada')
  assert.equal(passo(0, 5, 343_000), 'sem-sinal')
  // as linhas da roda calam-se (a caixa reiniciou): não se diz nada, mas o "sem sinal" não se esquece
  assert.equal(passo(null, 5, 344_000), null)
  assert.equal(passo(0, 0, 345_000), 'sem-sinal')
})

test('a roda a contar: o vento real sai daqui, pela roda', (t) => {
  const { app, f, p } = arrancar(t)
  const c = contador()
  gps(app, { sogNos: 6, cogGraus: 270 }) // o GPS diz outra coisa (corrente): com a roda a contar vale a roda
  for (let s = 0; s < 4; s++) segundo(t, f, c, { impulsosPorSegundo: 10 })
  p.stop()
  const v = 10 * 0.2 * NO // 10 impulsos por segundo a 0,2 nós cada
  perto(app.valores['navigation.speedThroughWater'], v, 1e-4)
  const r = real(v)
  perto(app.valores['environment.wind.speedTrue'], r.speedTrue, 1e-3)
  perto(app.valores['environment.wind.angleTrueWater'], r.angleTrue, 1e-3)
  assert.equal(app.valores['arlequin.caixas.vento.realPor'], 'roda')
  assert.equal(app.valores['arlequin.caixas.log.estado'], 'a-contar')
})

test('06/12: a roda a zero e o GPS a 5,2 nós — o vento real faz-se pelo GPS; aos 2 min a roda fica "sem sinal" e a velocidade na água a null', (t) => {
  const { app, f, p } = arrancar(t)
  const c = contador()
  for (let s = 0; s < 10; s++) { gps(app, { sogNos: 5.2, cogGraus: 278 }); segundo(t, f, c) }
  // ainda não se sabe se a roda está avariada: diz 0; mas o vento real já não se faz com esse zero
  assert.equal(app.valores['navigation.speedThroughWater'], 0)
  assert.equal(app.valores['arlequin.caixas.log.estado'], 'parada')
  const r = real(5.2 * NO)
  perto(app.valores['environment.wind.speedTrue'], r.speedTrue, 1e-3)
  perto(app.valores['environment.wind.angleTrueWater'], r.angleTrue, 1e-3)
  assert.equal(app.valores['arlequin.caixas.vento.realPor'], 'gps')
  for (let s = 0; s < 125; s++) { gps(app, { sogNos: 5.2, cogGraus: 278 }); segundo(t, f, c) }
  assert.equal(app.valores['navigation.speedThroughWater'], null)
  assert.equal(app.valores['arlequin.caixas.log.estado'], 'sem-sinal')
  assert.equal(app.valores['arlequin.caixas.log.hz'], 0) // em bruto continua a dizer o que a caixa contou
  assert.equal(app.valores['arlequin.caixas.vento.realPor'], 'gps')
  assert.match(app.estados.at(-1), /roda do log sem sinal/)
  // a roda volta a dar impulsos: volta tudo, sozinho
  for (let s = 0; s < 4; s++) { gps(app, { sogNos: 5.2, cogGraus: 278 }); segundo(t, f, c, { impulsosPorSegundo: 20 }) }
  p.stop()
  assert.equal(app.valores['arlequin.caixas.log.estado'], 'a-contar')
  perto(app.valores['navigation.speedThroughWater'], 20 * 0.2 * NO, 1e-3)
  assert.equal(app.valores['arlequin.caixas.vento.realPor'], 'roda')
  assert.doesNotMatch(app.estados.at(-1), /sem sinal/)
})

test('sem GPS: a roda parada é o barco parado (real igual ao aparente); com a roda dada por avariada, o vento real fica a null', (t) => {
  const { app, f, p } = arrancar(t)
  const c = contador()
  for (let s = 0; s < 4; s++) segundo(t, f, c)
  perto(app.valores['environment.wind.speedTrue'], AWS, 1e-3)
  perto(app.valores['environment.wind.angleTrueWater'], AWA, 1e-3)
  assert.equal(app.valores['arlequin.caixas.vento.realPor'], 'roda')
  // 2 min a andar pelo GPS com a roda a zero, e depois o GPS cala-se
  for (let s = 0; s < 125; s++) { gps(app, { sogNos: 5 }); segundo(t, f, c) }
  assert.equal(app.valores['arlequin.caixas.log.estado'], 'sem-sinal')
  for (let s = 0; s < 15; s++) segundo(t, f, c) // a hora do GPS deixou de mudar: aos 10 s já não vale
  p.stop()
  assert.equal(app.valores['environment.wind.speedTrue'], null)
  assert.equal(app.valores['environment.wind.angleTrueWater'], null)
  assert.equal(app.valores['environment.wind.directionTrue'], null)
  assert.equal(app.valores['arlequin.caixas.vento.realPor'], null)
})

test('nunca um valor velho: o mostrador do vento cala-se e o vento real passa a null', (t) => {
  const { app, f, p } = arrancar(t)
  const c = contador()
  for (let s = 0; s < 4; s++) { gps(app, { sogNos: 5, cogGraus: 90 }); segundo(t, f, c, { impulsosPorSegundo: 10 }) }
  assert.notEqual(app.valores['environment.wind.speedTrue'], null)
  for (let s = 0; s < 7; s++) { gps(app, { sogNos: 5, cogGraus: 90 }); segundo(t, f, c, { impulsosPorSegundo: 10, vento: false }) }
  p.stop()
  for (const caminho of ['environment.wind.speedTrue', 'environment.wind.angleTrueWater', 'environment.wind.directionTrue', 'arlequin.caixas.vento.realPor', 'arlequin.caixas.vento.direcaoPor']) {
    assert.equal(app.valores[caminho], null, caminho)
  }
})

test('a direção do vento real: pela bússola (com a declinação) quando o sensor confia nela', (t) => {
  const { app, f, p } = arrancar(t)
  const c = contador()
  app.self['navigation.magneticVariation'] = { value: -2 * GRAU, timestamp: '2026-12-06T10:00:00.000Z' }
  for (let s = 0; s < 4; s++) { gps(app, { sogNos: 5, cogGraus: 200 }); segundo(t, f, c, { impulsosPorSegundo: 10 }) }
  p.stop()
  const proa = app.valores['navigation.headingMagnetic']
  assert.notEqual(proa, null)
  const r = real(10 * 0.2 * NO)
  perto(app.valores['environment.wind.directionTrue'], volta(proa - 2 * GRAU + r.angleTrue), 1e-3)
  assert.equal(app.valores['arlequin.caixas.vento.direcaoPor'], 'bussola')
})

test('06/12: a bússola sem confiança — a direção do vento real sai pelo rumo do GPS, a partir de 1,5 nós', (t) => {
  const { app, f, p } = arrancar(t)
  const c = contador()
  app.self['navigation.magneticVariation'] = { value: -2 * GRAU, timestamp: '2026-12-06T10:00:00.000Z' }
  for (let s = 0; s < 4; s++) { gps(app, { sogNos: 5.2, cogGraus: 278 }); segundo(t, f, c, { bussola: 0 }) }
  assert.equal(app.valores['navigation.headingMagnetic'], null)
  const r = real(5.2 * NO)
  perto(app.valores['environment.wind.directionTrue'], volta(278 * GRAU + r.angleTrue), 1e-3)
  assert.equal(app.valores['arlequin.caixas.vento.direcaoPor'], 'gps')
  // devagar o rumo do GPS não presta: sem direção
  for (let s = 0; s < 4; s++) { gps(app, { sogNos: 1.2, cogGraus: 40 }); segundo(t, f, c, { bussola: 0 }) }
  p.stop()
  assert.equal(app.valores['environment.wind.directionTrue'], null)
  assert.equal(app.valores['arlequin.caixas.vento.direcaoPor'], null)
  assert.notEqual(app.valores['environment.wind.speedTrue'], null) // a força e o ângulo continuam
})

// --- A bússola do piloto (10/12/2026) ---------------------------------------------------------------------
// Com o piloto ligado à nossa rede, a proa e o movimento que valem no sistema são os dele. A caixa 1 fica de
// reserva: enquanto os do piloto se ouvirem, não publica os dela (dois a escrever o mesmo valor faziam o
// ecrã saltar de um para o outro).
const redeCom = (estado) => ({ abrirRede: () => ({ aoTrama () {}, aoBatimento () {}, estado: () => estado, fechar () {} }) })

test('com a bússola do piloto a ouvir-se, a caixa não publica a proa nem o movimento dela, e diz de quem é a proa', (t) => {
  const { app, f, p } = arrancar(t, {}, redeCom({ modo: 'escuta', proaDoPiloto: true, atitudeDoPiloto: true }))
  const c = contador()
  for (let s = 0; s < 4; s++) { gps(app, { sogNos: 5, cogGraus: 200 }); segundo(t, f, c, { impulsosPorSegundo: 10 }) }
  assert.equal('navigation.headingMagnetic' in app.valores, false)
  assert.equal('navigation.attitude' in app.valores, false)
  assert.equal(app.valores['arlequin.caixas.proaPor'], 'piloto')
  p.stop()
})

test('só a proa do piloto (o movimento dele não chega): o adornamento continua a ser o da caixa', (t) => {
  const { app, f, p } = arrancar(t, {}, redeCom({ modo: 'escuta', proaDoPiloto: true, atitudeDoPiloto: false }))
  const c = contador()
  for (let s = 0; s < 4; s++) segundo(t, f, c)
  assert.equal('navigation.headingMagnetic' in app.valores, false)
  assert.ok(app.valores['navigation.attitude'] && Number.isFinite(app.valores['navigation.attitude'].roll))
  p.stop()
})

test('sem o piloto, a proa é a da caixa quando a bússola dela é de fiar; sem uma nem outra, não é de ninguém', (t) => {
  const { app, f, p } = arrancar(t)
  const c = contador()
  for (let s = 0; s < 4; s++) segundo(t, f, c)
  assert.notEqual(app.valores['navigation.headingMagnetic'], null)
  assert.equal(app.valores['arlequin.caixas.proaPor'], 'caixa')
  for (let s = 0; s < 4; s++) segundo(t, f, c, { bussola: 0 })
  assert.equal(app.valores['navigation.headingMagnetic'], null)
  assert.equal(app.valores['arlequin.caixas.proaPor'], null)
  p.stop()
})

test('a direção do vento real faz-se com a bússola do piloto, mesmo com a da caixa sem confiança', (t) => {
  const { app, f, p } = arrancar(t, {}, redeCom({ modo: 'escuta', proaDoPiloto: true, atitudeDoPiloto: true }))
  const c = contador()
  app.self['navigation.magneticVariation'] = { value: -2 * GRAU, timestamp: '2026-12-06T10:00:00.000Z' }
  app.self['navigation.headingMagnetic'] = { value: 100 * GRAU, timestamp: '2026-12-10T10:00:00.000Z' }
  for (let s = 0; s < 4; s++) { gps(app, { sogNos: 5, cogGraus: 200 }); segundo(t, f, c, { impulsosPorSegundo: 10, bussola: 0 }) }
  const r = real(10 * 0.2 * NO)
  perto(app.valores['environment.wind.directionTrue'], volta(100 * GRAU - 2 * GRAU + r.angleTrue), 1e-3)
  assert.equal(app.valores['arlequin.caixas.vento.direcaoPor'], 'bussola')
  p.stop()
})
