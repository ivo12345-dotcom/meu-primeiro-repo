'use strict'
// O atalho "Arlequin" do ambiente de trabalho (abrir.cmd → abrir.js): abre o ecrã do barco e, se o
// programa do barco não estiver a correr, arranca-o primeiro. Aqui nada arranca nem abre de verdade:
// quem responde, quem arranca e quem abre o navegador são dados de fora.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const { abrir, ECRA, SONDA } = require('../abrir')

function cena (respostas) {
  const feito = []
  let i = 0
  return {
    feito,
    o: {
      responde: async () => { feito.push('pergunta'); return respostas[Math.min(i++, respostas.length - 1)] },
      arrancar: () => { feito.push('arranca') },
      navegador: (url) => { feito.push('abre ' + url) },
      esperar: async () => { feito.push('espera') },
      diz: (texto) => { feito.push('diz ' + texto) }
    }
  }
}

test('o ecrã e a pergunta são do próprio portátil, na porta do programa do barco', () => {
  assert.equal(ECRA, 'http://localhost:3000/arlequin-ecra/')
  assert.equal(SONDA, 'http://localhost:3000/signalk')
})

test('com o programa do barco já a correr não arranca outro: só abre o ecrã', async () => {
  const { feito, o } = cena([true])
  assert.equal(await abrir(o), 'ja-corria')
  assert.equal(feito.includes('arranca'), false, 'só há uma porta para a caixa 1: nunca um segundo programa')
  assert.deepEqual(feito.filter(f => f.startsWith('abre')), ['abre ' + ECRA])
})

test('com o programa parado: arranca-o uma vez, espera que responda e só então abre o ecrã', async () => {
  const { feito, o } = cena([false, false, false, true])
  assert.equal(await abrir(o), 'arrancado')
  assert.equal(feito.filter(f => f === 'arranca').length, 1)
  const arranca = feito.indexOf('arranca')
  const abre = feito.indexOf('abre ' + ECRA)
  assert.ok(arranca > feito.indexOf('pergunta'), 'pergunta primeiro se já corre')
  assert.ok(abre > arranca, 'o ecrã só depois de arrancar')
  assert.equal(feito.slice(0, abre).filter(f => f === 'pergunta').length, 4, 'abre logo à primeira resposta')
  assert.equal(feito.filter(f => f.startsWith('abre')).length, 1)
  assert.ok(feito.some(f => /^diz .*arrancar/i.test(f)), 'diz que está a arrancar, para não parecer parado')
})

test('se o programa não responder a tempo: não abre um ecrã vazio e diz onde está o registo', async () => {
  const { feito, o } = cena([false])
  assert.equal(await abrir({ ...o, tentativas: 5, registo: 'C:/dados/programa.log' }), 'sem-resposta')
  assert.equal(feito.filter(f => f === 'arranca').length, 1)
  assert.equal(feito.filter(f => f === 'espera').length, 5)
  assert.equal(feito.some(f => f.startsWith('abre')), false)
  assert.ok(feito.some(f => f.startsWith('diz') && f.includes('C:/dados/programa.log')))
})

test('se arrancar falhar: diz porquê e não abre o ecrã', async () => {
  const { feito, o } = cena([false])
  const fim = await abrir({ ...o, arrancar: () => { throw new Error('falta a pasta config') } })
  assert.equal(fim, 'nao-arrancou')
  assert.equal(feito.some(f => f.startsWith('abre')), false)
  assert.ok(feito.some(f => f.startsWith('diz') && f.includes('falta a pasta config')))
})

test('abrir.cmd chama o abrir.js que está ao lado dele e deixa a janela aberta quando corre mal', () => {
  const cmd = fs.readFileSync(path.join(__dirname, '..', 'abrir.cmd'), 'utf8')
  assert.match(cmd, /node "%~dp0abrir\.js"/)
  assert.match(cmd, /if errorlevel 1 pause/i)
})
