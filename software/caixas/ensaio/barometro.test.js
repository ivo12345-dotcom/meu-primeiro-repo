'use strict'
// Guardas sobre o barómetro da caixa 1, lidas do código (sem placa nenhuma, e sem sensor: ainda não há).
//   1. dorme: a ligação de dois fios só se abre, e os dois pinos só se tocam, por ordem do portátil;
//   2. a linha $AQP que a caixa manda é a que o portátil lê (os mesmos registos, os mesmos tamanhos);
//   3. os dois pinos não são de mais ninguém, e a espera por um sensor calado cabe na regra do ciclo.
// O que isto NÃO prova: a conversa com o sensor verdadeiro. Essa só se prova com ele ligado.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { ler, escrever } = require('../../signalk-arlequin-caixas/lib/linhas')
const barometro = require('../../signalk-arlequin-caixas/lib/barometro')

const RAIZ = path.join(__dirname, '..')
const BAROMETRO = 'caixa1/barometro.h'
const PROGRAMA = 'caixa1/caixa1.ino'

// o código sem os comentários de fim de linha (onde os nomes podem vir escritos por extenso), e com os
// fins de linha de uma maneira só (o git, no Windows, pode entregar os ficheiros com \r\n)
const semComentarios = (texto) => texto.replace(/\r\n/g, '\n').split('\n').map(l => l.replace(/\/\/.*$/, '')).join('\n')
// todos os ficheiros do programa das duas caixas: { 'caixa1/log.h': '<código>', ... }
const lerFontes = () => Object.fromEntries(['comum/src', 'caixa1', 'caixa2'].flatMap(pasta =>
  fs.readdirSync(path.join(RAIZ, pasta)).filter(n => /\.(h|ino|cpp)$/.test(n))
    .map(n => [`${pasta}/${n}`, semComentarios(fs.readFileSync(path.join(RAIZ, pasta, n), 'utf8'))])))

const escapar = (texto) => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// o corpo de uma função escrita à maneira deste programa: a chaveta que a fecha está sozinha, no princípio da linha
function corpo (codigo, assinatura) {
  const achado = new RegExp(`${escapar(assinatura)} \\{\\n([\\s\\S]*?)\\n\\}`).exec(codigo || '')
  return achado ? achado[1] : null
}
const vezes = (texto, pedaco) => texto.split(pedaco).length - 1

// Porque é que o barómetro não está a dormir: a lista do que deixava a caixa mexer na ligação de dois fios
// (ou nos dois pinos) sem o portátil mandar. Vazia quando está tudo certo.
function porqueNaoDorme (fontes) {
  const mal = []
  const baro = fontes[BAROMETRO]
  const programa = fontes[PROGRAMA]
  if (!baro) return [`falta o ${BAROMETRO}`]
  if (!programa) return [`falta o ${PROGRAMA}`]

  // só o barometro.h sabe da ligação de dois fios, dos pinos dela e das funções que a usam
  for (const [nome, codigo] of Object.entries(fontes)) {
    if (nome === BAROMETRO) continue
    if (/\bWire1?\b/.test(codigo)) mal.push(`${nome} usa a ligação de dois fios`)
    if (nome !== 'caixa1/pinos.h' && /PINO_BARO_/.test(codigo)) mal.push(`${nome} mexe nos pinos do barómetro`)
    if (nome !== PROGRAMA && /\bbaro[A-Z]\w*/.test(codigo)) mal.push(`${nome} chama o barómetro`)
  }

  // nasce desligado, e só há um sítio que o liga: a ordem do portátil
  if (!/static bool baroLigado = false;/.test(baro)) mal.push('o barómetro não nasce desligado')
  if (vezes(baro, 'baroLigado = true') !== 1) mal.push('o barómetro liga-se em mais de um sítio (ou em nenhum)')
  const manda = corpo(baro, 'static const char *baroManda(bool ligar, uint32_t agora)')
  if (manda === null) {
    mal.push('falta o baroManda')
  } else {
    const desligar = manda.indexOf('if (!ligar) {')
    const abrir = manda.indexOf('Wire.begin(')
    const ligar = manda.indexOf('baroLigado = true')
    if (desligar < 0 || !/if \(!ligar\) \{[^}]*return "ok";\s*\}/.test(manda)) mal.push('o baroManda não sai logo quando o mandam desligar')
    if (abrir < 0 || abrir < desligar) mal.push('a ligação de dois fios abre-se antes de se ver se é para ligar')
    if (ligar < 0 || ligar < desligar) mal.push('o barómetro fica ligado sem o mandarem')
  }
  // a ligação só se abre aí, e os pinos só aí se usam
  if (vezes(baro, 'Wire.begin(') !== 1 || (manda !== null && vezes(manda, 'Wire.begin(') !== 1)) mal.push('a ligação de dois fios abre-se fora do baroManda')
  if (vezes(baro, 'PINO_BARO_') !== 2 || (manda !== null && vezes(manda, 'PINO_BARO_') !== 2)) mal.push('os pinos do barómetro usam-se fora do baroManda')
  if (/pinMode|digitalWrite|digitalRead|gpio_/.test(baro)) mal.push('o barometro.h mexe em pinos à mão')

  // o que corre em todas as voltas do ciclo começa por ver se está ligado
  const corre = corpo(baro, 'static void baroCorre(uint32_t agora)')
  if (corre === null) mal.push('falta o baroCorre')
  else if (!/^\s*if \(!baroLigado \|\|[^;]*\) return;/.test(corre)) mal.push('o baroCorre não começa por ver se o barómetro está ligado')

  // no programa: nada no arranque; a ordem só no comando "barometro"; o resto só no ciclo
  const arranque = corpo(programa, 'void setup()')
  const ciclo = corpo(programa, 'void loop()')
  if (arranque === null || ciclo === null) {
    mal.push('não acho o arranque ou o ciclo do programa')
  } else {
    if (/baro/i.test(arranque)) mal.push('o arranque da caixa mexe no barómetro')
    if (vezes(programa, 'baroCorre(') !== 1 || vezes(ciclo, 'baroCorre(agora)') !== 1) mal.push('o baroCorre não é chamado uma vez só, no ciclo')
  }
  const ramo = /strcmp\(nome, "barometro"\) == 0([\s\S]*?)\} else if/.exec(programa)
  if (vezes(programa, 'baroManda(') !== 1 || !ramo || vezes(ramo[1], 'baroManda(') !== 1) mal.push('o baroManda é chamado fora do comando "barometro"')
  const outros = (programa.match(/\bbaro[A-Z]\w*/g) || []).filter(n => n !== 'baroManda' && n !== 'baroCorre')
  if (outros.length) mal.push(`o programa chama ${[...new Set(outros)].join(', ')} diretamente`)
  return mal
}

test('o barómetro dorme: a caixa 1 só abre a ligação de dois fios, e só toca nos dois pinos, quando o portátil manda', () => {
  assert.deepEqual(porqueNaoDorme(lerFontes()), [])
})

test('a guarda do sono dá pelos enganos: ligá-lo no arranque, abrir a ligação noutro sítio, nascer ligado, o ciclo sem a verificação', () => {
  const boas = lerFontes()
  const com = (nome, troca) => {
    const novo = troca(boas[nome])
    assert.notEqual(novo, boas[nome], `a troca em ${nome} não mudou nada: o ensaio não estava a ensaiar`)
    return porqueNaoDorme({ ...boas, [nome]: novo })
  }
  assert.match(com(PROGRAMA, c => c.replace('  radioIniciar();\n', '  radioIniciar();\n  baroManda(true, millis());\n')).join('; '), /arranque da caixa mexe no barómetro/)
  assert.match(com('caixa1/log.h', c => `${c}\nstatic void outra() { Wire.begin(32, 33); }\n`).join('; '), /caixa1\/log\.h usa a ligação de dois fios/)
  assert.match(com('caixa2/caixa2.ino', c => `${c}\nstatic void outra() { baroProcura(); }\n`).join('; '), /caixa2\/caixa2\.ino chama o barómetro/)
  assert.match(com(BAROMETRO, c => c.replace('static bool baroLigado = false;', 'static bool baroLigado = true;')).join('; '), /não nasce desligado/)
  assert.match(com(BAROMETRO, c => c.replace(/if \(!baroLigado \|\| /, 'if (')).join('; '), /não começa por ver se o barómetro está ligado/)
  assert.match(com(BAROMETRO, c => c.replace('static bool baroProcura() {\n', 'static bool baroProcura() {\n  Wire.begin(PINO_BARO_DADOS, PINO_BARO_RELOGIO, 100000UL);\n')).join('; '), /abre-se fora do baroManda/)
  assert.match(com(BAROMETRO, c => c.replace(/ {2}if \(!ligar\) \{[^}]*\}\n/, '')).join('; '), /não sai logo quando o mandam desligar/)
  assert.match(com(PROGRAMA, c => c.replace('  baroCorre(agora);\n', '  baroCorre(agora);\n  baroProcura();\n')).join('; '), /chama baroProcura diretamente/)
  assert.deepEqual(porqueNaoDorme({ ...boas, [BAROMETRO]: undefined }), [`falta o ${BAROMETRO}`])
})

// Os registos e os tamanhos são os que as contas do portátil esperam (lib/barometro.js): os números de
// fábrica de 0x88 a 0xA1 (26 bytes) e de 0xE1 a 0xE7 (7), e a leitura de 0xF7 a 0xFE (8).
test('a linha do barómetro que a caixa manda é a que o portátil lê: os mesmos registos, os mesmos tamanhos, a mesma ordem', () => {
  const baro = lerFontes()[BAROMETRO]
  const numero = (re) => { const a = re.exec(baro); assert.ok(a, `não acho ${re}`); return Number(a[1]) }
  assert.equal(numero(/BARO_REG_FABRICA1 = (0x[0-9A-Fa-f]+);/), 0x88)
  assert.equal(numero(/BARO_REG_FABRICA2 = (0x[0-9A-Fa-f]+);/), 0xE1)
  assert.equal(numero(/BARO_REG_LEITURA = (0x[0-9A-Fa-f]+);/), 0xF7)
  assert.equal(numero(/BARO_CHIP_BME280 = (0x[0-9A-Fa-f]+);/), barometro.BME280)
  const f1 = numero(/static uint8_t baroFabrica1\[(\d+)\];/)
  const f2 = numero(/static uint8_t baroFabrica2\[(\d+)\];/)
  const leitura = numero(/uint8_t leitura\[(\d+)\];/)
  assert.deepEqual([f1, f2, leitura], [26, 7, 8])
  // cada bocado lê-se inteiro, do registo certo, e é esse que segue na linha, por esta ordem
  assert.match(baro, /baroLe\(e, BARO_REG_FABRICA1, baroFabrica1, sizeof\(baroFabrica1\)\)/)
  assert.match(baro, /baroLe\(e, BARO_REG_FABRICA2, baroFabrica2, sizeof\(baroFabrica2\)\)/)
  assert.match(baro, /baroLe\(baroEndereco, BARO_REG_LEITURA, leitura, sizeof\(leitura\)\)/)
  assert.match(baro, /baroHex\(baroFabrica1, sizeof\(baroFabrica1\), f1\);\s*baroHex\(baroFabrica2, sizeof\(baroFabrica2\), f2\);\s*baroHex\(leitura, sizeof\(leitura\), l\);/)
  assert.match(baro, /AqLinha\("P"\)\.u\(\+\+baroN\)\.i\(baroChip\)\.t\(f1\)\.t\(f2\)\.t\(l\)\.manda\(Serial\);/)
  // e uma linha com esses tamanhos é a que o leitor do portátil aceita (com um byte a menos já não)
  const hex = (bytes) => 'A5'.repeat(bytes)
  const lida = ler(escrever('P', [7, barometro.BME280, hex(f1), hex(f2), hex(leitura)]).trim())
  assert.deepEqual(lida, { tipo: 'barometro', n: 7, chip: barometro.BME280, calib1: hex(26), calib2: hex(7), dados: hex(8) })
  assert.equal(ler(escrever('P', [7, barometro.BME280, hex(f1 - 1), hex(f2), hex(leitura)]).trim()), null)
})

test('os pinos do barómetro (D32 e D33) não são de mais nada na caixa 1', () => {
  const fontes = lerFontes()
  const pinos = Object.entries(fontes).filter(([nome]) => nome.startsWith('caixa1/'))
    .flatMap(([, codigo]) => [...codigo.matchAll(/const int (PINO_\w+) = (\d+);/g)].map(a => [a[1], Number(a[2])]))
  const de = (pino) => pinos.filter(([, n]) => n === pino).map(([nome]) => nome)
  assert.deepEqual(de(32), ['PINO_BARO_DADOS'])
  assert.deepEqual(de(33), ['PINO_BARO_RELOGIO'])
})

// A regra do ciclo da caixa: nada espera mais de 50 ms. O pior caso do barómetro é um endereço calado
// (uma espera inteira), o outro a responder (umas 7 ms de conversas e as duas esperas de 5 ms pelo
// recomeço) e a falhar na última conversa (outra espera inteira).
test('um sensor calado nunca prende o ciclo mais de 50 ms', () => {
  const baro = lerFontes()[BAROMETRO]
  const limite = Number(/BARO_LIMITE_MS = (\d+);/.exec(baro)[1])
  const esperas = [...baro.matchAll(/delay\((\d+)\);/g)].map(a => Number(a[1]))
  assert.deepEqual(esperas, [5], 'as esperas à mão do barometro.h mudaram: refazer esta conta')
  assert.match(baro, /for \(uint8_t vez = 0; vez < 2 && /, 'o número de esperas pelo recomeço mudou: refazer esta conta')
  assert.match(baro, /Wire\.setTimeOut\(BARO_LIMITE_MS\);/)
  const pior = limite + 7 + 2 * esperas[0] + limite
  assert.ok(pior <= 50, `no pior caso o barómetro prendia o ciclo ${pior} ms`)
})

test('quem tem o programa antigo é mandado gravar a versão que trouxe o barómetro, e o programa de agora já a tem', () => {
  const versao = /#define AQ_VERSAO "(\d+)\.(\d+)\.(\d+)"/.exec(fs.readFileSync(path.join(RAIZ, 'comum/src/arlequin_versao.h'), 'utf8'))
  assert.ok(versao, 'não acho a versão do programa das caixas')
  const pedida = /gravar a (\d+)\.(\d+)\.(\d+) ou mais nova/.exec(barometro.dizerResposta('desconhecido'))
  assert.ok(pedida, 'o aviso do programa antigo já não diz que versão gravar')
  assert.deepEqual(pedida.slice(1, 4).map(Number), [0, 4, 1])
  const valor = (v) => Number(v[1]) * 1e6 + Number(v[2]) * 1e3 + Number(v[3])
  assert.ok(valor(versao) >= valor(pedida), `o programa das caixas (${versao[0]}) é mais velho do que a versão que o aviso manda gravar`)
})
