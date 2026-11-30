'use strict'
// O B330 (o AIS, que também dá o GPS) pelo cabo USB.
//
// Para o Windows, o B330 e as duas caixas são o mesmo aparelho: o mesmo chip de USB, com o mesmo nome e
// o mesmo número de série. O número da porta de cada um muda com a tomada e com a ordem por que se
// ligam. Com a porta do B330 escrita à mão na configuração do servidor, o servidor acabava a abrir o
// cabo da caixa 1 a pensar que era o AIS, e ficava-se sem instrumentos e sem AIS (visto a 30/11/2026).
// Por isso o B330 procura-se pelo que diz, como a caixa 1: frases NMEA com a soma certa, a 38400.
//
// As frases seguem tal como chegaram para o servidor, por uma porta TCP só desta máquina: a entrada
// "b330" da configuração do servidor liga-se a ela (como já se ligava ao B330 a fingir dos ensaios), e
// daí em diante o caminho é o de sempre: o leitor de NMEA do servidor, as fontes "b330.GP" e "b330.AI"
// e as prioridades. Assim o servidor nunca abre portas série por conta dele.
//
// A porta: 'auto' (procura-o), o nome de uma porta ('COM5'), 'tcp://máquina:porta' (outro programa que
// faça de B330) ou 'desligada' (não abre nada: é como fica nos ensaios).

const net = require('node:net')
const { abrirFonte: abrirFonteVerdadeira, RELIGAR } = require('./fonte')

const BAUD_B330 = 38400
const PORTO_B330 = 8767 // a porta TCP por onde as frases seguem para o servidor (a 8766 é a do B330 a fingir)
const MAQUINA = '127.0.0.1' // só programas desta máquina se ligam
const MAX_FRASE = 100 // a norma dá 82 caracteres a uma frase; fica uma folga
const COPIA = 20 // ms: uma frase igual à anterior e mais junta do que isto é cópia da ponte USB
const MAX_POR_CLIENTE = 1_000_000 // bytes à espera de um cliente que deixou de ler: larga-se

// Uma frase NMEA inteira: começa por $ ou !, só tem letras de escrever, acaba em *hh e a soma (o "ou
// exclusivo" de tudo o que está entre o primeiro carácter e o asterisco) bate.
function fraseValida (linha) {
  if (typeof linha !== 'string' || linha.length < 6 || linha.length > MAX_FRASE) return false
  if (linha[0] !== '$' && linha[0] !== '!') return false
  const estrela = linha.length - 3
  if (linha[estrela] !== '*' || !/^[0-9A-Fa-f]{2}$/.test(linha.slice(estrela + 1))) return false
  let soma = 0
  for (let i = 1; i < estrela; i++) {
    const c = linha.charCodeAt(i)
    if (c < 0x20 || c > 0x7e) return false
    soma ^= c
  }
  return soma === parseInt(linha.slice(estrela + 1), 16)
}

// O que confirma a porta do B330: uma frase válida das que um AIS com GPS manda (as mensagens de AIS,
// as do GPS e as do próprio aparelho). As linhas das caixas e as frases do vento não o confirmam.
function eDoB330 (linha) {
  return fraseValida(linha) && /^(?:!AIVD[MO]|\$(?:GP|GN|AI))/.test(linha)
}

// aoEstado({ aberta, nome, motivo }): o estado da porta do B330, como o da caixa 1.
// vez: a vez partilhada com a procura da caixa 1 (lib/fonte.js, novaVez).
// deps (para os testes): { SerialPort, net, religar, prova, calada, agora, maxPorCliente, abrirFonte }.
// Devolve { fechar(), estado() }.
function abrirB330 ({ porta = 'auto', porto = PORTO_B330, aoEstado = () => {}, vez, deps = {} }) {
  const alvo = String(porta || 'auto').trim()
  if (alvo === 'desligada') return { fechar () {}, estado: () => ({ desligado: true }) }

  const agora = deps.agora || Date.now
  const religar = deps.religar ?? RELIGAR
  const maxPorCliente = deps.maxPorCliente ?? MAX_POR_CLIENTE
  const clientes = new Set()
  let fechado = false
  let servidor = null
  let marcada = null
  let daPorta = { aberta: false, nome: alvo, motivo: '' }
  let aEscutar = false
  let portoAberto = porto
  let motivoDoPorto = ''
  let frases = 0
  let deitadasFora = 0
  let copias = 0
  let ultima = null
  let horaDaUltima = -Infinity

  function entregar (frase) {
    const texto = frase + '\r\n'
    for (const s of clientes) {
      if (s.writableLength > maxPorCliente) { // deixou de ler: não se guarda o mar inteiro à espera dele
        clientes.delete(s)
        s.destroy()
        continue
      }
      s.write(texto, 'latin1')
    }
  }

  function aoLinha (linha) {
    if (fechado) return
    if (!fraseValida(linha)) {
      deitadasFora++
      return
    }
    const t = agora()
    if (linha === ultima && t - horaDaUltima < COPIA) {
      horaDaUltima = t
      copias++
      return
    }
    ultima = linha
    horaDaUltima = t
    frases++
    entregar(linha)
  }

  // A porta TCP desta máquina. Se estiver ocupada (outro programa, ou este mesmo a fechar-se devagar),
  // diz-se e volta-se a tentar.
  function escutar () {
    marcada = null
    if (fechado) return
    const s = (deps.net || net).createServer((socket) => {
      socket.setNoDelay(true)
      socket.on('error', () => {})
      socket.on('data', () => {}) // o que o cliente mandar não interessa, mas tem de se ler para não entupir
      socket.on('close', () => clientes.delete(socket))
      clientes.add(socket)
    })
    s.on('error', (erro) => {
      aEscutar = false
      motivoDoPorto = erro.code === 'EADDRINUSE' ? `a porta ${porto} desta máquina está ocupada por outro programa` : erro.message
      if (servidor === s) servidor = null
      s.close(() => {})
      if (!fechado) marcada = setTimeout(escutar, religar)
    })
    s.listen({ host: MAQUINA, port: porto }, () => {
      if (fechado) return s.close(() => {})
      aEscutar = true
      motivoDoPorto = ''
      portoAberto = s.address().port
    })
    servidor = s
  }

  const fonte = (deps.abrirFonte || abrirFonteVerdadeira)({
    porta: alvo,
    baud: BAUD_B330,
    confirma: eDoB330,
    oQue: 'o B330',
    fabricantes: null,
    aoLinha,
    aoEstado: (e) => {
      if (fechado) return
      daPorta = { aberta: e.aberta === true, nome: e.nome || '', motivo: e.motivo || '' }
      aoEstado(e)
    },
    deps: { ...deps, ...(vez ? { vez } : {}) }
  })
  escutar()

  return {
    fechar () {
      if (fechado) return
      fechado = true
      clearTimeout(marcada)
      fonte.fechar()
      for (const s of clientes) s.destroy()
      clientes.clear()
      if (servidor) servidor.close(() => {})
      servidor = null
      aEscutar = false
      daPorta = { aberta: false, nome: daPorta.nome, motivo: 'fechada' }
    },
    estado: () => ({ ...daPorta, aEscutar, maquina: MAQUINA, porto: portoAberto, motivoDoPorto, clientes: clientes.size, frases, deitadasFora, copias })
  }
}

module.exports = { BAUD_B330, PORTO_B330, MAQUINA, COPIA, fraseValida, eDoB330, abrirB330 }
