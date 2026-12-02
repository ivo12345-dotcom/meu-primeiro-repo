'use strict'
// Os dois relés da caixa 2, que fazem de dedo nos botões do motor: o 1 é o de LIGAR (START), o 2 o de
// PARAR (STOP). Ensaios com a caixa 2 verdadeira ligada ao portátil por USB:
//   ARLEQUIN_CAIXA2=COM7 npm test        (na pasta software/caixas)
//
// REGRA: os ensaios automáticos NUNCA dão corrente a um relé. No barco os relés estão ligados aos botões
// do motor, e um "npm test" não pode dar ao arranque nem parar o motor de ninguém. Por isso aqui só se usa
// a ordem "a seco" (rele-seco), que faz as contas todas (qual está fechado, quanto falta, os limites) sem
// pôr corrente no pino. Dar corrente a sério só à mão, com ensaio/estalar.js, e há um ensaio em baixo que
// lê o código e falha se outro ficheiro o fizer.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { abrir, comPlaca, espera } = require('./placa')
const { ler } = require('../../signalk-arlequin-caixas/lib/linhas')
const { pedido, MAXIMO_MS } = require('./estalar')

const P2 = comPlaca('ARLEQUIN_CAIXA2')
const COM_A_2 = P2 ? {} : { skip: 'sem a caixa 2 ligada: definir ARLEQUIN_CAIXA2=COMx' }

const contadores = (texto) => Object.fromEntries(texto.split(';').map(par => { const [k, v] = par.split('='); return [k, Number(v)] }))
const reles = async (p) => contadores(await p.manda('reles'))

// Abre a porta da caixa 2, larga os relés, corre o ensaio e larga-os outra vez, aconteça o que acontecer.
async function comA2 (ensaio) {
  const p = await abrir(P2)
  try {
    assert.equal(await p.manda('largar'), 'ok')
    await ensaio(p)
  } finally {
    await p.manda('largar').catch(() => {})
    await p.fechar()
  }
}

test('relés: depois de "largar" não há nenhum fechado nem com corrente, e o limite é o do programa', COM_A_2, () => comA2(async (p) => {
  const r = await reles(p)
  assert.equal(r.fechado, 0)
  assert.equal(r.corrente, 0)
  assert.equal(r.falta, 0)
  assert.equal(r.maximo, MAXIMO_MS, 'o limite da caixa não é o do ensaio/estalar.js')
}))

for (const [qual, nome] of [[1, 'LIGAR'], [2, 'PARAR']]) {
  test(`relés, a seco: a ordem fecha o relé ${qual} (${nome}) pelo tempo pedido, sem corrente, e ele abre sozinho`, COM_A_2, () => comA2(async (p) => {
    const antes = await reles(p)
    assert.equal(await p.manda('rele-seco', qual, 600), 'ok')
    const durante = await reles(p)
    assert.equal(durante.fechado, qual)
    assert.equal(durante.corrente, 0, 'a ordem a seco deu corrente ao relé')
    assert.ok(durante.falta > 300 && durante.falta <= 600, `faltavam ${durante.falta} ms de 600`)
    assert.equal(durante.ordens - antes.ordens, 1)
    await espera(800)
    const depois = await reles(p)
    assert.equal(depois.fechado, 0, 'o relé não abriu sozinho ao fim do tempo')
    assert.equal(depois.falta, 0)
  }))
}

test('relés, a seco: um de cada vez; a ordem para o outro abre o primeiro', COM_A_2, () => comA2(async (p) => {
  assert.equal(await p.manda('rele-seco', 1, 3000), 'ok')
  assert.equal((await reles(p)).fechado, 1)
  assert.equal(await p.manda('rele-seco', 2, 500), 'ok')
  const r = await reles(p)
  assert.equal(r.fechado, 2)
  assert.ok(r.falta <= 500, `ficou com o tempo do primeiro: ${r.falta} ms`)
  await espera(700)
  assert.equal((await reles(p)).fechado, 0, 'acabado o tempo do segundo, o primeiro voltou a fechar ou o segundo não abriu')
}))

test('relés, a seco: "largar" abre logo, sem esperar pelo fim do tempo', COM_A_2, () => comA2(async (p) => {
  assert.equal(await p.manda('rele-seco', 2, 5000), 'ok')
  assert.equal((await reles(p)).fechado, 2)
  assert.equal(await p.manda('largar'), 'ok')
  const r = await reles(p)
  assert.equal(r.fechado, 0)
  assert.equal(r.falta, 0)
}))

test('relés, a seco: fora dos limites a caixa recusa e não mexe em nada', COM_A_2, () => comA2(async (p) => {
  assert.equal(await p.manda('rele-seco', 2, 4000), 'ok')
  const antes = await reles(p)
  // o relé que não existe, o tempo a zero ou negativo, e o tempo acima do limite. Só a seco: a ordem a
  // sério passa pela mesma conta dos limites (reles.h), e daqui nunca se manda, nem para ser recusada.
  for (const [qual, ms] of [[0, 500], [3, 500], [-1, 500], [1, 0], [1, -5], [1, MAXIMO_MS + 1], [2, 60000]]) {
    assert.equal(await p.manda('rele-seco', qual, ms), 'fora-dos-limites', `rele-seco,${qual},${ms}`)
  }
  // com valores a menos ou a mais não é ordem nenhuma
  assert.equal(await p.manda('rele-seco', 1), 'desconhecido')
  assert.equal(await p.manda('rele-seco', 1, 500, 1), 'desconhecido')
  const depois = await reles(p)
  assert.equal(depois.fechado, 2, 'uma ordem recusada abriu ou trocou o relé que estava fechado')
  assert.equal(depois.corrente, 0)
  assert.equal(depois.ordens, antes.ordens, 'uma ordem recusada contou como aceite')
  assert.ok(depois.falta > 2000, `uma ordem recusada mexeu no tempo: faltam ${depois.falta} ms`)
}))

test('relés: depois de a caixa recomeçar (presa, e o cão de guarda a reiniciá-la) não fica nenhum fechado', COM_A_2, async () => {
  const p = await abrir(P2)
  try {
    assert.equal(await p.manda('rele-seco', 1, 9000), 'ok')
    assert.equal((await reles(p)).fechado, 1)
    assert.equal(await p.manda('prender'), 'ok')
    // presa, não responde; ao fim de 5 s recomeça e o batimento volta a contar do zero
    await p.ate((l) => { const b = ler(l); return b && b.tipo === 'batimento' && b.caixa === 2 && b.ms < 4000 ? b : null }, 15000, 'o batimento da caixa 2 depois de recomeçar')
    const r = await reles(p)
    assert.equal(r.fechado, 0)
    assert.equal(r.corrente, 0)
    assert.equal(r.ordens, 0)
  } finally {
    await p.manda('largar').catch(() => {})
    await p.fechar()
  }
})

// ---- sem placa nenhuma: correm sempre ----

test('estalar.js: lê o pedido da linha de comandos e recusa o que não percebe', () => {
  assert.deepEqual(pedido(['COM7', 'ligar']), { porta: 'COM7', nome: 'ligar', qual: 1, ms: 500 })
  assert.deepEqual(pedido(['COM7', 'parar', '2000']), { porta: 'COM7', nome: 'parar', qual: 2, ms: 2000 })
  assert.deepEqual(pedido(['com12', 'LIGAR', String(MAXIMO_MS)]), { porta: 'com12', nome: 'ligar', qual: 1, ms: MAXIMO_MS })
  for (const mau of [[], ['COM7'], ['ligar', '500'], ['COM7', 'arrancar'], ['COM7', 'ligar', '0'], ['COM7', 'ligar', '-5'],
    ['COM7', 'ligar', '1.5'], ['COM7', 'ligar', 'muito'], ['COM7', 'ligar', String(MAXIMO_MS + 1)], ['COM7', 'ligar', '500', 'mais']]) {
    const r = pedido(mau)
    assert.ok(r && typeof r.erro === 'string' && r.erro.length > 0, `aceitou: ${JSON.stringify(mau)} → ${JSON.stringify(r)}`)
    assert.equal(r.qual, undefined)
  }
})

test('o limite do ensaio/estalar.js é o que está no programa da caixa 2', () => {
  const codigo = fs.readFileSync(path.join(__dirname, '..', 'caixa2', 'reles.h'), 'utf8')
  const m = /const\s+long\s+RELE_MAXIMO_MS\s*=\s*(\d+)\s*;/.exec(codigo)
  assert.ok(m, 'não encontro o RELE_MAXIMO_MS em caixa2/reles.h')
  assert.equal(Number(m[1]), MAXIMO_MS)
  assert.ok(MAXIMO_MS <= 10000, 'o desenho diz: nenhum relé fechado mais de 10 s')
})

// A ordem a sério (a que dá corrente ao relé) só pode sair do ensaio/estalar.js, que se corre à mão.
function quemDaCorrente (raiz = path.join(__dirname, '..')) {
  const achados = []
  const ver = (pasta) => {
    for (const e of fs.readdirSync(pasta, { withFileTypes: true })) {
      const inteiro = path.join(pasta, e.name)
      if (e.isDirectory()) { if (e.name !== 'node_modules') ver(inteiro); continue }
      if (!/\.(js|mjs|cjs)$/.test(e.name)) continue
      const codigo = fs.readFileSync(inteiro, 'utf8')
      // (o [,] é para esta linha não se achar a si própria)
      if (/(?:manda|comando)\(\s*(['"`])rele\1/.test(codigo) || /AQC,rele[,]/.test(codigo)) achados.push(path.relative(raiz, inteiro).replace(/\\/g, '/'))
    }
  }
  ver(raiz)
  return achados.sort()
}

test('nenhum ensaio automático dá corrente aos relés: a ordem a sério só sai do ensaio/estalar.js', () => {
  assert.deepEqual(quemDaCorrente(), ['ensaio/estalar.js'])
})
