'use strict'
// Quantos vão a bordo (decisão do Ivo de 05/12/2026): "Só eu", "Eu e mais 1", "Eu e mais 2".
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const zlib = require('node:zlib')
const { lerPessoas, pessoasDe, textoTripulacao } = require('../lib/tripulacao')
const pa = require('../lib/plano-ativo')
const { montarPlano } = require('../lib/plano')

const FUGA = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, '..', '..', 'arlequin-ecra', 'test', 'fixtures', 'resultado-fuga.json.gz'))))
const AGORA = Date.parse('2026-09-29T14:30:00Z')

test('lerPessoas: 1 a solo, 2 ou 3 acompanhado', () => {
  assert.deepEqual(lerPessoas(1, 'so'), { pessoas: 1 })
  assert.deepEqual(lerPessoas(2, 'acompanhado'), { pessoas: 2 })
  assert.deepEqual(lerPessoas(3, 'acompanhado'), { pessoas: 3 })
})

test('lerPessoas: um pedido antigo, sem o número, é 1 a solo; acompanhado não se sabe quantos (null, nunca um número assumido)', () => {
  assert.deepEqual(lerPessoas(undefined, 'so'), { pessoas: 1 })
  assert.deepEqual(lerPessoas(null, 'so'), { pessoas: 1 })
  assert.deepEqual(lerPessoas(undefined, 'acompanhado'), { pessoas: null })
})

test('lerPessoas: recusa o que não é 1, 2 ou 3 e o que não bate com a tripulação', () => {
  for (const mau of [0, 4, 2.5, -1, '2', true, NaN, {}]) assert.match(lerPessoas(mau, 'acompanhado').erro, /pessoas tem de ser 1, 2 ou 3/, String(mau))
  assert.match(lerPessoas(2, 'so').erro, /não bate com a tripulacao/)
  assert.match(lerPessoas(3, 'so').erro, /não bate com a tripulacao/)
  assert.match(lerPessoas(1, 'acompanhado').erro, /não bate com a tripulacao/)
})

test('pessoasDe: o número se for válido; senão o que a tripulação diz sozinha (nunca rebenta)', () => {
  assert.equal(pessoasDe(3, 'acompanhado'), 3)
  assert.equal(pessoasDe(7, 'acompanhado'), null)
  assert.equal(pessoasDe(2, 'so'), 1)
  assert.equal(pessoasDe(undefined, 'so'), 1)
})

test('textoTripulacao: o que se escreve no plano que vai para terra', () => {
  assert.equal(textoTripulacao({ tripulacao: 'so', pessoas: 1 }), 'só eu')
  assert.equal(textoTripulacao({ tripulacao: 'acompanhado', pessoas: 2 }), 'eu e mais 1')
  assert.equal(textoTripulacao({ tripulacao: 'acompanhado', pessoas: 3 }), 'eu e mais 2')
  // um plano antigo (sem o número): o que se sabia
  assert.equal(textoTripulacao({ tripulacao: 'acompanhado' }), '2 ou mais')
  assert.equal(textoTripulacao({ tripulacao: 'so' }), 'só eu')
  // desconhecido conta como a solo (o lado seguro), como no resto do plugin
  assert.equal(textoTripulacao({}), 'só eu')
  assert.equal(textoTripulacao(), 'só eu')
})

test('o plano ativo guarda as pessoas a bordo (e um resultado antigo, sem elas, fica como era)', () => {
  const criar = (resultado) => pa.criarPlano({ idCalculo: 'calc-1', resultado, indice: 0, href: '/resources/routes/aaaa', agora: AGORA })
  assert.deepEqual((({ tripulacao, pessoas }) => ({ tripulacao, pessoas }))(criar({ ...FUGA, tripulacao: 'acompanhado', pessoas: 2 })), { tripulacao: 'acompanhado', pessoas: 2 })
  assert.deepEqual((({ tripulacao, pessoas }) => ({ tripulacao, pessoas }))(criar({ ...FUGA, tripulacao: 'acompanhado', pessoas: 3 })), { tripulacao: 'acompanhado', pessoas: 3 })
  assert.deepEqual((({ tripulacao, pessoas }) => ({ tripulacao, pessoas }))(criar({ ...FUGA, tripulacao: 'so', pessoas: 1 })), { tripulacao: 'so', pessoas: 1 })
  assert.deepEqual((({ tripulacao, pessoas }) => ({ tripulacao, pessoas }))(criar({ ...FUGA, tripulacao: 'acompanhado' })), { tripulacao: 'acompanhado', pessoas: null })
  assert.deepEqual((({ tripulacao, pessoas }) => ({ tripulacao, pessoas }))(criar({ ...FUGA, tripulacao: 'so' })), { tripulacao: 'so', pessoas: 1 })
})

test('o plano de navegação que vai para terra diz quantos vão a bordo', () => {
  const linha = (resultado) => montarPlano({ resultado, indice: 0, agora: AGORA }).texto.split('\n').find(l => l.startsWith('Tripulação:'))
  assert.equal(linha({ ...FUGA, tripulacao: 'acompanhado', pessoas: 2 }), 'Tripulação: eu e mais 1')
  assert.equal(linha({ ...FUGA, tripulacao: 'acompanhado', pessoas: 3 }), 'Tripulação: eu e mais 2')
  assert.equal(linha({ ...FUGA, tripulacao: 'so', pessoas: 1 }), 'Tripulação: só eu')
  assert.equal(linha({ ...FUGA, tripulacao: 'acompanhado' }), 'Tripulação: 2 ou mais')
})
