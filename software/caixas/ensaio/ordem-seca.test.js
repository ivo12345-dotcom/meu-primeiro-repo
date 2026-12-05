'use strict'
// A ordem de ensaio sem corrente (ensaio/ordem-seca.js), ensaiada sem servidor: os pedidos são de fingir.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { pedido, principal, SERVIDOR, ESPERA_MS } = require('./ordem-seca')

// Um servidor do barco a fingir: responde ao POST da ordem e, de cada vez que lhe perguntam, ao estado dos botões.
//   resposta   o que o POST devolve: { status, corpo }, ou um erro para não haver servidor
//   estados    o que o GET /motor vai dizendo, por ordem (o último repete-se)
function servidorDeTeste ({ resposta = { status: 200, corpo: { ok: true, texto: 'A parar…', seco: true } }, estados = [] } = {}) {
  const pedidos = []
  let n = 0
  const pedir = async (url, o = {}) => {
    pedidos.push({ url, metodo: o.method || 'GET', corpo: o.body ? JSON.parse(o.body) : undefined, tipo: o.headers?.['Content-Type'] })
    if (resposta instanceof Error) throw resposta
    if ((o.method || 'GET') === 'POST') return { status: resposta.status, json: async () => resposta.corpo }
    const e = estados[Math.min(n++, estados.length - 1)]
    return { status: 200, json: async () => e }
  }
  return { pedir, pedidos }
}

async function correr (argv, servidor, { passo = 300 } = {}) {
  const ditos = []
  let relogio = 0
  const codigo = await principal(argv, {
    pedir: servidor.pedir,
    dizer: (texto) => ditos.push(texto),
    esperar: async (ms) => { relogio += ms },
    agora: () => relogio
  })
  return { codigo, texto: ditos.join('\n'), relogio, passo }
}

const BOTOES = { ligar: false, parar: true, estado: 'O painel do motor está desligado', ultima: null, ma: false, seco: true }

test('o pedido: PARAR por omissão, LIGAR se se pedir, e o resto explica-se', () => {
  assert.deepEqual(pedido([]), { qual: 'parar', servidor: SERVIDOR })
  assert.deepEqual(pedido(['parar']), { qual: 'parar', servidor: SERVIDOR })
  assert.deepEqual(pedido(['LIGAR']), { qual: 'ligar', servidor: SERVIDOR })
  assert.deepEqual(pedido(['parar', 'http://localhost:3001']), { qual: 'parar', servidor: 'http://localhost:3001' })
  assert.match(pedido(['arrancar']).erro, /uso: node ensaio\/ordem-seca\.js/)
  assert.match(pedido(['parar', 'localhost']).erro, /uso:/)
  assert.match(pedido(['parar', 'https://localhost:3443']).erro, /uso:/, 'o servidor do barco fala http simples')
  assert.match(pedido(['parar', 'http://x', 'mais']).erro, /uso:/)
})

test('a ordem vai sempre a seco: o pedido leva seco: true, seja LIGAR ou PARAR', async () => {
  for (const qual of ['parar', 'ligar']) {
    const s = servidorDeTeste({ estados: [{ ...BOTOES, ultima: 'Ordem de parar dada (a seco)' }] })
    await correr([qual], s)
    const posts = s.pedidos.filter(p => p.metodo === 'POST')
    assert.equal(posts.length, 1)
    assert.equal(posts[0].url, `${SERVIDOR}/plugins/signalk-arlequin-caixas/motor/${qual}`)
    assert.deepEqual(posts[0].corpo, { seco: true })
    assert.equal(posts[0].tipo, 'application/json')
  }
  // e no código: o corpo do pedido é uma coisa só, escrita uma vez
  const codigo = fs.readFileSync(path.join(__dirname, 'ordem-seca.js'), 'utf8')
  assert.equal(codigo.match(/JSON\.stringify\(/g)?.length, 1)
  assert.match(codigo, /body: JSON\.stringify\(\{ seco: true \}\)/)
  assert.doesNotMatch(codigo, /seco: false/)
})

test('aceite: espera pelo fim da ordem e diz como acabou', async () => {
  const s = servidorDeTeste({
    estados: [{ ...BOTOES, estado: 'A parar…' }, { ...BOTOES, estado: 'A parar…' }, { ...BOTOES, ultima: 'Ordem de parar dada (a seco)' }]
  })
  const { codigo, texto } = await correr([], s)
  assert.equal(codigo, 0)
  assert.match(texto, /A parar…/)
  assert.match(texto, /Ordem de parar dada \(a seco\)/)
  assert.match(texto, /PASSOU/)
  assert.equal(s.pedidos.filter(p => p.metodo === 'GET').length, 3)
})

test('um fim que é falha (a vermelho no ecrã) não passa', async () => {
  const s = servidorDeTeste({
    resposta: { status: 200, corpo: { ok: true, texto: 'A dar ao arranque…', seco: true } },
    estados: [{ ...BOTOES, ultima: 'Não pegou em 8,0 s (a seco)', ma: true }]
  })
  const { codigo, texto } = await correr(['ligar'], s)
  assert.equal(codigo, 1)
  assert.match(texto, /Não pegou em 8,0 s \(a seco\)/)
  assert.doesNotMatch(texto, /PASSOU/)
})

test('recusada: diz a frase do programa das caixas e não fica à espera de nada', async () => {
  const s = servidorDeTeste({ resposta: { status: 409, corpo: { erro: 'A caixa do motor ainda não tem chave', seco: true } } })
  const { codigo, texto } = await correr([], s)
  assert.equal(codigo, 1)
  assert.match(texto, /A caixa do motor ainda não tem chave/)
  assert.equal(s.pedidos.filter(p => p.metodo === 'GET').length, 0)
})

test('sem o servidor do barco a correr, diz-se isso', async () => {
  const s = servidorDeTeste({ resposta: new Error('fetch failed') })
  const { codigo, texto } = await correr([], s)
  assert.equal(codigo, 1)
  assert.match(texto, /servidor do barco não responde/)
})

test('com a segurança do servidor ligada (401 ou 403), diz-se que falta a conta', async () => {
  for (const status of [401, 403]) {
    const s = servidorDeTeste({ resposta: { status, corpo: { message: 'Unauthorized' } } })
    const { codigo, texto } = await correr([], s)
    assert.equal(codigo, 1)
    assert.match(texto, /pede uma conta/)
  }
})

test('se o servidor não confirmar que a ordem foi a seco, avisa-se bem alto e não passa', async () => {
  const s = servidorDeTeste({
    resposta: { status: 200, corpo: { ok: true, texto: 'A parar…', seco: false } },
    estados: [{ ...BOTOES, ultima: 'Parado' }]
  })
  const { codigo, texto } = await correr([], s)
  assert.equal(codigo, 1)
  assert.match(texto, /NÃO confirmou que a ordem foi a seco/)
  assert.doesNotMatch(texto, /PASSOU/)
})

// Sem deps, o pedido é o verdadeiro (node:http, uma ligação por pedido). Com o fetch do Node, no Windows, sair
// do programa logo a seguir a um pedido rebentava com "Assertion failed … UV_HANDLE_CLOSING" (visto a 05/12).
test('o pedido verdadeiro: chega ao servidor como JSON, sem cabeçalho Origin, e a ligação fecha-se no fim', async (t) => {
  const http = require('node:http')
  const vistos = []
  const servidor = http.createServer((req, res) => {
    let corpo = ''
    req.on('data', (d) => { corpo += d })
    req.on('end', () => {
      vistos.push({ metodo: req.method, url: req.url, tipo: req.headers['content-type'], corpo, origem: req.headers.origin, ligacao: req.headers.connection })
      res.writeHead(409, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ erro: 'A caixa do motor não responde', seco: true }))
    })
  })
  await new Promise((resolve) => servidor.listen(0, '127.0.0.1', resolve))
  t.after(() => servidor.close())
  const ditos = []
  const codigo = await principal(['parar', `http://127.0.0.1:${servidor.address().port}`], { dizer: (texto) => ditos.push(texto) })
  assert.equal(codigo, 1)
  assert.match(ditos.join('\n'), /Recusada: A caixa do motor não responde/)
  assert.deepEqual(vistos, [{ metodo: 'POST', url: '/plugins/signalk-arlequin-caixas/motor/parar', tipo: 'application/json', corpo: '{"seco":true}', origem: undefined, ligacao: 'close' }])
  // e no código: nem o fetch nem um process.exit a cortar o fim
  const codigoFonte = fs.readFileSync(path.join(__dirname, 'ordem-seca.js'), 'utf8')
  assert.doesNotMatch(codigoFonte, /\bfetch\(|\|\| fetch\b/)
  assert.doesNotMatch(codigoFonte, /process\.exit\(/)
})

test('o pedido verdadeiro: sem ninguém na porta, diz-se que o servidor não responde', async () => {
  const net = require('node:net')
  // uma porta livre: abre-se, vê-se o número e fecha-se
  const porta = await new Promise((resolve) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)) }) })
  const ditos = []
  assert.equal(await principal(['parar', `http://127.0.0.1:${porta}`], { dizer: (texto) => ditos.push(texto) }), 1)
  assert.match(ditos.join('\n'), /servidor do barco não responde/)
})

test('se o fim da ordem não aparecer, desiste ao fim do prazo e diz o último estado', async () => {
  const s = servidorDeTeste({ estados: [{ ...BOTOES, estado: 'A parar…' }] })
  const { codigo, texto, relogio } = await correr([], s)
  assert.equal(codigo, 1)
  assert.ok(relogio >= ESPERA_MS && relogio <= ESPERA_MS + 1000, String(relogio))
  assert.match(texto, /não apareceu/)
  assert.match(texto, /A parar…/)
})
