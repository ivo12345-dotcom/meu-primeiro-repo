'use strict'
// A caixa do motor a fingir (lib/caixa2.js): as regras das ordens de LIGAR e PARAR, iguais às da caixa 2
// verdadeira (software/caixas/caixa2/ordens.h e rotacoes.h), e o motor a fingir que lhes obedece.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { criarCaixa2, TEMPOS } = require('../lib/caixa2')
const { criarGerador } = require('../lib/gerador')
const { ler, escrever } = require('../../../signalk-arlequin-caixas/lib/linhas')
const { assinar, camposDaOrdem, LIGAR, PARAR, A_SECO } = require('../../../signalk-arlequin-caixas/lib/assinatura')
const { novasOrdens, RESULTADO: R, FIM: F } = require('../../../signalk-arlequin-caixas/lib/ordens')

const CHAVE = Buffer.from('0f0e0d0c0b0a09080706050403020100', 'hex') // uma chave só destes testes
const OUTRA = Buffer.from('00112233445566778899aabbccddeeff', 'hex')
const sorteDeTeste = () => { let n = 1000; return () => ++n } // as vezes saem 1001, 1002, …
const criar = (o = {}) => criarCaixa2({ chave: CHAVE, sorte: sorteDeTeste(), ...o })
const estadoDe = (c2, t) => ler(c2.estado(t))

// Avança a caixa de 100 em 100 ms, de `de` a `ate` (os dois contam), e devolve os estados que ela disse.
function correr (c2, de, ate) {
  const ditos = []
  for (let t = de; t <= ate; t += 100) ditos.push(...c2.passo(t).linhas.map(ler))
  return ditos
}

// Uma ordem assinada para a vez do momento (ou para a que se der).
function ordenar (c2, qual, t, { chave = CHAVE, vez } = {}) {
  const v = vez ?? estadoDe(c2, t).vez
  const [a, b] = assinar(chave, qual, v)
  return c2.ordem(qual, v, a, b, t)
}

test('o estado: de segundo a segundo, com chave, o painel ligado e o motor parado', () => {
  const c2 = criar()
  const ditos = correr(c2, 100, 3000)
  assert.equal(ditos.length, 3)
  assert.ok(ditos.every(Boolean), 'todas as linhas se leem no portátil')
  assert.deepEqual(ditos[0], { tipo: 'ordens', vez: 1001, vezUltima: 0, resultado: R.NENHUMA, rele: 0, seco: false, fim: F.NENHUM, faltaMs: 0, duracaoMs: 0, chave: true, motor: true, rpm: 0, rssi: -58 })
})

test('LIGAR a seco: o relé fecha, o motor pega e a caixa larga sozinha', () => {
  const c2 = criar()
  correr(c2, 100, 1000)
  assert.equal(ordenar(c2, LIGAR | A_SECO, 1050), R.ACEITE)
  const logo = estadoDe(c2, 1050)
  assert.deepEqual([logo.vezUltima, logo.resultado, logo.rele, logo.seco, logo.faltaMs, logo.fim], [1001, R.ACEITE, LIGAR, true, 8000, F.NENHUM])
  assert.notEqual(logo.vez, 1001, 'cada vez serve para uma ordem só')
  const ditos = correr(c2, 1100, 4000)
  const aMeio = ditos.filter(d => d.rele === LIGAR)
  assert.ok(aMeio.length >= 4, 'com o relé fechado o estado sai de quarto em quarto de segundo')
  assert.ok(aMeio.every(d => d.rpm < TEMPOS.RPM_PEGOU), 'enquanto o motor de arranque o roda, ainda não pegou')
  const fim = ditos.find(d => d.fim !== F.NENHUM)
  assert.deepEqual([fim.fim, fim.rele, fim.seco], [F.PEGOU, 0, true])
  assert.ok(fim.duracaoMs >= 1300 && fim.duracaoMs <= 1700, `pegou em ${fim.duracaoMs} ms`)
  assert.deepEqual([ditos.at(-1).motor, ditos.at(-1).rpm], [true, 850], 'fica ao ralenti')
})

test('PARAR a seco: as rotações caem e a caixa larga um segundo depois de chegarem a zero', () => {
  const c2 = criar({ aTrabalhar: true })
  correr(c2, 100, 1000)
  assert.equal(estadoDe(c2, 1000).rpm, 850)
  assert.equal(ordenar(c2, PARAR | A_SECO, 1050), R.ACEITE)
  assert.deepEqual([estadoDe(c2, 1050).rele, estadoDe(c2, 1050).faltaMs], [PARAR, 6000])
  const ditos = correr(c2, 1100, 5000)
  const fim = ditos.find(d => d.fim !== F.NENHUM)
  assert.deepEqual([fim.fim, fim.rele, fim.rpm], [F.PAROU, 0, 0])
  assert.ok(fim.duracaoMs >= 2400 && fim.duracaoMs <= 2800, `parou em ${fim.duracaoMs} ms`)
})

test('uma ordem a valer é recusada: a caixa finge o motor e só aceita ordens a seco', () => {
  const c2 = criar()
  correr(c2, 100, 1000)
  assert.equal(ordenar(c2, LIGAR, 1050), R.A_FINGIR)
  assert.equal(ordenar(c2, PARAR, 1060), R.A_FINGIR)
  assert.equal(estadoDe(c2, 1070).rele, 0)
})

test('a assinatura de outra chave não vale, e gasta a vez', () => {
  const c2 = criar()
  correr(c2, 100, 1000)
  assert.equal(ordenar(c2, LIGAR | A_SECO, 1050, { chave: OUTRA }), R.ASSINATURA)
  const e = estadoDe(c2, 1050)
  assert.deepEqual([e.vezUltima, e.resultado, e.rele], [1001, R.ASSINATURA, 0])
  assert.notEqual(e.vez, 1001)
})

test('uma ordem com a vez de outra altura não vale, e a vez do momento fica como estava', () => {
  const c2 = criar()
  correr(c2, 100, 1000)
  assert.equal(ordenar(c2, LIGAR | A_SECO, 1050, { vez: 777 }), R.VEZ)
  const e = estadoDe(c2, 1050)
  assert.deepEqual([e.vez, e.vezUltima, e.resultado, e.rele], [1001, 777, R.VEZ, 0])
})

test('a segunda cópia de uma ordem já tratada não é ordem nova: só se repete a resposta', () => {
  const c2 = criar()
  correr(c2, 100, 1000)
  const [a, b] = assinar(CHAVE, PARAR | A_SECO, 1001)
  assert.equal(c2.ordem(PARAR | A_SECO, 1001, a, b, 1050), R.ACEITE)
  correr(c2, 1100, 1500)
  assert.equal(c2.ordem(PARAR | A_SECO, 1001, a, b, 1550), R.ACEITE)
  assert.equal(estadoDe(c2, 1550).faltaMs, 5500, 'o tempo do relé não recomeçou')
})

test('sem chave não se obedece a nada, e o estado di-lo', () => {
  const c2 = criar({ chave: null })
  correr(c2, 100, 1000)
  assert.equal(estadoDe(c2, 1000).chave, false)
  assert.equal(ordenar(c2, PARAR | A_SECO, 1050), R.SEM_CHAVE)
})

test('o que não é LIGAR nem PARAR fica fora dos limites', () => {
  const c2 = criar()
  correr(c2, 100, 1000)
  assert.equal(ordenar(c2, 3 | A_SECO, 1050), R.FORA_DOS_LIMITES)
  assert.equal(ordenar(c2, 0, 1060), R.FORA_DOS_LIMITES)
})

test('LIGAR com o motor a trabalhar é recusado', () => {
  const c2 = criar({ aTrabalhar: true })
  correr(c2, 100, 1000)
  assert.equal(ordenar(c2, LIGAR | A_SECO, 1050), R.A_TRABALHAR)
})

test('com o painel desligado: LIGAR é recusado; PARAR vale 4 s e acaba como "ordem dada"', () => {
  const c2 = criar({ painel: false })
  const antes = correr(c2, 100, 1000)
  assert.deepEqual([antes[0].motor, antes[0].rpm], [false, 0])
  assert.equal(ordenar(c2, LIGAR | A_SECO, 1050), R.SEM_MOTOR)
  assert.equal(ordenar(c2, PARAR | A_SECO, 1060), R.ACEITE)
  assert.equal(estadoDe(c2, 1060).faltaMs, 4000)
  const fim = correr(c2, 1100, 6000).find(d => d.fim !== F.NENHUM)
  assert.deepEqual([fim.fim, fim.rele], [F.DADA, 0])
  assert.ok(fim.duracaoMs >= 4000 && fim.duracaoMs <= 4200, String(fim.duracaoMs))
})

test('PARAR passa à frente de um LIGAR a meio; um segundo PARAR por cima é "ocupada"', () => {
  const c2 = criar()
  correr(c2, 100, 1000)
  assert.equal(ordenar(c2, LIGAR | A_SECO, 1050), R.ACEITE)
  correr(c2, 1100, 1500)
  assert.equal(ordenar(c2, LIGAR | A_SECO, 1520), R.OCUPADA)
  assert.equal(ordenar(c2, PARAR | A_SECO, 1550), R.ACEITE)
  assert.equal(estadoDe(c2, 1550).rele, PARAR)
  assert.equal(ordenar(c2, PARAR | A_SECO, 1560), R.OCUPADA)
  const ditos = correr(c2, 1600, 5000)
  assert.equal(ditos.find(d => d.fim !== F.NENHUM).fim, F.PAROU)
  assert.equal(ditos.at(-1).rpm, 0, 'o arranque interrompido não deixou o motor a trabalhar')
})

test('um motor que não pega: o relé abre ao fim de 8 s', () => {
  const c2 = criar({ pega: false })
  correr(c2, 100, 1000)
  assert.equal(ordenar(c2, LIGAR | A_SECO, 1050), R.ACEITE)
  const fim = correr(c2, 1100, 10000).find(d => d.fim !== F.NENHUM)
  assert.deepEqual([fim.fim, fim.rele], [F.NAO_PEGOU, 0])
  assert.ok(fim.duracaoMs >= 8000 && fim.duracaoMs <= 8200, String(fim.duracaoMs))
})

test('a vez muda sozinha de 10 em 10 s', () => {
  const c2 = criar()
  const ditos = correr(c2, 100, 21000)
  assert.deepEqual([...new Set(ditos.map(d => d.vez))], [1001, 1002, 1003])
  assert.equal(ordenar(c2, PARAR | A_SECO, 21050, { vez: 1001 }), R.VEZ, 'uma ordem assinada para uma vez antiga já não vale')
})

test('o programa automático (parado um minuto, a trabalhar outro) vale até à primeira ordem', () => {
  const c2 = criar({ ciclo: 120, rpmCruzeiro: 2100 })
  assert.equal(c2.passo(59900).rpm, 0)
  assert.equal(c2.passo(60000).rpm, 2100)
  assert.equal(c2.passo(119900).rpm, 2100)
  assert.equal(c2.passo(120000).rpm, 0)
  assert.equal(c2.passo(180000).rpm, 2100)
  // chegou uma ordem (mesmo recusada): daqui em diante o motor só faz o que lhe mandarem
  assert.equal(ordenar(c2, LIGAR | A_SECO, 180050), R.A_TRABALHAR)
  assert.equal(c2.passo(240000).rpm, 2100, 'já não se desliga sozinho')
})

test('os tempos e os limites são os da caixa 2 verdadeira', () => {
  const pasta = path.join(__dirname, '..', '..', '..', 'caixas', 'caixa2')
  const fonte = fs.readFileSync(path.join(pasta, 'ordens.h'), 'utf8') + fs.readFileSync(path.join(pasta, 'rotacoes.h'), 'utf8') + fs.readFileSync(path.join(pasta, 'caixa2.ino'), 'utf8')
  const daCaixa = (nome) => {
    const m = new RegExp(`const uint(?:16|32)_t ${nome} = (\\d+)`).exec(fonte)
    assert.ok(m, `não achei ${nome} no programa da caixa 2`)
    return Number(m[1])
  }
  const pares = {
    LIGAR_MS: 'ORDEM_LIGAR_MS',
    PARAR_MS: 'ORDEM_PARAR_MS',
    PARAR_SEM_DADOS_MS: 'ORDEM_PARAR_SEM_DADOS_MS',
    PEGOU_MS: 'ORDEM_PEGOU_MS',
    PARADO_MS: 'ORDEM_PARADO_MS',
    VEZ_MS: 'ORDEM_VEZ_MS',
    FRESCAS_MS: 'ROTACOES_FRESCAS_MS',
    RPM_PEGOU: 'ROTACOES_PEGOU',
    RPM_PARADO: 'ROTACOES_PARADO',
    ESTADO_MS: 'ESTADO_MS',
    ESTADO_COM_RELE_MS: 'ESTADO_COM_RELE_MS',
    ESTADO_INTERVALO_MS: 'ESTADO_INTERVALO_MS'
  }
  assert.deepEqual(Object.keys(TEMPOS).sort(), Object.keys(pares).sort(), 'todos os tempos daqui têm par na caixa verdadeira')
  for (const [aqui, la] of Object.entries(pares)) assert.equal(TEMPOS[aqui], daCaixa(la), `${aqui} / ${la}`)
})

// ---------- pela caixa a fingir inteira (lib/gerador.js) ----------

test('gerador: o estado das ordens e as rotações do motor parado saem com as outras linhas', () => {
  const g = criarGerador({ chave: CHAVE, sorte: sorteDeTeste() })
  const linhas = []
  for (let ms = 100; ms <= 10000; ms += 100) linhas.push(...g.linhas(ms))
  const lidas = linhas.map(ler)
  assert.ok(lidas.every(Boolean), linhas[lidas.indexOf(null)])
  const estados = lidas.filter(l => l.tipo === 'ordens')
  // um por segundo com a primeira vez e, aos 10 s certos, mais um: o da vez que mudou sozinha
  assert.deepEqual(estados.map(e => e.vez), [...Array(10).fill(1001), 1002])
  assert.ok(estados.every(e => e.chave && e.motor && e.rpm === 0 && e.rele === 0))
  assert.deepEqual(g.motor(), { painel: true, rpm: 0 })
  // as rotações saem 10 vezes por segundo, como as manda o motor verdadeiro; o resto uma vez por segundo
  const pgn = (l) => (l.id >>> 8) & 0x3FFFF
  const motor = lidas.filter(l => l.tipo === 'motor')
  assert.equal(motor.filter(l => pgn(l) === 61444).length, 100)
  assert.equal(motor.filter(l => pgn(l) === 65262).length, 10)
})

test('gerador: com o painel desligado não sai trama nenhuma do motor, e a caixa 2 diz que não o vê', () => {
  const g = criarGerador({ chave: CHAVE, sorte: sorteDeTeste(), painel: false })
  const lidas = []
  for (let ms = 100; ms <= 62000; ms += 100) lidas.push(...g.linhas(ms).map(ler))
  assert.equal(lidas.filter(l => l.tipo === 'motor').length, 0)
  assert.ok(lidas.filter(l => l.tipo === 'ordens').every(e => e.motor === false && e.rpm === 0))
  assert.equal(lidas.filter(l => l.tipo === 'batimento' && l.caixa === 2).length, 62, 'a caixa do motor continua a dar sinal de vida')
  assert.deepEqual(g.motor(), { painel: false, rpm: 0 })
})

test('gerador: um motor que não pega dá "Não pegou" ao fim de 8 s', () => {
  const g = criarGerador({ chave: CHAVE, sorte: sorteDeTeste(), pega: false })
  g.linhas(1000)
  g.comando(escrever('C', ['ordem', ...camposDaOrdem(CHAVE, LIGAR | A_SECO, 1001)]), 1050)
  const estados = []
  for (let ms = 1100; ms <= 10000; ms += 100) estados.push(...g.linhas(ms).map(ler).filter(l => l.tipo === 'ordens'))
  const fim = estados.find(e => e.fim !== F.NENHUM)
  assert.deepEqual([fim.fim, fim.rele], [F.NAO_PEGOU, 0])
})

test('gerador: sem a caixa 2 não há estado das ordens; sem chave, a caixa diz que não a tem', () => {
  const tudo = (o) => { const g = criarGerador({ sorte: sorteDeTeste(), ...o }); const l = []; for (let ms = 100; ms <= 3000; ms += 100) l.push(...g.linhas(ms)); return l.map(ler) }
  assert.equal(tudo({ chave: CHAVE, semCaixa2: true }).filter(l => l.tipo === 'ordens').length, 0)
  const semChave = tudo({}).filter(l => l.tipo === 'ordens')
  assert.ok(semChave.length >= 3 && semChave.every(e => e.chave === false))
})

test('gerador: o comando "ordem" responde como a caixa 1 e a caixa 2 diz logo o que fez', () => {
  const g = criarGerador({ chave: CHAVE, sorte: sorteDeTeste() })
  g.linhas(1000)
  const resposta = g.comando(escrever('C', ['ordem', ...camposDaOrdem(CHAVE, PARAR | A_SECO, 1001)]), 1050)
  assert.equal(resposta[0], escrever('R', ['ordem', 'enviada']))
  const e = ler(resposta[1])
  assert.deepEqual([e.tipo, e.vezUltima, e.resultado, e.rele, e.seco], ['ordens', 1001, R.ACEITE, PARAR, true])
  // campos a menos, um comando que a caixa não conhece, uma soma errada e lixo
  assert.deepEqual(g.comando(escrever('C', ['ordem', 1, 2]), 1060), [escrever('R', ['ordem', 'desconhecido'])])
  assert.deepEqual(g.comando(escrever('C', ['ordem', 300, 1, 2, 3]), 1065), [escrever('R', ['ordem', 'fora-dos-limites'])])
  assert.deepEqual(g.comando(escrever('C', ['versao']), 1070), [escrever('R', ['versao', 'desconhecido'])])
  assert.deepEqual(g.comando('$AQC,ordem,1,2,3,4*00', 1080), [])
  assert.deepEqual(g.comando('lixo', 1090), [])
})

test('gerador: quem der um aoOrdem fica a saber o que a caixa 2 respondeu a cada ordem, mesmo coladas', () => {
  const vistas = []
  const g = criarGerador({ chave: CHAVE, sorte: sorteDeTeste(), aoOrdem: (qual, resultado) => vistas.push([qual, resultado]) })
  g.linhas(1100) // acabou de sair um estado: o seguinte só pode sair 50 ms depois
  const primeira = g.comando(escrever('C', ['ordem', ...camposDaOrdem(CHAVE, PARAR | A_SECO, 1001)]), 1110)
  assert.deepEqual(primeira, [escrever('R', ['ordem', 'enviada'])], 'o estado fica para a volta seguinte')
  g.comando(escrever('C', ['ordem', ...camposDaOrdem(OUTRA, LIGAR | A_SECO, 1002)]), 1120)
  g.comando(escrever('C', ['ordem', 300, 1, 2, 3]), 1130) // esta nem sai da caixa 1
  assert.deepEqual(vistas, [[PARAR | A_SECO, R.ACEITE], [LIGAR | A_SECO, R.ASSINATURA]])
  const depois = g.linhas(1200).map(ler).filter(l => l.tipo === 'ordens')
  assert.deepEqual(depois.map(e => [e.vezUltima, e.resultado, e.rele]), [[1002, R.ASSINATURA, PARAR]])
})

test('gerador: sem a caixa 2, a caixa 1 manda a ordem para o ar e ninguém responde', () => {
  const g = criarGerador({ chave: CHAVE, sorte: sorteDeTeste(), semCaixa2: true })
  g.linhas(1000)
  assert.deepEqual(g.comando(escrever('C', ['ordem', ...camposDaOrdem(CHAVE, PARAR | A_SECO, 1001)]), 1050), [escrever('R', ['ordem', 'enviada'])])
})

test('do pedido ao "Pegou": as ordens do plugin das caixas valem na caixa a fingir', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 })
  const g = criarGerador({ chave: CHAVE, sorte: sorteDeTeste() })
  const fila = [] // o "cabo": o que a caixa responde chega ao portátil na volta seguinte
  const ordens = novasOrdens({ mandar: (linha) => { fila.push(...g.comando(linha, Date.now())); return true }, chave: () => CHAVE })
  const entregar = (linha) => {
    const l = ler(linha)
    if (l && l.tipo === 'ordens') ordens.aoEstado(l)
    else if (l && l.tipo === 'resposta') ordens.aoResposta(l)
  }
  const andar = (ms) => {
    for (let i = 0; i < ms / 100; i++) {
      t.mock.timers.tick(100)
      for (const l of [...fila.splice(0), ...g.linhas(Date.now())]) entregar(l)
    }
  }
  const botoes = () => ordens.botoes({ caixa1: true, caixa2: true })
  andar(2000)
  assert.deepEqual(botoes(), { ligar: true, parar: true, estado: 'Motor parado', ultima: null, ma: false, seco: false })

  let pedido = ordens.pedir(LIGAR, { seco: true })
  andar(200)
  assert.deepEqual(await pedido, { ok: true, texto: 'A dar ao arranque…' })
  assert.deepEqual([botoes().estado, botoes().ligar, botoes().parar, botoes().seco], ['A dar ao arranque…', false, true, true])
  andar(3000)
  assert.equal(botoes().estado, 'Motor a trabalhar')
  assert.match(botoes().ultima, /^Pegou em 1,\d s \(a seco\)$/)
  assert.equal(botoes().ma, false)

  pedido = ordens.pedir(PARAR, { seco: true })
  andar(200)
  assert.deepEqual(await pedido, { ok: true, texto: 'A parar…' })
  andar(4000)
  assert.deepEqual([botoes().estado, botoes().ultima, botoes().ma], ['Motor parado', 'Parado (a seco)', false])

  // a valer, a caixa a fingir recusa: nenhum relé a fingir mexe sem a ordem dizer que é a seco
  pedido = ordens.pedir(LIGAR)
  andar(200)
  assert.deepEqual(await pedido, { ok: false, texto: 'A caixa do motor está a fingir o motor: só aceita ordens a seco' })
  ordens.fechar()
})
