'use strict'
// A ferramenta que dá a chave do motor à caixa 2 (ensaio/chave.js), ensaiada sem placas: a caixa é uma de
// fingir, escrita aqui, que responde aos comandos como a verdadeira (caixa2.ino: chave, vez, ordem, largar).
// Nunca toca na chave verdadeira do portátil: a chave é sempre dada de fora.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { darChave, principal, ESCUTA_MS } = require('./chave')
const { escrever } = require('../../signalk-arlequin-caixas/lib/linhas')
const { assinar, camposDaChave, PARAR, LIGAR, A_SECO } = require('../../signalk-arlequin-caixas/lib/assinatura')

const CHAVE = Buffer.from('0f0e0d0c0b0a09080706050403020100', 'hex') // uma chave só destes testes
const OUTRA = Buffer.from('00112233445566778899aabbccddeeff', 'hex')

const batimento = (caixa, ms, fw = '0.4.0') => escrever('B', [caixa, ms, fw, 0, 0, 0])

// Uma caixa 2 a fingir, do lado do cabo USB.
//   caixa        quem fala nesta porta: 2 (só a caixa 2), 1 (a caixa 1, que também repete o batimento da 2) ou 0 (ninguém)
//   fw           a versão que o batimento diz
//   antiga       o programa de antes das chaves: não conhece "chave", "vez" nem "ordem"
//   chave        a chave que já lá estava (ou null)
//   guarda       false: a memória da placa não quis guardar
//   contas       false: a caixa faz as contas da assinatura de outra maneira (nunca confere)
//   rodaAntes    quantas vezes a vez muda entre a leitura e a ordem (a vez muda sozinha de 10 em 10 s)
function caixaDeTeste ({ caixa = 2, fw = '0.4.0', antiga = false, chave = null, guarda = true, contas = true, rodaAntes = 0 } = {}) {
  const mandados = []
  const escutas = []
  let guardada = chave
  let vez = 1001
  let ultima = 0
  let rele = 0
  let porRodar = rodaAntes
  const c = {
    porta: 'COM7',
    mandados,
    escutas,
    fechada: false,
    guardada: () => guardada,
    rele: () => rele,
    async linhas (ms) {
      escutas.push(ms)
      if (caixa === 0) return []
      const l = []
      for (let s = 1; s <= 3; s++) {
        if (caixa === 1) l.push(batimento(1, s * 1000))
        l.push(batimento(2, s * 1000 + 7, fw), 'lixo que não é linha nenhuma')
      }
      return l
    },
    async manda (nome, ...v) {
      mandados.push([nome, ...v])
      if (nome === 'largar' && v.length === 0) { rele = 0; return 'ok' }
      if (antiga) return 'desconhecido'
      if (nome === 'chave' && v.length === 0) return guardada ? 'tem' : 'nao-tem'
      if (nome === 'chave' && v.length === 4) {
        if (!guarda) return 'falhou'
        const nova = Buffer.alloc(16)
        v.forEach((n, i) => nova.writeInt32BE(n, 4 * i))
        guardada = nova
        return 'ok'
      }
      if (nome === 'vez' && v.length === 0) {
        const dita = vez
        if (porRodar > 0) { porRodar--; vez++ } // entretanto passaram os 10 s
        return String(dita)
      }
      if (nome === 'ordem' && v.length === 4) {
        const [qual, vezDita, a, b] = v.map(n => n >>> 0)
        if (vezDita !== vez && vezDita === ultima && ultima !== 0) return 'aceite'
        const aVezCerta = vezDita === vez
        let r
        if ((qual & ~A_SECO) !== LIGAR && (qual & ~A_SECO) !== PARAR) r = 'fora-dos-limites'
        else if (!guardada) r = 'sem-chave'
        else if (!aVezCerta) r = 'vez'
        else {
          const [ca, cb] = assinar(guardada, qual, vezDita)
          if (!contas || ca !== a || cb !== b) r = 'assinatura'
          else if ((qual & ~A_SECO) === LIGAR) r = 'sem-motor' // na bancada não há rotações à vista
          else if (rele === PARAR) r = 'ocupada'
          else { rele = PARAR; r = 'aceite' }
        }
        ultima = vezDita
        if (aVezCerta) vez++
        return r
      }
      return 'desconhecido'
    },
    async fechar () { c.fechada = true }
  }
  return c
}

// Corre a ferramenta contra uma caixa de teste e junta o que ela disse.
async function correr (caixa, chave = CHAVE) {
  const ditos = []
  const r = await darChave(caixa, chave, { dizer: (texto) => ditos.push(texto) })
  return { r, ditos, texto: ditos.join('\n') }
}

const ordens = (caixa) => caixa.mandados.filter(m => m[0] === 'ordem')
const chavesDadas = (caixa) => caixa.mandados.filter(m => m[0] === 'chave' && m.length === 5)

test('dá a chave à caixa 2 e prova, com uma ordem a seco, que ela reconhece o portátil', async () => {
  const caixa = caixaDeTeste()
  const { r, texto } = await correr(caixa)
  assert.deepEqual(r, { ok: true })
  assert.deepEqual(caixa.guardada(), CHAVE)
  assert.deepEqual(caixa.escutas, [ESCUTA_MS], 'primeiro ouve, sem escrever')
  assert.deepEqual(caixa.mandados.map(m => m[0]), ['chave', 'chave', 'largar', 'vez', 'ordem', 'largar'])
  assert.deepEqual(caixa.mandados[1], ['chave', ...camposDaChave(CHAVE)])
  assert.equal(caixa.rele(), 0, 'no fim não fica nenhuma ordem a decorrer')
  assert.match(texto, /0\.4\.0/)
  assert.match(texto, /PRONTO/)
})

test('a prova é sempre um PARAR a seco: daqui nunca sai uma ordem com corrente', async () => {
  for (const o of [{}, { rodaAntes: 1 }, { rodaAntes: 2 }, { contas: false }, { chave: OUTRA }]) {
    const caixa = caixaDeTeste(o)
    await correr(caixa)
    assert.ok(ordens(caixa).length >= 1, JSON.stringify(o))
    for (const [, qual] of ordens(caixa)) assert.equal(qual, PARAR | A_SECO, JSON.stringify(o))
  }
  // e no código: uma só chamada da ordem, com o PARAR a seco
  const codigo = fs.readFileSync(path.join(__dirname, 'chave.js'), 'utf8')
  assert.equal(codigo.match(/manda\(\s*'ordem'/g)?.length, 1)
  assert.match(codigo, /manda\('ordem', \.\.\.camposDaOrdem\(chave, PARAR \| A_SECO, vez\)\)/)
})

test('a porta da caixa 1 é recusada sem lhe escrever nada', async () => {
  const caixa = caixaDeTeste({ caixa: 1 })
  const { r, texto } = await correr(caixa)
  assert.equal(r.ok, false)
  assert.deepEqual(caixa.mandados, [], 'à caixa 1 não se manda nada')
  assert.match(texto, /caixa 1/)
})

test('uma porta onde ninguém fala é recusada sem lhe escrever nada', async () => {
  const caixa = caixaDeTeste({ caixa: 0 })
  const { r, texto } = await correr(caixa)
  assert.equal(r.ok, false)
  assert.deepEqual(caixa.mandados, [])
  assert.match(texto, /Não ouvi a caixa 2/)
})

test('com o programa antigo na caixa, a chave não chega a sair do portátil e diz-se o que falta', async () => {
  const caixa = caixaDeTeste({ antiga: true, fw: '0.3.5' })
  const { r, texto } = await correr(caixa)
  assert.equal(r.ok, false)
  assert.deepEqual(caixa.mandados, [['chave']], 'só a pergunta "tens chave?"')
  assert.match(texto, /0\.3\.5/)
  assert.match(texto, /gravar:2 -- COM7/)
})

test('uma caixa que já tinha outra chave fica com a deste portátil, e diz-se', async () => {
  const caixa = caixaDeTeste({ chave: OUTRA })
  const { r, texto } = await correr(caixa)
  assert.deepEqual(r, { ok: true })
  assert.deepEqual(caixa.guardada(), CHAVE)
  assert.match(texto, /já tinha uma chave/)
})

test('se a memória da placa não guarda a chave, diz-se e não se manda ordem nenhuma', async () => {
  const caixa = caixaDeTeste({ guarda: false })
  const { r, texto } = await correr(caixa)
  assert.equal(r.ok, false)
  assert.equal(ordens(caixa).length, 0)
  assert.match(texto, /não guardou a chave/)
})

test('se a vez mudar entre a leitura e a ordem, tenta outra vez (uma só)', async () => {
  const uma = caixaDeTeste({ rodaAntes: 1 })
  const { r } = await correr(uma)
  assert.deepEqual(r, { ok: true })
  assert.equal(ordens(uma).length, 2)
  assert.notEqual(ordens(uma)[0][2], ordens(uma)[1][2], 'a segunda vai com a vez nova')

  const duas = caixaDeTeste({ rodaAntes: 2 })
  const mal = await correr(duas)
  assert.equal(mal.r.ok, false)
  assert.equal(ordens(duas).length, 2)
  assert.match(mal.texto, /Repete/)
})

test('se a caixa não reconhece a assinatura do portátil, a prova falha e diz-se que não é para usar os botões', async () => {
  const caixa = caixaDeTeste({ contas: false })
  const { r, texto } = await correr(caixa)
  assert.equal(r.ok, false)
  assert.equal(chavesDadas(caixa).length, 1)
  assert.deepEqual(caixa.mandados.at(-1), ['largar'], 'acaba sempre por largar')
  assert.match(texto, /não reconhece a assinatura/)
  assert.match(texto, /NÃO uses o LIGAR nem o PARAR/)
  assert.doesNotMatch(texto, /PRONTO/)
})

test('a chave nunca se escreve na janela', async () => {
  for (const o of [{}, { contas: false }, { guarda: false }, { antiga: true }, { caixa: 1 }, { chave: OUTRA }, { rodaAntes: 2 }]) {
    const { texto } = await correr(caixaDeTeste(o))
    assert.ok(!texto.toLowerCase().includes(CHAVE.toString('hex')), JSON.stringify(o))
    for (const campo of camposDaChave(CHAVE)) assert.ok(!texto.includes(String(campo)), JSON.stringify(o))
    assert.doesNotMatch(texto, /[0-9a-f]{16}/i, `nem nada que se pareça com ela: ${JSON.stringify(o)}`)
  }
})

test('se a caixa deixar de responder a meio, a falha diz-se e não rebenta', async () => {
  const caixa = caixaDeTeste()
  const manda = caixa.manda
  caixa.manda = async (nome, ...v) => { if (nome === 'vez') throw new Error('COM7: 2000 ms sem a resposta ao comando "vez"'); return manda(nome, ...v) }
  const { r, texto } = await correr(caixa)
  assert.equal(r.ok, false)
  assert.match(texto, /deixou de responder/)
})

// ---------- o programa (a linha de comandos) ----------

function programa (caixa, { chave = CHAVE, nova = false, semChave = null } = {}) {
  const ditos = []
  const abertas = []
  const deps = {
    dizer: (texto) => ditos.push(texto),
    abrir: async (porta) => { abertas.push(porta); if (!caixa) throw new Error(`${porta} não abre: ficheiro não encontrado`); return caixa },
    garantirChave: () => { if (semChave) throw new Error(semChave); return { chave, nova } }
  }
  return { deps, ditos, abertas, texto: () => ditos.join('\n') }
}

test('programa: sem a porta, ou com uma coisa que não é porta, explica-se o uso e não abre nada', async () => {
  for (const argv of [[], ['COM7', 'COM8'], ['sete'], ['--ajuda']]) {
    const p = programa(caixaDeTeste())
    assert.equal(await principal(argv, p.deps), 2, JSON.stringify(argv))
    assert.deepEqual(p.abertas, [])
    assert.match(p.texto(), /uso: node ensaio\/chave\.js/)
  }
})

test('programa: dá a chave pela porta dita, fecha a porta no fim e sai com 0', async () => {
  const caixa = caixaDeTeste()
  const p = programa(caixa)
  assert.equal(await principal(['COM7'], p.deps), 0)
  assert.deepEqual(p.abertas, ['COM7'])
  assert.deepEqual(caixa.guardada(), CHAVE)
  assert.equal(caixa.fechada, true)
})

test('programa: uma chave acabada de criar diz-se (onde ficou, não qual é); a falha sai com 1 e fecha a porta', async () => {
  const caixa = caixaDeTeste({ contas: false })
  const p = programa(caixa, { nova: true })
  assert.equal(await principal(['COM7'], p.deps), 1)
  assert.equal(caixa.fechada, true)
  assert.match(p.texto(), /Chave do motor criada neste portátil/)
  assert.ok(!p.texto().toLowerCase().includes(CHAVE.toString('hex')))
})

test('programa: sem conseguir ler ou criar a chave do portátil, não abre a porta', async () => {
  const p = programa(caixaDeTeste(), { semChave: 'o ficheiro existe mas não é uma chave' })
  assert.equal(await principal(['COM7'], p.deps), 1)
  assert.deepEqual(p.abertas, [])
  assert.match(p.texto(), /não é uma chave/)
})

test('programa: uma porta que não abre diz-se por palavras e sai com 1', async () => {
  const p = programa(null)
  assert.equal(await principal(['COM9'], p.deps), 1)
  assert.match(p.texto(), /COM9 não abre/)
})
