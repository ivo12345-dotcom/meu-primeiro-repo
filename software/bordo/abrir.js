#!/usr/bin/env node
'use strict'
// O atalho "Arlequin" do ambiente de trabalho chama isto (por abrir.cmd): abre o ecrã do barco no
// navegador. Se o programa do barco ainda não estiver a correr, arranca-o primeiro, à parte desta
// janela (fica a correr depois de ela fechar), e espera que ele responda antes de abrir o ecrã.
//
// Nunca arranca um segundo programa: só há uma porta para a caixa 1 e outra para o AIS. Por isso a
// primeira coisa é perguntar à porta 3000 se já lá está alguém.
//
// O que o programa do barco escreve fica em ~/arlequin-dados/programa-do-barco.log.
//
//   node abrir.js

const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawn, execFileSync } = require('node:child_process')

const AQUI = __dirname
const ECRA = 'http://localhost:3000/arlequin-ecra/'
const SONDA = 'http://localhost:3000/signalk'
const REGISTO = path.join(os.homedir(), 'arlequin-dados', 'programa-do-barco.log')
const PID = path.join(os.homedir(), 'arlequin-dados', 'programa-do-barco.pid')
const TENTATIVAS = 120 // segundos à espera de que o programa responda (num portátil frio leva perto de um minuto)

// o: { responde, arrancar, navegador, esperar, diz, tentativas, registo }
// Devolve 'ja-corria', 'arrancado', 'sem-resposta' ou 'nao-arrancou'.
async function abrir (o) {
  if (await o.responde()) {
    o.navegador(ECRA)
    return 'ja-corria'
  }
  o.diz('A arrancar o programa do barco. Pode levar um minuto; o ecrã abre sozinho.')
  if (!o.vivo?.()) { // se a guarda (guarda.js) ou outro atalho já o está a arrancar, só espero por ele
    try {
      o.arrancar()
    } catch (erro) {
      o.diz(`O programa do barco não arrancou: ${erro.message}`)
      return 'nao-arrancou'
    }
  }
  const tentativas = o.tentativas ?? TENTATIVAS
  for (let i = 0; i < tentativas; i++) {
    await o.esperar(1000)
    if (await o.responde()) {
      o.navegador(ECRA)
      return 'arrancado'
    }
  }
  o.diz(`O programa do barco não respondeu em ${tentativas} segundos. O que ele escreveu está em ${o.registo ?? REGISTO}`)
  return 'sem-resposta'
}

// Há um programa do barco arrancado por nós (atalho ou guarda) que ainda existe? Serve para não arrancar
// um segundo enquanto o primeiro ainda não responde (num portátil frio leva perto de um minuto).
function vivo (ficheiro = PID) {
  try {
    if (fs.statSync(ficheiro).mtimeMs < Date.now() - os.uptime() * 1000) return false // é de antes de o portátil ligar
    process.kill(Number(fs.readFileSync(ficheiro, 'utf8')), 0)
    return true
  } catch {
    return false
  }
}

async function responde () {
  try {
    const r = await fetch(SONDA, { signal: AbortSignal.timeout(2000) })
    return r.ok
  } catch {
    return false
  }
}

// O mesmo que "npm start": prepara a pasta do barco e arranca o servidor, mas solto desta janela.
function arrancar () {
  execFileSync(process.execPath, [path.join(AQUI, 'preparar.js'), 'bordo'], { cwd: AQUI, stdio: 'inherit' })
  fs.mkdirSync(path.dirname(REGISTO), { recursive: true })
  const registo = fs.openSync(REGISTO, 'a')
  fs.writeSync(registo, `\n== ${new Date().toISOString()} arrancado pelo atalho\n`)
  const servidor = path.join(AQUI, '..', 'dev', 'node_modules', 'signalk-server', 'bin', 'signalk-server')
  const filho = spawn(process.execPath, [servidor, '-c', 'config'], { cwd: AQUI, detached: true, windowsHide: true, stdio: ['ignore', registo, registo] })
  if (filho.pid) fs.writeFileSync(PID, String(filho.pid))
  filho.unref()
  fs.closeSync(registo)
}

function navegador (url) {
  spawn('cmd', ['/c', 'start', '', url], { detached: true, windowsHide: true, stdio: 'ignore' }).unref()
}

module.exports = { abrir, responde, vivo, ECRA, SONDA, REGISTO, PID }

if (require.main === module) {
  abrir({ responde, vivo, arrancar, navegador, esperar: (ms) => new Promise(resolve => setTimeout(resolve, ms)), diz: (texto) => console.log(texto) })
    .then(fim => { process.exitCode = fim === 'ja-corria' || fim === 'arrancado' ? 0 : 1 })
    .catch(erro => { console.error(erro.message); process.exitCode = 1 })
}
