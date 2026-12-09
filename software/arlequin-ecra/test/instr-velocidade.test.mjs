// Instrumentos, depois da ida a Cascais de 06/12/2026: a velocidade do GPS em grande (o Ivo não a via
// nesta página), a velocidade na água com o porquê quando a roda não dá sinal, e o vento real a dizer
// quando é feito pelo GPS.
import test from 'node:test'
import assert from 'node:assert/strict'
import instr from '../public/paginas/instr.js'
import { readFileSync } from 'node:fs'
import { lerPolar } from '../public/lib/polar.js'

const NO = 1852 / 3600
const GRAU = Math.PI / 180
const ctx = (valores) => ({ v: (c) => valores[c], baro: null, polar: null })

const A_NAVEGAR = {
  'navigation.speedOverGround': 5.2 * NO,
  'navigation.courseOverGroundTrue': 278 * GRAU,
  'navigation.speedThroughWater': 4.8 * NO,
  'arlequin.caixas.log.estado': 'a-contar',
  'environment.wind.angleApparent': 150 * GRAU,
  'environment.wind.speedApparent': 6.5 * NO,
  'environment.wind.angleTrueWater': 160 * GRAU,
  'environment.wind.speedTrue': 11.7 * NO,
  'environment.wind.directionTrue': 78 * GRAU,
  'arlequin.caixas.vento.realPor': 'roda',
  'arlequin.caixas.vento.direcaoPor': 'bussola'
}

test('a velocidade do GPS em grande, com o rumo no fundo e a velocidade na água por baixo', () => {
  const html = instr.render(ctx(A_NAVEGAR))
  assert.match(html, /<div class="lab">Velocidade no fundo \(GPS\)<\/div><div class="vvv amarelo">5,2<span class="unidade"> nós<\/span><\/div>/)
  assert.match(html, /rumo no fundo 278° · na água 4,8 nós/)
  assert.doesNotMatch(html, /sem sinal/)
  assert.doesNotMatch(html, /pelo GPS/)
})

test('06/12: a roda sem sinal — um traço na velocidade na água e o porquê; o vento real e o VMG pelo GPS, e diz-se', () => {
  const html = instr.render(ctx({
    ...A_NAVEGAR,
    'navigation.speedThroughWater': null,
    'arlequin.caixas.log.estado': 'sem-sinal',
    'arlequin.caixas.vento.realPor': 'gps',
    'arlequin.caixas.vento.direcaoPor': 'gps'
  }))
  assert.match(html, /5,2<span class="unidade"> nós<\/span>/)
  assert.match(html, /na água — · <span class="atencao">roda sem sinal<\/span>/)
  assert.match(html, /real 11,7 nós de 078° \(pelo GPS\) · TWA 160°/)
  // 5,2 nós com o vento a 160°: 4,9 nós a favor do vento
  assert.match(html, /VMG a favor do vento 4,9 nós \(pelo GPS\)/)
})

test('a roda parada no cais: 0,0 nós na água, sem aviso', () => {
  const html = instr.render(ctx({ ...A_NAVEGAR, 'navigation.speedOverGround': 0.1 * NO, 'navigation.speedThroughWater': 0, 'arlequin.caixas.log.estado': 'parada' }))
  assert.match(html, /na água 0,0 nós/)
  assert.doesNotMatch(html, /sem sinal/)
})

test('sem GPS e sem caixa: traços, nunca um número inventado', () => {
  const html = instr.render(ctx({}))
  assert.match(html, /Velocidade no fundo \(GPS\)<\/div><div class="vvv amarelo">—<span class="unidade"> nós<\/span>/)
  assert.match(html, /rumo no fundo — · na água — nós/)
  assert.doesNotMatch(html, /pelo GPS\)/)
})

test('o desempenho (a percentagem da polar) passa para o bloco da polar', () => {
  const html = instr.render(ctx(A_NAVEGAR))
  assert.doesNotMatch(html, /<div class="lab">Desempenho<\/div>/)
  assert.match(html, /○ real 4,8 nós · — da polar/)
})

test('08/12, no cais: com o GPS a tremer (0,3 nós) o rumo no fundo é um traço; a velocidade continua a ver-se', () => {
  const html = instr.render(ctx({ ...A_NAVEGAR, 'navigation.speedOverGround': 0.3 * NO, 'navigation.speedThroughWater': 0, 'arlequin.caixas.log.estado': 'parada' }))
  assert.match(html, /<div class="vvv amarelo">0,3<span class="unidade"> nós<\/span>/)
  assert.match(html, /rumo no fundo — · na água 0,0 nós/)
  assert.doesNotMatch(html, /278°/)
})

test('08/12, amarrado em porto: a polar diz "parado" em vez de uma percentagem', () => {
  const amarrado = { ...ctx({ ...A_NAVEGAR, 'navigation.speedOverGround': 0.2 * NO, 'navigation.speedThroughWater': 0, 'arlequin.caixas.log.estado': 'parada' }), amarradoEmPorto: true }
  const html = instr.render(amarrado)
  assert.match(html, /○ real 0,0 nós · parado<\/div>/)
  assert.doesNotMatch(html, /da polar/)
})

const POLAR = lerPolar(readFileSync(new URL('../public/polar-arlequin.csv', import.meta.url), 'utf8'))

test('09/12: a polar diz o melhor ângulo de bolina e de popa, em vento real e como o mostrador o mostra (o que o piloto segura)', () => {
  const html = instr.render({ ...ctx({ ...A_NAVEGAR, 'environment.wind.speedTrue': 10 * NO }), polar: POLAR })
  assert.match(html, /melhor bolina <b>42°<\/b> ao vento real · <b>28°<\/b> no mostrador/)
  assert.match(html, /melhor popa <b>168°<\/b> ao vento real · <b>160°<\/b> no mostrador/)
})

test('09/12: com menos de 6 nós de vento real a polar não chega lá: diz-se, sem números inventados', () => {
  const html = instr.render({ ...ctx({ ...A_NAVEGAR, 'environment.wind.speedTrue': 3 * NO }), polar: POLAR })
  assert.match(html, /vento fraco \(menos de 6 nós\): a polar não dá o melhor ângulo/)
  assert.doesNotMatch(html, /no mostrador/)
})

test('09/12: sem vento real (ou sem polar) a linha dos melhores ângulos não aparece', () => {
  assert.doesNotMatch(instr.render(ctx(A_NAVEGAR)), /melhor bolina|vento fraco/)
  assert.doesNotMatch(instr.render({ ...ctx({ ...A_NAVEGAR, 'environment.wind.speedTrue': null }), polar: POLAR }), /melhor bolina|vento fraco/)
})
