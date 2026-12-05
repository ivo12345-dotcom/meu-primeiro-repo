'use strict'
// Manda uma ordem de PARAR (ou de LIGAR) A SECO pelo caminho verdadeiro: portátil → caixa 1 → rádio → caixa 2.
// A seco, a caixa 2 faz as contas todas (a vez, a assinatura, as regras do motor) sem dar corrente a relé
// nenhum. É a prova de que o caminho todo funciona antes de se carregar a sério nos botões do ecrã.
//   node ensaio/ordem-seca.js                 um PARAR a seco
//   node ensaio/ordem-seca.js ligar           um LIGAR a seco
//   node ensaio/ordem-seca.js parar http://localhost:3000     com o servidor noutro endereço
//
// Precisa do servidor do barco a correr (npm start em software/bordo): quem assina e manda a ordem é ele,
// como quando se carrega no botão do ecrã. Daqui sai sempre "seco: true".
//
// O que é de esperar:
//   painel do motor DESLIGADO   parar → "Ordem de parar dada (a seco)"   ligar → recusado (sem rotações à vista)
//   painel LIGADO, motor parado parar → "Parado (a seco)"                ligar → "Não pegou em 8,0 s (a seco)":
//                                                                        sem corrente no relé o motor não dá ao arranque
const http = require('node:http')

const SERVIDOR = 'http://localhost:3000'
const ROTA = '/plugins/signalk-arlequin-caixas/motor'
const USO = 'uso: node ensaio/ordem-seca.js [parar|ligar] [endereço do servidor, por omissão http://localhost:3000]'
const ESPERA_MS = 12000 // o mais que uma ordem demora (8 s do LIGAR) e uma folga
const PASSO_MS = 300

// O pedido da linha de comandos: { qual, servidor }, ou { erro }.
function pedido (argv) {
  if (!Array.isArray(argv) || argv.length > 2) return { erro: USO }
  const qual = String(argv[0] ?? 'parar').toLowerCase()
  if (qual !== 'parar' && qual !== 'ligar') return { erro: USO }
  const servidor = String(argv[1] ?? SERVIDOR).replace(/\/+$/, '')
  if (!/^http:\/\/[^/\s]+$/.test(servidor)) return { erro: USO } // o servidor do barco fala http simples
  return { qual, servidor }
}

// Um pedido ao servidor, com uma ligação só para ele (agent: false manda "Connection: close"): quando a
// resposta acaba não fica nada aberto e o programa sai sozinho. Com o fetch do Node, no Windows, sair logo a
// seguir a um pedido rebentava com "Assertion failed … UV_HANDLE_CLOSING" (visto a 05/12/2026).
// Devolve { status, json() }, como o fetch.
function pedirHttp (url, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const pedido = http.request(url, { method, headers: { ...headers, ...(body ? { 'Content-Length': Buffer.byteLength(body) } : {}) }, agent: false, timeout: 8000 }, (res) => {
      let texto = ''
      res.setEncoding('utf8')
      res.on('data', (bocado) => { if (texto.length < 65536) texto += bocado })
      res.on('end', () => resolve({ status: res.statusCode, json: async () => JSON.parse(texto) }))
      res.on('error', reject)
    })
    pedido.on('timeout', () => pedido.destroy(new Error('8 s sem resposta')))
    pedido.on('error', reject)
    pedido.end(body)
  })
}

// deps (só para os ensaios sem servidor): { pedir (devolve { status, json() }), dizer, esperar, agora }.
async function principal (argv, deps = {}) {
  const dizer = deps.dizer || console.log
  const pedir = deps.pedir || pedirHttp
  const esperar = deps.esperar || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)))
  const agora = deps.agora || Date.now
  const o = pedido(argv)
  if (o.erro) {
    dizer(o.erro)
    return 2
  }
  const nome = o.qual.toUpperCase()
  dizer(`${nome} a seco (sem corrente no relé), pelo servidor do barco em ${o.servidor}…`)
  let status, corpo
  try {
    const r = await pedir(`${o.servidor}${ROTA}/${o.qual}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ seco: true }) })
    status = r.status
    corpo = await r.json().catch(() => ({}))
  } catch (erro) {
    dizer(`  O servidor do barco não responde em ${o.servidor} (${erro.message}). Arranca-o (npm start em software/bordo) e repete.`)
    return 1
  }
  if (status === 401 || status === 403) {
    dizer(`  O servidor pede uma conta para dar ordens ao motor (resposta ${status}). Dá a ordem pelo ecrã, que já tem a conta.`)
    return 1
  }
  if (status !== 200 || corpo?.ok !== true) {
    dizer(`  Recusada: ${corpo?.erro || `resposta ${status} do servidor`}`)
    return 1
  }
  const aSeco = corpo.seco === true
  dizer(`  Aceite pela caixa do motor: ${corpo.texto}`)
  if (!aSeco) dizer('  ATENÇÃO: o servidor NÃO confirmou que a ordem foi a seco. Não era para acontecer: diz-me o que aqui apareceu.')

  // como acabou: o mesmo que o ecrã mostra por baixo dos botões
  const inicio = agora()
  let ultimo = null
  while (agora() - inicio < ESPERA_MS) {
    await esperar(PASSO_MS)
    try {
      const r = await pedir(`${o.servidor}${ROTA}`)
      ultimo = await r.json()
    } catch { continue }
    if (typeof ultimo?.ultima === 'string' && ultimo.ultima) {
      dizer(`  Fim: ${ultimo.ultima}`)
      if (ultimo.ma === true || !aSeco) return 1
      dizer('PASSOU: a ordem foi do portátil à caixa do motor pelo rádio, e ela obedeceu (a seco).')
      return 0
    }
  }
  dizer(`  O fim da ordem não apareceu em ${ESPERA_MS / 1000} s. Último estado: ${ultimo?.estado || 'nenhum'}`)
  return 1
}

if (require.main === module) {
  // sem cortar o fim: fica só o código de saída, e o programa acaba quando não houver mais nada aberto
  principal(process.argv.slice(2)).then((codigo) => { process.exitCode = codigo }, (erro) => { console.error('ERRO:', erro.message); process.exitCode = 1 })
}

module.exports = { pedido, principal, SERVIDOR, ESPERA_MS }
