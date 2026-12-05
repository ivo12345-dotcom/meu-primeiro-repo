'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const net = require('node:net')
const os = require('node:os')
const path = require('node:path')
const { abrirFonte, novaVez, pedirSerialport, RELIGAR, PROVA, CALADA, LARGAR } = require('../lib/fonte')
const { escrever } = require('../lib/linhas')
const { portasAFingir, relogios, assentar, passar, cair } = require('./apoio')

const batimento = (caixa) => escrever('B', [caixa, 1000, '0.1.0', 0, caixa === 1 ? 0 : -60, 0])

// Uma fonte numa porta de nome fixo, com os relógios do teste.
function fixa (t, opcoes = {}) {
  relogios(t)
  const f = portasAFingir(opcoes)
  const linhas = []
  const estados = []
  const fonte = abrirFonte({
    porta: opcoes.porta || 'COM7',
    aoLinha: l => linhas.push(l),
    aoEstado: e => estados.push(e),
    deps: { SerialPort: f.SerialPort }
  })
  return { f, linhas, estados, fonte }
}

test('os tempos da fonte', () => {
  assert.equal(RELIGAR, 3000)
  assert.equal(PROVA, 3000)
  assert.equal(CALADA, 10000)
  assert.equal(LARGAR, 2000)
})

test('linhas partidas em bocados e com \\r\\n chegam inteiras', async (t) => {
  const { f, linhas, fonte } = fixa(t)
  await assentar()
  const p = f.criadas[0]
  // hupcl: false deixa em repouso a linha que, ligada, reiniciava a placa ou a prendia no modo de gravação
  assert.deepEqual(p.opcoes, { path: 'COM7', baudRate: 460800, autoOpen: false, hupcl: false })
  p.emit('data', Buffer.from('$AQL,1,2'))
  assert.deepEqual(linhas, [])
  p.emit('data', Buffer.from(',3*hh\r\n$AQ'))
  assert.deepEqual(linhas, ['$AQL,1,2,3*hh'])
  p.emit('data', Buffer.from('B\n\n\r\nfim\n'))
  assert.deepEqual(linhas, ['$AQL,1,2,3*hh', '$AQB', 'fim']) // as linhas vazias não contam
  fonte.fechar()
})

test('Review Focus 4: uma linha com mais de 200 caracteres deita-se fora', async (t) => {
  const { f, linhas, fonte } = fixa(t)
  await assentar()
  const p = f.criadas[0]
  p.emit('data', Buffer.from('x'.repeat(150)))
  p.emit('data', Buffer.from('y'.repeat(150))) // 300 sem fim de linha
  p.emit('data', Buffer.from('zzz'))
  p.emit('data', Buffer.from('\nola\n'))
  assert.deepEqual(linhas, ['ola'])
  p.emit('data', Buffer.from('a'.repeat(200) + '\r\n' + 'b'.repeat(201) + '\n'))
  assert.deepEqual(linhas, ['ola', 'a'.repeat(200)]) // 200 ainda passa, 201 já não
  fonte.fechar()
})

test('Review Focus 1: a porta fecha a meio de uma linha', async (t) => {
  const { f, linhas, estados, fonte } = fixa(t)
  await assentar()
  f.criadas[0].emit('data', Buffer.from('$AQL,1,'))
  cair(f.criadas[0])
  assert.deepEqual(estados.at(-1), { aberta: false, nome: 'COM7', motivo: 'o cabo USB saiu ou a placa desligou-se' })
  t.mock.timers.tick(2999)
  await assentar()
  assert.equal(f.criadas.length, 1) // ainda não passaram os 3 s
  t.mock.timers.tick(1)
  await assentar()
  assert.equal(f.criadas.length, 2)
  f.criadas[1].emit('data', Buffer.from('2,3*hh\n'))
  assert.deepEqual(linhas, ['2,3*hh']) // nunca '$AQL,1,2,3*hh': o que ficou a meio antes do fecho deitou-se fora
  assert.deepEqual(estados.map(e => e.aberta), [true, false, true])
  fonte.fechar()
})

test('o fechar() cancela a religação e cala a fonte', async (t) => {
  const { f, linhas, estados, fonte } = fixa(t)
  await assentar()
  cair(f.criadas[0])
  fonte.fechar()
  t.mock.timers.tick(10000)
  await assentar()
  assert.equal(f.criadas.length, 1)
  assert.equal(estados.length, 2)

  // com a porta aberta: fecha-a, e o que ela ainda disser já não chega a ninguém
  const outra = fixa(t)
  await assentar()
  const p = outra.f.criadas[0]
  outra.fonte.fechar()
  p.emit('data', Buffer.from('tarde\n'))
  await assentar()
  t.mock.timers.tick(10000)
  await assentar()
  assert.equal(p.isOpen, false)
  assert.deepEqual(outra.linhas, [])
  assert.deepEqual(outra.estados, [{ aberta: true, nome: 'COM7' }])
  assert.equal(outra.f.criadas.length, 1)
  assert.deepEqual(linhas, [])
})

test('a porta não abre: diz porquê, por palavras que digam o que fazer, e volta a tentar', async (t) => {
  const { f, estados, fonte } = fixa(t, { naoAbrem: { COM7: 'Opening COM7: File not found' } })
  await assentar()
  assert.deepEqual(estados, [{ aberta: false, nome: 'COM7', motivo: 'não existe (o cabo USB está ligado?)' }])
  f.naoAbrem.COM7 = 'Opening COM7: Access denied'
  t.mock.timers.tick(3000)
  await assentar()
  assert.equal(f.criadas.length, 2)
  assert.deepEqual(estados.at(-1), { aberta: false, nome: 'COM7', motivo: 'está ocupada por outro programa' })
  f.naoAbrem.COM7 = 'Unknown error code 31'
  t.mock.timers.tick(3000)
  await assentar()
  assert.deepEqual(estados.at(-1), { aberta: false, nome: 'COM7', motivo: 'Unknown error code 31' })
  delete f.naoAbrem.COM7
  t.mock.timers.tick(3000)
  await assentar()
  assert.deepEqual(estados.at(-1), { aberta: true, nome: 'COM7' })
  fonte.fechar()
})

test('um erro seguido do fecho conta uma vez só: uma religação, um aviso', async (t) => {
  const { f, estados, fonte } = fixa(t)
  await assentar()
  const p = f.criadas[0]
  p.emit('error', new Error('Reading from COM port (ReadIOCompletion): Operation aborted'))
  cair(p)
  p.emit('error', new Error('outra vez'))
  t.mock.timers.tick(3000)
  await assentar()
  assert.equal(f.criadas.length, 2)
  assert.deepEqual(estados.map(e => e.aberta), [true, false, true])
  fonte.fechar()
})

test('Review Focus 5: uma porta aberta mas calada há 10 s fecha-se e abre-se de novo', async (t) => {
  const { f, estados, fonte } = fixa(t)
  await assentar()
  t.mock.timers.tick(9000)
  f.criadas[0].emit('data', Buffer.from('x')) // um byte chega para a dar por viva
  t.mock.timers.tick(9000)
  await assentar()
  assert.equal(f.criadas.length, 1)
  assert.equal(f.criadas[0].isOpen, true)
  t.mock.timers.tick(1000) // 10 s sem nada
  await assentar()
  assert.equal(f.criadas[0].isOpen, false)
  assert.deepEqual(estados.at(-1), { aberta: false, nome: 'COM7', motivo: 'aberta mas calada há 10 s' })
  t.mock.timers.tick(3000)
  await assentar()
  assert.equal(f.criadas.length, 2)
  assert.deepEqual(estados.at(-1), { aberta: true, nome: 'COM7' })
  fonte.fechar()
})

// --- porta 'auto' --------------------------------------------------------------------------------

function automatica (t, opcoes) {
  relogios(t)
  const f = portasAFingir(opcoes)
  const linhas = []
  const estados = []
  const fonte = abrirFonte({ porta: 'auto', aoLinha: l => linhas.push(l), aoEstado: e => estados.push(e), deps: { SerialPort: f.SerialPort } })
  return { f, linhas, estados, fonte }
}

test('Review Focus 2: auto escolhe a porta da caixa 1', async (t) => {
  const { f, linhas, estados, fonte } = automatica(t, {
    lista: [
      { path: 'COM3', vendorId: '046D' }, // um rato
      { path: 'COM9', vendorId: '10C4' },
      { path: 'COM5', vendorId: '10c4' },
      { path: 'COM8', vendorId: '1A86' },
      { path: 'COM1' } // uma porta da própria máquina, sem fabricante
    ],
    aoAbrir: {
      COM5: p => p.emit('data', Buffer.from('\x00\xffrst:0x1 (POWERON_RESET)\r\nlixo\r\n')),
      COM8: p => p.emit('data', Buffer.from(batimento(2) + '\n')),
      COM9: p => p.emit('data', Buffer.from('$AQL,1,2,3*00\n' + batimento(1) + '\n$AQL,123500,5210,38462*48\n'))
    }
  })
  await passar(t, 3000, 2)
  assert.deepEqual(f.criadas.map(p => p.path), ['COM5', 'COM8', 'COM9']) // por ordem do nome; a COM3 e a COM1 nunca
  assert.deepEqual(f.criadas.filter(p => p.isOpen).map(p => p.path), ['COM9'])
  assert.deepEqual(estados, [{ aberta: true, nome: 'COM9' }])
  // as linhas contam a partir do batimento que a confirmou; as das outras portas nunca
  assert.deepEqual(linhas, [batimento(1), '$AQL,123500,5210,38462*48'])
  f.criadas[2].emit('data', Buffer.from('$AQL,124000,5215,38000*00\n'))
  assert.equal(linhas.length, 3)
  fonte.fechar()
  await assentar()
  assert.equal(f.criadas[2].isOpen, false)
})

// Revisão final das caixas (23/11/2026): a caixa 1 passa pelo seu próprio cabo o batimento da caixa 2,
// que lhe chega pelo rádio. A procura desistia da porta ao ler um batimento que não fosse da caixa 1:
// com as duas caixas a funcionar, achar a caixa 1 ficava à sorte de qual dos dois batimentos chegava
// primeiro, e podia falhar muitas vezes seguidas.
test('auto: o batimento da caixa 2 que a caixa 1 retransmite não faz desistir da porta dela', async (t) => {
  const { f, linhas, estados, fonte } = automatica(t, {
    lista: [{ path: 'COM3', vendorId: '10C4' }],
    aoAbrir: { COM3: p => p.emit('data', Buffer.from(batimento(2) + '\n(12.345678) can1 0CF00400#FFFFFF004BFFFFFF*2E\n')) }
  })
  await passar(t, 400, 1) // aberta; o primeiro batimento que chegou foi o da caixa 2, vindo pelo rádio
  assert.equal(f.criadas[0].isOpen, true, 'a porta fica aberta, à espera do batimento da caixa 1')
  assert.deepEqual(estados, [])
  f.criadas[0].emit('data', Buffer.from(batimento(1) + '\n$AQL,123500,5210,38462*48\n'))
  await assentar()
  assert.deepEqual(f.criadas.map(p => p.path), ['COM3']) // uma abertura só
  assert.deepEqual(estados, [{ aberta: true, nome: 'COM3' }])
  // as linhas contam a partir do batimento da caixa 1: antes dele não se sabe se ela finge
  assert.deepEqual(linhas, [batimento(1), '$AQL,123500,5210,38462*48'])
  fonte.fechar()
})

// A porta da própria caixa 2 (ligada por USB só para ter corrente) só dá o batimento dela: larga-se no
// fim do prazo da prova, e a procura segue para a porta seguinte.
test('auto: uma porta que só dá o batimento da caixa 2 larga-se ao fim do prazo, e a seguinte é provada', async (t) => {
  const { f, estados, fonte } = automatica(t, {
    lista: [{ path: 'COM5', vendorId: '10C4' }, { path: 'COM6', vendorId: '10C4' }],
    aoAbrir: {
      COM5: p => p.emit('data', Buffer.from(batimento(2) + '\n')),
      COM6: p => p.emit('data', Buffer.from(batimento(1) + '\n'))
    }
  })
  await passar(t, 2900, 1)
  assert.deepEqual(f.criadas.map(p => p.path), ['COM5']) // ainda dentro do prazo: pode ser a caixa 1 a retransmitir
  await passar(t, 100, 1)
  assert.deepEqual(f.criadas.map(p => p.path), ['COM5', 'COM6'])
  assert.equal(f.criadas[0].isOpen, false)
  assert.deepEqual(estados, [{ aberta: true, nome: 'COM6' }])
  fonte.fechar()
})

test('Review Focus 2: a porta muda de número: perde-a, procura outra vez e encontra-a', async (t) => {
  const { f, linhas, estados, fonte } = automatica(t, {
    lista: [{ path: 'COM9', vendorId: '10C4' }],
    aoAbrir: { COM9: p => p.emit('data', Buffer.from(batimento(1) + '\n')) }
  })
  await passar(t, 0, 1)
  assert.deepEqual(estados, [{ aberta: true, nome: 'COM9' }])
  cair(f.criadas[0])
  f.lista.splice(0, 1, { path: 'COM12', vendorId: '10C4' }, { path: 'COM4', vendorId: '10C4' })
  f.aoAbrir.COM12 = p => p.emit('data', Buffer.from(batimento(1) + '\n'))
  await passar(t, 3000, 2)
  assert.deepEqual(f.criadas.map(p => p.path), ['COM9', 'COM4', 'COM12']) // a 4 antes da 12: pelo número, não pelas letras
  assert.deepEqual(estados, [
    { aberta: true, nome: 'COM9' },
    { aberta: false, nome: 'COM9', motivo: 'o cabo USB saiu ou a placa desligou-se' },
    { aberta: true, nome: 'COM12' }
  ])
  assert.deepEqual(linhas, [batimento(1), batimento(1)])
  fonte.fechar()
})

test('auto sem nenhuma caixa: diz as portas que viu e volta a tentar', async (t) => {
  const { f, linhas, estados, fonte } = automatica(t, {
    lista: [{ path: 'COM5', vendorId: '10c4' }],
    aoAbrir: { COM5: p => p.emit('data', Buffer.from('lixo\r\n')) }
  })
  await passar(t, 3000, 1)
  assert.deepEqual(estados, [{ aberta: false, nome: 'auto', motivo: 'nenhuma porta com a caixa 1 (vistas: COM5)' }])
  assert.equal(f.criadas[0].isOpen, false)
  assert.equal(f.listagens(), 1)
  await passar(t, 3000, 1)
  assert.equal(f.listagens(), 2)
  assert.deepEqual(linhas, [])
  fonte.fechar()

  const vazia = automatica(t, { lista: [] })
  await passar(t, 0, 1)
  assert.deepEqual(vazia.estados, [{ aberta: false, nome: 'auto', motivo: 'nenhuma porta com a caixa 1 (vistas: nenhuma)' }])
  vazia.fonte.fechar()
  t.mock.timers.tick(10000)
  await assentar()
  assert.equal(vazia.f.listagens(), 1) // fechada, não procura mais
})

test('auto: se não se conseguem ver as portas, diz e volta a tentar', async (t) => {
  const { f, estados, fonte } = automatica(t, { lista: [], falhaDaLista: 'sem acesso' })
  await passar(t, 0, 1)
  assert.deepEqual(estados, [{ aberta: false, nome: 'auto', motivo: 'não se conseguem ver as portas: sem acesso' }])
  f.estado.falhaDaLista = null
  await passar(t, 3000, 1)
  assert.equal(f.listagens(), 2)
  fonte.fechar()
})

test('auto: o fechar() a meio de uma prova larga a porta e não procura mais', async (t) => {
  const { f, estados, fonte } = automatica(t, {
    lista: [{ path: 'COM5', vendorId: '10C4' }, { path: 'COM6', vendorId: '10C4' }]
  })
  await passar(t, 1000, 1) // a COM5 aberta, à espera do batimento
  assert.equal(f.criadas[0].isOpen, true)
  fonte.fechar()
  await passar(t, 10000, 2)
  assert.deepEqual(f.criadas.map(p => p.path), ['COM5'])
  assert.equal(f.criadas[0].isOpen, false)
  assert.deepEqual(estados, [])
})

// --- TCP (a caixa a fingir) ----------------------------------------------------------------------

async function esperar (condicao, ms = 3000) {
  const fim = Date.now() + ms
  while (!condicao()) {
    if (Date.now() > fim) throw new Error('esperei de mais')
    await new Promise(resolve => setTimeout(resolve, 5))
  }
}

test('tcp: liga, recebe linhas e religa quando o outro lado fecha', async () => {
  const ligacoes = []
  const servidor = net.createServer((s) => {
    ligacoes.push(s)
    s.on('error', () => {})
    s.write(`linha ${ligacoes.length}\r\nmeia`)
    if (ligacoes.length === 1) setTimeout(() => s.destroy(), 20)
  })
  await new Promise(resolve => servidor.listen(0, '127.0.0.1', resolve))
  const nome = `tcp://127.0.0.1:${servidor.address().port}`
  const linhas = []
  const estados = []
  const fonte = abrirFonte({ porta: nome, aoLinha: l => linhas.push(l), aoEstado: e => estados.push(e), deps: { religar: 50 } })
  try {
    await esperar(() => ligacoes.length === 2 && linhas.length === 2)
    assert.deepEqual(linhas, ['linha 1', 'linha 2']) // a "meia" da primeira ligação não se cola à segunda
    assert.deepEqual(estados.map(e => e.aberta), [true, false, true])
    assert.deepEqual(estados[0], { aberta: true, nome })
    assert.equal(estados[1].nome, nome)
  } finally {
    fonte.fechar()
    for (const s of ligacoes) s.destroy()
    await new Promise(resolve => servidor.close(resolve))
  }
})

test('tcp: sem ninguém do outro lado, diz e volta a tentar; um endereço mal escrito diz-se uma vez', async () => {
  // uma porta livre: abre-se, vê-se o número e fecha-se
  const livre = await new Promise(resolve => {
    const s = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address()
      s.close(() => resolve(port))
    })
  })
  const estados = []
  const fonte = abrirFonte({ porta: `tcp://127.0.0.1:${livre}`, aoLinha: () => {}, aoEstado: e => estados.push(e), deps: { religar: 20 } })
  try {
    await esperar(() => estados.length >= 2)
    assert.equal(estados[0].aberta, false)
    assert.match(estados[0].motivo, /ECONNREFUSED/)
  } finally {
    fonte.fechar()
  }

  const mal = []
  const outra = abrirFonte({ porta: 'tcp://sem-porta', aoLinha: () => {}, aoEstado: e => mal.push(e), deps: { religar: 20 } })
  await new Promise(resolve => setTimeout(resolve, 100))
  outra.fechar()
  assert.deepEqual(mal, [{ aberta: false, nome: 'tcp://sem-porta', motivo: 'endereço mal escrito: tem de ser tcp://máquina:porta' }])
})

// --- Outro aparelho que não a caixa 1 (o B330, lib/b330.js) e duas procuras na mesma máquina --------
//
// Para o Windows, o B330 e as duas caixas são o mesmo aparelho (o mesmo chip de USB), e o número da
// porta de cada um muda com a ordem por que se ligam (visto a 30/11/2026). Cada um procura-se pelo que
// diz, e as duas procuras têm de se entender sobre as mesmas portas.

const FRASE = '$GPRMC,123519,A,4807.038,N,01131.000,E,022.4,084.4,230394,003.1,W*6A'

function outra (f, { vez } = {}) {
  const linhas = []
  const estados = []
  const fonte = abrirFonte({
    porta: 'auto',
    baud: 38400,
    confirma: l => l === FRASE,
    oQue: 'o B330',
    fabricantes: null,
    aoLinha: l => linhas.push(l),
    aoEstado: e => estados.push(e),
    deps: { SerialPort: f.SerialPort, ...(vez ? { vez } : {}) }
  })
  return { linhas, estados, fonte }
}

test('outro aparelho: procura-se à velocidade dele, pelo sinal dele, em qualquer porta USB', async (t) => {
  relogios(t)
  const f = portasAFingir({
    lista: [{ path: 'COM8', vendorId: '067B' }, { path: 'COM3', vendorId: '10C4' }, { path: 'COM1' }, { path: 'COM5', vendorId: '10C4' }],
    aoAbrir: {
      COM3: p => p.emit('data', Buffer.from(batimento(1) + '\n')), // a caixa 1 não é o que se procura
      COM5: p => p.emit('data', Buffer.from('lixo\r\n' + FRASE + '\r\n!AIVDM,1,1,,A,x*00\r\n'))
    }
  })
  const { linhas, estados, fonte } = outra(f)
  await passar(t, 3000, 1)
  // a COM1 não é USB: nunca; a COM8 é de outro fabricante e seria provada, mas o aparelho apareceu antes
  assert.deepEqual(f.criadas.map(p => [p.path, p.opcoes.baudRate]), [['COM3', 38400], ['COM5', 38400]])
  assert.deepEqual(estados, [{ aberta: true, nome: 'COM5' }])
  assert.deepEqual(linhas, [FRASE, '!AIVDM,1,1,,A,x*00']) // a partir da frase que o confirmou
  fonte.fechar()
})

test('outro aparelho: quando não aparece, a mensagem diz o nome dele', async (t) => {
  relogios(t)
  const f = portasAFingir({
    lista: [{ path: 'COM3', vendorId: '10C4' }, { path: 'COM8', vendorId: '067B' }],
    aoAbrir: { COM3: p => p.emit('data', Buffer.from(batimento(1) + '\n')) }
  })
  const { estados, fonte } = outra(f)
  await passar(t, 3000, 2)
  assert.deepEqual(estados, [{ aberta: false, nome: 'auto', motivo: 'nenhuma porta com o B330 (vistas: COM3, COM8)' }])
  fonte.fechar()
})

test('uma porta de nome certo também se abre à velocidade pedida', async (t) => {
  relogios(t)
  const f = portasAFingir()
  const fonte = abrirFonte({ porta: 'COM5', baud: 38400, aoLinha: () => {}, aoEstado: () => {}, deps: { SerialPort: f.SerialPort } })
  await assentar()
  assert.equal(f.criadas[0].opcoes.baudRate, 38400)
  fonte.fechar()
})

// Sem vez, as duas procuras abriam portas ao mesmo tempo: cada uma via "ocupada" a porta que a outra
// estava a provar, e com os mesmos tempos podiam andar assim às voltas sem nunca se acertarem.
test('duas procuras com a mesma vez: uma prova de cada vez, e cada uma fica com a sua porta', async (t) => {
  relogios(t)
  const f = portasAFingir({
    lista: [{ path: 'COM3', vendorId: '10C4' }, { path: 'COM7', vendorId: '10C4' }],
    aoAbrir: {
      COM3: p => { if (p.opcoes.baudRate === 38400) p.emit('data', Buffer.from(FRASE + '\r\n')) }, // o B330
      COM7: p => { if (p.opcoes.baudRate === 460800) p.emit('data', Buffer.from(batimento(1) + '\n')) } // a caixa 1
    }
  })
  const vez = novaVez()
  const estados1 = []
  const caixa1 = abrirFonte({ porta: 'auto', aoLinha: () => {}, aoEstado: e => estados1.push(e), deps: { SerialPort: f.SerialPort, vez } })
  const b330 = outra(f, { vez })
  const abertas = () => f.criadas.filter(p => p.isOpen).map(p => [p.path, p.opcoes.baudRate])

  await passar(t, 1500, 1)
  assert.deepEqual(abertas(), [['COM3', 460800]], 'a caixa 1 prova a COM3; o B330 espera a vez dele, sem abrir porta nenhuma')
  await passar(t, 1500, 1)
  assert.deepEqual(estados1, [{ aberta: true, nome: 'COM7' }])
  assert.deepEqual(b330.estados, [{ aberta: true, nome: 'COM3' }])
  assert.deepEqual(abertas(), [['COM3', 38400], ['COM7', 460800]])
  // cada porta abriu-se uma vez a cada velocidade, no máximo: ninguém ficou a bater numa porta ocupada
  assert.deepEqual(f.criadas.map(p => [p.path, p.opcoes.baudRate]), [['COM3', 460800], ['COM3', 38400], ['COM7', 460800]])
  caixa1.fechar()
  b330.fonte.fechar()
})

test('duas procuras com a mesma vez: a porta que uma já tem não faz a outra parar', async (t) => {
  relogios(t)
  const f = portasAFingir({
    lista: [{ path: 'COM3', vendorId: '10C4' }, { path: 'COM7', vendorId: '10C4' }],
    aoAbrir: { COM3: p => { if (p.opcoes.baudRate === 460800) p.emit('data', Buffer.from(batimento(1) + '\n')) } }
  })
  const vez = novaVez()
  const estados1 = []
  const caixa1 = abrirFonte({ porta: 'auto', aoLinha: () => {}, aoEstado: e => estados1.push(e), deps: { SerialPort: f.SerialPort, vez } })
  const b330 = outra(f, { vez })
  await passar(t, 3000, 1) // uma ronda inteira do B330 (a seguinte só começa 3 s depois)
  assert.deepEqual(estados1, [{ aberta: true, nome: 'COM3' }])
  // a COM3 é da caixa 1 (ocupada, larga-se logo); a COM7 provou-se o prazo inteiro e não era o B330
  assert.deepEqual(b330.estados, [{ aberta: false, nome: 'auto', motivo: 'nenhuma porta com o B330 (vistas: COM3, COM7)' }])
  assert.deepEqual(f.criadas.filter(p => p.isOpen).map(p => p.path), ['COM3'], 'a caixa 1 fica com a porta dela, sem ninguém lha tirar')
  caixa1.fechar()
  b330.fonte.fechar()
})

// Num caminho USB a falhar, o sistema pode nunca responder ao pedido de fechar uma porta. A vez não pode
// ficar presa com ela: passados 2 s segue-se em frente (a porta fica ocupada, e quem a provar larga-a logo).
test('uma porta que o sistema não chega a largar não prende a vez para sempre', async (t) => {
  relogios(t)
  const f = portasAFingir({
    lista: [{ path: 'COM3', vendorId: '10C4' }, { path: 'COM7', vendorId: '10C4' }],
    naoFecham: { COM3: true },
    aoAbrir: { COM7: p => { if (p.opcoes.baudRate === 38400) p.emit('data', Buffer.from(FRASE + '\r\n')) } }
  })
  const vez = novaVez()
  const caixa1 = abrirFonte({ porta: 'auto', aoLinha: () => {}, aoEstado: () => {}, deps: { SerialPort: f.SerialPort, vez } })
  const b330 = outra(f, { vez })
  const provadas = () => f.criadas.map(p => [p.path, p.opcoes.baudRate])
  await passar(t, 3000, 1) // a caixa 1 provou a COM3 e mandou-a fechar; o sistema não respondeu
  assert.deepEqual(provadas(), [['COM3', 460800]], 'o B330 ainda espera a vez')
  await passar(t, 1900, 1)
  assert.deepEqual(provadas(), [['COM3', 460800]], 'e espera até aos 2 s')
  await passar(t, 100, 1) // passados os 2 s, a vez segue
  assert.deepEqual(provadas(), [['COM3', 460800], ['COM3', 38400], ['COM7', 460800]])
  await passar(t, 3000, 1) // a caixa 1 não está na COM7; a seguir o B330 acha-se lá
  assert.deepEqual(b330.estados, [{ aberta: true, nome: 'COM7' }])
  caixa1.fechar()
  b330.fonte.fechar()
})

test('a vez: um passo que rebenta não prende os seguintes, e quem fechou não prova quando a vez lhe chega', async (t) => {
  const vez = novaVez()
  const ordem = []
  const mau = vez(async () => { ordem.push('mau'); throw new Error('rebentou') })
  const bom = vez(async () => { ordem.push('bom'); return 7 })
  await assert.rejects(mau, /rebentou/)
  assert.equal(await bom, 7)
  assert.deepEqual(ordem, ['mau', 'bom'])

  relogios(t)
  const f = portasAFingir({ lista: [{ path: 'COM3', vendorId: '10C4' }] })
  let soltar
  const presa = vez(() => new Promise(resolve => { soltar = resolve }))
  const fonte = abrirFonte({ porta: 'auto', aoLinha: () => {}, aoEstado: () => {}, deps: { SerialPort: f.SerialPort, vez } })
  await assentar()
  assert.deepEqual(f.criadas, [], 'à espera da vez: ainda não abriu nada')
  fonte.fechar()
  soltar()
  await presa
  await passar(t, 3000, 2)
  assert.deepEqual(f.criadas, [], 'fechada enquanto esperava: não abre porta nenhuma')
})

// --- escrever para a caixa (as ordens do motor) --------------------------------------------------

test('enviar: numa porta de nome certo, só com ela aberta; a linha sai inteira, com o fim de linha', async (t) => {
  const { f, fonte } = fixa(t)
  assert.equal(fonte.enviar('$AQC,ordem,1,2,3,4*00'), false, 'a porta ainda está a abrir')
  await assentar()
  const p = f.criadas[0]
  assert.deepEqual(p.escritas, [])
  assert.equal(fonte.enviar('$AQC,ordem,1,2,3,4*00'), true)
  assert.deepEqual(p.escritas, ['$AQC,ordem,1,2,3,4*00\n'])
  cair(p)
  assert.equal(fonte.enviar('$AQC,parar*00'), false, 'o cabo saiu')
  await passar(t, 3000, 1)
  assert.equal(f.criadas.length, 2)
  assert.equal(fonte.enviar('$AQC,parar*00'), true, 'voltou a abrir')
  assert.deepEqual(f.criadas[1].escritas, ['$AQC,parar*00\n'])
  fonte.fechar()
  assert.equal(fonte.enviar('$AQC,parar*00'), false, 'fechada')
  assert.deepEqual(p.escritas, ['$AQC,ordem,1,2,3,4*00\n'])
})

test('enviar: na procura, só para a porta que o batimento da caixa 1 confirmou, nunca para uma que se está a provar', async (t) => {
  const { f, fonte } = automatica(t, {
    lista: [{ path: 'COM5', vendorId: '10C4' }, { path: 'COM9', vendorId: '10C4' }],
    aoAbrir: { COM9: p => p.emit('data', Buffer.from(batimento(1) + '\n')) }
  })
  await assentar()
  assert.equal(f.criadas[0].path, 'COM5')
  assert.equal(f.criadas[0].isOpen, true)
  assert.equal(fonte.enviar('$AQC,ordem,1,2,3,4*00'), false, 'a COM5 está aberta, mas ainda não se sabe de quem é')
  await passar(t, 3000, 2)
  assert.equal(fonte.enviar('$AQC,ordem,1,2,3,4*00'), true)
  assert.deepEqual(f.criadas.map(p => [p.path, p.escritas]), [['COM5', []], ['COM9', ['$AQC,ordem,1,2,3,4*00\n']]])
  cair(f.criadas[1])
  assert.equal(fonte.enviar('$AQC,ordem,1,2,3,4*00'), false)
  fonte.fechar()
})

test('enviar: uma porta que rebenta ao escrever não rebenta com quem manda', async (t) => {
  const { f, fonte } = fixa(t)
  await assentar()
  f.criadas[0].write = () => { throw new Error('a porta foi-se') }
  assert.equal(fonte.enviar('$AQC,ordem,1,2,3,4*00'), false)
  fonte.fechar()
})

test('enviar por tcp: a linha chega ao outro lado', async () => {
  const recebido = []
  const ligacoes = []
  const servidor = net.createServer((s) => {
    ligacoes.push(s)
    s.on('error', () => {})
    s.on('data', (d) => recebido.push(d.toString('latin1')))
  })
  await new Promise(resolve => servidor.listen(0, '127.0.0.1', resolve))
  const estados = []
  const fonte = abrirFonte({ porta: `tcp://127.0.0.1:${servidor.address().port}`, aoLinha: () => {}, aoEstado: e => estados.push(e), deps: { religar: 50 } })
  try {
    assert.equal(fonte.enviar('cedo'), false)
    await esperar(() => estados.length === 1)
    assert.equal(fonte.enviar('$AQC,ordem,1,2,3,4*00'), true)
    await esperar(() => recebido.join('').includes('\n'))
    assert.equal(recebido.join(''), '$AQC,ordem,1,2,3,4*00\n')
  } finally {
    fonte.fechar()
    for (const s of ligacoes) s.destroy()
    await new Promise(resolve => servidor.close(resolve))
  }
  assert.equal(fonte.enviar('tarde'), false)
})

// --- a biblioteca da porta série -----------------------------------------------------------------

test('pedirSerialport: usa a do servidor quando o plugin não a tem, e diz que falta quando não há', () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'arlequin-fonte-'))
  try {
    const vazia = path.join(pasta, 'vazia')
    const servidor = path.join(pasta, 'servidor')
    fs.mkdirSync(vazia)
    fs.mkdirSync(path.join(servidor, 'node_modules', 'serialport'), { recursive: true })
    fs.writeFileSync(path.join(servidor, 'node_modules', 'serialport', 'index.js'), 'module.exports = { SerialPort: { list () { return "a do servidor" } } }\n')
    assert.equal(pedirSerialport([vazia, servidor]).SerialPort.list(), 'a do servidor')
    assert.throws(() => pedirSerialport([vazia]), /falta a biblioteca "serialport"/)
  } finally {
    fs.rmSync(pasta, { recursive: true, force: true })
  }
})
