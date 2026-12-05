'use strict'
// As contas do barómetro da caixa 1 (BME280 ou BMP280): dos bytes que a caixa manda, tal como os leu do
// sensor, para pascais, kelvins e humidade. A prova é o exemplo da folha do fabricante.
const test = require('node:test')
const assert = require('node:assert/strict')
const b = require('../lib/barometro')
const { bytesDeFabrica1, bytesDeFabrica2, bytesDaLeitura } = require('./apoio-barometro')

// o exemplo da folha de dados do BMP280 (Bosch, "Calculation example"): 25,08 °C e 100653,27 Pa
const FOLHA = { T: [27504, 26435, -1000], P: [36477, -10685, 3024, 2855, 140, -7, 15500, -14600, 6000] }
const LEITURA_FOLHA = { adcP: 415148, adcT: 519888 }
// números de fábrica da humidade como os de um BME280 verdadeiro
const HUMIDADE = { H1: 75, H2: 362, H3: 0, H4: 315, H5: 50, H6: 30 }

// A conta da humidade do fabricante com números inteiros (a outra versão da folha do BME280): serve de
// segunda opinião à conta com vírgula que o programa usa.
function humidadeInteira (adcH, tFine, h) {
  let v = tFine - 76800
  v = (((((adcH << 14) - (h.H4 << 20) - (h.H5 * v)) + 16384) >> 15) *
    (((((((v * h.H6) >> 10) * (((v * h.H3) >> 11) + 32768)) >> 10) + 2097152) * h.H2 + 8192) >> 14))
  v = v - (((((v >> 15) * (v >> 15)) >> 7) * h.H1) >> 4)
  v = v < 0 ? 0 : v
  v = v > 419430400 ? 419430400 : v
  return (v >> 12) / 1024
}

test('o exemplo da folha do fabricante: 25,08 °C e 100653,27 Pa', () => {
  const r = b.compensar({ chip: 0x58, calib1: bytesDeFabrica1(FOLHA), calib2: '00000000000000', dados: bytesDaLeitura(LEITURA_FOLHA) })
  assert.ok(Math.abs(r.temperatura - (273.15 + 25.08)) < 0.005, `temperatura ${r.temperatura - 273.15} °C`)
  assert.ok(Math.abs(r.pressao - 100653.27) < 0.5, `pressão ${r.pressao} Pa`)
  assert.equal(r.humidade, null) // o BMP280 não mede a humidade
})

test('os bytes de fábrica leem-se com o sinal e a ordem certos: um número negativo trocado dava outra pressão', () => {
  const lidos = b.fabrica(bytesDeFabrica1({ ...FOLHA, H1: 75 }), bytesDeFabrica2(HUMIDADE))
  assert.deepEqual(lidos.T, FOLHA.T)
  assert.deepEqual(lidos.P, FOLHA.P)
  assert.deepEqual(lidos.H, [75, 362, 0, 315, 50, 30])
  // os dois números da humidade que partilham um byte, e os negativos
  const neg = b.fabrica(bytesDeFabrica1({ ...FOLHA, H1: 255 }), bytesDeFabrica2({ H1: 255, H2: -362, H3: 255, H4: -7, H5: -2048, H6: -30 }))
  assert.deepEqual(neg.H, [255, -362, 255, -7, -2048, -30])
  assert.deepEqual(b.bruto(bytesDaLeitura({ adcP: 415148, adcT: 519888, adcH: 31234 })), { adcP: 415148, adcT: 519888, adcH: 31234 })
  assert.deepEqual(b.bruto(bytesDaLeitura({ adcP: 0xFFFFF, adcT: 1, adcH: 0xFFFF })), { adcP: 0xFFFFF, adcT: 1, adcH: 0xFFFF })
})

test('BME280: a humidade bate com a conta de inteiros do fabricante, sobe com a leitura e fica entre 0 e 1', () => {
  const calib1 = bytesDeFabrica1({ ...FOLHA, H1: HUMIDADE.H1 })
  const calib2 = bytesDeFabrica2(HUMIDADE)
  let anterior = -1
  let comparadas = 0
  for (let adcH = 18000; adcH <= 50000; adcH += 500) {
    const r = b.compensar({ chip: 0x60, calib1, calib2, dados: bytesDaLeitura({ ...LEITURA_FOLHA, adcH }) })
    assert.ok(r.humidade >= 0 && r.humidade <= 1, `humidade ${r.humidade}`)
    assert.ok(r.humidade >= anterior, `desce em ${adcH}`)
    anterior = r.humidade
    const inteira = humidadeInteira(adcH, Math.round((r.temperatura - 273.15) * 5120), HUMIDADE)
    if (inteira > 1 && inteira < 99) {
      assert.ok(Math.abs(r.humidade * 100 - inteira) < 0.1, `adc ${adcH}: ${r.humidade * 100} % contra ${inteira} %`)
      comparadas++
    }
  }
  assert.ok(comparadas >= 20, `${comparadas} leituras comparadas`)
  assert.ok(anterior > 0.9, 'com a leitura no máximo a humidade chega ao cimo')
  // o sensor diz "não medi a humidade" com 0x8000: fica sem humidade, a pressão sai na mesma
  const sem = b.compensar({ chip: 0x60, calib1, calib2, dados: bytesDaLeitura({ ...LEITURA_FOLHA, adcH: 0x8000 }) })
  assert.equal(sem.humidade, null)
  assert.ok(Math.abs(sem.pressao - 100653.27) < 0.5)
})

test('leituras que não valem não dão nada: bytes estragados, "ainda não medi", pressão ou temperatura impossíveis', () => {
  const calib1 = bytesDeFabrica1(FOLHA)
  const boa = { chip: 0x58, calib1, calib2: '00000000000000', dados: bytesDaLeitura(LEITURA_FOLHA) }
  assert.ok(b.compensar(boa))
  assert.equal(b.compensar(null), null)
  assert.equal(b.compensar({}), null)
  assert.equal(b.compensar({ ...boa, calib1: calib1.slice(2) }), null) // um byte a menos
  assert.equal(b.compensar({ ...boa, calib1: `ZZ${calib1.slice(2)}` }), null)
  assert.equal(b.compensar({ ...boa, dados: '80000080000080' }), null)
  assert.equal(b.compensar({ ...boa, calib2: 'x' }), null)
  // o sensor diz "ainda não medi" com 0x80000 na pressão ou na temperatura
  assert.equal(b.compensar({ ...boa, dados: bytesDaLeitura({ adcP: 0x80000, adcT: 519888 }) }), null)
  assert.equal(b.compensar({ ...boa, dados: bytesDaLeitura({ adcP: 415148, adcT: 0x80000 }) }), null)
  // números de fábrica a zeros (um sensor que não respondeu a sério): divisão por zero, não sai nada
  assert.equal(b.compensar({ ...boa, calib1: '0'.repeat(52) }), null)
  // fora do que o sensor mede (300 a 1100 hPa, −40 a 85 °C): não se publica
  assert.equal(b.compensar({ ...boa, dados: bytesDaLeitura({ adcP: 1, adcT: 519888 }) }), null)
  assert.equal(b.compensar({ ...boa, dados: bytesDaLeitura({ adcP: 415148, adcT: 0xFFFFF }) }), null)
  // nunca NaN nem infinito
  for (const adcP of [0, 1000, 300000, 600000, 0xFFFFF]) {
    const r = b.compensar({ ...boa, dados: bytesDaLeitura({ adcP, adcT: 519888 }) })
    if (r) for (const v of [r.pressao, r.temperatura]) assert.ok(Number.isFinite(v))
  }
})

test('o que o estado diz de cada resposta da caixa ao comando do barómetro', () => {
  assert.equal(b.dizerResposta('ok'), null)
  assert.match(b.dizerResposta('sem-sensor'), /não encontra o barómetro/)
  assert.match(b.dizerResposta('desconhecido'), /programa antigo/)
  assert.match(b.dizerResposta('outra-coisa'), /outra-coisa/)
})
