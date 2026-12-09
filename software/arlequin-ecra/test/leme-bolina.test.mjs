// O Leme com o ponto contra o vento: os dois bordos, quando virar, e (09/12/2026, com o piloto) o ângulo que o
// mostrador do vento mostra na bolina ótima — é esse que o piloto segura no modo de vento.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import leme from '../public/paginas/melhor/leme.js'
import { lerPolar } from '../public/lib/polar.js'

const NO = 1852 / 3600
const G = Math.PI / 180
const POLAR = lerPolar(readFileSync(new URL('../public/polar-arlequin.csv', import.meta.url), 'utf8'))
const contexto = (valores, polar = POLAR) => ({
  v: (p) => valores[p],
  idade: () => 0,
  polar,
  estado: {},
  noite: false,
  agora: Date.parse('2026-12-09T14:00:00Z'),
  agendar: () => {},
  guardado: (k, def) => def,
  guardar: () => {},
  refrescar: () => {},
  pedir: async () => { throw Object.assign(new Error('404'), { status: 404 }) }
})
// o ponto a 010°, o vento de 000°: contra o vento; a proa a 318° (amurado a estibordo)
const CONTRA = {
  'navigation.course.calcValues.distance': 9000,
  'navigation.course.calcValues.bearingTrue': 10 * G,
  'navigation.course.nextPoint': { name: 'WP3' },
  'navigation.headingTrue': 318 * G,
  'environment.wind.directionTrue': 0,
  'environment.wind.speedTrue': 10 * NO
}
const texto = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

test('ponto contra o vento com 10 nós: bolina ótima 42° do vento real, 28° no mostrador; os dois bordos', () => {
  const t = texto(leme.render(contexto(CONTRA)))
  assert.match(t, /WP contra o vento · bolina ótima 42° do vento real · 28° no mostrador/)
  assert.match(t, /Amurado a EB: 318°/)
  assert.match(t, /Amurado a BB: 042°/)
  assert.doesNotMatch(t, /null|NaN|undefined/)
})

test('ponto contra o vento com vento fraco (4 nós): os bordos na mesma, sem o ângulo do mostrador (a polar não chega lá)', () => {
  const t = texto(leme.render(contexto({ ...CONTRA, 'environment.wind.speedTrue': 4 * NO })))
  assert.match(t, /WP contra o vento · bolina ótima 42° do vento real /)
  assert.doesNotMatch(t, /no mostrador/)
  assert.doesNotMatch(t, /null|NaN|undefined/)
})
