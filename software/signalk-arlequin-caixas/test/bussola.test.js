'use strict'
// Guardar o acerto da bússola a partir do ecrã (06/12/2026). O sensor de movimento acerta a bússola dele
// sozinho, com o barco a rodar, mas só grava esse acerto a pedido (comando "guardar"): sem o gravar,
// perde-o quando a caixa fica sem corrente. Até aqui só se conseguia mandar esse comando à mão, pela porta
// série. Agora há um pedido (POST /bussola/guardar, o botão do ecrã): o plugin pergunta ao sensor quantas
// gravações já fez, manda guardar, e só diz "guardado" quando o sensor confirma mais uma.
const test = require('node:test')
const assert = require('node:assert/strict')
const { escrever } = require('../lib/linhas')
const { arrancar, segundo, contador } = require('./apoio-plugin')

const contadores = (guardadas, porGuardar) => escrever('R', ['sensor', `estado=2;fase=7;toques=0;recomecos=0;deitadas=0;ilegiveis=0;guardadas=${guardadas};por-guardar=${porGuardar};calado-ms=0`])
const depois = () => new Promise(resolve => setImmediate(resolve)) // deixa andar as promessas à espera

function rotas (p) {
  const r = { get: {}, post: {} }
  const router = { get: (c, h) => { r.get[c] = h }, post: (c, h) => { r.post[c] = h } }
  p.registerWithRouter(router)
  return r
}
// → uma promessa com { code, corpo }
function pedir (handler, { origin, host = 'localhost:3000' } = {}) {
  return new Promise((resolve) => {
    const res = { code: 200, status (c) { this.code = c; return this }, json (j) { resolve({ code: this.code, corpo: j }) } }
    handler({ headers: { host, ...(origin ? { origin } : {}) }, body: {} }, res)
  })
}
const ultima = (f) => f.enviadas.at(-1) || ''

// o plugin a correr com a caixa 1 viva e a bússola com a confiança pedida (0 a 3)
function pronto (t, bussola = 3) {
  const x = arrancar(t, {}, { comEsperas: true })
  const c = contador()
  for (let s = 0; s < 3; s++) segundo(t, x.f, c, { bussola })
  return { ...x, c, r: rotas(x.p) }
}

test('guardar o acerto: pergunta os contadores ao sensor, manda guardar e só diz "guardado" quando o sensor confirma', async (t) => {
  const { app, f, p, r } = pronto(t)
  assert.equal(app.valores['arlequin.caixas.bussola.guardadoEm'], null)
  const pedido = pedir(r.post['/bussola/guardar'])
  assert.match(ultima(f), /^\$AQC,sensor\*/)
  f.aoLinha(contadores(4, 1))
  await depois()
  assert.match(ultima(f), /^\$AQC,guardar\*/)
  f.aoLinha(escrever('R', ['guardar', 'ok']))
  await depois()
  t.mock.timers.tick(1000)
  await depois()
  assert.match(ultima(f), /^\$AQC,sensor\*/)
  f.aoLinha(contadores(4, 1)) // ainda não gravou: pergunta outra vez daqui a 1 s
  await depois()
  t.mock.timers.tick(1000)
  await depois()
  f.aoLinha(contadores(5, 1)) // gravou
  const resposta = await pedido
  assert.equal(resposta.code, 200)
  assert.equal(resposta.corpo.ok, true)
  assert.match(resposta.corpo.texto, /guardado/)
  assert.equal(app.valores['arlequin.caixas.bussola.guardadoEm'], new Date(Date.now()).toISOString())
  // e continua a dizê-lo de segundo a segundo (uma página aberta depois também o vê)
  delete app.valores['arlequin.caixas.bussola.guardadoEm']
  t.mock.timers.tick(1000)
  assert.equal(typeof app.valores['arlequin.caixas.bussola.guardadoEm'], 'string')
  p.stop()
})

test('com a bússola ainda por acertar (confiança 0 ou 1) não se guarda nada: diz o que falta e não manda comando nenhum', async (t) => {
  for (const confianca of [0, 1]) {
    const { f, p, r } = pronto(t, confianca)
    const antes = f.enviadas.length
    const resposta = await pedir(r.post['/bussola/guardar'])
    assert.equal(resposta.code, 409)
    assert.match(resposta.corpo.erro, new RegExp(`confiança ${confianca} de 3`))
    assert.match(resposta.corpo.erro, /duas voltas lentas/)
    assert.equal(f.enviadas.length, antes)
    p.stop()
    t.mock.timers.reset()
  }
})

test('o sensor diz que não conseguiu gravar: o ecrã fica a saber', async (t) => {
  const { f, p, r } = pronto(t)
  const pedido = pedir(r.post['/bussola/guardar'])
  f.aoLinha(contadores(0, 0))
  await depois()
  f.aoLinha(escrever('R', ['guardar', 'ok']))
  await depois()
  t.mock.timers.tick(1000)
  await depois()
  f.aoLinha(contadores(0, 1))
  const resposta = await pedido
  assert.equal(resposta.code, 409)
  assert.match(resposta.corpo.erro, /não conseguiu guardar/)
  p.stop()
})

test('a caixa recusa (o sensor não está a medir) ou não responde: não ficou guardado, e diz-se porquê', async (t) => {
  let x = pronto(t)
  let pedido = pedir(x.r.post['/bussola/guardar'])
  x.f.aoLinha(contadores(0, 0))
  await depois()
  x.f.aoLinha(escrever('R', ['guardar', 'sem-sensor']))
  let resposta = await pedido
  assert.equal(resposta.code, 409)
  assert.match(resposta.corpo.erro, /não está a medir/)
  x.p.stop()
  t.mock.timers.reset()

  x = pronto(t)
  pedido = pedir(x.r.post['/bussola/guardar'])
  await depois()
  t.mock.timers.tick(2000) // a caixa não respondeu à primeira pergunta
  resposta = await pedido
  assert.equal(resposta.code, 409)
  assert.match(resposta.corpo.erro, /não respondeu/)
  x.p.stop()
  t.mock.timers.reset()

  // respondeu a tudo, mas o sensor nunca confirmou a gravação: 5 perguntas e desiste
  x = pronto(t)
  pedido = pedir(x.r.post['/bussola/guardar'])
  x.f.aoLinha(contadores(2, 0))
  await depois()
  x.f.aoLinha(escrever('R', ['guardar', 'ok']))
  for (let i = 0; i < 5; i++) {
    await depois()
    t.mock.timers.tick(1000)
    await depois()
    x.f.aoLinha(contadores(2, 0))
  }
  resposta = await pedido
  assert.equal(resposta.code, 409)
  assert.match(resposta.corpo.erro, /confirmar/)
  x.p.stop()
})

test('um pedido de cada vez; um pedido de outra página é recusado; com o plugin parado não há quem guarde', async (t) => {
  const { f, p, r } = pronto(t)
  const primeiro = pedir(r.post['/bussola/guardar'])
  const segundo2 = await pedir(r.post['/bussola/guardar'])
  assert.equal(segundo2.code, 409)
  assert.match(segundo2.corpo.erro, /Já está a guardar/)
  const deFora = await pedir(r.post['/bussola/guardar'], { origin: 'http://outro.sitio' })
  assert.equal(deFora.code, 403)
  // o plugin pára a meio: o primeiro pedido acaba já, sem ficar pendurado
  p.stop()
  const resposta = await primeiro
  assert.equal(resposta.code, 409)
  const parado = await pedir(r.post['/bussola/guardar'])
  assert.equal(parado.code, 503)
  assert.ok(f.enviadas.length >= 1)
})

test('sem a caixa 1 a falar não se pede nada', async (t) => {
  const x = arrancar(t, {}, { comEsperas: true })
  const r = rotas(x.p)
  t.mock.timers.tick(1000)
  const resposta = await pedir(r.post['/bussola/guardar'])
  assert.equal(resposta.code, 409)
  assert.match(resposta.corpo.erro, /caixa dos instrumentos/)
  assert.equal(x.f.enviadas.length, 0)
  x.p.stop()
})
