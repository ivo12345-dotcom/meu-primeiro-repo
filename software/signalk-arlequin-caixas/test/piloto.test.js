'use strict'
// O plugin das caixas e a rede do piloto: o que a caixa 1 traz segue para lib/rede.js, o modo vem da
// configuração, e as ordens ao piloto (as teclas e o Standby) só saem com tudo no sítio.
const test = require('node:test')
const assert = require('node:assert/strict')
const { arrancar, batimento, segundo, contador } = require('./apoio-plugin')
const { escrever } = require('../lib/linhas')

const PRONTA = { modo: 'escreve', modoDaCaixa: 2, aEscutar: true, clientes: 1, aOuvir: true, piloto: 204, nosso: 35, recebidas: 10, mandadas: 0, fila: 0 }

// Uma rede a fingir: guarda o que o plugin lhe deu e responde ao estado() com o que o teste quiser.
function redeAFingir (estado = PRONTA) {
  const r = { abertas: [], tramas: [], batimentos: [], fechadas: 0, estado }
  r.abrirRede = (opcoes) => {
    r.abertas.push(opcoes)
    return {
      aoTrama: (l) => r.tramas.push(l),
      aoBatimento: (b) => r.batimentos.push(b),
      estado: () => r.estado,
      fechar: () => { r.fechadas++ }
    }
  }
  return r
}

function rotasDe (p) {
  const rotas = {}
  const registo = { get: (k, h) => { rotas[`GET ${k}`] = h }, post: (k, h) => { rotas[`POST ${k}`] = h } }
  p.registerWithRouter({ ...registo, access: () => registo })
  return rotas
}
function respostaAFingir () {
  const r = { codigo: 200, corpo: undefined }
  r.status = (c) => { r.codigo = c; return r }
  r.json = (j) => { r.corpo = j; return r }
  return r
}
const doEcra = (body) => ({ headers: { host: '192.168.4.1:3000', origin: 'http://192.168.4.1:3000' }, body })
function carregar (p, tecla, pedido = doEcra({ tecla })) {
  const r = respostaAFingir()
  rotasDe(p)['POST /piloto/tecla'](pedido, r)
  return r
}

test('a rede abre-se com o modo da configuração e fecha-se com o plugin; sem configuração fica desligada', (t) => {
  const r = redeAFingir()
  const { p } = arrancar(t, { redePiloto: 'escuta' }, { abrirRede: r.abrirRede })
  assert.equal(r.abertas.length, 1)
  assert.equal(r.abertas[0].modo, 'escuta')
  p.stop()
  assert.equal(r.fechadas, 1)
  const r2 = redeAFingir()
  const m = arrancar(t, {}, { abrirRede: r2.abrirRede, jaComRelogio: true })
  assert.equal(r2.abertas[0].modo, 'desligada')
  m.p.stop()
})

test('as tramas e os batimentos da caixa 1 chegam à rede, e o que a rede manda segue pela porta da caixa', (t) => {
  const r = redeAFingir()
  const { f, p } = arrancar(t, { redePiloto: 'escreve' }, { abrirRede: r.abrirRede })
  f.aoLinha(escrever('N', ['09FD0223', '01FE015A17FAFFFF']))
  f.aoLinha(escrever('B', [1, 1000, '0.5.0', 0, 0, 0, 0, 1, 0, 2]))
  assert.deepEqual(r.tramas, [{ tipo: 'rede', id: 0x09FD0223, dados: '01FE015A17FAFFFF' }])
  assert.equal(r.batimentos.length, 1)
  assert.equal(r.batimentos[0].rede, 2)
  assert.equal(r.abertas[0].mandar('$AQN,1,2*00'), true)
  assert.deepEqual(f.enviadas.slice(-1), ['$AQN,1,2*00'])
  p.stop()
})

test('uma tecla do ecrã sai como a mensagem que o piloto entende, com o nosso endereço e o dele', (t) => {
  const r = redeAFingir()
  const { app, p } = arrancar(t, { redePiloto: 'escreve' }, { abrirRede: r.abrirRede })
  const saidas = []
  app.on('nmea2000out', (m) => saidas.push(m))
  const resposta = carregar(p, '+10')
  assert.equal(resposta.codigo, 200)
  assert.deepEqual(resposta.corpo, { ok: true, tecla: '+10' })
  assert.equal(saidas.length, 1)
  assert.match(saidas[0], /^\d{4}-\d\d-\d\dT[\d:.]+Z,7,126720,35,204,22,3b,9f,f0,81,86,21,08,f7,ff,ff,ff,ff,ff,c1,c2,cd,66,80,d3,42,b1,c8$/)
  assert.equal(carregar(p, 'standby').codigo, 200)
  assert.match(saidas[1], /,3,126208,35,204,17,01,63,ff,00,f8,04,01,3b,07,03,04,04,00,00,05,ff,ff$/)
  p.stop()
})

test('uma tecla que não existe não sai daqui', (t) => {
  const r = redeAFingir()
  const { app, p } = arrancar(t, { redePiloto: 'escreve' }, { abrirRede: r.abrirRede })
  let saidas = 0
  app.on('nmea2000out', () => saidas++)
  for (const tecla of ['wind', 'track', 'virar', '+5', '', undefined, 7]) assert.equal(carregar(p, tecla).codigo, 400, String(tecla))
  assert.equal(saidas, 0)
  p.stop()
})

test('um pedido vindo de outra página é recusado', (t) => {
  const r = redeAFingir()
  const { app, p } = arrancar(t, { redePiloto: 'escreve' }, { abrirRede: r.abrirRede })
  let saidas = 0
  app.on('nmea2000out', () => saidas++)
  const resposta = carregar(p, '+1', { headers: { host: '192.168.4.1:3000', origin: 'http://outro.sitio' }, body: { tecla: '+1' } })
  assert.equal(resposta.codigo, 403)
  assert.equal(saidas, 0)
  p.stop()
})

for (const [nome, estado, diz] of [
  ['a rede em escuta', { ...PRONTA, modo: 'escuta' }, /só em escuta/],
  ['a rede desligada', { ...PRONTA, modo: 'desligada' }, /desligada/],
  ['a caixa 1 ainda noutro modo', { ...PRONTA, modoDaCaixa: 0 }, /caixa 1/],
  ['o servidor não ligado à rede', { ...PRONTA, clientes: 0 }, /servidor/],
  ['a rede do piloto calada', { ...PRONTA, aOuvir: false }, /não se ouve/],
  ['o piloto por aparecer', { ...PRONTA, piloto: null }, /piloto/],
  ['o nosso endereço por atribuir', { ...PRONTA, nosso: null }, /endereço/]
]) {
  test(`com ${nome}, a tecla não sai e o ecrã fica a saber porquê`, (t) => {
    const r = redeAFingir(estado)
    const { app, p } = arrancar(t, { redePiloto: 'escreve' }, { abrirRede: r.abrirRede })
    let saidas = 0
    app.on('nmea2000out', () => saidas++)
    const resposta = carregar(p, '+1')
    assert.equal(resposta.codigo, 409)
    assert.match(resposta.corpo.erro, diz)
    assert.equal(saidas, 0)
    p.stop()
  })
}

test('o estado diz como está a rede do piloto, e a linha do plugin também quando não está desligada', (t) => {
  const r = redeAFingir()
  const { app, f, p } = arrancar(t, { redePiloto: 'escreve' }, { abrirRede: r.abrirRede })
  f.aoLinha(batimento(1))
  f.aoLinha(batimento(2))
  t.mock.timers.tick(1000)
  const resposta = respostaAFingir()
  rotasDe(p)['GET /estado']({ headers: {} }, resposta)
  assert.deepEqual(resposta.corpo.rede, PRONTA)
  assert.match(app.estados.at(-1), /piloto: a ouvir e a escrever/)
  const pedido = respostaAFingir()
  rotasDe(p)['GET /piloto']({ headers: {} }, pedido)
  assert.deepEqual(pedido.corpo, { pode: true, porque: '' })
  p.stop()
})

// --- Os modos e virar de bordo (10/12/2026, pedido do Ivo) ---------------------------------------------------
// O vento a fingir do apoio vem a 35° por estibordo; com desvioVento −70 passa a 35° por bombordo.
function comVento (t, opcoes = {}, jaComRelogio = false) {
  const r = redeAFingir()
  const m = arrancar(t, { redePiloto: 'escreve', ...opcoes }, { abrirRede: r.abrirRede, jaComRelogio })
  const saidas = []
  m.app.on('nmea2000out', (x) => saidas.push(x))
  const c = contador()
  for (let s = 0; s < 3; s++) segundo(t, m.f, c)
  return { ...m, saidas, c }
}

test('os modos do piloto saem do ecrã: Auto, Vento e Rota', (t) => {
  const { p, saidas } = comVento(t)
  assert.deepEqual(carregar(p, 'auto').corpo, { ok: true, tecla: 'auto' })
  assert.match(saidas[0], /,3,126208,35,204,17,01,63,ff,00,f8,04,01,3b,07,03,04,04,40,00,05,ff,ff$/)
  t.mock.timers.tick(2000)
  assert.equal(carregar(p, 'vento').codigo, 200)
  assert.match(saidas[1], /,04,04,00,01,05,ff,ff$/)
  t.mock.timers.tick(2000)
  assert.equal(carregar(p, 'rota').codigo, 200)
  assert.match(saidas[2], /,04,04,80,01,05,ff,ff$/)
  p.stop()
})

test('o modo de vento não sai sem leitura do vento do mostrador (o piloto não tinha por onde o seguir)', (t) => {
  const r = redeAFingir()
  const { app, f, p } = arrancar(t, { redePiloto: 'escreve' }, { abrirRede: r.abrirRede })
  let saidas = 0
  app.on('nmea2000out', () => saidas++)
  const c = contador()
  for (let s = 0; s < 8; s++) segundo(t, f, c, { vento: false })
  const resposta = carregar(p, 'vento')
  assert.equal(resposta.codigo, 409)
  assert.match(resposta.corpo.erro, /vento/)
  assert.equal(saidas, 0)
  p.stop()
})

test('virar de bordo: para o lado de onde vem o vento sai (as duas teclas juntas do comando do piloto)', (t) => {
  const { p, saidas } = comVento(t) // vento a 35° por estibordo
  assert.deepEqual(carregar(p, 'virar-estibordo').corpo, { ok: true, tecla: 'virar-estibordo' })
  assert.match(saidas[0], /,7,126720,35,204,22,3b,9f,f0,81,86,21,22,dd,ff,ff,ff,ff,ff,c1,c2,cd,66,80,d3,42,b1,c8$/)
  p.stop()
  const outro = comVento(t, { desvioVento: -70 }, true) // vento a 35° por bombordo
  assert.equal(carregar(outro.p, 'virar-bombordo').codigo, 200)
  assert.match(outro.saidas[0], /,86,21,21,de,ff,/)
  outro.p.stop()
})

test('a trava de cambar do nosso lado: virar para o lado contrário ao vento não sai, nem com o vento pela popa', (t) => {
  const { p, saidas } = comVento(t) // vento a 35° por estibordo
  const resposta = carregar(p, 'virar-bombordo')
  assert.equal(resposta.codigo, 409)
  assert.match(resposta.corpo.erro, /cambar/)
  assert.equal(saidas.length, 0)
  p.stop()
  const popa = comVento(t, { desvioVento: 115 }, true) // 150° por estibordo: largo, quase popa
  const r2 = carregar(popa.p, 'virar-estibordo')
  assert.equal(r2.codigo, 409)
  assert.match(r2.corpo.erro, /cambar/)
  assert.equal(popa.saidas.length, 0)
  popa.p.stop()
})

test('sem leitura do vento não se vira de bordo daqui: não se sabe se era virar ou cambar', (t) => {
  const r = redeAFingir()
  const { app, f, p } = arrancar(t, { redePiloto: 'escreve' }, { abrirRede: r.abrirRede })
  let saidas = 0
  app.on('nmea2000out', () => saidas++)
  const c = contador()
  for (let s = 0; s < 8; s++) segundo(t, f, c, { vento: false })
  for (const lado of ['virar-bombordo', 'virar-estibordo']) {
    const resposta = carregar(p, lado)
    assert.equal(resposta.codigo, 409, lado)
    assert.match(resposta.corpo.erro, /vento/)
  }
  assert.equal(saidas, 0)
  p.stop()
})

test('um modo ou uma viragem de cada vez: a seguinte só passados 2 s; o Standby passa sempre', (t) => {
  const { p, saidas } = comVento(t)
  assert.equal(carregar(p, 'auto').codigo, 200)
  assert.equal(carregar(p, 'virar-estibordo').codigo, 409)
  assert.equal(carregar(p, 'vento').codigo, 409)
  assert.equal(carregar(p, 'standby').codigo, 200)
  t.mock.timers.tick(2000)
  assert.equal(carregar(p, 'virar-estibordo').codigo, 200)
  assert.equal(saidas.length, 3)
  p.stop()
})
