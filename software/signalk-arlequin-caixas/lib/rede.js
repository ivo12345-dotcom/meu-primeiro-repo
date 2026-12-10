'use strict'
// A rede do piloto automático (SeaTalk ng, que é NMEA 2000) pela caixa 1.
//
// A caixa 1 tem um módulo de linha ligado ao cabo do piloto (PILOTO-AUTOMATICO.md, "Ligar o nosso sistema
// ao piloto"). Não faz contas: cada trama que ouve na rede manda-a ao portátil numa linha $AQN, e cada
// linha $AQN que o portátil lhe manda escreve-a na rede. É a regra das caixas: em bruto.
//
// Deste lado, as tramas seguem para o servidor por uma porta TCP só desta máquina, escritas como as
// escreve um adaptador da Yacht Devices em modo RAW ("17:33:21.107 R 09FD0223 01 FE ..."). A entrada
// "piloto" da configuração do servidor liga-se a ela como a um adaptador desses, e daí em diante o caminho
// é o do servidor: ele lê as mensagens (proa, estado do piloto, alarmes), apresenta-se na rede com um
// endereço dele, e escreve o que os plugins mandam (vento, GPS, rota). É o mesmo arranjo do B330
// (lib/b330.js): o servidor nunca abre portas série por conta dele.
//
// O modo, da configuração do plugin:
//   'desligada'  a caixa não mexe nos pinos da rede (é como fica enquanto o módulo não estiver montado);
//   'escuta'     a caixa só ouve: não escreve nem confirma as tramas dos outros;
//   'escreve'    a caixa ouve e escreve.
// A caixa arranca sempre desligada e diz o modo em que está no batimento; é este lado que lhe pede o da
// configuração, de cada vez que ela disser outro.
const net = require('node:net')
const { escrever } = require('./linhas')

const PORTO_REDE = 8769 // a 8767 é a do B330 e a 8766 a do B330 a fingir
const MAQUINA = '127.0.0.1'
const MODOS = { desligada: 0, escuta: 1, escreve: 2 }
const PASSO = 4 // ms entre duas tramas mandadas à caixa: 250 por segundo no máximo, que a porta leva à vontade
const CALADA = 2000 // ms sem ouvir ninguém na rede do piloto: daí em diante não se escreve nela
const FILA_MAX = 256 // tramas à espera de seguir para a caixa; o que vier a mais perde-se e conta-se
const INSISTIR = 5000 // ms entre dois pedidos de modo a uma caixa que diz outro
const INSISTIR_ANTIGA = 60_000 // o mesmo, a uma caixa que não diz o modo (programa anterior à rede)
const MAX_POR_CLIENTE = 1_000_000 // bytes à espera de um cliente que deixou de ler: larga-se
const MAX_LINHA = 64 // uma trama escrita por extenso tem 45 letras
const PGN_ESTADO_DO_PILOTO = 65379
const PGN_ENDERECO = 60928
const PGN_PROA = 127250 // a proa da bússola do piloto, 10 vezes por segundo
const PGN_ATITUDE = 127257 // o adornamento e o caimento que o piloto mede
const DO_PILOTO = 3000 // ms: a proa e o movimento do piloto valem enquanto se ouvirem há menos do que isto
const SEM_ENDERECO = 254

const YD = /^(?:\d\d:\d\d:\d\d\.\d{3} [RT] )?([0-9A-Fa-f]{8})((?: [0-9A-Fa-f]{2}){0,8})$/
const id8 = (id) => (id >>> 0).toString(16).toUpperCase().padStart(8, '0')

// O tipo da mensagem (PGN), quem a mandou e para quem, tirados do identificador da trama.
function pgnDe (id) {
  const pf = (id >>> 16) & 0xFF
  const ps = (id >>> 8) & 0xFF
  const base = (id >>> 8) & 0x3FF00
  return pf < 240 ? { pgn: base, origem: id & 0xFF, destino: ps } : { pgn: base | ps, origem: id & 0xFF, destino: 255 }
}

// A trama como a escreve um adaptador da Yacht Devices: a hora (UTC), o sentido e os bytes separados.
function linhaYd (id, dados, agoraMs) {
  const hora = new Date(agoraMs).toISOString().slice(11, 23)
  const bytes = dados.match(/../g) || []
  return [hora, 'R', id8(id), ...bytes].join(' ')
}

// Uma linha que o servidor manda escrever ("1defcc23 40 16 ...", com ou sem a hora à frente) → a trama.
function lerYd (texto) {
  const m = typeof texto === 'string' ? YD.exec(texto.trim()) : null
  if (!m) return null
  const id = parseInt(m[1], 16)
  if (id > 0x1FFFFFFF) return null
  return { id, dados: m[2].replace(/ /g, '').toUpperCase() }
}

// As ordens ao piloto que se dão daqui (as teclas do comando e o Standby), como o servidor as quer para
// as partir em tramas. Os bytes são os do plugin signalk-autopilot (raymarinen2k.ts), lidos a 09/12/2026.
// Engatar (Auto, Vento, Rota) não está aqui de propósito: faz-se no comando, à roda.
// As teclas do comando do piloto. As duas últimas são as teclas duplas (−1 e −10 juntas, +1 e +10 juntas):
// virar de bordo para esse lado.
const TECLAS = { '+1': '07,f8', '+10': '08,f7', '-1': '05,fa', '-10': '06,f9', 'virar-bombordo': '21,de', 'virar-estibordo': '22,dd' }
// Os modos: em espera, Auto (segue a bússola), Vento (segue o ângulo ao vento) e Rota (segue a rota ativa).
const MODOS_DO_PILOTO = { standby: '00,00', auto: '40,00', vento: '00,01', rota: '80,01' }
function ordemDoPiloto (qual, { agora, nosso, piloto }) {
  const endereco = (v) => Number.isInteger(v) && v >= 0 && v < SEM_ENDERECO
  if (!endereco(nosso) || !endereco(piloto)) return null
  const cabeca = new Date(agora).toISOString()
  if (Object.hasOwn(TECLAS, qual)) return `${cabeca},7,126720,${nosso},${piloto},22,3b,9f,f0,81,86,21,${TECLAS[qual]},ff,ff,ff,ff,ff,c1,c2,cd,66,80,d3,42,b1,c8`
  if (Object.hasOwn(MODOS_DO_PILOTO, qual)) return `${cabeca},3,126208,${nosso},${piloto},17,01,63,ff,00,f8,04,01,3b,07,03,04,04,${MODOS_DO_PILOTO[qual]},05,ff,ff`
  return null
}

// mandar(linha): manda uma linha à caixa 1; true se a porta ficou com ela.
// deps (para os testes): { net, agora, passo, religar }.
// Devolve { aoTrama(l, agoraMs), aoBatimento(b), estado(), fechar() }.
function abrirRede ({ modo = 'desligada', porto = PORTO_REDE, mandar, deps = {} }) {
  const pedido = Object.hasOwn(MODOS, modo) ? MODOS[modo] : MODOS.desligada
  const agora = deps.agora || Date.now
  const passo = deps.passo ?? PASSO
  const religar = deps.religar ?? 2000
  const clientes = new Set()
  const fila = []
  let fechado = false
  let servidor = null
  let marcada = null
  let aDespachar = null
  let aEscutar = false
  let portoAberto = porto
  let motivoDoPorto = ''
  let recebidas = 0
  let mandadas = 0
  let recusadas = 0
  let deitadasFora = 0
  let semCaixa = 0
  let piloto = null
  let nosso = null
  let modoDaCaixa = null
  let pedidoEm = -Infinity
  let ultimaRecebida = -Infinity
  let caladas = 0
  let proaEm = -Infinity
  let atitudeEm = -Infinity
  let anuncio = null // o último anúncio de endereço do servidor: repete-se quando a rede acorda

  // Só se escreve na rede enquanto se ouve alguém nela. Com o piloto desligado, uma ordem (mais dez graus,
  // por exemplo) não fica guardada em lado nenhum à espera de ele acordar: perde-se e conta-se.
  const viva = () => agora() - ultimaRecebida < CALADA

  function despachar () {
    aDespachar = null
    if (fechado) return
    const t = fila.shift()
    if (t) {
      if (!viva()) caladas++
      else if (mandar(escrever('N', [id8(t.id), t.dados])) === true) mandadas++
      else semCaixa++
    }
    if (fila.length > 0) aDespachar = setTimeout(despachar, passo)
  }

  function doServidor (linha) {
    const t = lerYd(linha)
    if (!t) {
      deitadasFora++
      return
    }
    if (pedido !== MODOS.escreve) {
      recusadas++
      return
    }
    const { pgn, origem } = pgnDe(t.id)
    if (pgn === PGN_ENDERECO && origem < SEM_ENDERECO) {
      nosso = origem
      anuncio = t
    }
    if (!viva()) {
      caladas++
      return
    }
    if (fila.length >= FILA_MAX) {
      deitadasFora++
      return
    }
    fila.push(t)
    if (!aDespachar) aDespachar = setTimeout(despachar, 0)
  }

  function escutar () {
    marcada = null
    if (fechado) return
    const s = (deps.net || net).createServer((socket) => {
      let resto = ''
      socket.setNoDelay(true)
      socket.on('error', () => {})
      socket.on('close', () => clientes.delete(socket))
      socket.on('data', (d) => {
        if (fechado) return
        const partes = (resto + d.toString('latin1')).split(/\r?\n/)
        resto = partes.pop()
        if (resto.length > MAX_LINHA) resto = '' // uma linha sem fim não é deste protocolo
        for (const linha of partes) if (linha.length > 0) doServidor(linha)
      })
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

  if (pedido !== MODOS.desligada) escutar() // desligada, nem a porta desta máquina se abre
  return {
    // uma trama que a caixa ouviu na rede do piloto
    aoTrama (l, agoraMs = agora()) {
      if (fechado || pedido === MODOS.desligada) return
      recebidas++
      const acordou = !viva()
      ultimaRecebida = agora()
      const { pgn, origem } = pgnDe(l.id)
      if (pgn === PGN_ESTADO_DO_PILOTO) piloto = origem
      else if (pgn === PGN_PROA) proaEm = ultimaRecebida
      else if (pgn === PGN_ATITUDE) atitudeEm = ultimaRecebida
      // o servidor apresentou-se com a rede calada e ninguém o ouviu: agora que ela fala, repete-se
      if (acordou && anuncio && pedido === MODOS.escreve && fila.length < FILA_MAX) {
        fila.push(anuncio)
        if (!aDespachar) aDespachar = setTimeout(despachar, 0)
      }
      const texto = linhaYd(l.id, l.dados, agoraMs) + '\r\n'
      for (const s of clientes) {
        if (s.writableLength > MAX_POR_CLIENTE) { // deixou de ler: não se guarda tudo à espera dele
          clientes.delete(s)
          s.destroy()
          continue
        }
        s.write(texto, 'latin1')
      }
    },
    // o batimento de uma caixa: se a 1 não está no modo da configuração, pede-se-lho
    aoBatimento (b) {
      if (fechado || !b || b.caixa !== 1) return
      modoDaCaixa = Number.isInteger(b.rede) ? b.rede : null
      if (modoDaCaixa === pedido) return
      if (modoDaCaixa === null && pedido === MODOS.desligada) return // o programa antigo nem tem rede
      const t = agora()
      if (t - pedidoEm < (modoDaCaixa === null ? INSISTIR_ANTIGA : INSISTIR)) return
      pedidoEm = t
      mandar(escrever('C', ['rede', pedido]))
    },
    estado: () => ({
      modo: Object.keys(MODOS)[pedido],
      modoDaCaixa,
      aEscutar,
      maquina: MAQUINA,
      porto: portoAberto,
      motivoDoPorto,
      clientes: clientes.size,
      recebidas,
      aOuvir: viva(), // chegou alguma trama da rede nos últimos 2 s
      caladas, // o que o servidor mandou escrever com a rede calada, e se perdeu
      proaDoPiloto: agora() - proaEm < DO_PILOTO, // a bússola do piloto está a chegar
      atitudeDoPiloto: agora() - atitudeEm < DO_PILOTO, // e o movimento que ele mede
      mandadas,
      recusadas,
      deitadasFora,
      semCaixa,
      fila: fila.length,
      piloto,
      nosso
    }),
    fechar () {
      if (fechado) return
      fechado = true
      clearTimeout(marcada)
      clearTimeout(aDespachar)
      fila.length = 0
      for (const s of clientes) s.destroy()
      clientes.clear()
      if (servidor) servidor.close(() => {})
      servidor = null
      aEscutar = false
    }
  }
}

module.exports = { PORTO_REDE, MAQUINA, MODOS, FILA_MAX, pgnDe, linhaYd, lerYd, ordemDoPiloto, abrirRede }
