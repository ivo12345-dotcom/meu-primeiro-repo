'use strict'
// As contas do barómetro da caixa 1: um BME280 (pressão, temperatura e humidade) ou um BMP280 (sem
// humidade), ligado por dois fios aos pinos D32 e D33 da placa.
//
// A caixa não faz contas (a regra das caixas): manda na linha $AQP, de segundo a segundo e tal como os
// leu, os números de fábrica do sensor e a leitura em bruto, em hexadecimal:
//   calib1: os registos 0x88 a 0xA1 (26 bytes): T1 a T3, P1 a P9, um byte sem uso e H1;
//   calib2: os registos 0xE1 a 0xE7 (7 bytes): H2 a H6 (num BMP280 vêm a zeros);
//   dados:  os registos 0xF7 a 0xFE (8 bytes): pressão e temperatura com 20 bits, humidade com 16.
// As contas são as da folha de dados da Bosch (a versão com vírgula); a prova é o exemplo da folha do
// BMP280 (25,08 °C e 100653,27 Pa) e, para a humidade, a versão de inteiros da mesma folha
// (test/barometro.test.js).
//
// compensar({ chip, calib1, calib2, dados }) → { pressao (Pa), temperatura (K), humidade (0 a 1, ou null) }
// ou null se a leitura não vale: daqui nunca sai um valor de uma leitura estragada.

const BME280 = 0x60
// "ainda não medi": o que o sensor tem nos registos antes da primeira medição (ou com a medição desligada)
const SEM_MEDIDA_20 = 0x80000
const SEM_MEDIDA_16 = 0x8000
// o que o sensor mede (folha de dados): fora disto a leitura não se publica
const PRESSAO = [30000, 110000] // Pa
const TEMPERATURA = [-40, 85] // °C

const HEX = /^[0-9A-Fa-f]*$/
function bytes (texto, quantos) {
  if (typeof texto !== 'string' || texto.length !== 2 * quantos || !HEX.test(texto)) return null
  const b = []
  for (let i = 0; i < quantos; i++) b.push(parseInt(texto.slice(2 * i, 2 * i + 2), 16))
  return b
}
const u16 = (b, i) => b[i] | (b[i + 1] << 8)
const s16 = (b, i) => { const v = u16(b, i); return v > 32767 ? v - 65536 : v }
const s8 = (v) => (v > 127 ? v - 256 : v)

// Os números de fábrica → { T: [T1..T3], P: [P1..P9], H: [H1..H6] }, ou null. O H4 e o H5 têm 12 bits
// com sinal e partilham o byte do meio (0xE5): o H4 fica com a metade de baixo, o H5 com a de cima.
function fabrica (calib1, calib2) {
  const a = bytes(calib1, 26)
  const h = bytes(calib2, 7)
  if (!a || !h) return null
  return {
    T: [u16(a, 0), s16(a, 2), s16(a, 4)],
    P: [u16(a, 6), ...[8, 10, 12, 14, 16, 18, 20, 22].map(i => s16(a, i))],
    H: [a[25], s16(h, 0), h[2], s8(h[3]) * 16 + (h[4] & 0x0F), s8(h[5]) * 16 + (h[4] >> 4), s8(h[6])]
  }
}

// A leitura em bruto → { adcP, adcT, adcH }, ou null.
function bruto (dados) {
  const d = bytes(dados, 8)
  if (!d) return null
  return { adcP: (d[0] << 12) | (d[1] << 4) | (d[2] >> 4), adcT: (d[3] << 12) | (d[4] << 4) | (d[5] >> 4), adcH: (d[6] << 8) | d[7] }
}

function compensar (l) {
  if (!l || typeof l !== 'object') return null
  const f = fabrica(l.calib1, l.calib2)
  const r = bruto(l.dados)
  if (!f || !r || r.adcT === SEM_MEDIDA_20 || r.adcP === SEM_MEDIDA_20) return null
  const [T1, T2, T3] = f.T
  const [P1, P2, P3, P4, P5, P6, P7, P8, P9] = f.P

  // temperatura
  const t1 = (r.adcT / 16384 - T1 / 1024) * T2
  const t2 = (r.adcT / 131072 - T1 / 8192) ** 2 * T3
  const fina = t1 + t2
  const graus = fina / 5120
  if (!(graus >= TEMPERATURA[0] && graus <= TEMPERATURA[1])) return null

  // pressão
  let v1 = fina / 2 - 64000
  let v2 = v1 * v1 * P6 / 32768
  v2 = v2 + v1 * P5 * 2
  v2 = v2 / 4 + P4 * 65536
  v1 = (P3 * v1 * v1 / 524288 + P2 * v1) / 524288
  v1 = (1 + v1 / 32768) * P1
  if (v1 === 0) return null // números de fábrica a zeros: o sensor não respondeu a sério
  let p = 1048576 - r.adcP
  p = (p - v2 / 4096) * 6250 / v1
  v1 = P9 * p * p / 2147483648
  v2 = p * P8 / 32768
  p = p + (v1 + v2 + P7) / 16
  if (!(p >= PRESSAO[0] && p <= PRESSAO[1])) return null

  // humidade (só o BME280, e só se a mediu)
  let humidade = null
  if (l.chip === BME280 && r.adcH !== SEM_MEDIDA_16) {
    const [H1, H2, H3, H4, H5, H6] = f.H
    let h = fina - 76800
    h = (r.adcH - (H4 * 64 + H5 / 16384 * h)) * (H2 / 65536 * (1 + H6 / 67108864 * h * (1 + H3 / 67108864 * h)))
    h = h * (1 - H1 * h / 524288)
    if (Number.isFinite(h)) humidade = Math.min(100, Math.max(0, h)) / 100
  }
  return { pressao: p, temperatura: graus + 273.15, humidade }
}

// O que o estado do plugin diz da resposta da caixa ao comando "barometro" (null: nada a dizer).
function dizerResposta (resultado) {
  if (resultado === 'ok') return null
  if (resultado === 'sem-sensor') return 'a caixa 1 não encontra o barómetro (ver os 4 fios: 3V3, GND, D32 e D33)'
  if (resultado === 'desconhecido') return 'a caixa 1 tem um programa antigo, que não conhece o barómetro (gravar a 0.4.1 ou mais nova)'
  return `a caixa 1 respondeu "${resultado}"`
}

module.exports = { BME280, fabrica, bruto, compensar, dizerResposta }
