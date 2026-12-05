'use strict'
// A fonte das linhas: a porta série da caixa 1 (o cabo USB) ou, nos ensaios, uma ligação TCP à caixa
// a fingir. Parte os bytes em linhas, volta a ligar sozinha quando a ligação cai ou se cala e, com
// a porta 'auto', procura a caixa 1 pelo batimento dela (o número da porta COM muda de dia para dia).
//
// Quem a usa dá duas funções que não podem rebentar: aoLinha(texto) e aoEstado({ aberta, nome, motivo }).
// E pode mandar linhas para lá com enviar(linha): é por onde seguem as ordens do motor ($AQC,ordem).
//
// A mesma fonte serve para outro aparelho ligado por USB (o B330, lib/b330.js): pede-se a velocidade
// dele, o sinal que o confirma e o nome dele para as mensagens. Com duas procuras na mesma máquina, dá-se
// a mesma vez às duas (novaVez), para provarem as portas uma de cada vez.

const path = require('node:path')
const { BAUD, MAX_LINHA, ler } = require('./linhas')

const RELIGAR = 3000 // ms entre uma queda e a tentativa seguinte
const PROVA = 3000 // ms à espera do batimento da caixa 1 em cada porta, na procura
const CALADA = 10000 // ms sem um único byte numa porta aberta: dá-se por perdida e abre-se de novo
const LARGAR = 2000 // ms à espera de que o sistema largue uma porta que se mandou fechar; depois segue-se
// os chips de USB das placas ESP32: Silicon Labs (CP210x), WCH (CH340, CH9102), FTDI e a própria Espressif
const FABRICANTES = ['10C4', '1A86', '0403', '303A']

// A biblioteca da porta série é a do servidor SignalK: os nossos plugins não trazem dependências.
// Procura-se ao pé do plugin e, se não houver, nas pastas dadas (por omissão, a do servidor).
function pedirSerialport (pastas) {
  try {
    return require('serialport')
  } catch (erro) {
    if (erro.code !== 'MODULE_NOT_FOUND') throw erro
  }
  const onde = pastas || [process.cwd(), ...(require.main && require.main.filename ? [path.dirname(require.main.filename)] : [])]
  try {
    return require(require.resolve('serialport', { paths: onde }))
  } catch (erro) {
    if (erro.code !== 'MODULE_NOT_FOUND') throw erro
    throw new Error(`falta a biblioteca "serialport", que vem com o servidor SignalK (procurada ao pé do plugin e em ${onde.join('; ')})`)
  }
}

// Os erros do sistema ao abrir uma porta, por palavras que digam o que fazer.
function explicar (mensagem) {
  const m = String(mensagem)
  if (/file not found|no such file/i.test(m)) return 'não existe (o cabo USB está ligado?)'
  if (/access denied|permission denied|resource busy/i.test(m)) return 'está ocupada por outro programa'
  return m
}

// Parte os bocados que chegam em linhas inteiras, sem o \r nem o \n. As linhas vazias não contam e
// uma linha com mais de MAX_LINHA caracteres deita-se fora inteira, chegue em quantos bocados chegar.
function partidor (aoLinha) {
  let resto = ''
  let aDeitarFora = false
  return (bocado) => {
    let texto = typeof bocado === 'string' ? bocado : bocado.toString('latin1')
    if (aDeitarFora) {
      const fim = texto.indexOf('\n')
      if (fim === -1) return // ainda a meio da linha comprida de mais
      texto = texto.slice(fim + 1)
      aDeitarFora = false
    }
    const partes = (resto + texto).split('\n')
    resto = partes.pop()
    for (const parte of partes) {
      const linha = parte.endsWith('\r') ? parte.slice(0, -1) : parte
      if (linha.length > 0 && linha.length <= MAX_LINHA) aoLinha(linha)
    }
    if (resto.length > MAX_LINHA + 1) { // + 1: o \r de uma linha com o tamanho máximo
      resto = ''
      aDeitarFora = true
    }
  }
}

// Só o batimento da caixa 1 confirma a porta dela. O da caixa 2 não decide nada: tanto vem da própria
// caixa do motor (ligada por USB só para ter corrente) como da caixa 1, que passa por este cabo o que
// lhe chega pelo rádio.
function eDaCaixa1 (linha) {
  const b = ler(linha)
  return Boolean(b) && b.tipo === 'batimento' && b.caixa === 1
}

// Uma vez para várias procuras: cada passo só começa quando o anterior acabou, bem ou mal. Sem ela,
// duas procuras abriam portas ao mesmo tempo, cada uma via "ocupada" a porta que a outra estava a
// provar e, com os mesmos tempos, podiam andar assim às voltas sem nunca se acertarem.
function novaVez () {
  let fila = Promise.resolve()
  return (passo) => {
    const feito = fila.then(passo)
    fila = feito.catch(() => {})
    return feito
  }
}

// Uma ligação chama ev.aoAbrir(), ev.aoBocado(bytes) e ev.aoCair(motivo) as vezes que calhar; quem a
// usa é que filtra. Devolve { largar(feito) }: o feito, se vier, só é chamado quando o sistema largou a
// porta de facto. Fechar leva uns milissegundos, e até lá a porta continua ocupada para quem a quiser
// abrir: uma procura que passasse a vez logo a seguir a mandar fechar fazia a outra dar com a porta
// ocupada (visto ao vivo a 30/11/2026). Se o sistema não responder ao pedido de fechar (um caminho USB
// a falhar), ao fim de prazoDeLargar ms segue-se em frente: quem espera não pode ficar preso.
function ligarSerie (SerialPort, nome, baud, ev, prazoDeLargar) {
  // hupcl: false abre com as linhas de comando em repouso. Na biblioteca do servidor (Windows), o
  // costume é abrir com o DTR ligado e o RTS desligado, e nas placas ESP32 isso segura em baixo o pino
  // que escolhe o modo de arranque: se a placa recomeçasse sozinha, ficava presa à espera de ser gravada.
  const porta = new SerialPort({ path: nome, baudRate: baud, autoOpen: false, hupcl: false })
  let largada = false
  let aAbrir = true
  let aFechar = false
  let livre = false // o sistema já não a tem (fechou-se, perdeu-se ou nunca chegou a abrir)
  const aEspera = []
  const largou = () => {
    if (livre) return
    livre = true
    for (const feito of aEspera.splice(0)) feito()
  }
  const fechar = () => {
    if (livre || aFechar || aAbrir) return // a abrir: fecha-se quando a abertura responder
    if (!porta.isOpen) return largou()
    aFechar = true
    porta.close(() => largou())
    const prazo = setTimeout(largou, prazoDeLargar)
    if (prazo && typeof prazo.unref === 'function') prazo.unref() // não segura o programa aberto
  }
  porta.on('data', ev.aoBocado)
  porta.on('error', (erro) => ev.aoCair(erro.message))
  porta.on('close', (erro) => {
    largou()
    ev.aoCair(erro && erro.disconnected ? 'o cabo USB saiu ou a placa desligou-se' : 'a porta fechou')
  })
  porta.open((erro) => {
    aAbrir = false
    if (erro) {
      largou()
      return ev.aoCair(erro.message)
    }
    if (largada) return fechar() // largaram-na enquanto abria
    ev.aoAbrir()
  })
  return {
    largar (feito) {
      largada = true
      if (feito) {
        if (livre) feito()
        else aEspera.push(feito)
      }
      fechar()
    },
    // Manda texto para a porta. true: a biblioteca ficou com ele (um erro a escrever chega depois, como
    // uma queda da porta); false: a porta não está em condições de o levar.
    escrever (texto) {
      if (largada || aAbrir || aFechar || livre || !porta.isOpen) return false
      porta.write(texto)
      return true
    }
  }
}

function ligarTcp (net, maquina, porto, ev) {
  const s = net.connect({ host: maquina, port: porto })
  let ligada = false
  s.on('connect', () => { ligada = true; ev.aoAbrir() })
  s.on('data', ev.aoBocado)
  s.on('error', (erro) => ev.aoCair(erro.message))
  s.on('close', () => { ligada = false; ev.aoCair('o outro lado fechou a ligação') })
  return {
    largar (feito) { ligada = false; s.destroy(); if (feito) feito() },
    escrever (texto) {
      if (!ligada || s.destroyed) return false
      s.write(texto)
      return true
    }
  }
}

// porta: 'auto', o nome de uma porta série ('COM7', '/dev/ttyUSB0') ou 'tcp://máquina:porta'.
// Para outro aparelho que não a caixa 1: baud (a velocidade da porta), confirma(linha) (true à linha
// que só ele manda), oQue (o nome dele nas mensagens) e fabricantes (os chips de USB onde se procura;
// null: em qualquer porta USB).
// deps: { vez } (a vez partilhada com outra procura) e, para os testes, { SerialPort, net, religar, prova, calada, largar }.
function abrirFonte ({ porta, aoLinha, aoEstado, baud = BAUD, confirma = eDaCaixa1, oQue = 'a caixa 1', fabricantes = FABRICANTES, deps = {} }) {
  const religar = deps.religar ?? RELIGAR
  const prova = deps.prova ?? PROVA
  const calada = deps.calada ?? CALADA
  const prazoDeLargar = deps.largar ?? LARGAR
  const vez = deps.vez || ((passo) => passo())
  const alvo = String(porta || 'auto').trim()
  const tcp = /^tcp:\/\/([^:/\s]+):(\d{1,5})\/?$/i.exec(alvo)
  let fechada = false
  let marcada = null // a tentativa que ficou marcada
  let atual = null // o que está em curso: { largar() }
  let certa = null // a sessão por onde se pode escrever: aberta e, na procura, já confirmada pelo sinal
  let serie = null

  const dizer = (estado) => { if (!fechada) aoEstado(estado) }
  const marcar = (passo) => { if (!fechada) marcada = setTimeout(passo, religar) }
  const biblioteca = () => (serie = serie || deps.SerialPort || pedirSerialport().SerialPort)

  function abrir (nome, ev) {
    try {
      if (tcp) return ligarTcp(deps.net || require('node:net'), tcp[1], Number(tcp[2]), ev)
      return ligarSerie(biblioteca(), nome, baud, ev, prazoDeLargar)
    } catch (erro) {
      // a biblioteca que falta, um nome ou um número de porta impossíveis: conta como porta que não abre
      setImmediate(() => ev.aoCair(erro.message))
      return { largar (feito) { if (feito) feito() } }
    }
  }

  // Uma sessão: uma ligação partida em linhas e vigiada. Perde-se uma vez só (por cair, por não abrir
  // ou por se calar); depois de perdida ou largada não chama mais ninguém. Tanto o aoPerder como o
  // feito do largar() só são chamados com a porta já largada pelo sistema.
  function sessao (nome, { aoAbrir, aoLinhaDela, aoPerder }) {
    let viva = true
    let aberta = false
    let silencio = null
    let ligacao = null
    const partir = partidor((linha) => { if (viva) aoLinhaDela(linha) })
    const largarLigacao = (feito) => {
      if (ligacao) ligacao.largar(feito)
      else if (feito) setImmediate(feito) // ainda a nascer (o abrir() não devolveu): não há porta nenhuma
    }
    const acabar = (feito) => {
      viva = false
      clearTimeout(silencio)
      largarLigacao(feito)
    }
    const perder = (motivo) => {
      if (!viva) return
      acabar(() => aoPerder(motivo))
    }
    const ouvir = () => {
      clearTimeout(silencio)
      silencio = setTimeout(() => perder(`aberta mas calada há ${Math.round(calada / 1000)} s`), calada)
    }
    ligacao = abrir(nome, {
      aoAbrir: () => { if (viva) { aberta = true; ouvir(); aoAbrir() } },
      aoBocado: (bytes) => { if (viva) { ouvir(); partir(bytes) } },
      aoCair: (motivo) => perder(explicar(motivo))
    })
    return {
      largar (feito) {
        if (viva) acabar(feito)
        else largarLigacao(feito) // já perdida ou largada: só falta saber quando a porta fica livre
      },
      escrever (texto) {
        if (!viva || !aberta || !ligacao) return false
        try {
          return ligacao.escrever(texto) === true
        } catch {
          return false // uma porta que rebenta ao escrever conta como porta que não leva a linha
        }
      }
    }
  }

  // Uma porta de nome certo (ou o TCP): abre, e quando a perde volta a tentar.
  function ligarFixa () {
    marcada = null
    const s = sessao(alvo, {
      aoAbrir: () => { certa = s; dizer({ aberta: true, nome: alvo }) },
      aoLinhaDela: aoLinha,
      aoPerder: (motivo) => {
        atual = null
        if (certa === s) certa = null
        dizer({ aberta: false, nome: alvo, motivo })
        marcar(ligarFixa)
      }
    })
    atual = s
  }

  // Abre uma porta e espera pelo sinal de quem se procura (o batimento da caixa 1). Resolve true se
  // ficou com ela: a partir daí é a ligação, e as linhas dela seguem para quem ouve (a começar pela que
  // a confirmou). Espera-se o prazo inteiro; sem o sinal, larga-se a porta.
  function provar (nome) {
    if (fechada) return Promise.resolve(false) // fecharam-na enquanto esperava a vez
    return new Promise((resolve) => {
      let confirmada = false
      let prazo = null
      let s = null
      // A prova só acaba (e a vez só passa) com a porta já largada pelo sistema.
      const desistir = () => {
        clearTimeout(prazo)
        atual = null
        if (s) s.largar(() => resolve(false))
        else resolve(false)
      }
      s = sessao(nome, {
        aoAbrir: () => {},
        aoLinhaDela: (linha) => {
          if (confirmada) return aoLinha(linha)
          if (!confirma(linha)) return
          confirmada = true
          clearTimeout(prazo)
          certa = s
          dizer({ aberta: true, nome })
          aoLinha(linha)
          resolve(true)
        },
        aoPerder: (motivo) => {
          clearTimeout(prazo)
          atual = null
          if (certa === s) certa = null
          if (!confirmada) return resolve(false)
          dizer({ aberta: false, nome, motivo })
          marcar(procurar)
        }
      })
      prazo = setTimeout(desistir, prova)
      atual = { largar: desistir }
    })
  }

  // Vê as portas que há, fica só com as dos chips de USB das placas (ou, sem lista de fabricantes, com
  // todas as que são USB) e prova-as uma a uma, por ordem, cada prova na sua vez.
  async function procurarUmaVez () {
    marcada = null
    let portas
    try {
      portas = await biblioteca().list()
    } catch (erro) {
      dizer({ aberta: false, nome: 'auto', motivo: `não se conseguem ver as portas: ${erro.message}` })
      return marcar(procurar)
    }
    const nomes = portas
      .filter(p => (fabricantes ? fabricantes.includes(String(p.vendorId || '').toUpperCase()) : Boolean(p.vendorId)))
      .map(p => p.path)
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    for (const nome of nomes) {
      if (fechada) return
      if (await vez(() => provar(nome))) return
    }
    dizer({ aberta: false, nome: 'auto', motivo: `nenhuma porta com ${oQue} (vistas: ${nomes.join(', ') || 'nenhuma'})` })
    marcar(procurar)
  }

  function procurar () {
    procurarUmaVez().catch((erro) => {
      dizer({ aberta: false, nome: 'auto', motivo: `a procura falhou: ${erro.message}` })
      marcar(procurar)
    })
  }

  if (/^tcp:/i.test(alvo) && !tcp) {
    setImmediate(() => dizer({ aberta: false, nome: alvo, motivo: 'endereço mal escrito: tem de ser tcp://máquina:porta' }))
  } else if (alvo === 'auto') {
    procurar()
  } else {
    ligarFixa()
  }

  return {
    fechar () {
      if (fechada) return
      fechada = true
      certa = null
      clearTimeout(marcada)
      if (atual) atual.largar()
      atual = null
    },
    // Manda uma linha ao aparelho (um comando $AQC para a caixa 1). Devolve true se a porta a levou;
    // false se não há porta aberta ou se, na procura, ainda não se sabe de quem ela é: nunca se escreve
    // para uma porta só por estar aberta (podia ser o B330, ou outro aparelho qualquer).
    enviar (linha) {
      if (fechada || !certa) return false
      return certa.escrever(`${linha}\n`)
    }
  }
}

module.exports = { RELIGAR, PROVA, CALADA, LARGAR, abrirFonte, novaVez, pedirSerialport }
