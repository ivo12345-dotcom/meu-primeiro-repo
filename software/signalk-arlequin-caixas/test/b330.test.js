'use strict'
// O B330 (AIS e GPS) pelo cabo USB: procura-se pelo que diz e as frases dele seguem para o servidor
// por uma porta TCP só desta máquina. Portas série a fingir; o TCP é o verdadeiro, na própria máquina.
const test = require('node:test')
const assert = require('node:assert/strict')
const net = require('node:net')
const { BAUD_B330, PORTO_B330, fraseValida, eDoB330, abrirB330 } = require('../lib/b330')
const { novaVez } = require('../lib/fonte')
const { escrever } = require('../lib/linhas')
const { portasAFingir } = require('./apoio')

// Frases de manual (as somas são as dos exemplos da norma): nenhuma é do barco.
const RMC = '$GPRMC,123519,A,4807.038,N,01131.000,E,022.4,084.4,230394,003.1,W*6A'
const GGA = '$GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,*47'
const VDM = '!AIVDM,1,1,,B,177KQJ5000G?tO`K>RA1wUbN0TKH,0*5C'
const comSoma = (corpo) => `${corpo}*${[...corpo.slice(1)].reduce((s, c) => s ^ c.charCodeAt(0), 0).toString(16).toUpperCase().padStart(2, '0')}`
const VDO = comSoma('!AIVDO,1,1,,,B000000000000000000000000000,0')
const batimento = (caixa) => escrever('B', [caixa, 1000, '0.3.4', 0, caixa === 1 ? 0 : -40, 0])

async function esperar (condicao, oQue = 'a condição', ms = 3000) {
  const fim = Date.now() + ms
  while (!condicao()) {
    if (Date.now() > fim) throw new Error(`esperei de mais por ${oQue}`)
    await new Promise(resolve => setTimeout(resolve, 5))
  }
}

// Um cliente como a entrada "b330" do servidor: liga-se e junta as linhas que recebe.
async function cliente (porto) {
  const c = { linhas: [], fechado: false, socket: null }
  let resto = ''
  await new Promise((resolve, reject) => {
    c.socket = net.connect({ host: '127.0.0.1', port: porto }, resolve)
    c.socket.on('error', reject)
  })
  c.socket.removeAllListeners('error')
  c.socket.on('error', () => {})
  c.socket.on('data', (d) => {
    const partes = (resto + d.toString('latin1')).split('\r\n')
    resto = partes.pop()
    c.linhas.push(...partes)
  })
  c.socket.on('close', () => { c.fechado = true })
  return c
}

// O B330 a correr sobre portas a fingir, com tempos curtos (relógios verdadeiros).
async function montar (t, { porta = 'auto', porto = 0, deps = {}, ...portas } = {}) {
  const f = portasAFingir(portas)
  const estados = []
  const b = abrirB330({ porta, porto, aoEstado: e => estados.push(e), deps: { SerialPort: f.SerialPort, prova: 40, religar: 40, ...deps } })
  t.after(() => b.fechar())
  return { f, estados, b }
}

const aberta = (f, nome) => f.criadas.find(p => p.path === nome && p.isOpen)

test('as constantes: a velocidade do B330 e a porta TCP desta máquina por onde as frases seguem', () => {
  assert.equal(BAUD_B330, 38400)
  assert.equal(PORTO_B330, 8767)
})

test('fraseValida: começa por $ ou !, acaba em *hh e a soma bate', () => {
  for (const boa of [RMC, GGA, VDM, VDO, '$IIMWV,35.0,R,14.0,N,A*3E']) assert.equal(fraseValida(boa), true, boa)
  for (const ma of [
    RMC.replace('*6A', '*6B'), // a soma não bate
    RMC.slice(0, -3), // sem soma
    RMC.replace('$', ''), // sem o princípio
    '', 'lixo', '\x00\xff\x00', '$*00', `$GP${'X'.repeat(200)}*00`,
    null, undefined, 42
  ]) assert.equal(fraseValida(ma), false, String(ma))
})

test('eDoB330: só as frases que um AIS com GPS manda; as das caixas e as do vento não o confirmam', () => {
  for (const dele of [RMC, GGA, VDM, VDO, comSoma('$GNRMC,123519,A'), comSoma('$AITXT,01,01,91,FREQ,2087,2088')]) assert.equal(eDoB330(dele), true, dele)
  for (const outra of [batimento(1), batimento(2), '$IIMWV,35.0,R,14.0,N,A*3E', RMC.replace('*6A', '*6B'), 'lixo']) assert.equal(eDoB330(outra), false, outra)
})

test('auto: acha o B330 entre as caixas, pelo que diz, e entrega as frases a quem se ligar', async (t) => {
  const { f, estados, b } = await montar(t, {
    lista: [{ path: 'COM3', vendorId: '10C4' }, { path: 'COM7', vendorId: '10C4' }, { path: 'COM1' }],
    aoAbrir: {
      COM3: p => p.emit('data', Buffer.from(batimento(2) + '\n')), // a caixa 2, ligada só para ter corrente
      COM7: p => p.emit('data', Buffer.from(GGA + '\r\n'))
    }
  })
  await esperar(() => b.estado().aEscutar && estados.length > 0, 'o porto aberto e a porta do B330 achada')
  assert.equal(b.estado().maquina, '127.0.0.1', 'só esta máquina se liga')
  const c = await cliente(b.estado().porto) // liga-se já depois da frase que confirmou a porta
  await esperar(() => b.estado().clientes === 1, 'o cliente')
  assert.deepEqual(estados, [{ aberta: true, nome: 'COM7' }])
  assert.deepEqual(f.criadas.map(p => [p.path, p.opcoes.baudRate]), [['COM3', 38400], ['COM7', 38400]])
  aberta(f, 'COM7').emit('data', Buffer.from(`${RMC}\r\n${VDM}\r\nlixo\r\n${RMC.replace('*6A', '*00')}\r\n${VDO}\r\n`))
  await esperar(() => c.linhas.length >= 3, 'as três frases')
  assert.deepEqual(c.linhas, [RMC, VDM, VDO], 'tal como chegaram; o lixo e a frase com a soma errada ficam pelo caminho')
  const e = b.estado()
  assert.equal(e.frases, 4, 'a que confirmou a porta também conta (chegou antes de haver cliente)')
  assert.equal(e.deitadasFora, 2)
  assert.deepEqual({ aberta: e.aberta, nome: e.nome }, { aberta: true, nome: 'COM7' })
})

test('sem B330 ligado: diz as portas que viu, continua a procurar, e a caixa 1 fica com a porta dela', async (t) => {
  const f = portasAFingir({
    lista: [{ path: 'COM3', vendorId: '10C4' }, { path: 'COM7', vendorId: '10C4' }],
    aoAbrir: { COM7: p => { if (p.opcoes.baudRate === 460800) p.emit('data', Buffer.from(batimento(1) + '\n')) } }
  })
  const vez = novaVez()
  const { abrirFonte } = require('../lib/fonte')
  const daCaixa = []
  const caixa1 = abrirFonte({ porta: 'auto', aoLinha: () => {}, aoEstado: e => daCaixa.push(e), deps: { SerialPort: f.SerialPort, prova: 40, religar: 40, vez } })
  const estados = []
  const b = abrirB330({ porta: 'auto', porto: 0, aoEstado: e => estados.push(e), vez, deps: { SerialPort: f.SerialPort, prova: 40, religar: 40 } })
  t.after(() => { b.fechar(); caixa1.fechar() })
  await esperar(() => daCaixa.length > 0 && estados.length >= 2, 'a caixa 1 achada e duas rondas do B330')
  assert.deepEqual(daCaixa, [{ aberta: true, nome: 'COM7' }])
  assert.deepEqual(estados[0], { aberta: false, nome: 'auto', motivo: 'nenhuma porta com o B330 (vistas: COM3, COM7)' })
  assert.equal(aberta(f, 'COM7').opcoes.baudRate, 460800, 'a porta da caixa 1 continua a ser dela')
  assert.equal(f.criadas.filter(p => p.path === 'COM7' && p.opcoes.baudRate === 460800).length, 1, 'e nunca a perdeu')
  assert.deepEqual({ aberta: b.estado().aberta, motivo: b.estado().motivo }, { aberta: false, motivo: 'nenhuma porta com o B330 (vistas: COM3, COM7)' })
})

test('dois clientes recebem o mesmo; um que saia não estorva o outro; fechar() fecha tudo', async (t) => {
  const { f, b } = await montar(t, {
    lista: [{ path: 'COM5', vendorId: '10C4' }],
    aoAbrir: { COM5: p => p.emit('data', Buffer.from(RMC + '\r\n')) }
  })
  await esperar(() => b.estado().aEscutar && b.estado().aberta, 'o porto e a porta')
  const porto = b.estado().porto
  const um = await cliente(porto)
  const dois = await cliente(porto)
  await esperar(() => b.estado().clientes === 2, 'os dois clientes')
  aberta(f, 'COM5').emit('data', Buffer.from(GGA + '\r\n'))
  await esperar(() => um.linhas.length === 1 && dois.linhas.length === 1, 'a frase nos dois')
  um.socket.destroy()
  await esperar(() => b.estado().clientes === 1, 'a saída do primeiro')
  aberta(f, 'COM5').emit('data', Buffer.from(VDM + '\r\n'))
  await esperar(() => dois.linhas.length === 2, 'a segunda frase')
  assert.deepEqual(dois.linhas, [GGA, VDM])

  const porta = aberta(f, 'COM5')
  b.fechar()
  b.fechar() // duas vezes não faz mal
  await esperar(() => dois.fechado && !porta.isOpen, 'o cliente e a porta fechados')
  await assert.rejects(cliente(porto), /ECONNREFUSED/, 'já ninguém escuta')
  assert.deepEqual({ aEscutar: b.estado().aEscutar, clientes: b.estado().clientes }, { aEscutar: false, clientes: 0 })
})

test('o porto ocupado por outro programa: diz, e volta a tentar até o ter', async (t) => {
  const outro = net.createServer()
  await new Promise(resolve => outro.listen({ host: '127.0.0.1', port: 0 }, resolve))
  const porto = outro.address().port
  const { b } = await montar(t, { porto, lista: [] })
  await esperar(() => b.estado().motivoDoPorto, 'o aviso do porto')
  assert.equal(b.estado().aEscutar, false)
  assert.equal(b.estado().motivoDoPorto, `a porta ${porto} desta máquina está ocupada por outro programa`)
  await new Promise(resolve => outro.close(resolve))
  await esperar(() => b.estado().aEscutar, 'o porto aberto à segunda')
  assert.equal(b.estado().motivoDoPorto, '')
  assert.equal(b.estado().porto, porto)
})

test('desligada: não abre porta nenhuma, nem a série nem a TCP', async (t) => {
  const { f, estados, b } = await montar(t, { porta: 'desligada', lista: [{ path: 'COM5', vendorId: '10C4' }] })
  await new Promise(resolve => setTimeout(resolve, 120))
  assert.deepEqual(f.criadas, [])
  assert.deepEqual(estados, [])
  assert.deepEqual(b.estado(), { desligado: true })
  b.fechar()
})

test('uma porta de nome certo abre-se logo, sem procura, à velocidade do B330', async (t) => {
  const { f, estados, b } = await montar(t, { porta: 'COM5', lista: [{ path: 'COM3', vendorId: '10C4' }] })
  await esperar(() => estados.length > 0 && b.estado().aEscutar, 'a porta aberta')
  assert.deepEqual(estados, [{ aberta: true, nome: 'COM5' }])
  assert.deepEqual(f.criadas.map(p => [p.path, p.opcoes.baudRate]), [['COM5', BAUD_B330]])
  const c = await cliente(b.estado().porto)
  await esperar(() => b.estado().clientes === 1, 'o cliente')
  aberta(f, 'COM5').emit('data', Buffer.from(RMC + '\r\n'))
  await esperar(() => c.linhas.length === 1, 'a frase')
  assert.deepEqual(c.linhas, [RMC])
})

// A ponte USB deste portátil repete aos milhares as últimas linhas quando se abre a porta (visto nas
// caixas a 23/11/2026, e o B330 tem o mesmo chip): uma frase igual à anterior, chegada logo a seguir,
// é cópia. A mesma frase mais tarde é uma frase nova.
test('as cópias da ponte USB não seguem: uma frase igual à anterior, menos de 20 ms depois', async (t) => {
  let agora = 1000
  const { f, b } = await montar(t, {
    porta: 'COM5',
    deps: { agora: () => agora }
  })
  await esperar(() => b.estado().aEscutar && b.estado().aberta, 'o porto e a porta')
  const c = await cliente(b.estado().porto)
  await esperar(() => b.estado().clientes === 1, 'o cliente')
  const p = aberta(f, 'COM5')
  p.emit('data', Buffer.from(`${RMC}\r\n${RMC}\r\n${RMC}\r\n${GGA}\r\n`))
  agora += 19
  p.emit('data', Buffer.from(`${GGA}\r\n`))
  agora += 20
  p.emit('data', Buffer.from(`${GGA}\r\n${RMC}\r\n`))
  await esperar(() => c.linhas.length >= 4, 'as quatro frases')
  assert.deepEqual(c.linhas, [RMC, GGA, GGA, RMC])
  assert.equal(b.estado().copias, 3)
  assert.equal(b.estado().frases, 4)
})

test('tcp://: lê de outro programa (o B330 a fingir dos ensaios) e entrega na mesma', async (t) => {
  const ligados = []
  const aFingir = net.createServer((s) => { ligados.push(s); s.on('error', () => {}) })
  await new Promise(resolve => aFingir.listen({ host: '127.0.0.1', port: 0 }, resolve))
  t.after(() => { for (const s of ligados) s.destroy(); aFingir.close() })
  const { estados, b } = await montar(t, { porta: `tcp://127.0.0.1:${aFingir.address().port}` })
  await esperar(() => ligados.length === 1 && b.estado().aEscutar && estados.length > 0, 'a ligação ao que finge')
  const c = await cliente(b.estado().porto)
  await esperar(() => b.estado().clientes === 1, 'o cliente')
  ligados[0].write(`${RMC}\r\n${VDM}\r\n`)
  await esperar(() => c.linhas.length === 2, 'as duas frases')
  assert.deepEqual(c.linhas, [RMC, VDM])
})

test('um cliente que não lê não fica a encher a memória: larga-se', async (t) => {
  const { f, b } = await montar(t, { porta: 'COM5', deps: { maxPorCliente: 2000 } })
  await esperar(() => b.estado().aEscutar && b.estado().aberta, 'o porto e a porta')
  const preso = await cliente(b.estado().porto)
  preso.socket.pause() // deixa de ler
  await esperar(() => b.estado().clientes === 1, 'o cliente')
  const p = aberta(f, 'COM5')
  const cheia = 'A'.repeat(60) // frases compridas, para os tampões do sistema encherem depressa
  for (let i = 0; i < 40000 && b.estado().clientes === 1; i++) {
    p.emit('data', Buffer.from(`${comSoma(`$GPRMC,${i},${cheia}`)}\r\n`))
    if (i % 500 === 499) await new Promise(resolve => setImmediate(resolve))
  }
  await esperar(() => b.estado().clientes === 0, 'o cliente largado')
  assert.equal(b.estado().aberta, true, 'a porta do B330 continua aberta para quem vier a seguir')
})
