'use strict'
// O que os testes das portas usam: uma SerialPort a fingir e os relógios do teste.
const { EventEmitter } = require('node:events')

// Uma SerialPort a fingir. Lembra-se de todas as que se criaram, abre sem erro (a não ser que o nome
// esteja em naoAbrem) e, depois de abrir, chama o aoAbrir desse nome, para o teste "mandar" bytes.
// Como a verdadeira, responde ao open() e ao close() mais tarde, nunca na mesma volta, e dá o
// evento 'close' também quando é o programa a fechá-la. E, como no Windows, uma porta que outro tenha
// aberta não abre: é o que acontece a duas procuras que queiram a mesma. Fechar leva o seu tempo: entre
// o pedido e o sistema largar a porta de facto, ela continua ocupada para quem a quiser abrir (visto ao
// vivo a 30/11/2026: uma procura abria a porta que a outra tinha acabado de mandar fechar, e falhava).
// naoFecham: os nomes das portas que o sistema nunca chega a largar (o close() não responde).
function portasAFingir ({ lista = [], naoAbrem = {}, naoFecham = {}, aoAbrir = {}, falhaDaLista = null } = {}) {
  const criadas = []
  const estado = { falhaDaLista }
  let listagens = 0
  class Porta extends EventEmitter {
    constructor (opcoes) {
      super()
      this.opcoes = opcoes
      this.path = opcoes.path
      this.isOpen = false
      this.escritas = [] // o que o programa mandou para a porta
      criadas.push(this)
    }

    open (cb) {
      setImmediate(() => {
        if (naoAbrem[this.path]) return cb(new Error(naoAbrem[this.path]))
        if (criadas.some(p => p !== this && p.path === this.path && p.ocupada)) return cb(new Error(`Opening ${this.path}: Access denied`))
        this.isOpen = true
        this.ocupada = true
        cb(null)
        if (aoAbrir[this.path]) aoAbrir[this.path](this)
      })
    }

    close (cb) {
      if (!this.isOpen) return setImmediate(() => cb && cb(new Error('Port is not open')))
      this.isOpen = false
      if (naoFecham[this.path]) return
      const daquiA = (voltas, feito) => (voltas === 0 ? feito() : setImmediate(() => daquiA(voltas - 1, feito)))
      daquiA(4, () => {
        this.ocupada = false
        if (cb) cb(null)
        this.emit('close', null)
      })
    }

    write (dados) { this.escritas.push(String(dados)); return true }

    static list () {
      listagens++
      return estado.falhaDaLista ? Promise.reject(new Error(estado.falhaDaLista)) : Promise.resolve(lista.map(p => ({ ...p })))
    }
  }
  return { SerialPort: Porta, criadas, lista, naoAbrem, aoAbrir, estado, listagens: () => listagens }
}

// Os relógios do teste (só o setTimeout): ligam-se uma vez por teste, mesmo que ele abra duas fontes.
const comRelogios = new WeakSet()
function relogios (t) {
  if (comRelogios.has(t)) return
  t.mock.timers.enable({ apis: ['setTimeout'] })
  comRelogios.add(t)
}

// Deixa correr o que ficou marcado para "logo a seguir": os open, os close e as promessas.
async function assentar () {
  for (let i = 0; i < 10; i++) await new Promise(resolve => setImmediate(resolve))
}

// O cabo que sai: a porta fecha sem ninguém pedir.
function cair (porta) {
  porta.isOpen = false
  porta.ocupada = false
  porta.emit('close', Object.assign(new Error('desligada'), { disconnected: true }))
}

// Avança os relógios do teste aos bocados, deixando assentar entre cada um.
async function passar (t, ms, vezes) {
  await assentar()
  for (let i = 0; i < vezes; i++) {
    t.mock.timers.tick(ms)
    await assentar()
  }
}

module.exports = { portasAFingir, relogios, assentar, passar, cair }
