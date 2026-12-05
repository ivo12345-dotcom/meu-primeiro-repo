'use strict'
// Dá a chave do motor à caixa 2, pelo cabo USB dela, e prova que ela reconhece as ordens deste portátil.
//   node ensaio/chave.js <porta da caixa 2>
//   node ensaio/chave.js COM7
//
// A chave é a deste portátil (um ficheiro na pasta da pessoa, fora do repositório; se ainda não existe,
// cria-se aqui). Faz-se uma vez por caixa: ela guarda a chave na memória, que sobrevive a desligar e a
// gravar um programa novo. Pode repetir-se sem mal nenhum.
//
// O que faz, por esta ordem:
//   1. ouve a porta 3 s sem escrever nada, para ter a certeza de que é a caixa 2 (a porta da caixa 1 é recusada);
//   2. pergunta à caixa se sabe de chaves (o programa de antes da 0.4.0 não sabe: é preciso gravá-la primeiro);
//   3. dá-lhe a chave;
//   4. prova: pede-lhe a vez do momento e manda-lhe um PARAR A SECO assinado por este portátil. A seco, a
//      caixa faz as contas todas (a vez, a assinatura, as regras) sem dar corrente a relé nenhum. Se ela
//      aceita, as contas dos dois lados batem certo e os botões do ecrã vão ser reconhecidos.
// Daqui nunca sai uma ordem com corrente, e a chave nunca se escreve na janela.
const { abrir } = require('./placa')
const { ler } = require('../../signalk-arlequin-caixas/lib/linhas')
const { garantirChave, ficheiroDaChave, camposDaChave, camposDaOrdem, PARAR, A_SECO } = require('../../signalk-arlequin-caixas/lib/assinatura')

const USO = 'uso: node ensaio/chave.js <porta da caixa 2>   (por exemplo: node ensaio/chave.js COM7)'
const ESCUTA_MS = 3000 // as caixas dão o batimento de segundo a segundo: em 3 s ouve-se quem está na porta
const PORTA = /^(COM\d+|\/dev\/\S+)$/i

// Dá a chave à caixa que está na porta já aberta ("placa", como a de ensaio/placa.js) e prova-a.
// dizer: para onde vão as frases. Devolve { ok: true }, ou { ok: false } depois de dizer porquê.
async function darChave (placa, chave, { dizer = console.log } = {}) {
  const falha = (texto) => { dizer(texto); return { ok: false } }
  try {
    // 1. quem está nesta porta? (só ouvir)
    const batimentos = (await placa.linhas(ESCUTA_MS)).map(ler).filter(l => l && l.tipo === 'batimento')
    if (batimentos.some(b => b.caixa === 1)) {
      return falha(`${placa.porta}: esta porta é a da caixa 1 (a dos instrumentos). A chave dá-se à caixa 2 (a do motor), com o cabo USB ligado a ela. Não mandei nada.`)
    }
    const da2 = batimentos.filter(b => b.caixa === 2)
    if (da2.length === 0) {
      return falha(`${placa.porta}: Não ouvi a caixa 2 nesta porta em ${ESCUTA_MS / 1000} s. Vê se o cabo USB está na caixa do motor e se a porta é a dela. Não mandei nada.`)
    }
    const fw = da2.at(-1).fw
    dizer(`${placa.porta}: caixa 2 (motor), programa ${fw}.`)

    // 2. sabe de chaves?
    const tem = await placa.manda('chave')
    if (tem === 'desconhecido') {
      return falha(`  Este programa (${fw}) ainda não sabe de chaves. Falta gravar o programa novo nesta caixa:\n    npm run gravar:2 -- ${placa.porta}\n  e depois repetir isto. A chave não saiu do portátil.`)
    }
    if (tem !== 'tem' && tem !== 'nao-tem') return falha(`  A caixa respondeu "${tem}" à pergunta da chave, e não sei o que isso é. Não lhe dei a chave.`)
    if (tem === 'tem') dizer('  A caixa já tinha uma chave: fica agora com a deste portátil.')

    // 3. a chave
    const guardou = await placa.manda('chave', ...camposDaChave(chave))
    if (guardou !== 'ok') return falha(`  A caixa não guardou a chave (respondeu "${guardou}"). Tira e põe o cabo USB da caixa e repete.`)
    dizer('  Chave guardada na caixa.')

    // 4. a prova: um PARAR a seco assinado por este portátil
    await placa.manda('largar')
    let resposta = 'vez'
    for (let tentativa = 1; tentativa <= 2 && resposta === 'vez'; tentativa++) {
      const vez = Number(await placa.manda('vez'))
      if (!Number.isInteger(vez) || vez <= 0 || vez > 0xFFFFFFFF) {
        await placa.manda('largar')
        return falha('  A caixa não disse a vez do momento como devia. NÃO uses o LIGAR nem o PARAR do ecrã: diz-me o que aqui apareceu.')
      }
      resposta = await placa.manda('ordem', ...camposDaOrdem(chave, PARAR | A_SECO, vez))
    }
    await placa.manda('largar') // a ordem a seco acaba já aqui (não havia corrente nenhuma para largar)
    if (resposta === 'aceite') {
      dizer('  Prova: um PARAR a seco (sem corrente no relé), assinado por este portátil → aceite.')
      dizer('PRONTO: a caixa do motor reconhece as ordens deste portátil.')
      return { ok: true }
    }
    if (resposta === 'vez') return falha('  A prova não se fez: a vez mudou duas vezes seguidas a meio. A chave ficou guardada. Repete o comando.')
    if (resposta === 'assinatura') {
      return falha('  A caixa guardou a chave mas não reconhece a assinatura deste portátil: as contas dos dois lados não batem.\n  É um erro do programa, não teu. NÃO uses o LIGAR nem o PARAR do ecrã: diz-me o que aqui apareceu.')
    }
    if (resposta === 'sem-chave') return falha('  A caixa disse que guardou a chave, mas a seguir diz que não a tem. Tira e põe o cabo USB da caixa e repete.')
    if (resposta === 'ocupada') return falha('  A caixa diz que já tem um PARAR a decorrer. Espera 10 s e repete.')
    return falha(`  A prova falhou: a caixa respondeu "${resposta}" ao PARAR a seco. NÃO uses o LIGAR nem o PARAR do ecrã: diz-me o que aqui apareceu.`)
  } catch (erro) {
    return falha(`  A caixa deixou de responder a meio (${erro.message}). Vê o cabo USB e repete.`)
  }
}

// O programa. deps (só para os ensaios sem placas): { abrir, garantirChave, dizer }.
async function principal (argv, deps = {}) {
  const dizer = deps.dizer || console.log
  if (!Array.isArray(argv) || argv.length !== 1 || !PORTA.test(String(argv[0]))) {
    dizer(USO)
    return 2
  }
  const porta = argv[0]
  let k
  try {
    k = (deps.garantirChave || garantirChave)()
  } catch (erro) {
    dizer(`Sem a chave do motor deste portátil: ${erro.message}`)
    return 1
  }
  if (k.nova) dizer(`Chave do motor criada neste portátil: ${ficheiroDaChave()}\n  (não a apagues nem a ponhas no repositório: é com ela que a caixa reconhece o portátil)`)
  let placa
  try {
    placa = await (deps.abrir || abrir)(porta)
  } catch (erro) {
    // o servidor do barco, com a porta em "auto", anda a provar as portas à procura da caixa 1 e do AIS
    dizer(`${erro.message}\nVê se a porta é esta. Se o servidor do barco estiver a correr, para-o e repete: ele prova as portas todas à procura da caixa 1 e do AIS.`)
    return 1
  }
  try {
    return (await darChave(placa, k.chave, { dizer })).ok ? 0 : 1
  } finally {
    await placa.fechar()
  }
}

if (require.main === module) {
  principal(process.argv.slice(2)).then((codigo) => process.exit(codigo), (erro) => { console.error('ERRO:', erro.message); process.exit(1) })
}

module.exports = { darChave, principal, ESCUTA_MS, USO }
