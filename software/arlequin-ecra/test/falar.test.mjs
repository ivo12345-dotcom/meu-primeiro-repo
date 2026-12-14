// Falar com o barco (lib/falar.js + POST /falar): o dono escreve uma pergunta ou uma ordem; um modelo de
// linguagem que corre no próprio portátil (sem Internet) responde só com os dados do barco. As ordens que
// aceita são poucas e inofensivas; no piloto e no motor não toca.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const criar = require('../index.js')
const falar = require('../lib/falar.js')

const KN = 0.514444
function appFalso (valores = {}) {
  return { erros: [], setPluginStatus () {}, setPluginError () {}, error (e) { this.erros.push(String(e)) }, getSelfPath: (p) => (p in valores ? { value: valores[p] } : undefined) }
}
const rotas = (p) => {
  const r = { get: {}, post: {} }
  p.registerWithRouter({ get: (k, h) => { r.get[k] = h }, post: (k, h) => { r.post[k] = h } })
  return r
}
const chamar = (h, body) => new Promise((resolve) => {
  const res = { code: 200, status (c) { this.code = c; return this }, json (j) { resolve({ code: this.code, ...j }) } }
  h({ body, params: {} }, res)
})
// o portátil a fingir: o modelo de linguagem (Ollama) e o diário
function mundo (respostaDoModelo, { modelos = ['modelo-a'] } = {}) {
  const pedidos = []
  const fetch = async (url, o = {}) => {
    const corpo = o.body ? JSON.parse(o.body) : undefined
    pedidos.push({ url, method: o.method || 'GET', corpo })
    if (url.endsWith('/api/tags')) return { ok: true, status: 200, json: async () => ({ models: modelos.map(name => ({ name })) }) }
    if (url.endsWith('/api/chat')) {
      if (respostaDoModelo instanceof Error) throw respostaDoModelo
      return { ok: true, status: 200, json: async () => ({ message: { content: typeof respostaDoModelo === 'string' ? respostaDoModelo : JSON.stringify(respostaDoModelo) } }) }
    }
    if (url.includes('/signalk-logbook/logs') && o.method === 'POST') return { ok: true, status: 200, json: async () => ({}) }
    return { ok: false, status: 404, json: async () => ({}) }
  }
  return { fetch, pedidos }
}
function plugin (valores, m) {
  const p = criar(appFalso(valores), { fetch: m.fetch, saidas: () => [{ de: 'Oeiras', para: 'Figueira da Foz', milhas: 109.1, horasMotor: 18.29, gasoleoL: 35.06, inicio: '2026-12-12T09:18:23Z', fim: '2026-12-13T03:35:47Z' }] })
  p.start({})
  return rotas(p)
}

test('os dados que o modelo recebe: em português, com as unidades do barco, e "sem leitura" no que não há', () => {
  const t = falar.dados(appFalso({ 'propulsion.main.revolutions': 2100 / 60, 'propulsion.main.runTime': 1401.9 * 3600, 'environment.wind.speedTrue': 12 * KN, 'environment.wind.directionTrue': Math.PI / 2 }), { saidas: [] })
  assert.match(t, /motor: 2100 rpm/)
  assert.match(t, /horas do motor: 1401,9/)
  assert.match(t, /vento real: 12 nós de 090°/)
  assert.match(t, /profundidade: sem leitura/)
  assert.doesNotMatch(t, /NaN|undefined|null/)
})

test('uma pergunta: a resposta do modelo chega ao ecrã; o modelo recebe a pergunta e os dados; nada se grava', async () => {
  const m = mundo({ resposta: 'O motor tem 1401,9 horas.', ordem: null })
  const r = await chamar(plugin({ 'propulsion.main.runTime': 1401.9 * 3600 }, m).post['/falar'], { texto: 'Quantas horas tem o motor?' })
  assert.equal(r.code, 200)
  assert.equal(r.resposta, 'O motor tem 1401,9 horas.')
  assert.equal(r.confirmar, undefined)
  const chat = m.pedidos.find(x => x.url.endsWith('/api/chat'))
  assert.equal(chat.corpo.model, 'modelo-a', 'sem modelo na configuração, usa o primeiro que o portátil tem')
  assert.match(chat.corpo.messages.at(-1).content, /horas do motor: 1401,9/)
  assert.match(chat.corpo.messages.at(-1).content, /Quantas horas tem o motor\?/)
  assert.match(chat.corpo.messages.at(-1).content, /Oeiras → Figueira da Foz: 109,1 MN/)
  assert.ok(!m.pedidos.some(x => x.method === 'POST' && x.url.includes('logbook')))
})

test('"escreve no diário…": a nota é gravada no diário e a resposta diz o que ficou gravado (não o que o modelo disse)', async () => {
  const m = mundo({ resposta: 'Feito!', ordem: { tipo: 'diario', texto: 'Atestei 40 litros de gasóleo' } })
  const r = await chamar(plugin({}, m).post['/falar'], { texto: 'Escreve no diário que atestei 40 litros de gasóleo' })
  const gravado = m.pedidos.find(x => x.method === 'POST' && x.url.includes('logbook'))
  assert.equal(gravado.corpo.text, 'Atestei 40 litros de gasóleo')
  assert.equal(r.resposta, 'Gravei no diário: «Atestei 40 litros de gasóleo»')
  assert.equal(r.gravou, true)
})

test('"tira a rota": o programa não tira nada sozinho; devolve o pedido de confirmação para o ecrã', async () => {
  const m = mundo({ resposta: 'Rota tirada.', ordem: { tipo: 'tirar_rota' } })
  const r = await chamar(plugin({}, m).post['/falar'], { texto: 'tira a rota' })
  assert.equal(r.confirmar, 'tirar_rota')
  assert.match(r.resposta, /Queres que eu tire a rota/)
  assert.doesNotMatch(r.resposta, /Rota tirada/)
})

test('uma ordem que não existe (ligar o piloto, o motor…) nunca passa: fica só a frase', async () => {
  for (const ordem of [{ tipo: 'ligar_piloto' }, { tipo: 'diario' }, { tipo: 'diario', texto: '   ' }, 'tirar_rota', 7]) {
    const m = mundo({ resposta: 'Isso é nos botões da página Piloto.', ordem })
    const r = await chamar(plugin({}, m).post['/falar'], { texto: 'liga o piloto' })
    assert.equal(r.confirmar, undefined)
    assert.equal(r.gravou, undefined)
    assert.equal(r.resposta, 'Isso é nos botões da página Piloto.')
    assert.ok(!m.pedidos.some(x => x.method === 'POST' && x.url.includes('logbook')))
  }
})

test('o modelo responde fora do formato: a frase dele aparece na mesma, sem ordem nenhuma', async () => {
  const r = await chamar(plugin({}, mundo('O barco é um Melody.')).post['/falar'], { texto: 'que barco é este?' })
  assert.equal(r.resposta, 'O barco é um Melody.')
})

test('sem o modelo de linguagem a responder: 502 com o motivo em português; texto vazio ou enorme: 400', async () => {
  const r = await chamar(plugin({}, mundo(new Error('ECONNREFUSED'))).post['/falar'], { texto: 'olá' })
  assert.equal(r.code, 502)
  assert.match(r.erro, /modelo de linguagem do portátil/)
  const sem = await chamar(plugin({}, mundo({ resposta: 'x' }, { modelos: [] })).post['/falar'], { texto: 'olá' })
  assert.equal(sem.code, 502)
  assert.match(sem.erro, /não tem nenhum modelo/)
  assert.equal((await chamar(plugin({}, mundo({})).post['/falar'], { texto: '  ' })).code, 400)
  assert.equal((await chamar(plugin({}, mundo({})).post['/falar'], { texto: 'a'.repeat(501) })).code, 400)
})
