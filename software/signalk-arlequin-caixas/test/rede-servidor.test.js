'use strict'
// A rede do piloto de ponta a ponta com a peça verdadeira do servidor: o leitor de adaptadores da Yacht
// Devices do canboatjs (o mesmo que a entrada "piloto" da configuração põe a correr) ligado à nossa porta.
// Prova o que os outros ensaios só supõem: que ele entende as linhas que lhe damos, que se apresenta na
// rede através de nós, e que uma tecla do piloto sai partida nas tramas certas.
const test = require('node:test')
const assert = require('node:assert/strict')
const net = require('node:net')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { EventEmitter } = require('node:events')
const { ler } = require('../lib/linhas')
const { abrirRede, ordemDoPiloto, pgnDe } = require('../lib/rede')

// os módulos do servidor: os de software/dev, ou os da pasta dita em ARLEQUIN_MODULOS_DO_SERVIDOR (para
// correr o ensaio numa cópia do projeto que não tenha o servidor instalado)
let canboatjs = null
for (const pasta of [process.env.ARLEQUIN_MODULOS_DO_SERVIDOR, path.join(__dirname, '..', '..', 'dev', 'node_modules')]) {
  if (!pasta || canboatjs) continue
  try {
    canboatjs = require(path.join(pasta, '@canboat', 'canboatjs'))
  } catch {}
}
const COM_SERVIDOR = canboatjs ? {} : { skip: 'sem o servidor instalado em software/dev (npm run instalar)' }

const espera = (ms) => new Promise(resolve => setTimeout(resolve, ms))
async function ate (condicao, oQue, prazo = 6000) {
  const fim = Date.now() + prazo
  while (!condicao()) {
    if (Date.now() > fim) assert.fail(`não aconteceu a tempo: ${oQue}`)
    await espera(10)
  }
}

test('o servidor verdadeiro lê o piloto pela nossa porta, apresenta-se na rede e manda uma tecla', COM_SERVIDOR, async (t) => {
  const paraACaixa = [] // as tramas que a caixa 1 escreveria na rede do piloto
  const rede = abrirRede({ porto: 0, modo: 'escreve', mandar: (linha) => { paraACaixa.push(ler(linha)); return true }, deps: { passo: 1 } })
  t.after(() => rede.fechar())
  await ate(() => rede.estado().aEscutar, 'a porta a escutar')

  // o servidor a fingir: o que a entrada "piloto" monta (uma ligação TCP, linha a linha, para o leitor)
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'arlequin-rede-'))
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }))
  const app = new EventEmitter()
  app.config = { configPath: pasta }
  app.setProviderStatus = () => {}
  app.setProviderError = () => {}
  const leitor = new canboatjs.Ydwg02({ app, providerId: 'piloto', createDevice: true, uniqueNumber: 12345, addressClaimDetectionTime: 100 }, 'network')
  const lidas = []
  leitor.on('data', (pgn) => lidas.push(pgn))
  const ligacao = net.connect({ host: '127.0.0.1', port: rede.estado().porto })
  t.after(() => { ligacao.destroy(); if (leitor.device) leitor.device.stop() })
  let resto = ''
  ligacao.on('data', (d) => {
    const partes = (resto + d.toString('latin1')).split('\r\n')
    resto = partes.pop()
    for (const linha of partes) leitor.write(linha)
  })
  app.on('ydwg02-out', (texto) => ligacao.write(texto))
  await ate(() => rede.estado().clientes === 1, 'o servidor ligado')

  // o piloto diz o estado dele de segundo a segundo: Auto, a seguir a bússola (endereço 204)
  const piloto = setInterval(() => rede.aoTrama({ id: 0x1CFF63CC, dados: '3B9F400000000000' }), 50)
  t.after(() => clearInterval(piloto))

  await ate(() => lidas.some(p => p.pgn === 65379), 'o estado do piloto lido pelo servidor')
  const estado = lidas.find(p => p.pgn === 65379)
  assert.equal(estado.src, 204)
  assert.match(String(estado.fields.pilotMode), /Auto/)
  assert.equal(rede.estado().piloto, 204)

  // o servidor apresenta-se: anuncia um endereço, através da caixa
  await ate(() => Number.isInteger(rede.estado().nosso), 'o anúncio do endereço do servidor')
  const nosso = rede.estado().nosso
  // (se o servidor se apresentou antes de a rede falar, o anúncio repete-se quando ela acorda)
  await ate(() => paraACaixa.some(t => t && pgnDe(t.id).pgn === 60928 && pgnDe(t.id).origem === nosso), 'o anúncio a sair para a caixa')
  await ate(() => leitor.device && leitor.device.cansend === true, 'o servidor com licença para escrever')
  await espera(120) // mais uma trama do piloto, para o leitor dar por isso

  // uma tecla +1 pedida pelo ecrã
  const antes = paraACaixa.length
  app.emit('nmea2000out', ordemDoPiloto('+1', { agora: Date.now(), nosso, piloto: 204 }))
  await ate(() => paraACaixa.slice(antes).filter(t => t && pgnDe(t.id).pgn === 126720).length === 4, 'as quatro tramas da tecla')
  const tecla = paraACaixa.slice(antes).filter(t => t && pgnDe(t.id).pgn === 126720)
  for (const t of tecla) assert.deepEqual(pgnDe(t.id), { pgn: 126720, origem: nosso, destino: 204 })
  // a mensagem partida em tramas: o primeiro byte é o número da trama, o segundo da primeira é o tamanho (22)
  const bytes = tecla.map(t => t.dados.slice(2)).join('').slice(2)
  assert.equal(bytes.slice(0, 44), '3B9FF081862107F8FFFFFFFFFFC1C2CD6680D342B1C8')
  assert.equal(tecla[0].dados.slice(2, 4), '16')
  assert.deepEqual(tecla.map(t => parseInt(t.dados.slice(0, 2), 16) & 0x1F), [0, 1, 2, 3])
})
