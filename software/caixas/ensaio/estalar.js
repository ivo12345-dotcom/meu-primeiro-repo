'use strict'
// Fecha A SÉRIO um dos relés da caixa 2 durante uns instantes, pelo cabo USB dela. É a única maneira de
// dar corrente a um relé a partir do portátil; os ensaios automáticos nunca o fazem (ensaio/reles.test.js).
//   node ensaio/estalar.js <porta da caixa 2> <ligar|parar> [milissegundos]
//   node ensaio/estalar.js COM7 ligar          meio segundo: ouve-se estalar duas vezes (fecha e abre)
//   node ensaio/estalar.js COM7 parar 2000     dois segundos
//
// ATENÇÃO: com os relés ligados aos botões do motor e o painel ligado, "ligar" dá ao motor de arranque e
// "parar" para o motor. Na bancada, com a ponta dos fios do motor vazia, só estala.
// A caixa abre o relé sozinha no fim do tempo, e nunca aceita mais do que o limite dela (10 s).
const { abrir, espera } = require('./placa')

const MAXIMO_MS = 10000 // o mesmo que RELE_MAXIMO_MS em caixa2/reles.h (há um ensaio que os compara)
const RELES = { ligar: 1, parar: 2 }

// O pedido da linha de comandos: { porta, nome, qual, ms }, ou { erro } com o que falta.
function pedido (argv) {
  if (!Array.isArray(argv) || argv.length < 2 || argv.length > 3) return { erro: 'uso: node ensaio/estalar.js <porta da caixa 2> <ligar|parar> [milissegundos]' }
  const [porta, palavra, tempo = '500'] = argv
  if (!/^(COM\d+|\/dev\/\S+)$/i.test(String(porta))) return { erro: `"${porta}" não é uma porta (por exemplo COM7)` }
  const nome = String(palavra).toLowerCase()
  if (!Object.hasOwn(RELES, nome)) return { erro: `falta dizer qual relé: ligar ou parar (veio "${palavra}")` }
  if (!/^\d+$/.test(String(tempo))) return { erro: `o tempo é em milissegundos inteiros (veio "${tempo}")` }
  const ms = Number(tempo)
  if (ms < 1 || ms > MAXIMO_MS) return { erro: `o tempo tem de ser de 1 a ${MAXIMO_MS} milissegundos` }
  return { porta, nome, qual: RELES[nome], ms }
}

const contadores = (texto) => Object.fromEntries(texto.split(';').map(par => { const [k, v] = par.split('='); return [k, Number(v)] }))

async function principal (argv) {
  const o = pedido(argv)
  if (o.erro) {
    console.error(o.erro)
    return 2
  }
  const p = await abrir(o.porta)
  try {
    console.log(`${o.porta}: a fechar o relé de ${o.nome.toUpperCase()} durante ${o.ms} ms (a sério, com corrente)`)
    const r = await p.manda('rele', o.qual, o.ms)
    if (r !== 'ok') {
      console.error(`a caixa recusou: ${r}`)
      return 1
    }
    const durante = contadores(await p.manda('reles'))
    console.log(`  fechado=${durante.fechado} com corrente=${durante.corrente}, faltam ${durante.falta} ms`)
    await espera(o.ms + 300)
    const depois = contadores(await p.manda('reles'))
    console.log(`  no fim: fechado=${depois.fechado} com corrente=${depois.corrente}`)
    if (depois.fechado !== 0 || depois.corrente !== 0) {
      await p.manda('largar').catch(() => {})
      console.error('O RELÉ NÃO ABRIU SOZINHO: mandei largar. Tira o cabo USB da caixa 2.')
      return 1
    }
    return durante.fechado === o.qual && durante.corrente === o.qual ? 0 : 1
  } finally {
    await p.manda('largar').catch(() => {})
    await p.fechar()
  }
}

if (require.main === module) {
  principal(process.argv.slice(2)).then((codigo) => process.exit(codigo), (erro) => { console.error('ERRO:', erro.message); process.exit(1) })
}

module.exports = { pedido, MAXIMO_MS, RELES }
