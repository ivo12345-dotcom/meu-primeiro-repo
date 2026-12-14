'use strict'
// A guarda (guarda.js) é o que o Windows arranca sozinho quando o portátil liga: mantém o programa do
// barco de pé. Aqui nada arranca de verdade: quem responde, quem está vivo e quem corre são dados de fora.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const { volta, guardar, PAUSAS } = require('../guarda')
const { abrir, vivo } = require('../abrir')

function cena ({ responde = false, vivo = false, correr = async () => {} } = {}) {
  const feito = []
  return {
    feito,
    o: {
      responde: async () => responde,
      vivo: () => vivo,
      correr: async () => { feito.push('corre'); return correr() },
      esperar: async (ms) => { feito.push('espera ' + ms) },
      diz: (texto) => { feito.push('diz ' + texto) }
    }
  }
}

test('guarda: se o programa do barco já responde, não arranca outro', async () => {
  const c = cena({ responde: true })
  assert.equal(await volta(c.o), 'ja-corria')
  assert.deepEqual(c.feito, [])
})

test('guarda: se outro arranque nosso ainda está a subir, espera em vez de arrancar um segundo', async () => {
  const c = cena({ responde: false, vivo: true })
  assert.equal(await volta(c.o), 'a-arrancar')
  assert.deepEqual(c.feito, [])
})

test('guarda: parado e ninguém a arrancar → corre o programa e, quando ele cai, diz que caiu', async () => {
  const c = cena()
  assert.equal(await volta(c.o), 'caiu')
  assert.deepEqual(c.feito, ['corre'])
})

test('guarda: se não consegue arrancar, diz porquê e não rebenta', async () => {
  const c = cena({ correr: async () => { throw new Error('sem node') } })
  assert.equal(await volta(c.o), 'nao-arrancou')
  assert.ok(c.feito.some(f => f.startsWith('diz ') && f.includes('sem node')))
})

test('guarda: depois de cair volta a arrancar passados poucos segundos; se já corre, só volta a ver daí a meio minuto', async () => {
  const caiu = cena()
  await guardar({ ...caiu.o, voltas: 2 })
  assert.deepEqual(caiu.feito, ['corre', 'espera ' + PAUSAS.caiu, 'corre', 'espera ' + PAUSAS.caiu])
  assert.ok(PAUSAS.caiu <= 10000)
  const corre = cena({ responde: true })
  await guardar({ ...corre.o, voltas: 1 })
  assert.deepEqual(corre.feito, ['espera ' + PAUSAS['ja-corria']])
  assert.equal(PAUSAS['ja-corria'], 30000)
})

test('vivo: só conta um arranque desta sessão do portátil e de um processo que ainda existe', () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'guarda-'))
  const f = path.join(pasta, 'p.pid')
  assert.equal(vivo(f), false) // sem ficheiro
  fs.writeFileSync(f, String(process.pid))
  assert.equal(vivo(f), true) // este processo existe
  fs.writeFileSync(f, 'lixo')
  assert.equal(vivo(f), false)
  fs.writeFileSync(f, String(process.pid))
  const antigo = new Date(Date.now() - (os.uptime() + 3600) * 1000)
  fs.utimesSync(f, antigo, antigo)
  assert.equal(vivo(f), false) // ficou de antes de o portátil ligar: o número pode já ser de outro programa
  fs.rmSync(pasta, { recursive: true })
})

test('atalho: se a guarda já está a arrancar o programa, o atalho espera por ele em vez de arrancar um segundo', async () => {
  const feito = []
  let n = 0
  const fim = await abrir({
    responde: async () => n++ >= 2,
    vivo: () => true,
    arrancar: () => { feito.push('arranca') },
    navegador: () => { feito.push('abre') },
    esperar: async () => {},
    diz: () => {}
  })
  assert.equal(fim, 'arrancado')
  assert.deepEqual(feito, ['abre'])
})
