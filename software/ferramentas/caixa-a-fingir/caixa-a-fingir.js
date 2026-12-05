#!/usr/bin/env node
'use strict'
// A caixa a fingir: faz, no próprio portátil, de caixa 1 e de GPS, para ensaiar o sistema sem as placas.
//   porta 8765  as linhas que a caixa 1 mandaria pelo cabo USB (com o batimento, as tramas e o estado das
//               ordens da caixa 2). O plugin das caixas liga-se a ela com a porta "tcp://127.0.0.1:8765".
//               No outro sentido aceita o comando "ordem": os botões LIGAR e PARAR do ecrã valem aqui, a
//               seco, num motor a fingir que pega e para como o verdadeiro (lib/caixa2.js).
//   porta 8766  as frases de um GPS (RMC e GGA), para o SignalK ter posição e hora.
// As duas caixas dizem que fingem: o plugin marca tudo como simulado e a AI não aprende com isto.
// Só escuta no próprio portátil (127.0.0.1): não aparece na rede.
//
// A chave do motor é a deste portátil (um ficheiro na pasta da pessoa, fora do repositório): se ainda não
// existe, cria-se aqui, e é a mesma que depois se dá à caixa 2 verdadeira (software/caixas/ensaio/chave.js).
//
//   node caixa-a-fingir.js [--porta 8765] [--porta-gps 8766] [--sem-caixa2] [--sem-vento] [--lixo]
//                          [--painel-desligado] [--nao-pega] [--parar-aos <s>]
//
//   --sem-caixa2        a caixa do motor calada: nem batimento, nem tramas, nem ordens
//   --sem-vento         o mostrador do vento desligado
//   --lixo              de 5 em 5 s, uma linha de lixo e uma linha cortada a meio
//   --painel-desligado  o painel do motor desligado: a caixa do motor não vê rotações e recusa o LIGAR
//   --nao-pega          um motor que não pega: o arranque larga sozinho ao fim de 8 s
//   --parar-aos N       ao fim de N segundos fecha a ligação da caixa e deixa de a aceitar (o cabo tirado)

const net = require('node:net')
const { criarGerador } = require('./lib/gerador')
const { MAX_LINHA } = require('../../signalk-arlequin-caixas/lib/linhas')
const { garantirChave, ficheiroDaChave, LIGAR, A_SECO } = require('../../signalk-arlequin-caixas/lib/assinatura')
const { RESULTADO } = require('../../signalk-arlequin-caixas/lib/ordens')

const USO = 'uso: node caixa-a-fingir.js [--porta 8765] [--porta-gps 8766] [--sem-caixa2] [--sem-vento] [--lixo] [--painel-desligado] [--nao-pega] [--parar-aos <s>]'

// O que a caixa 2 respondeu a uma ordem, por palavras, para quem está a ver a janela.
const RESPOSTAS = {
  [RESULTADO.ACEITE]: 'aceite',
  [RESULTADO.ASSINATURA]: 'recusada (a assinatura não é da chave desta caixa)',
  [RESULTADO.VEZ]: 'recusada (vinha com uma vez que já passou)',
  [RESULTADO.SEM_CHAVE]: 'recusada (a caixa não tem chave)',
  [RESULTADO.SEM_MOTOR]: 'recusada (sem rotações à vista: o painel está desligado)',
  [RESULTADO.A_TRABALHAR]: 'recusada (o motor já está a trabalhar)',
  [RESULTADO.OCUPADA]: 'recusada (há uma ordem a decorrer)',
  [RESULTADO.FORA_DOS_LIMITES]: 'recusada (não é LIGAR nem PARAR)',
  [RESULTADO.A_FINGIR]: 'recusada (não vinha a seco, e esta caixa só finge)'
}

function argumentos (argv) {
  const o = { porta: 8765, portaGps: 8766, semCaixa2: false, semVento: false, lixo: false, pararAos: null, painelDesligado: false, naoPega: false }
  const numero = (texto, nome) => {
    const n = Number(texto)
    if (!Number.isFinite(n) || n <= 0) throw new Error(`${nome} pede um número maior do que zero`)
    return n
  }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--sem-caixa2') o.semCaixa2 = true
    else if (a === '--sem-vento') o.semVento = true
    else if (a === '--lixo') o.lixo = true
    else if (a === '--painel-desligado') o.painelDesligado = true
    else if (a === '--nao-pega') o.naoPega = true
    else if (a === '--porta') o.porta = numero(argv[++i], a)
    else if (a === '--porta-gps') o.portaGps = numero(argv[++i], a)
    else if (a === '--parar-aos') o.pararAos = numero(argv[++i], a)
    else throw new Error(`não conheço "${a}"`)
  }
  return o
}

// Um servidor que guarda as ligações abertas; mandar(texto) escreve a todas. Com aoLinha, o que chegar
// por uma ligação parte-se em linhas e entrega-se (os comandos do portátil).
function servidor (porta, nome, aoLinha) {
  const ligacoes = new Set()
  const s = net.createServer((socket) => {
    ligacoes.add(socket)
    socket.on('error', () => {})
    socket.on('close', () => ligacoes.delete(socket))
    if (!aoLinha) return
    let resto = ''
    socket.on('data', (bocado) => {
      const partes = (resto + bocado.toString('latin1')).split('\n')
      resto = partes.pop().slice(-MAX_LINHA) // uma linha sem fim não cresce para sempre
      for (const parte of partes) {
        const linha = parte.replace(/\r$/, '')
        if (linha.length > 0 && linha.length <= MAX_LINHA) aoLinha(linha)
      }
    })
  })
  s.on('error', (erro) => {
    console.error(erro.code === 'EADDRINUSE' ? `A porta ${porta} (${nome}) já está ocupada: há outra caixa a fingir a correr?` : `${nome}: ${erro.message}`)
    process.exit(1)
  })
  const pronto = new Promise((resolve) => s.once('listening', () => resolve(s.address().port)))
  s.listen(porta, '127.0.0.1')
  return {
    pronto, // a porta em que ficou mesmo a escutar (pedindo a 0, é o sistema que a escolhe)
    quantas: () => ligacoes.size,
    mandar (texto) { for (const l of ligacoes) l.write(texto) },
    fechar () {
      for (const l of ligacoes) l.destroy()
      s.close()
    }
  }
}

// o: as opções (argumentos). chave: a chave do motor (um Buffer), ou null para correr sem ela.
// dizer: para onde vão as mensagens (por omissão, a janela).
// Devolve { acabar(), pronto }: pronto resolve com as portas { porta, portaGps } quando já escutam.
function correr (o, { chave = null, dizer = console.log } = {}) {
  const inicio = Date.now()
  // cada ordem que chega à caixa do motor a fingir diz-se na janela, com o que ela respondeu
  const aoOrdem = (qual, resultado) => dizer(`  → ordem ${(qual & ~A_SECO) === LIGAR ? 'LIGAR' : 'PARAR'}${qual & A_SECO ? ' a seco' : ' A VALER'}: ${RESPOSTAS[resultado] || `resposta ${resultado}`}`)
  const g = criarGerador({ inicio, semCaixa2: o.semCaixa2, semVento: o.semVento, lixo: o.lixo, chave, painel: !o.painelDesligado, pega: !o.naoPega, aoOrdem })
  let caixa = null
  const gps = servidor(o.portaGps, 'GPS')
  const c = g.cenario
  const plural = (n) => `${n} ${n === 1 ? 'ligação' : 'ligações'}`
  const pt = (n) => n.toFixed(1).replace('.', ',')
  const agora = () => Date.now() - inicio
  let dito = 0

  // As linhas devidas até agora: as da caixa e as do GPS.
  function tique () {
    const ms = agora()
    const linhas = g.linhas(ms)
    if (caixa) {
      if (linhas.length) caixa.mandar(linhas.join('\n') + '\n')
      if (o.pararAos !== null && ms >= o.pararAos * 1000) {
        caixa.fechar()
        caixa = null
        dizer(`  aos ${o.pararAos} s: cabo da caixa tirado (o GPS continua)`)
      }
    }
    const frases = g.gps(ms)
    if (frases.length) gps.mandar(frases.join('\r\n') + '\r\n')
    const s = Math.floor(ms / 1000)
    if (s > dito) {
      dito = s
      const m = g.motor()
      const motor = o.semCaixa2 ? 'sem caixa do motor' : !m.painel ? 'painel do motor desligado' : m.rpm > 0 ? `motor a ${m.rpm} rpm` : 'motor parado'
      dizer(`  ${String(s).padStart(5)} s · caixa: ${caixa ? plural(caixa.quantas()) : 'cabo tirado'} · GPS: ${plural(gps.quantas())} · ${motor}`)
    }
  }

  // Um comando do portátil (os botões LIGAR e PARAR do ecrã): primeiro sai o que estava devido até agora,
  // depois responde-se pelo mesmo cabo.
  function aoComando (linha) {
    tique()
    if (!caixa) return
    const resposta = g.comando(linha, agora())
    if (resposta.length) caixa.mandar(resposta.join('\n') + '\n')
  }

  caixa = servidor(o.porta, 'caixa', aoComando)
  const pronto = Promise.all([caixa.pronto, gps.pronto]).then(([porta, portaGps]) => ({ porta, portaGps }))
  pronto.then(({ porta, portaGps }) => {
    dizer(`Caixa a fingir: tcp://127.0.0.1:${porta} (caixa) e 127.0.0.1:${portaGps} (GPS). Ctrl+C para parar.`)
    dizer(`  ${pt(c.nos)} nós na água · vento ${c.ventoAngulo}° a ${pt(c.ventoNos)} nós · proa ${c.proa}° · adornado ${c.adorno}°` +
      `${o.semCaixa2 ? ' · SEM a caixa do motor' : ''}${o.semVento ? ' · SEM vento' : ''}${o.lixo ? ' · com lixo' : ''}`)
    if (o.semCaixa2) return
    dizer(o.painelDesligado
      ? '  motor: painel desligado (LIGAR é recusado; PARAR é dado às cegas, 4 s)'
      : `  motor: parado 1 min, a ${c.rpm} rpm 1 min, até chegar a primeira ordem; daí em diante obedece ao LIGAR e ao PARAR do ecrã${o.naoPega ? ' · NÃO PEGA' : ''}`)
    dizer(chave
      ? '  ordens: com a chave do motor deste portátil. Só valem a seco, e o motor é a fingir: não mexe em relé nenhum.'
      : '  ordens: SEM chave do motor. O ecrã vai dizer "A caixa do motor ainda não tem chave".')
  })
  const relogio = setInterval(tique, 100)
  const acabar = () => {
    clearInterval(relogio)
    if (caixa) caixa.fechar()
    caixa = null
    gps.fechar()
  }
  return { acabar, pronto }
}

if (require.main === module) {
  let o
  try {
    o = argumentos(process.argv.slice(2))
  } catch (erro) {
    console.error(`${erro.message}\n${USO}`)
    process.exit(2)
  }
  let chave = null
  if (!o.semCaixa2) {
    try {
      const k = garantirChave()
      chave = k.chave
      if (k.nova) console.log(`Chave do motor criada neste portátil: ${ficheiroDaChave()}\n  (é a que depois se dá à caixa 2 verdadeira; não a apagues nem a ponhas no repositório)`)
    } catch (erro) {
      console.error(`Sem chave do motor: ${erro.message}`)
    }
  }
  const { acabar } = correr(o, { chave })
  process.on('SIGINT', () => { acabar(); process.exit(0) })
}

module.exports = { argumentos, correr }
