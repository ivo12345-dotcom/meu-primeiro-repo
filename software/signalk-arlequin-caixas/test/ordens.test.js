'use strict'
// As ordens de LIGAR e PARAR o motor, do lado do portátil: assinar com a vez do momento, mandar pela
// caixa 1, esperar pelo que a caixa 2 responde e dizer ao ecrã o que mostrar. Sem placas: a "caixa" é o
// próprio ensaio a dar os estados ($AQO) que ela daria.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { novasOrdens, RESULTADO, FIM, FRESCO, ESPERA, TENTATIVAS, ULTIMA, RPM_PARADO, CURSO } = require('../lib/ordens')
const { assinar, LIGAR, PARAR, A_SECO } = require('../lib/assinatura')
const { soma } = require('../lib/linhas')

const AGORA = 1_727_600_000_000
const CHAVE = Buffer.from([...Array(16).keys()])
const VIVAS = { caixa1: true, caixa2: true }

// O estado que a caixa 2 daria (já lido pelo lib/linhas.js), com o que o ensaio quiser mudar.
const estadoDaCaixa = (campos = {}) => ({ tipo: 'ordens', vez: 100, vezUltima: 0, resultado: 0, rele: 0, seco: false, fim: 0, faltaMs: 0, duracaoMs: 0, chave: true, motor: true, rpm: 0, rssi: -50, ...campos })

function montar (t, { comEstado = true } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: AGORA })
  const m = { mandadas: [], chave: CHAVE, cabo: true }
  m.o = novasOrdens({ mandar: (linha) => { m.mandadas.push(linha); return m.cabo }, chave: () => m.chave })
  if (comEstado) m.o.aoEstado(estadoDaCaixa())
  return m
}

// O comando "ordem" que saiu, lido como a caixa 1 o lê: a soma certa e quatro números com sinal.
function lerOrdem (linha) {
  const m = /^\$(AQC,ordem,(-?\d+),(-?\d+),(-?\d+),(-?\d+))\*([0-9A-F]{2})$/.exec(linha)
  assert.ok(m, `não é um comando "ordem": ${linha}`)
  assert.equal(soma(m[1]), m[6], 'a soma do comando')
  assert.ok(linha.length <= 80, 'a caixa deita fora os comandos com mais de 80 letras')
  const [qual, vez, a, b] = [m[2], m[3], m[4], m[5]].map(Number)
  return { qual, vez: vez >>> 0, a: a >>> 0, b: b >>> 0 }
}

// Deixa correr as promessas.
const assentar = () => new Promise(resolve => setImmediate(resolve))

test('os botões sem nada: nenhum vale e o estado diz porquê', (t) => {
  const { o } = montar(t, { comEstado: false })
  assert.deepEqual(o.botoes({ caixa1: false, caixa2: false }), { ligar: false, parar: false, estado: 'Sem a caixa dos instrumentos (o cabo USB da caixa 1)', ultima: null, ma: false, seco: false })
  assert.equal(o.botoes({ caixa1: true, caixa2: false }).estado, 'A caixa do motor não responde')
  // a caixa 2 dá o batimento mas o estado das ordens ainda não chegou: espera-se uns segundos por ele...
  assert.equal(o.botoes(VIVAS).estado, 'À espera da caixa do motor…')
  t.mock.timers.tick(FRESCO)
  assert.equal(o.botoes(VIVAS).estado, 'À espera da caixa do motor…')
  t.mock.timers.tick(1)
  // ...e, se não vier, é porque uma das caixas (ou as duas) tem o programa de antes de 04/12
  assert.equal(o.botoes(VIVAS).estado, 'Falta gravar o programa novo nas caixas')
  assert.deepEqual([o.botoes(VIVAS).ligar, o.botoes(VIVAS).parar], [false, false])
  // a caixa 2 cala-se e volta: a espera recomeça
  assert.equal(o.botoes({ caixa1: true, caixa2: false }).estado, 'A caixa do motor não responde')
  assert.equal(o.botoes(VIVAS).estado, 'À espera da caixa do motor…')
})

test('os botões com a caixa 2 a responder: LIGAR só com o motor à vista e parado; PARAR sempre', (t) => {
  const { o } = montar(t)
  assert.deepEqual(o.botoes(VIVAS), { ligar: true, parar: true, estado: 'Motor parado', ultima: null, ma: false, seco: false })
  o.aoEstado(estadoDaCaixa({ rpm: RPM_PARADO }))
  assert.equal(o.botoes(VIVAS).ligar, true, `até ${RPM_PARADO} rpm conta como parado`)
  o.aoEstado(estadoDaCaixa({ rpm: 850 }))
  assert.deepEqual(o.botoes(VIVAS), { ligar: false, parar: true, estado: 'Motor a trabalhar', ultima: null, ma: false, seco: false })
  o.aoEstado(estadoDaCaixa({ motor: false }))
  assert.deepEqual(o.botoes(VIVAS), { ligar: false, parar: true, estado: 'Sem dados do motor (painel desligado?)', ultima: null, ma: false, seco: false })
})

test('os botões sem chave, de um lado ou do outro: nenhum vale', (t) => {
  const m = montar(t)
  m.o.aoEstado(estadoDaCaixa({ chave: false }))
  assert.deepEqual(m.o.botoes(VIVAS), { ligar: false, parar: false, estado: 'A caixa do motor ainda não tem chave', ultima: null, ma: false, seco: false })
  m.o.aoEstado(estadoDaCaixa())
  m.chave = null
  assert.deepEqual(m.o.botoes(VIVAS), { ligar: false, parar: false, estado: 'O portátil ainda não tem a chave do motor', ultima: null, ma: false, seco: false })
})

test(`os botões com o estado da caixa 2 velho (mais de ${FRESCO / 1000} s): nenhum vale`, (t) => {
  const { o } = montar(t)
  t.mock.timers.tick(FRESCO)
  assert.equal(o.botoes(VIVAS).ligar, true)
  t.mock.timers.tick(1)
  assert.deepEqual(o.botoes(VIVAS), { ligar: false, parar: false, estado: 'A caixa do motor não responde', ultima: null, ma: false, seco: false })
})

test('LIGAR: sai o comando assinado com a vez do momento e, aceite, diz "A dar ao arranque…"', async (t) => {
  const m = montar(t)
  const pedido = m.o.pedir(LIGAR)
  assert.equal(m.mandadas.length, 1)
  const ordem = lerOrdem(m.mandadas[0])
  assert.deepEqual(ordem, { qual: 1, vez: 100, a: assinar(CHAVE, 1, 100)[0], b: assinar(CHAVE, 1, 100)[1] })
  assert.equal(m.o.botoes(VIVAS).estado, 'A enviar a ordem…')
  assert.deepEqual([m.o.botoes(VIVAS).ligar, m.o.botoes(VIVAS).parar], [false, false], 'com uma ordem a caminho não se manda outra')
  m.o.aoEstado(estadoDaCaixa({ vez: 101, vezUltima: 100, resultado: RESULTADO.ACEITE, rele: 1, faltaMs: 8000 }))
  assert.deepEqual(await pedido, { ok: true, texto: 'A dar ao arranque…' })
  assert.deepEqual(m.o.botoes(VIVAS), { ligar: false, parar: true, estado: 'A dar ao arranque…', ultima: null, ma: false, seco: false })
  assert.equal(m.mandadas.length, 1, 'aceite à primeira, não se repete')
})

test('uma vez acima de 2 147 483 647 vai com sinal no comando e assina-se sem ele', async (t) => {
  const m = montar(t)
  m.o.aoEstado(estadoDaCaixa({ vez: 3735928559 }))
  const pedido = m.o.pedir(PARAR)
  assert.match(m.mandadas[0], /^\$AQC,ordem,2,-559038737,/)
  assert.deepEqual(lerOrdem(m.mandadas[0]), { qual: 2, vez: 3735928559, a: assinar(CHAVE, 2, 3735928559)[0], b: assinar(CHAVE, 2, 3735928559)[1] })
  m.o.aoEstado(estadoDaCaixa({ vez: 5, vezUltima: 3735928559, resultado: RESULTADO.ACEITE, rele: 2 }))
  assert.deepEqual(await pedido, { ok: true, texto: 'A parar…' })
})

test('a seco: a ordem leva a marca e a assinatura é a da ordem a seco', async (t) => {
  const m = montar(t)
  const pedido = m.o.pedir(PARAR, { seco: true })
  assert.deepEqual(lerOrdem(m.mandadas[0]), { qual: PARAR | A_SECO, vez: 100, a: assinar(CHAVE, 18, 100)[0], b: assinar(CHAVE, 18, 100)[1] })
  m.o.aoEstado(estadoDaCaixa({ vez: 101, vezUltima: 100, resultado: RESULTADO.ACEITE, rele: 2, seco: true }))
  assert.deepEqual(await pedido, { ok: true, texto: 'A parar…' })
  assert.equal(m.o.botoes(VIVAS).seco, true)
  m.o.aoEstado(estadoDaCaixa({ vez: 101, vezUltima: 100, resultado: RESULTADO.ACEITE, rele: 0, seco: true, fim: FIM.DADA, duracaoMs: 4000 }))
  assert.equal(m.o.botoes(VIVAS).ultima, 'Ordem de parar dada (a seco)')
})

test('recusada pela caixa 2: o pedido falha com o motivo por palavras, e o motivo fica à vista', async (t) => {
  const casos = [
    [RESULTADO.ASSINATURA, 'A caixa do motor não reconheceu a chave: é preciso dar-lha outra vez'],
    [RESULTADO.SEM_CHAVE, 'A caixa do motor ainda não tem chave'],
    [RESULTADO.SEM_MOTOR, 'Sem dados do motor (painel desligado?)'],
    [RESULTADO.A_TRABALHAR, 'O motor já está a trabalhar'],
    [RESULTADO.OCUPADA, 'Há uma ordem a decorrer'],
    [RESULTADO.FORA_DOS_LIMITES, 'A caixa do motor não conhece esta ordem'],
    [RESULTADO.SEM_RELOGIO, 'A caixa do motor recusou: o relógio dos relés falhou'],
    [RESULTADO.A_FINGIR, 'A caixa do motor está a fingir o motor: só aceita ordens a seco'],
    [77, 'A caixa do motor recusou a ordem (77)']
  ]
  const m = montar(t)
  let vez = 100
  for (const [resultado, texto] of casos) {
    const pedido = m.o.pedir(LIGAR)
    m.o.aoEstado(estadoDaCaixa({ vez: vez + 1, vezUltima: vez, resultado }))
    assert.deepEqual(await pedido, { ok: false, texto }, `resultado ${resultado}`)
    assert.deepEqual([m.o.botoes(VIVAS).ultima, m.o.botoes(VIVAS).ma], [texto, true])
    vez++
  }
  assert.equal(m.mandadas.length, casos.length, 'uma recusa não se repete')
})

test(`sem resposta: repete de ${ESPERA} em ${ESPERA} ms, ${TENTATIVAS} vezes ao todo, e depois desiste`, async (t) => {
  const m = montar(t)
  const pedido = m.o.pedir(LIGAR)
  let acabou = null
  pedido.then((r) => { acabou = r })
  for (let n = 1; n < TENTATIVAS; n++) {
    t.mock.timers.tick(ESPERA - 1)
    assert.equal(m.mandadas.length, n)
    t.mock.timers.tick(1)
    assert.equal(m.mandadas.length, n + 1)
    assert.equal(m.mandadas[n], m.mandadas[0], 'a vez não mudou: repete-se a mesma ordem (a caixa só obedece a uma cópia)')
  }
  await assentar()
  assert.equal(acabou, null)
  t.mock.timers.tick(ESPERA)
  assert.deepEqual(await pedido, { ok: false, texto: 'A caixa do motor não respondeu à ordem' })
  assert.equal(m.mandadas.length, TENTATIVAS)
  t.mock.timers.tick(10 * ESPERA)
  assert.equal(m.mandadas.length, TENTATIVAS, 'depois de desistir não manda mais nada')
})

test('a resposta chega depois de uma repetição: vale na mesma, e não há mais repetições', async (t) => {
  const m = montar(t)
  const pedido = m.o.pedir(LIGAR)
  t.mock.timers.tick(ESPERA)
  assert.equal(m.mandadas.length, 2)
  m.o.aoEstado(estadoDaCaixa({ vez: 101, vezUltima: 100, resultado: RESULTADO.ACEITE, rele: 1 }))
  assert.deepEqual(await pedido, { ok: true, texto: 'A dar ao arranque…' })
  t.mock.timers.tick(10 * ESPERA)
  assert.equal(m.mandadas.length, 2)
})

test('a vez mudou mesmo antes de a ordem chegar: a caixa diz "vez" e a ordem repete-se logo com a vez nova', async (t) => {
  const m = montar(t)
  const pedido = m.o.pedir(LIGAR)
  m.o.aoEstado(estadoDaCaixa({ vez: 222, vezUltima: 100, resultado: RESULTADO.VEZ }))
  assert.equal(m.mandadas.length, 2)
  assert.equal(lerOrdem(m.mandadas[1]).vez, 222)
  m.o.aoEstado(estadoDaCaixa({ vez: 223, vezUltima: 222, resultado: RESULTADO.ACEITE, rele: 1 }))
  assert.deepEqual(await pedido, { ok: true, texto: 'A dar ao arranque…' })
})

test('a vez mudou sozinha e a ordem ainda não foi tratada: repete-se logo com a vez nova', async (t) => {
  const m = montar(t)
  const pedido = m.o.pedir(PARAR)
  m.o.aoEstado(estadoDaCaixa({ vez: 300 })) // a caixa mudou de vez (10 s) e não diz nada da nossa ordem
  assert.equal(m.mandadas.length, 2)
  assert.equal(lerOrdem(m.mandadas[1]).vez, 300)
  m.o.aoEstado(estadoDaCaixa({ vez: 300, vezUltima: 100, resultado: RESULTADO.VEZ })) // a primeira chegou atrasada: já não é a nossa
  assert.equal(m.mandadas.length, 2, 'a resposta à ordem velha não é para repetir nada')
  m.o.aoEstado(estadoDaCaixa({ vez: 301, vezUltima: 300, resultado: RESULTADO.ACEITE, rele: 2 }))
  assert.deepEqual(await pedido, { ok: true, texto: 'A parar…' })
})

test('sempre fora de tempo: ao fim das tentativas desiste e diz para tentar outra vez', async (t) => {
  const m = montar(t)
  const pedido = m.o.pedir(LIGAR)
  for (let n = 0; n < TENTATIVAS; n++) m.o.aoEstado(estadoDaCaixa({ vez: 501 + n, vezUltima: n === 0 ? 100 : 500 + n, resultado: RESULTADO.VEZ }))
  assert.deepEqual(await pedido, { ok: false, texto: 'A ordem não chegou a tempo: tenta outra vez' })
  assert.equal(m.mandadas.length, TENTATIVAS)
})

test('um estado que nada tem com a nossa ordem (a mesma vez, outra ordem antiga) não a acaba nem a repete', async (t) => {
  const m = montar(t)
  const pedido = m.o.pedir(LIGAR)
  let acabou = false
  pedido.then(() => { acabou = true })
  m.o.aoEstado(estadoDaCaixa({ vez: 100, vezUltima: 42, resultado: RESULTADO.ASSINATURA }))
  await assentar()
  assert.equal(acabou, false)
  assert.equal(m.mandadas.length, 1)
  m.o.aoEstado(estadoDaCaixa({ vez: 101, vezUltima: 100, resultado: RESULTADO.ACEITE, rele: 1 }))
  assert.equal((await pedido).ok, true)
})

test('não se manda nada sem as condições: caixa calada, sem chave, ou já com uma ordem a caminho', async (t) => {
  const m = montar(t, { comEstado: false })
  assert.deepEqual(await m.o.pedir(LIGAR), { ok: false, texto: 'A caixa do motor não responde' })
  m.o.aoEstado(estadoDaCaixa({ chave: false }))
  assert.deepEqual(await m.o.pedir(LIGAR), { ok: false, texto: 'A caixa do motor ainda não tem chave' })
  m.o.aoEstado(estadoDaCaixa())
  m.chave = null
  assert.deepEqual(await m.o.pedir(LIGAR), { ok: false, texto: 'O portátil ainda não tem a chave do motor' })
  m.chave = CHAVE
  t.mock.timers.tick(FRESCO + 1)
  assert.deepEqual(await m.o.pedir(PARAR), { ok: false, texto: 'A caixa do motor não responde' })
  assert.deepEqual(await m.o.pedir(3), { ok: false, texto: 'Ordem desconhecida' })
  assert.deepEqual(m.mandadas, [])
  m.o.aoEstado(estadoDaCaixa())
  const primeira = m.o.pedir(LIGAR)
  assert.deepEqual(await m.o.pedir(PARAR), { ok: false, texto: 'Há uma ordem a ser enviada' })
  assert.equal(m.mandadas.length, 1)
  m.o.aoEstado(estadoDaCaixa({ vez: 101, vezUltima: 100, resultado: RESULTADO.ACEITE, rele: 1 }))
  assert.equal((await primeira).ok, true)
})

test('o cabo da caixa 1 não aceita a ordem: falha logo, sem repetir', async (t) => {
  const m = montar(t)
  m.cabo = false
  assert.deepEqual(await m.o.pedir(LIGAR), { ok: false, texto: 'O cabo da caixa dos instrumentos não aceitou a ordem' })
  t.mock.timers.tick(10 * ESPERA)
  assert.equal(m.mandadas.length, 1)
})

test('a caixa 1 responde que não mandou a ordem: falha logo, com o motivo', async (t) => {
  for (const [resultado, texto] of [
    ['sem-radio', 'O rádio da caixa dos instrumentos está desligado'],
    ['falhou', 'A caixa dos instrumentos não conseguiu mandar a ordem pelo rádio'],
    ['desconhecido', 'A caixa dos instrumentos tem o programa antigo: falta gravá-la'],
    ['fora-dos-limites', 'A caixa dos instrumentos recusou a ordem (fora-dos-limites)']
  ]) {
    const m = montar(t)
    const pedido = m.o.pedir(LIGAR)
    m.o.aoResposta({ tipo: 'resposta', comando: 'ordem', resultado })
    assert.deepEqual(await pedido, { ok: false, texto }, resultado)
    t.mock.timers.reset()
  }
  const m = montar(t)
  const pedido = m.o.pedir(LIGAR)
  m.o.aoResposta({ tipo: 'resposta', comando: 'ordem', resultado: 'enviada' }) // saiu pelo rádio: espera-se pela caixa 2
  m.o.aoResposta({ tipo: 'resposta', comando: 'estado', resultado: 'desconhecido' }) // a resposta a outro comando
  m.o.aoEstado(estadoDaCaixa({ vez: 101, vezUltima: 100, resultado: RESULTADO.ACEITE, rele: 1 }))
  assert.equal((await pedido).ok, true)
})

test('como acabou: o que a caixa 2 diz quando o relé abre fica à vista uns segundos', async (t) => {
  const casos = [
    [LIGAR, FIM.PEGOU, 1380, 'Pegou em 1,4 s', false],
    [LIGAR, FIM.NAO_PEGOU, 8000, 'Não pegou em 8,0 s', true],
    [LIGAR, FIM.SEM_DADOS, 3100, 'Arranque interrompido: a caixa deixou de ver as rotações', true],
    [PARAR, FIM.PAROU, 2250, 'Parado', false],
    [PARAR, FIM.NAO_PAROU, 6000, 'Não parou: usa o STOP do painel', true],
    [PARAR, FIM.DADA, 4000, 'Ordem de parar dada', false]
  ]
  for (const [qual, fim, duracaoMs, texto, ma] of casos) {
    const m = montar(t)
    const pedido = m.o.pedir(qual)
    m.o.aoEstado(estadoDaCaixa({ vez: 101, vezUltima: 100, resultado: RESULTADO.ACEITE, rele: qual, faltaMs: 5000 }))
    await pedido
    assert.equal(m.o.botoes(VIVAS).ultima, null)
    m.o.aoEstado(estadoDaCaixa({ vez: 101, vezUltima: 100, resultado: RESULTADO.ACEITE, rele: 0, fim, duracaoMs, rpm: fim === FIM.PEGOU ? 850 : 0 }))
    const b = m.o.botoes(VIVAS)
    assert.deepEqual([b.ultima, b.ma], [texto, ma])
    assert.equal(b.estado, fim === FIM.PEGOU ? 'Motor a trabalhar' : 'Motor parado')
    t.mock.timers.tick(1000)
    m.o.aoEstado(estadoDaCaixa({ vez: 102, vezUltima: 100, resultado: RESULTADO.ACEITE, fim, duracaoMs })) // os estados seguintes não repetem o aviso
    t.mock.timers.tick(ULTIMA - 1000)
    assert.equal(m.o.botoes(VIVAS).ultima, texto, `fica ${ULTIMA / 1000} s`)
    m.o.aoEstado(estadoDaCaixa({ vez: 103, vezUltima: 100, resultado: RESULTADO.ACEITE, fim, duracaoMs }))
    t.mock.timers.tick(1)
    assert.equal(m.o.botoes(VIVAS).ultima, null)
    t.mock.timers.reset()
  }
})

test('a resposta perdeu-se e o primeiro estado que chega já traz a ordem acabada: aceite e acabada de uma vez', async (t) => {
  const m = montar(t)
  const pedido = m.o.pedir(PARAR)
  m.o.aoEstado(estadoDaCaixa({ vez: 101, vezUltima: 100, resultado: RESULTADO.ACEITE, rele: 0, fim: FIM.PAROU, duracaoMs: 1010 }))
  assert.deepEqual(await pedido, { ok: true, texto: 'A parar…' })
  assert.deepEqual([m.o.botoes(VIVAS).estado, m.o.botoes(VIVAS).ultima], ['Motor parado', 'Parado'])
})

test('o relé abre um instante antes de a caixa dizer como acabou: espera-se pelo estado seguinte', async (t) => {
  const m = montar(t)
  const pedido = m.o.pedir(LIGAR)
  m.o.aoEstado(estadoDaCaixa({ vez: 101, vezUltima: 100, resultado: RESULTADO.ACEITE, rele: 1 }))
  await pedido
  m.o.aoEstado(estadoDaCaixa({ vez: 101, vezUltima: 100, resultado: RESULTADO.ACEITE, rele: 0, fim: FIM.NENHUM }))
  assert.equal(m.o.botoes(VIVAS).ultima, null)
  m.o.aoEstado(estadoDaCaixa({ vez: 101, vezUltima: 100, resultado: RESULTADO.ACEITE, rele: 0, fim: FIM.NAO_PEGOU, duracaoMs: 8000 }))
  assert.equal(m.o.botoes(VIVAS).ultima, 'Não pegou em 8,0 s')
})

test('PARAR passa à frente de um LIGAR a meio; LIGAR não passa à frente de nada', async (t) => {
  const m = montar(t)
  const ligar = m.o.pedir(LIGAR)
  m.o.aoEstado(estadoDaCaixa({ vez: 101, vezUltima: 100, resultado: RESULTADO.ACEITE, rele: 1 }))
  await ligar
  assert.deepEqual([m.o.botoes(VIVAS).ligar, m.o.botoes(VIVAS).parar], [false, true])
  const parar = m.o.pedir(PARAR)
  assert.equal(lerOrdem(m.mandadas[1]).vez, 101)
  m.o.aoEstado(estadoDaCaixa({ vez: 102, vezUltima: 101, resultado: RESULTADO.ACEITE, rele: 2 }))
  assert.deepEqual(await parar, { ok: true, texto: 'A parar…' })
  assert.deepEqual(m.o.botoes(VIVAS), { ligar: false, parar: false, estado: 'A parar…', ultima: null, ma: false, seco: false })
  m.o.aoEstado(estadoDaCaixa({ vez: 102, vezUltima: 101, resultado: RESULTADO.ACEITE, rele: 0, fim: FIM.PAROU, duracaoMs: 1500 }))
  assert.equal(m.o.botoes(VIVAS).ultima, 'Parado')
})

test('um relé fechado por outra via (na bancada, pelo USB da caixa 2): vê-se no estado, sem inventar um resultado', (t) => {
  const { o } = montar(t)
  o.aoEstado(estadoDaCaixa({ rele: 2, seco: true, fim: FIM.PEGOU, duracaoMs: 900 })) // o "fim" é de uma ordem antiga
  assert.deepEqual(o.botoes(VIVAS), { ligar: false, parar: false, estado: 'A parar…', ultima: null, ma: false, seco: true })
  o.aoEstado(estadoDaCaixa({ rele: 0, seco: true, fim: FIM.PEGOU, duracaoMs: 900 }))
  assert.deepEqual(o.botoes(VIVAS), { ligar: true, parar: true, estado: 'Motor parado', ultima: null, ma: false, seco: false })
})

test('não se manda o que a caixa 2 ia recusar: LIGAR sem motor à vista, com ele a trabalhar ou com um relé fechado', async (t) => {
  const m = montar(t)
  m.o.aoEstado(estadoDaCaixa({ motor: false }))
  assert.deepEqual(await m.o.pedir(LIGAR), { ok: false, texto: 'Sem dados do motor (painel desligado?)' })
  m.o.aoEstado(estadoDaCaixa({ rpm: RPM_PARADO + 1 }))
  assert.deepEqual(await m.o.pedir(LIGAR), { ok: false, texto: 'O motor já está a trabalhar' })
  for (const rele of [1, 2]) {
    m.o.aoEstado(estadoDaCaixa({ rele }))
    assert.deepEqual(await m.o.pedir(LIGAR), { ok: false, texto: 'Há uma ordem a decorrer' })
  }
  assert.deepEqual(await m.o.pedir(PARAR), { ok: false, texto: 'Há uma ordem a decorrer' }, 'o relé de parar já está fechado')
  assert.deepEqual(m.mandadas, [])
  assert.equal(m.o.botoes(VIVAS).ultima, null, 'o que nem chegou a sair não fica à vista como a última ordem')
  // PARAR vale sempre: sem motor à vista e com ele a trabalhar
  for (const campos of [{ motor: false }, { rpm: 2400 }]) {
    m.o.aoEstado(estadoDaCaixa(campos))
    const pedido = m.o.pedir(PARAR)
    m.o.aoEstado(estadoDaCaixa({ ...campos, vez: 101, vezUltima: 100, resultado: RESULTADO.ACEITE, rele: 2 }))
    assert.deepEqual(await pedido, { ok: true, texto: 'A parar…' })
    m.o.aoEstado(estadoDaCaixa({ ...campos, vez: 100, vezUltima: 0 }))
  }
  assert.equal(m.mandadas.length, 2)
})

test('uma ordem aceite de que nunca se sabe o fim (a caixa recomeçou a meio): passado o prazo já não se espera por ele', async (t) => {
  const m = montar(t)
  const pedido = m.o.pedir(LIGAR)
  m.o.aoEstado(estadoDaCaixa({ vez: 101, vezUltima: 100, resultado: RESULTADO.ACEITE, rele: 1 }))
  await pedido
  m.o.aoEstado(estadoDaCaixa({ vez: 7 })) // a caixa recomeçou: já não sabe da ordem
  t.mock.timers.tick(CURSO)
  m.o.aoEstado(estadoDaCaixa({ vez: 8 }))
  t.mock.timers.tick(1)
  m.o.aoEstado(estadoDaCaixa({ vez: 8 }))
  // mais tarde fecha-se e abre-se um relé pelo USB da caixa 2: esse fim não é o da nossa ordem
  m.o.aoEstado(estadoDaCaixa({ vez: 8, fim: FIM.PAROU, duracaoMs: 900 }))
  assert.equal(m.o.botoes(VIVAS).ultima, null)
})

test('uma ordem nova tira da vista o resultado da anterior', async (t) => {
  const m = montar(t)
  const primeira = m.o.pedir(LIGAR)
  m.o.aoEstado(estadoDaCaixa({ vez: 101, vezUltima: 100, resultado: RESULTADO.A_TRABALHAR }))
  await primeira
  assert.equal(m.o.botoes(VIVAS).ultima, 'O motor já está a trabalhar')
  const segunda = m.o.pedir(PARAR)
  assert.equal(m.o.botoes(VIVAS).ultima, null)
  m.o.fechar()
  await segunda
})

test('fechar: uma ordem a caminho acaba como falhada e não fica nada marcado', async (t) => {
  const m = montar(t)
  const pedido = m.o.pedir(LIGAR)
  m.o.fechar()
  assert.deepEqual(await pedido, { ok: false, texto: 'O programa das caixas parou' })
  t.mock.timers.tick(10 * ESPERA)
  assert.equal(m.mandadas.length, 1)
})

// --- Os números têm de ser os do programa das caixas -------------------------------------------------
test('os números dos resultados, dos fins e das ordens são os do programa das caixas (arlequin_radio.h)', () => {
  const caixas = path.join(__dirname, '..', '..', 'caixas')
  const radio = fs.readFileSync(path.join(caixas, 'comum', 'src', 'arlequin_radio.h'), 'utf8')
  const tabela = (prefixo) => Object.fromEntries([...radio.matchAll(new RegExp(`const uint8_t ${prefixo}(\\w+) = (\\d+);`, 'g'))].map(m => [m[1], Number(m[2])]))
  assert.deepEqual(tabela('AQ_R_'), RESULTADO)
  assert.deepEqual(tabela('AQ_F_'), FIM)
  assert.deepEqual(tabela('AQ_ORDEM_'), { LIGAR, PARAR, A_SECO })
  const rotacoes = fs.readFileSync(path.join(caixas, 'caixa2', 'rotacoes.h'), 'utf8')
  assert.equal(Number(/const uint16_t ROTACOES_PARADO = (\d+);/.exec(rotacoes)[1]), RPM_PARADO)
  // o texto que se assina é o mesmo dos dois lados
  const chave = fs.readFileSync(path.join(caixas, 'caixa2', 'chave.h'), 'utf8')
  assert.ok(chave.includes('"AQ-ORDEM,1,%u,%lu"'), 'a caixa 2 já não assina o mesmo texto que o portátil (lib/assinatura.js)')
})
