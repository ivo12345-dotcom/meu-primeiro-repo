'use strict'
// O programa da caixa a fingir (caixa-a-fingir.js): as opções e, pela porta TCP verdadeira, o caminho de
// uma ordem a seco. Nunca toca na chave verdadeira do portátil: a chave é dada de fora.
const test = require('node:test')
const assert = require('node:assert/strict')
const net = require('node:net')
const { argumentos, correr } = require('../caixa-a-fingir')
const { ler, escrever } = require('../../../signalk-arlequin-caixas/lib/linhas')
const { camposDaOrdem, PARAR, A_SECO } = require('../../../signalk-arlequin-caixas/lib/assinatura')
const { RESULTADO: R } = require('../../../signalk-arlequin-caixas/lib/ordens')

const CHAVE = Buffer.from('0f0e0d0c0b0a09080706050403020100', 'hex') // uma chave só destes testes

test('as opções: as de sempre, o painel desligado e o motor que não pega', () => {
  assert.deepEqual(argumentos([]), { porta: 8765, portaGps: 8766, semCaixa2: false, semVento: false, lixo: false, pararAos: null, painelDesligado: false, naoPega: false })
  const o = argumentos(['--painel-desligado', '--nao-pega', '--porta', '9001', '--sem-vento'])
  assert.deepEqual([o.painelDesligado, o.naoPega, o.porta, o.semVento], [true, true, 9001, true])
  assert.throws(() => argumentos(['--outra-coisa']), /não conheço/)
  assert.throws(() => argumentos(['--porta', 'x']), /número/)
})

test('pela porta da caixa: o que ela manda lê-se, e uma ordem a seco tem resposta da caixa do motor', async (t) => {
  const ditos = []
  const { acabar, pronto } = correr({ ...argumentos([]), porta: 0, portaGps: 0 }, { chave: CHAVE, dizer: (texto) => ditos.push(texto) })
  t.after(acabar)
  const { porta } = await pronto
  const s = net.connect({ host: '127.0.0.1', port: porta })
  t.after(() => s.destroy())
  const lidas = []
  let resto = ''
  s.on('data', (bocado) => {
    const partes = (resto + bocado.toString('latin1')).split('\n')
    resto = partes.pop()
    for (const parte of partes) lidas.push(ler(parte))
  })
  // espera por uma linha que sirva (o programa anda pelo relógio verdadeiro: o estado sai de segundo a segundo)
  const ate = async (serve) => {
    const prazo = Date.now() + 5000
    while (Date.now() < prazo) {
      const achada = lidas.find(l => l && serve(l))
      if (achada) return achada
      await new Promise(resolve => setTimeout(resolve, 20))
    }
    throw new Error('a linha não chegou em 5 s')
  }
  const estado = await ate(l => l.tipo === 'ordens')
  assert.deepEqual([estado.chave, estado.motor, estado.rele], [true, true, 0])
  s.write(`${escrever('C', ['ordem', ...camposDaOrdem(CHAVE, PARAR | A_SECO, estado.vez)])}\n`)
  const resposta = await ate(l => l.tipo === 'resposta')
  assert.deepEqual([resposta.comando, resposta.resultado], ['ordem', 'enviada'])
  const depois = await ate(l => l.tipo === 'ordens' && l.vezUltima === estado.vez)
  assert.deepEqual([depois.resultado, depois.rele, depois.seco], [R.ACEITE, PARAR, true])
  assert.ok(lidas.every(Boolean), 'tudo o que saiu pela porta se lê')
  assert.ok(ditos.some(texto => /ordem PARAR a seco: aceite/.test(texto)), ditos.join('\n'))
})

test('sem chave, o programa corre na mesma e a caixa do motor diz que não a tem', async (t) => {
  const { acabar, pronto } = correr({ ...argumentos([]), porta: 0, portaGps: 0 }, { chave: null, dizer: () => {} })
  t.after(acabar)
  const { porta } = await pronto
  const s = net.connect({ host: '127.0.0.1', port: porta })
  t.after(() => s.destroy())
  const estado = await new Promise((resolve, reject) => {
    let resto = ''
    const prazo = setTimeout(() => reject(new Error('o estado não chegou em 5 s')), 5000)
    s.on('data', (bocado) => {
      const partes = (resto + bocado.toString('latin1')).split('\n')
      resto = partes.pop()
      const achado = partes.map(ler).find(l => l && l.tipo === 'ordens')
      if (achado) { clearTimeout(prazo); resolve(achado) }
    })
  })
  assert.equal(estado.chave, false)
})
