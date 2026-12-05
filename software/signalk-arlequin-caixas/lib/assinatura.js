'use strict'
// A assinatura das ordens do motor (LIGAR e PARAR) e a chave com que se fazem.
//
// A chave são 16 bytes tirados à sorte, que só existem em dois sítios: num ficheiro deste portátil, FORA
// do repositório (que é público), e na memória da caixa 2, onde se põe pelo cabo USB
// (software/caixas/ensaio/chave.js). Pelo rádio nunca passa.
//
// A assinatura de uma ordem são os 8 primeiros bytes do HMAC-SHA256, com a chave, do texto
//   AQ-ORDEM,1,<qual>,<vez>
// (os dois números em decimal, sem sinal). A "vez" é um número que a caixa 2 tira à sorte e muda a cada
// ordem e de 10 em 10 s: uma ordem assinada só serve para essa vez. A mesma conta, do lado da caixa:
// software/caixas/caixa2/chave.h.

const crypto = require('node:crypto')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const BYTES = 16
const LIGAR = 1
const PARAR = 2
const A_SECO = 16 // somado ao 1 ou ao 2: a caixa faz as contas todas sem dar corrente ao relé
const HEX = /^[0-9a-fA-F]{32}$/

const textoDaOrdem = (qual, vez) => `AQ-ORDEM,1,${qual >>> 0},${vez >>> 0}`

// Os dois números da assinatura (de 32 bits, sem sinal).
function assinar (chave, qual, vez) {
  const m = crypto.createHmac('sha256', chave).update(textoDaOrdem(qual, vez), 'ascii').digest()
  return [m.readUInt32BE(0), m.readUInt32BE(4)]
}

// Os campos do comando "ordem" que se dá à caixa 1: $AQC,ordem,<qual>,<vez>,<a>,<b>. A caixa lê os
// números com sinal (32 bits): acima de 2 147 483 647 vão negativos, e do outro lado dão o mesmo.
function camposDaOrdem (chave, qual, vez) {
  const [a, b] = assinar(chave, qual, vez)
  return [qual >>> 0, vez | 0, a | 0, b | 0]
}

// Os campos do comando "chave" que se dá à caixa 2 pelo USB: a chave em quatro números de 32 bits.
const camposDaChave = (chave) => [0, 4, 8, 12].map(i => chave.readInt32BE(i))

// Onde o portátil guarda a chave: na pasta da pessoa, nunca dentro do repositório.
const ficheiroDaChave = () => path.join(os.homedir(), '.arlequin', 'chave-do-motor')

// A chave que está no ficheiro, ou null (sem ficheiro, estragado, ou todo a zeros: é não ter chave).
function lerChave (ficheiro = ficheiroDaChave()) {
  let texto
  try {
    texto = fs.readFileSync(ficheiro, 'utf8').trim()
  } catch {
    return null
  }
  if (!HEX.test(texto)) return null
  const chave = Buffer.from(texto, 'hex')
  return chave.some(b => b !== 0) ? chave : null
}

// A chave do portátil: a que houver, ou uma nova tirada à sorte e guardada. Nunca troca a que já há (a
// caixa 2 deixava de reconhecer o portátil), nem mexe num ficheiro que não perceba.
function garantirChave (ficheiro = ficheiroDaChave()) {
  if (fs.existsSync(ficheiro)) {
    const chave = lerChave(ficheiro)
    if (!chave) throw new Error(`o ficheiro ${ficheiro} existe mas não é uma chave: vê o que é antes de o apagar`)
    return { chave, nova: false }
  }
  let chave
  do { chave = crypto.randomBytes(BYTES) } while (!chave.some(b => b !== 0))
  fs.mkdirSync(path.dirname(ficheiro), { recursive: true })
  // 'wx': se entretanto apareceu um ficheiro, falha em vez de o trocar; 0o600: só a própria pessoa o lê
  fs.writeFileSync(ficheiro, `${chave.toString('hex')}\n`, { flag: 'wx', mode: 0o600 })
  return { chave, nova: true }
}

module.exports = { BYTES, LIGAR, PARAR, A_SECO, textoDaOrdem, assinar, camposDaOrdem, camposDaChave, ficheiroDaChave, lerChave, garantirChave }
