#!/usr/bin/env node
'use strict'
// A guarda do programa do barco. É o que o Windows arranca sozinho quando o portátil liga (tarefa
// "Arlequin - programa do barco"): mantém o programa do barco de pé sem ninguém carregar em nada.
//
//   - se o programa já responde (arrancado pelo atalho ou à mão), não faz nada e volta a ver daí a meio minuto;
//   - se está parado, arranca-o e fica à espera; se ele cair, volta a arrancá-lo passados 5 segundos.
//
// Nunca arranca um segundo programa (só há uma porta para a caixa 1 e outra para o AIS), e não abre o
// ecrã: isso é com o atalho "Arlequin" ou com a aplicação do telemóvel.
//
// Para o programa do barco reler o código depois de uma alteração: fechar o processo cujo número está em
// ~/arlequin-dados/programa-do-barco.pid; a guarda arranca-o de novo sozinha.
//
//   node guarda.js

const fs = require('node:fs')
const path = require('node:path')
const { spawn, execFileSync } = require('node:child_process')
const { responde, vivo, REGISTO, PID } = require('./abrir')

const AQUI = __dirname
const PAUSAS = { 'ja-corria': 30000, 'a-arrancar': 30000, caiu: 5000, 'nao-arrancou': 60000 }

// Uma volta. o: { responde, vivo, correr, diz }. Devolve 'ja-corria', 'a-arrancar', 'caiu' ou 'nao-arrancou'.
async function volta (o) {
  if (await o.responde()) return 'ja-corria'
  if (o.vivo()) return 'a-arrancar'
  try {
    await o.correr()
  } catch (erro) {
    o.diz(`O programa do barco não arrancou: ${erro.message}`)
    return 'nao-arrancou'
  }
  return 'caiu'
}

// Para sempre (o.voltas só serve aos ensaios).
async function guardar (o) {
  for (let i = 0; o.voltas == null || i < o.voltas; i++) {
    const fim = await volta(o)
    await o.esperar(PAUSAS[fim])
  }
}

// O mesmo que "npm start", preso a esta guarda: a promessa só acaba quando o programa do barco acabar.
function correr () {
  return new Promise((resolve, reject) => {
    execFileSync(process.execPath, [path.join(AQUI, 'preparar.js'), 'bordo'], { cwd: AQUI, stdio: 'ignore' })
    fs.mkdirSync(path.dirname(REGISTO), { recursive: true })
    const registo = fs.openSync(REGISTO, 'a')
    fs.writeSync(registo, `\n== ${new Date().toISOString()} arrancado pela guarda\n`)
    const servidor = path.join(AQUI, '..', 'dev', 'node_modules', 'signalk-server', 'bin', 'signalk-server')
    const filho = spawn(process.execPath, [servidor, '-c', 'config'], { cwd: AQUI, windowsHide: true, stdio: ['ignore', registo, registo] })
    fs.closeSync(registo)
    filho.on('error', reject)
    filho.on('exit', resolve)
    if (filho.pid) fs.writeFileSync(PID, String(filho.pid))
  })
}

function diz (texto) {
  try {
    fs.mkdirSync(path.dirname(REGISTO), { recursive: true })
    fs.appendFileSync(REGISTO, `\n== ${new Date().toISOString()} guarda: ${texto}\n`)
  } catch {}
}

module.exports = { volta, guardar, PAUSAS }

if (require.main === module) {
  guardar({ responde, vivo, correr, diz, esperar: (ms) => new Promise(resolve => setTimeout(resolve, ms)) })
}
