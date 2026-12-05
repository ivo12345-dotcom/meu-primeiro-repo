'use strict'
// O que os testes do barómetro usam: os bytes como o sensor (BME280 ou BMP280) os guarda e os dá, em
// hexadecimal, que é como a caixa 1 os manda na linha $AQP.
//   bytesDeFabrica1: os registos 0x88 a 0xA1 (T1 a T3, P1 a P9, um byte sem uso e H1): 26 bytes
//   bytesDeFabrica2: os registos 0xE1 a 0xE7 (H2 a H6; o H4 e o H5 partilham o byte do meio): 7 bytes
//   bytesDaLeitura:  os registos 0xF7 a 0xFE (pressão e temperatura com 20 bits, humidade com 16): 8 bytes
const u16 = (v) => [v & 0xFF, (v >> 8) & 0xFF]
const s16 = (v) => u16(v < 0 ? v + 65536 : v)
const hex = (bytes) => bytes.map(x => x.toString(16).toUpperCase().padStart(2, '0')).join('')

function bytesDeFabrica1 ({ T, P, H1 = 0 }) {
  return hex([...u16(T[0]), ...s16(T[1]), ...s16(T[2]), ...u16(P[0]), ...P.slice(1).flatMap(s16), 0, H1])
}

function bytesDeFabrica2 ({ H2, H3, H4, H5, H6 }) {
  const h4 = H4 < 0 ? H4 + 4096 : H4
  const h5 = H5 < 0 ? H5 + 4096 : H5
  return hex([...s16(H2), H3, (h4 >> 4) & 0xFF, (h4 & 0x0F) | ((h5 & 0x0F) << 4), (h5 >> 4) & 0xFF, H6 < 0 ? H6 + 256 : H6])
}

function bytesDaLeitura ({ adcP, adcT, adcH = 0x8000 }) {
  return hex([(adcP >> 12) & 0xFF, (adcP >> 4) & 0xFF, (adcP & 0x0F) << 4, (adcT >> 12) & 0xFF, (adcT >> 4) & 0xFF, (adcT & 0x0F) << 4, (adcH >> 8) & 0xFF, adcH & 0xFF])
}

module.exports = { bytesDeFabrica1, bytesDeFabrica2, bytesDaLeitura }
