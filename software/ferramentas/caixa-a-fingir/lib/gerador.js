'use strict'
// O que a caixa 1 mandaria ao portátil, a fingir: as linhas da linguagem das caixas (batimentos, roda
// do log, vento, movimento e o que a caixa 2 lhe passa pelo rádio: as tramas do motor e o estado das
// ordens) e, à parte, as frases de um GPS. No outro sentido, trata o comando "ordem" como a caixa 1: leva
// a ordem de LIGAR ou PARAR à caixa 2 a fingir (lib/caixa2.js), que tem as regras da verdadeira e um motor
// a fingir que lhes obedece.
// Não tem relógio lá dentro: tudo sai do tempo (ms desde o arranque) que lhe derem. O único acaso é a "vez"
// das ordens, e esse pode dar-se de fora (sorte), para os ensaios darem sempre o mesmo.

const { escrever, soma } = require('../../../signalk-arlequin-caixas/lib/linhas')
const { tramasMotor } = require('../../../arlequin-simulador/lib/j1939sim')
const { criarCaixa2 } = require('./caixa2')

const CENARIO = {
  nos: 5.2, // velocidade na água
  impulsosPorSegundo: 26, // da roda do log (0,2 nós por impulso por segundo)
  ventoAngulo: 35, // vento aparente: graus a contar da proa, por estibordo
  ventoNos: 14.0,
  proa: 245, // magnética, a oscilar proaOscila graus para cada lado de 20 em 20 s
  proaOscila: 3,
  adorno: 12, // graus a estibordo
  caimentoOscila: 2, // graus para cada lado, de periodo em periodo
  sobeDesce: 0.4, // m/s² para cada lado, de periodo em periodo
  periodo: 6, // s
  cicloMotor: 120, // s: parado na primeira metade, a trabalhar na segunda (até chegar a primeira ordem)
  rpm: 2100,
  rssi: -58, // o rádio entre as duas caixas, em dBm
  lat: 38.695, // 38° 41,700' N
  lon: -9.236667, // 9° 14,200' W
  sog: 5.0, // nós
  cog: 245
}

const GRAU = Math.PI / 180
const NO = 0.514444 // m/s por nó
const G = 9.80665
const PASSO = 100 // ms: a caixa manda o movimento 10 vezes por segundo
const ATRASO_MAX = 5000 // depois de uma pausa só se recupera este tempo: não se despejam minutos de linhas
const PERIODO_PROA = 20 // s
const VERSAO = '0.1.0-f'
const MOTOR = { tempK: 355.15, volt: 14.2, voltParado: 12.6, horasS: 1243.5 * 3600 }
// Um comando do portátil: $AQC,<nome>[,<valor>...]*HH, com até quatro valores inteiros (arlequin_linhas.h).
const COMANDO = /^\$(AQC,([a-z0-9-]{1,15})((?:,-?\d{1,11}){0,4}))\*([0-9A-Fa-f]{2})$/

// O produto de dois quaterniões [i, j, k, r]: roda primeiro pelo segundo, depois pelo primeiro.
function vezes (a, b) {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
  ]
}
const emTorno = (eixo, graus) => { const q = [0, 0, 0, Math.cos(graus * GRAU / 2)]; q[eixo] = Math.sin(graus * GRAU / 2); return q }

// A orientação de uma caixa montada com o eixo y à proa e o z para cima, no referencial Leste-Norte-Cima
// do chip: a proa conta-se de norte para leste (por isso o sinal), o caimento é a proa a subir (roda em
// torno do x, que aponta a estibordo) e o adornamento é estibordo a descer (roda em torno do y).
function quaterniao ({ proa, adorno, caimento }) {
  return vezes(vezes(emTorno(2, -proa), emTorno(0, caimento)), emTorno(1, adorno))
}

// Um vetor do mundo visto pelo sensor (a rotação ao contrário).
function noSensor ([i, j, k, r], v) {
  const [a, b, c] = [-i, -j, -k]
  const t = [2 * (b * v[2] - c * v[1]), 2 * (c * v[0] - a * v[2]), 2 * (a * v[1] - b * v[0])]
  return [v[0] + r * t[0] + (b * t[2] - c * t[1]), v[1] + r * t[1] + (c * t[0] - a * t[2]), v[2] + r * t[2] + (a * t[1] - b * t[0])]
}

const dois = (n) => String(n).padStart(2, '0')
const frase = (corpo) => `$${corpo}*${soma(corpo)}`

// Graus → 'ddmm.mmmm' (ou 'dddmm.mmmm'), arredondando primeiro os minutos todos para nunca sair "60.0000".
function grausMinutos (graus, casasDosGraus) {
  const minutos = Math.round(Math.abs(graus) * 60 * 10000) / 10000
  const g = Math.floor(minutos / 60)
  return String(g).padStart(casasDosGraus, '0') + (minutos - g * 60).toFixed(4).padStart(7, '0')
}

// opcoes: inicio (a hora que o GPS a fingir dá no instante 0), semCaixa2, semVento, lixo e, para mudar o
// cenário, qualquer chave do CENARIO. Para as ordens do motor: chave (a chave do motor, um Buffer; sem
// ela a caixa 2 diz que não tem chave), sorte (de onde sai a vez), painel (false: o painel do motor
// desligado, sem tramas), pega (false: um motor que não pega) e aoOrdem(qual, resultado), chamada por cada
// ordem que chega à caixa 2, com o que ela lhe respondeu.
function criarGerador ({ inicio = Date.UTC(2026, 10, 22, 10, 15, 0), semCaixa2 = false, semVento = false, lixo = false, chave = null, sorte, painel = true, pega = true, aoOrdem = null, ...mudancas } = {}) {
  const c = { ...CENARIO, ...mudancas }
  const c2 = semCaixa2 ? null : criarCaixa2({ chave, sorte, painel, pega, ciclo: c.cicloMotor, rpmCruzeiro: c.rpm, rssi: c.rssi })
  let ultimo = 0 // até onde já se mandaram as linhas da caixa
  let ultimoGps = 0
  let motor = { painel: false, rpm: 0 } // como estava o motor a fingir no último instante

  const proaEm = (s) => c.proa + c.proaOscila * Math.sin(2 * Math.PI * s / PERIODO_PROA)
  const caimentoEm = (s) => c.caimentoOscila * Math.sin(2 * Math.PI * s / c.periodo)

  function movimento (t) {
    const s = t / 1000
    const q = quaterniao({ proa: proaEm(s), adorno: c.adorno, caimento: caimentoEm(s) })
    // o que o acelerómetro sente: o peso (para cima) mais o sobe e desce, vistos pelo sensor inclinado
    const a = noSensor(q, [0, 0, G + c.sobeDesce * Math.sin(2 * Math.PI * s / c.periodo)])
    // a rotação: o caimento a mexer (em torno do x) e a proa a passear (em torno do z, ao contrário)
    const w = [
      c.caimentoOscila * GRAU * (2 * Math.PI / c.periodo) * Math.cos(2 * Math.PI * s / c.periodo),
      0,
      -c.proaOscila * GRAU * (2 * Math.PI / PERIODO_PROA) * Math.cos(2 * Math.PI * s / PERIODO_PROA)
    ]
    return escrever('M', [t / PASSO, 10, ...a.map(x => Math.round(x * 1000)), ...w.map(x => Math.round(x * 10000)), ...q.map(x => Math.round(x * 10000)), 349, 3])
  }

  // As linhas de um instante (múltiplo de 100 ms), pela ordem em que a caixa as mandaria.
  function instante (t) {
    const saida = []
    if (t % 1000 === 0) {
      saida.push(escrever('B', [1, t, VERSAO, 1, 0, 0]))
      if (!semCaixa2) saida.push(escrever('B', [2, t, VERSAO, 1, c.rssi, 0]))
    }
    if (t % 500 === 0) saida.push(escrever('L', [t, Math.floor(t * c.impulsosPorSegundo / 1000), Math.round(1e6 / c.impulsosPorSegundo)]))
    if (t % 1000 === 0 && !semVento) saida.push(frase(`IIMWV,${c.ventoAngulo.toFixed(1)},R,${c.ventoNos.toFixed(1)},N,A`))
    saida.push(movimento(t))
    if (c2) {
      const p = c2.passo(t) // uma volta da caixa 2: os relés, as rotações, as ordens
      motor = { painel: p.painel, rpm: p.rpm }
      if (p.painel) {
        // Com o painel ligado o motor fala sempre, mesmo parado. As rotações (a primeira trama) saem 10
        // vezes por segundo, como as manda o motor verdadeiro; as outras uma vez por segundo. Cada trama
        // leva a soma de tudo o que está antes do "*", como as da caixa verdadeira.
        const aTrabalhar = p.rpm > 300
        const tramas = tramasMotor({ t, rpm: p.rpm, tempK: MOTOR.tempK, volt: aTrabalhar ? MOTOR.volt : MOTOR.voltParado, horasS: MOTOR.horasS + t / 1000 })
        saida.push(...(t % 1000 === 0 ? tramas : tramas.slice(0, 1)).map(l => `${l}*${soma(l)}`))
      }
      saida.push(...p.linhas) // o estado das ordens, quando é altura de o mandar
    }
    if (lixo && t % 5000 === 0) {
      saida.push('rst:0x1 (POWERON_RESET),boot:0x13 (SPI_FAST_FLASH_BOOT)') // o que a placa diz ao arrancar
      saida.push(`$AQL,${t},52`) // uma linha cortada a meio
    }
    return saida
  }

  // As linhas devidas desde a chamada anterior (ms: tempo desde o arranque).
  function linhas (ms) {
    const ate = Math.floor(ms / PASSO) * PASSO
    if (ate - ultimo > ATRASO_MAX) ultimo = ate - ATRASO_MAX
    const saida = []
    for (let t = ultimo + PASSO; t <= ate; t += PASSO) saida.push(...instante(t))
    if (ate > ultimo) ultimo = ate
    return saida
  }

  // Uma RMC e uma GGA por segundo, a andar a c.sog nós no rumo c.cog desde a posição do cenário.
  function gpsEm (t) {
    const quando = new Date(inicio + t)
    const metros = c.sog * NO * t / 1000
    const lat = c.lat + metros * Math.cos(c.cog * GRAU) / 111120
    const lon = c.lon + metros * Math.sin(c.cog * GRAU) / (111120 * Math.cos(c.lat * GRAU))
    const hora = `${dois(quando.getUTCHours())}${dois(quando.getUTCMinutes())}${dois(quando.getUTCSeconds())}.00`
    const dia = `${dois(quando.getUTCDate())}${dois(quando.getUTCMonth() + 1)}${dois(quando.getUTCFullYear() % 100)}`
    const onde = `${grausMinutos(lat, 2)},${lat < 0 ? 'S' : 'N'},${grausMinutos(lon, 3)},${lon < 0 ? 'W' : 'E'}`
    return [
      frase(`GPRMC,${hora},A,${onde},${c.sog.toFixed(1)},${c.cog.toFixed(1)},${dia},,,A`),
      frase(`GPGGA,${hora},${onde},1,08,1.0,5.0,M,50.0,M,,`)
    ]
  }

  function gps (ms) {
    const ate = Math.floor(ms / 1000) * 1000
    if (ate - ultimoGps > ATRASO_MAX) ultimoGps = ate - ATRASO_MAX
    const saida = []
    for (let t = ultimoGps + 1000; t <= ate; t += 1000) saida.push(...gpsEm(t))
    if (ate > ultimoGps) ultimoGps = ate
    return saida
  }

  // Um comando do portátil, como a caixa 1 o trataria (ms: tempo desde o arranque). Devolve as linhas da
  // resposta. Só conhece o "ordem": responde se a ordem saiu pelo rádio e, havendo caixa 2, junta o que
  // ela disser logo a seguir. Aos outros comandos responde "desconhecido", como a caixa verdadeira ao que
  // não conhece; uma linha que não seja um comando inteiro, com a soma certa, fica sem resposta.
  function comando (linha, ms) {
    const texto = String(linha).trim()
    const m = texto.length <= 80 ? COMANDO.exec(texto) : null
    if (!m || soma(m[1]) !== m[4].toUpperCase()) return []
    const nome = m[2]
    const v = m[3] ? m[3].slice(1).split(',').map(Number) : []
    if (nome !== 'ordem' || v.length !== 4) return [escrever('R', [nome, 'desconhecido'])]
    if (v[0] < 0 || v[0] > 255) return [escrever('R', [nome, 'fora-dos-limites'])]
    const saida = [escrever('R', [nome, 'enviada'])]
    if (c2) {
      const resultado = c2.ordem(v[0], v[1] >>> 0, v[2] >>> 0, v[3] >>> 0, ms)
      if (aoOrdem) aoOrdem(v[0], resultado)
      saida.push(...c2.novidades(ms)) // se a anterior saiu há menos de 50 ms, o estado fica para a volta seguinte
    }
    return saida
  }

  return { linhas, gps, comando, cenario: c, motor: () => motor }
}

module.exports = { CENARIO, quaterniao, criarGerador }
