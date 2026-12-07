'use strict'
// O vento real passou do signalk-derived-data para o plugin das caixas (06/12/2026): o derived-data
// fazia-o sempre com a velocidade na água, e com a roda do log a zero saía igual ao aparente. Com os dois
// a publicar os mesmos caminhos, os valores andavam a saltar de um para o outro: no arranque de bordo, as
// duas contas do vento do derived-data desligam-se na configuração do barco (o ficheiro antigo fica
// guardado ao lado), e o ensaio leva-as sempre desligadas.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { preparar } = require('../preparar')

const MODELO = path.join(__dirname, '..', 'modelo')
const NOME = 'plugin-config-data/derived-data.json'
const GUARDADO = 'derived-data.json.antes-do-vento-das-caixas'

function pastas (t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'arlequin-bordo-'))
  t.after(() => fs.rmSync(base, { recursive: true, force: true }))
  const p = { modelo: path.join(base, 'modelo'), config: path.join(base, 'config'), ensaio: path.join(base, 'config-ensaio'), copias: path.join(base, 'copias') }
  fs.cpSync(MODELO, p.modelo, { recursive: true })
  return p
}
const ler = (pasta, nome) => JSON.parse(fs.readFileSync(path.join(pasta, nome), 'utf8'))
// a configuração do barco como estava até 06/12/2026: o derived-data com as duas contas do vento ligadas
function comVentoAntigo (p) {
  const j = ler(p.config, NOME)
  j.configuration.wind = { angleTrueWater: true, directionTrue: true }
  const texto = JSON.stringify(j, null, 2) + '\n'
  fs.writeFileSync(path.join(p.config, NOME), texto)
  return texto
}

test('o modelo já não traz as contas do vento no derived-data: só a declinação e a proa verdadeira', () => {
  const c = ler(MODELO, NOME).configuration
  assert.deepEqual(c.heading, { magneticVariation: true, heading: true })
  assert.equal(c.wind, undefined)
})

test('no arranque de bordo, as contas do vento do derived-data desligam-se na configuração do barco; o resto fica', (t) => {
  const p = pastas(t)
  preparar('criar', p)
  const antigo = comVentoAntigo(p)
  const r = preparar('bordo', p)
  assert.deepEqual(r.vento, ['angleTrueWater', 'directionTrue'], 'diz o que desligou')
  const c = ler(p.config, NOME)
  assert.deepEqual(c.configuration.wind, { angleTrueWater: false, directionTrue: false })
  assert.deepEqual(c.configuration.heading, { magneticVariation: true, heading: true }, 'a declinação e a proa verdadeira continuam')
  assert.equal(c.enabled, true)
  assert.equal(fs.readFileSync(path.join(p.config, GUARDADO), 'utf8'), antigo, 'o ficheiro antigo fica guardado ao lado')
  assert.equal(r.aviso, null)
  const outra = preparar('bordo', p)
  assert.equal(outra.vento, null, 'à segunda já não há nada a mudar')
})

test('uma configuração acabada de nascer do modelo não tem nada a mudar, nem fica ficheiro guardado', (t) => {
  const p = pastas(t)
  const r = preparar('bordo', p)
  assert.equal(r.vento, null)
  assert.equal(fs.existsSync(path.join(p.config, GUARDADO)), false)
})

test('só uma das contas ligada (o barco desligou a outra à mão): desliga-se essa', (t) => {
  const p = pastas(t)
  preparar('criar', p)
  const j = ler(p.config, NOME)
  j.configuration.wind = { angleTrueWater: false, directionTrue: true, directionMagnetic: true }
  fs.writeFileSync(path.join(p.config, NOME), JSON.stringify(j, null, 2) + '\n')
  assert.deepEqual(preparar('bordo', p).vento, ['directionTrue'])
  assert.deepEqual(ler(p.config, NOME).configuration.wind, { angleTrueWater: false, directionTrue: false, directionMagnetic: true }, 'uma conta que não é nossa fica como o barco a tem')
})

test('os ensaios não mexem na configuração do barco, mas levam as contas do vento do derived-data desligadas', (t) => {
  const p = pastas(t)
  preparar('criar', p)
  const antigo = comVentoAntigo(p)
  for (const modo of ['ensaio', 'ensaio-placa']) {
    preparar(modo, p)
    assert.equal(fs.readFileSync(path.join(p.config, NOME), 'utf8'), antigo, `${modo}: a do barco fica como estava`)
    assert.deepEqual(ler(p.ensaio, NOME).configuration.wind, { angleTrueWater: false, directionTrue: false }, modo)
  }
})

test('um derived-data que não se percebe não impede o barco de arrancar: fica o aviso', (t) => {
  const p = pastas(t)
  preparar('criar', p)
  fs.writeFileSync(path.join(p.config, NOME), '{ isto não é JSON')
  const r = preparar('bordo', p)
  assert.equal(r.vento, null)
  assert.match(r.aviso, /vento.*derived-data\.json/)
})
