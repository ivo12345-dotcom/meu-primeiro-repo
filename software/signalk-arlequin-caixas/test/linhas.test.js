'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { ler, escrever, soma, linhaMotor, BAUD, MAX_LINHA } = require('../lib/linhas')

test('soma e escrever: como no NMEA 0183', () => {
  assert.equal(soma('AQB,1,123456,0.1.0,0,0,0'), '65')
  assert.equal(escrever('B', [1, 123456, '0.1.0', 0, 0, 0]), '$AQB,1,123456,0.1.0,0,0,0*65')
  assert.equal(BAUD, 460800)
  assert.equal(MAX_LINHA, 200)
})

test('batimento das duas caixas', () => {
  assert.deepEqual(ler('$AQB,1,123456,0.1.0,0,0,0*65'), { tipo: 'batimento', caixa: 1, ms: 123456, fw: '0.1.0', sim: false, rssi: 0, perdidos: 0 })
  assert.deepEqual(ler('$AQB,2,120000,0.1.0,1,-58,3*70\r'), { tipo: 'batimento', caixa: 2, ms: 120000, fw: '0.1.0', sim: true, rssi: -58, perdidos: 3 })
})

test('log e movimento: os inteiros tal como chegam', () => {
  assert.deepEqual(ler('$AQL,123500,5210,38462*48'), { tipo: 'log', ms: 123500, impulsos: 5210, periodoUs: 38462 })
  assert.deepEqual(ler('$AQM,1042,10,512,-2980,9320,-12,35,4,0,1736,0,9848,349,3*54'),
    { tipo: 'movimento', n: 1042, k: 10, a: [512, -2980, 9320], w: [-12, 35, 4], q: [0, 1736, 0, 9848], precisao: 349, estado: 3 })
})

test('vento: só o aparente (R) válido (A), em m/s', () => {
  const v = ler('$IIMWV,35.0,R,14.0,N,A*3E')
  assert.equal(v.tipo, 'vento')
  assert.equal(v.angulo, 35)
  assert.ok(Math.abs(v.velocidade - 7.202216) < 1e-6)
  assert.deepEqual(ler('$IIMWV,350.0,R,7.5,M,A*3A'), { tipo: 'vento', angulo: 350, velocidade: 7.5 })
  assert.equal(ler('$IIMWV,35.0,T,14.0,N,A*38'), null) // vento real: não é o que o mostrador mede
  assert.equal(ler('$IIMWV,35.0,R,14.0,N,V*29'), null) // o mostrador diz que não vale
})

// A soma da linha do motor: o ou-exclusivo de tudo o que está antes do "*" (regra 8 do ponto 12 do desenho).
const comSoma = (corpo) => `${corpo}*${soma(corpo)}`

test('motor: a trama só vale com a soma certa, e segue para o plugin do motor com a hora do portátil', () => {
  const corpo = '(12.345678) can1 0cf00400#ffffff004bffffff'
  const m = ler(comSoma(corpo))
  assert.deepEqual(m, { tipo: 'motor', id: 0x0CF00400, dados: 'FFFFFF004BFFFFFF' })
  assert.equal(linhaMotor(m, 1_727_600_000_123), '(1727600000.123000) can1 0CF00400#FFFFFF004BFFFFFF')
  assert.deepEqual(ler(comSoma(corpo) + '\r'), m)
  assert.deepEqual(ler(comSoma('(0.000005) can1 18FEEE00#')), { tipo: 'motor', id: 0x18FEEE00, dados: '' })
  assert.equal(ler(corpo), null) // sem soma: uma linha estragada não pode passar por boa
  assert.equal(ler(`${corpo}*00`), null) // soma errada
  assert.equal(ler(`${corpo.replace('4b', '4c')}*${soma(corpo)}`), null) // um byte trocado no cabo
})

test('batimento da caixa 1 com o estado do sensor, o motivo do arranque e os toques no RST', () => {
  assert.deepEqual(ler(escrever('B', [1, 123456, '0.2.0', 0, 0, 0, 3, 6, 5])),
    { tipo: 'batimento', caixa: 1, ms: 123456, fw: '0.2.0', sim: false, rssi: 0, perdidos: 0, sensor: 3, arranque: 6, rsts: 5 })
  assert.equal(ler(escrever('B', [1, 1, '0.2.0', 1, 0, 0, 4, 1, 0])).sensor, 4)
  // campos a mais que não são os três inteiros esperados: o batimento vale, sem as chaves novas
  const simples = { tipo: 'batimento', caixa: 1, ms: 1, fw: '0.2.0', sim: false, rssi: 0, perdidos: 0 }
  for (const extra of [[9, 6, 5], [3, 'x', 5], [3, 6], [-1, 6, 5], [3, 6, -2]]) {
    assert.deepEqual(ler(escrever('B', [1, 1, '0.2.0', 0, 0, 0, ...extra])), simples, JSON.stringify(extra))
  }
  // a caixa 2 não tem sensor: os campos a mais ignoram-se
  assert.deepEqual(ler(escrever('B', [2, 1, '0.2.0', 0, -58, 0, 0, 1, 0])), { ...simples, caixa: 2, rssi: -58 })
})

test('Review Focus 4: lixo e linhas fora dos limites dão null, nunca um valor', () => {
  const M = [1042, 10, 512, -2980, 9320, -12, 35, 4, 0, 1736, 0, 9848, 349, 3]
  const com = (i, v) => escrever('M', M.map((x, j) => (j === i ? v : x)))
  for (const l of [
    '', 'ola', '\u0000ÿ\u0012', '$AQB,1,123456,0.1.0,0,0,0*66', '$AQB,1,123456,0.1.0,0,0,0', '$AQB,1,123456*00',
    escrever('B', [3, 1, '0.1.0', 0, 0, 0]), escrever('B', [1, 1, 'versao com espacos', 0, 0, 0]),
    escrever('B', [1, 1, '0.1.0', 2, 0, 0]), escrever('B', [1, 1, '0.1.0', 0, 5, 0]),
    escrever('L', [1, -4, 0]), escrever('L', [1, '12.5', 0]), escrever('L', [1, 2]),
    com(1, 0), com(2, 200000), com(5, 400000), com(11, 20000), com(11, 5000) /* norma 0,53 */, com(12, 40000), com(13, 4),
    '(12.3) can1 0CF004#00', '(12.3) can1 0CF00400#F', '$AQB,' + '1,'.repeat(120) + '*00',
    comSoma('(12.3) can1 0CF004#00'), comSoma('(12.3) can1 0CF00400#F'), comSoma('(12.3) can1 0CF00400#001122334455667788'),
    comSoma('12.3 can1 0CF00400#00'), '(12.3) can1 0CF00400#00*', '(12.3) can1 0CF00400#00*4', '(12.3) can1 0CF00400#00*4G'
  ]) assert.equal(ler(l), null, JSON.stringify(l))
  assert.equal(ler(escrever('M', [1, 10, 0, 0, 9807, 0, 0, 0, 0, 0, 0, 0, 0, 0])), null) // quaternião nulo
  assert.notEqual(ler(escrever('B', [1, 1, '0.1.0', 0, 0, 0, 77, 'futuro'])), null) // campos a mais: aceita
})

// --- As ordens do motor pelo rádio (programa das caixas 0.4.0, de 04/12) ------------------------------
test('$AQO: o estado das ordens que a caixa 2 manda pela caixa 1', () => {
  assert.deepEqual(ler(escrever('O', [3735928559, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, -52])),
    { tipo: 'ordens', vez: 3735928559, vezUltima: 0, resultado: 0, rele: 0, seco: false, fim: 0, faltaMs: 0, duracaoMs: 0, chave: true, motor: true, rpm: 0, rssi: -52 })
  assert.deepEqual(ler(escrever('O', [7, 4294967295, 1, 1, 1, 0, 7650, 0, 1, 1, 12, -60])),
    { tipo: 'ordens', vez: 7, vezUltima: 4294967295, resultado: 1, rele: 1, seco: true, fim: 0, faltaMs: 7650, duracaoMs: 0, chave: true, motor: true, rpm: 12, rssi: -60 })
  assert.deepEqual(ler(escrever('O', [8, 7, 1, 0, 0, 1, 0, 1380, 0, 0, 0, 0, 'futuro'])),
    { tipo: 'ordens', vez: 8, vezUltima: 7, resultado: 1, rele: 0, seco: false, fim: 1, faltaMs: 0, duracaoMs: 1380, chave: false, motor: false, rpm: 0, rssi: 0 })
})

test('$AQO: campos em falta ou fora dos limites invalidam a linha inteira', () => {
  const BOM = [8, 7, 1, 0, 0, 1, 0, 1380, 1, 1, 850, -52]
  const com = (i, v) => escrever('O', BOM.map((x, j) => (j === i ? v : x)))
  assert.notEqual(ler(escrever('O', BOM)), null)
  for (const l of [
    com(0, 0) /* a vez nunca é 0 */, com(0, 4294967296), com(0, -1), com(1, -1), com(2, 256), com(3, 3), com(4, 2), com(5, 256),
    com(6, 65536), com(7, -1), com(8, 2), com(9, 2), com(10, 9000), com(11, 5), com(11, -128), com(3, 'x'),
    escrever('O', BOM.slice(0, 11))
  ]) assert.equal(ler(l), null, l)
})

test('$AQR: a resposta de uma caixa a um comando', () => {
  assert.deepEqual(ler(escrever('R', ['ordem', 'enviada'])), { tipo: 'resposta', comando: 'ordem', resultado: 'enviada' })
  assert.deepEqual(ler(escrever('R', ['ordem', 'sem-radio'])), { tipo: 'resposta', comando: 'ordem', resultado: 'sem-radio' })
  assert.deepEqual(ler(escrever('R', ['estado', 'a=1;b=2,3'])), { tipo: 'resposta', comando: 'estado', resultado: 'a=1;b=2,3' }, 'o resultado pode trazer vírgulas')
  for (const l of [escrever('R', ['ordem']), escrever('R', ['', 'ok']), escrever('R', ['ORDEM', 'ok']), escrever('R', ['um comando', 'ok'])]) assert.equal(ler(l), null, l)
})

// --- O barómetro (programa das caixas 0.4.1, de 05/12) --------------------------------------------------
test('barómetro: a linha $AQP traz os bytes do sensor tal como a caixa os leu', () => {
  // os 26 bytes de fábrica do exemplo da folha do fabricante (test/apoio-barometro.js)
  const c1 = require('./apoio-barometro').bytesDeFabrica1({ T: [27504, 26435, -1000], P: [36477, -10685, 3024, 2855, 140, -7, 15500, -14600, 6000], H1: 75 })
  assert.equal(c1, '706B436718FC7D8E43D6D00B270B8C00F9FF8C3CF8C67017004B') // 24 bytes de T e P, um sem uso e o H1
  const linha = escrever('P', [7, 96, c1, '6A01003B13001E', '655AC07EED007A02'])
  assert.deepEqual(ler(linha), { tipo: 'barometro', n: 7, chip: 96, calib1: c1, calib2: '6A01003B13001E', dados: '655AC07EED007A02' })
  // minúsculas valem (e saem em maiúsculas); campos a mais no fim ignoram-se
  assert.deepEqual(ler(escrever('P', [7, 96, c1.toLowerCase(), '6a01003b13001e', '655ac07eed007a02', 'x'])).calib1, c1)
  // o que não vale: tamanhos errados, letras fora do hexadecimal, números fora dos limites
  assert.equal(ler(escrever('P', [7, 96, c1.slice(2), '6A01003B13001E', '655AC07EED007A02'])), null)
  assert.equal(ler(escrever('P', [7, 96, c1, '6A01003B13001', '655AC07EED007A02'])), null)
  assert.equal(ler(escrever('P', [7, 96, c1, '6A01003B13001E', '655AC07EED007A'])), null)
  assert.equal(ler(escrever('P', [7, 96, `GG${c1.slice(2)}`, '6A01003B13001E', '655AC07EED007A02'])), null)
  assert.equal(ler(escrever('P', [7, 256, c1, '6A01003B13001E', '655AC07EED007A02'])), null)
  assert.equal(ler(escrever('P', [-1, 96, c1, '6A01003B13001E', '655AC07EED007A02'])), null)
  assert.equal(ler(escrever('P', [7, 96, c1])), null)
  // cabe na linha: com o contador no máximo fica longe dos 200
  assert.ok(escrever('P', [4294967295, 255, c1, '6A01003B13001E', '655AC07EED007A02']).length < 120)
})
