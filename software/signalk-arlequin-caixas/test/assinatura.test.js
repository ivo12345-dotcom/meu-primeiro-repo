'use strict'
// A assinatura das ordens do motor e o ficheiro da chave. Os números certos destes ensaios foram
// calculados à parte, com outra ferramenta (o hmac do Python), para não ser a mesma conta a dar razão a
// si própria. A caixa 2 faz a mesma conta em software/caixas/caixa2/chave.h.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { LIGAR, PARAR, A_SECO, textoDaOrdem, assinar, camposDaOrdem, camposDaChave, ficheiroDaChave, lerChave, garantirChave } = require('../lib/assinatura')

const CHAVE = Buffer.from([...Array(16).keys()]) // 00 01 02 … 0f

function pastaNova (t) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'arlequin-chave-'))
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }))
  return pasta
}

test('o texto que se assina: AQ-ORDEM,1,<qual>,<vez>, com os números sem sinal', () => {
  assert.equal(textoDaOrdem(LIGAR, 123456789), 'AQ-ORDEM,1,1,123456789')
  assert.equal(textoDaOrdem(PARAR | A_SECO, 4294967295), 'AQ-ORDEM,1,18,4294967295')
  assert.equal(textoDaOrdem(PARAR, -1), 'AQ-ORDEM,1,2,4294967295', 'uma vez que venha com sinal assina-se sem ele')
  assert.deepEqual([LIGAR, PARAR, A_SECO], [1, 2, 16])
})

test('a assinatura: os 8 primeiros bytes do HMAC-SHA256, em dois números', () => {
  assert.deepEqual(assinar(CHAVE, 1, 123456789), [2609944581, 4085773766])
  assert.deepEqual(assinar(CHAVE, 18, 4294967295), [1438347955, 434879247])
  assert.deepEqual(assinar(CHAVE, 2, 1), [2426134078, 886062496])
})

test('a mesma ordem a sério e a seco, ou com outra vez, ou com outra chave, tem outra assinatura', () => {
  const base = assinar(CHAVE, LIGAR, 1000)
  assert.notDeepEqual(assinar(CHAVE, LIGAR | A_SECO, 1000), base, 'uma ordem a seco assinada servia de ordem a sério')
  assert.notDeepEqual(assinar(CHAVE, PARAR, 1000), base)
  assert.notDeepEqual(assinar(CHAVE, LIGAR, 1001), base)
  assert.notDeepEqual(assinar(Buffer.alloc(16, 7), LIGAR, 1000), base)
})

test('os campos do comando "ordem": a caixa lê os números com sinal (32 bits)', () => {
  assert.deepEqual(camposDaOrdem(CHAVE, 1, 123456789), [1, 123456789, -1685022715, -209193530])
  assert.deepEqual(camposDaOrdem(CHAVE, 18, 4294967295), [18, -1, 1438347955, 434879247])
  for (const n of camposDaOrdem(CHAVE, 2, 3000000000)) assert.ok(Number.isInteger(n) && n >= -2147483648 && n <= 2147483647, `${n} não cabe em 32 bits com sinal`)
})

test('os campos do comando "chave": quatro números de 32 bits, o byte de cima primeiro', () => {
  assert.deepEqual(camposDaChave(CHAVE), [66051, 67438087, 134810123, 202182159])
  assert.deepEqual(camposDaChave(Buffer.from('ffeeddcc800000007fffffff00000001', 'hex')), [-1122868, -2147483648, 2147483647, 1])
})

test('o ficheiro da chave fica na pasta da pessoa, fora do repositório', () => {
  const f = ficheiroDaChave()
  assert.equal(f, path.join(os.homedir(), '.arlequin', 'chave-do-motor'))
  const repositorio = path.resolve(__dirname, '..', '..', '..')
  assert.ok(path.relative(repositorio, f).startsWith('..'), `a chave ficava dentro do repositório: ${f}`)
})

test('lerChave: 32 letras hexadecimais; sem ficheiro, estragado ou todo a zeros é não ter chave', (t) => {
  const pasta = pastaNova(t)
  const f = path.join(pasta, 'chave')
  assert.equal(lerChave(f), null, 'sem ficheiro')
  fs.writeFileSync(f, '000102030405060708090a0b0c0d0e0f\n')
  assert.deepEqual(lerChave(f), CHAVE)
  fs.writeFileSync(f, '000102030405060708090A0B0C0D0E0F')
  assert.deepEqual(lerChave(f), CHAVE, 'maiúsculas e sem fim de linha')
  for (const mau of ['', '0001', '000102030405060708090a0b0c0d0e0f00', 'zz0102030405060708090a0b0c0d0e0f', '00000000000000000000000000000000']) {
    fs.writeFileSync(f, mau)
    assert.equal(lerChave(f), null, JSON.stringify(mau))
  }
})

test('garantirChave: cria uma chave nova à sorte se não houver, e nunca troca a que há', (t) => {
  const pasta = pastaNova(t)
  const f = path.join(pasta, 'dentro', 'chave')
  const a = garantirChave(f)
  assert.equal(a.nova, true)
  assert.equal(a.chave.length, 16)
  assert.match(fs.readFileSync(f, 'utf8'), /^[0-9a-f]{32}\n$/)
  const b = garantirChave(f)
  assert.equal(b.nova, false)
  assert.deepEqual(b.chave, a.chave, 'trocou a chave que já havia: a caixa 2 deixava de reconhecer o portátil')
  const outra = garantirChave(path.join(pasta, 'outra'))
  assert.notDeepEqual(outra.chave, a.chave, 'duas chaves novas iguais')
})

test('garantirChave: um ficheiro estragado não se apaga nem se troca sozinho', (t) => {
  const pasta = pastaNova(t)
  const f = path.join(pasta, 'chave')
  fs.writeFileSync(f, 'isto não é uma chave')
  assert.throws(() => garantirChave(f), /não é uma chave/)
  assert.equal(fs.readFileSync(f, 'utf8'), 'isto não é uma chave')
})
