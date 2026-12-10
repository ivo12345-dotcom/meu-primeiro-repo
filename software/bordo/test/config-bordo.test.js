'use strict'
// A configuração do SignalK de bordo está no git, mas o servidor reescreve-a ao gravar no Admin UI e o
// preparar muda-lhe o modo. Este teste diz se o que vai para o git é o modo de bordo, sem segredos e sem
// nada do simulador: corre-o (npm test) antes de cada commit.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

// O que vai para o git é o modelo (software/bordo/modelo). A configuração do barco (config) e a do ensaio
// (config-ensaio) nascem dele e ficam fora do git: ver preparar.js.
const CONFIG = path.join(__dirname, '..', 'modelo')
const PASTA = path.join(CONFIG, 'plugin-config-data')
const TOKEN_FALSO = 'DEV-TELEGRAM-FALSO'
const CHATS_FALSOS = new Set(['111', '222'])

// Segredos com a forma dos verdadeiros: um token de bot do Telegram ("123456789:AA…") e um JWT (os tokens
// do SignalK). → [onde: o que é]   (a mesma função do software/dev/test/config-dev.test.js)
function segredos (valor, onde = '') {
  if (typeof valor === 'string') {
    const r = []
    if (/\d{8,10}:[\w-]{30,}/.test(valor)) r.push(`${onde}: parece um token do Telegram`)
    if (/eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,}/.test(valor)) r.push(`${onde}: parece um JWT (token do SignalK)`)
    return r
  }
  if (valor && typeof valor === 'object') return Object.entries(valor).flatMap(([k, v]) => segredos(v, onde ? `${onde}.${k}` : k))
  return []
}

const json = (...partes) => JSON.parse(fs.readFileSync(path.join(...partes), 'utf8'))
const plugin = (id) => json(PASTA, `${id}.json`)
const configs = () => fs.readdirSync(PASTA).filter(n => n.endsWith('.json')).map(n => ({ nome: n, json: json(PASTA, n) }))

test('a configuração de bordo no git não tem segredos nem contactos verdadeiros', () => {
  assert.equal(segredos({ telegramToken: '7123456789:AAHf3kq9Zx-1234567890abcdefghijklmnop' }).length, 1, 'o detetor funciona')
  const todos = configs()
  assert.ok(todos.length >= 14, `só ${todos.length} ficheiros`)
  for (const { nome, json: j } of todos) {
    assert.deepEqual(segredos(j, nome), [])
    if ('token' in (j.configuration || {})) assert.equal(j.configuration.token, '', `${nome}: o token fica vazio`)
  }
  assert.deepEqual(segredos(json(CONFIG, 'settings.json'), 'settings.json'), [])
  const porto = plugin('signalk-arlequin-porto').configuration
  assert.equal(porto.telegramToken, TOKEN_FALSO)
  assert.equal(new URL(porto.telegramBase).hostname, 'localhost')
  assert.ok((porto.chatIds || []).every(id => CHATS_FALSOS.has(String(id))), JSON.stringify(porto.chatIds))
  assert.ok((porto.contactosPlano || []).every(x => CHATS_FALSOS.has(String(x.chatId))), JSON.stringify(porto.contactosPlano))
})

test('os plugins de bordo: os do dev sem o simulador, mais as caixas e as contas do vento real e da proa verdadeira', () => {
  const bordo = json(CONFIG, 'package.json').dependencies
  const dev = json(CONFIG, '..', '..', 'dev', 'config', 'package.json').dependencies
  assert.equal('arlequin-simulador' in bordo, false)
  const esperado = { ...dev, 'signalk-arlequin-caixas': 'file:../../signalk-arlequin-caixas', 'signalk-derived-data': '1.47.0' }
  delete esperado['arlequin-simulador']
  assert.deepEqual(bordo, esperado)
  assert.equal(fs.existsSync(path.join(PASTA, 'arlequin-simulador.json')), false)
})

test('o estado no git é o de bordo: a caixa verdadeira, os dados na pasta de casa, sem GPS a fingir', () => {
  const caixas = plugin('signalk-arlequin-caixas')
  assert.equal(caixas.enabled, true)
  assert.equal(caixas.configuration.porta, 'auto')
  assert.equal(caixas.configuration.ensaio, false)
  for (const id of ['signalk-arlequin-caixanegra', 'signalk-arlequin-ia', 'signalk-arlequin-rota']) {
    assert.equal(plugin(id).enabled, true, id)
    assert.equal(plugin(id).configuration.pasta, '~/arlequin-dados', id)
  }
  const s = json(CONFIG, 'settings.json')
  assert.deepEqual(s.pipedProviders, [
    { id: 'b330', enabled: true, pipeElements: [{ type: 'providers/simple', options: { logging: false, type: 'NMEA0183', subOptions: { type: 'tcp', host: '127.0.0.1', port: 8767, validateChecksum: true } } }] },
    { id: 'b330-a-fingir', enabled: false, pipeElements: [{ type: 'providers/simple', options: { logging: false, type: 'NMEA0183', subOptions: { type: 'tcp', host: 'localhost', port: 8766, validateChecksum: true } } }] },
    { id: 'piloto', enabled: true, pipeElements: [{ type: 'providers/simple', options: { logging: false, type: 'NMEA2000', subOptions: { type: 'ydwg02-canboatjs', host: '127.0.0.1', port: 8769, createDevice: true } } }] }
  ])
  assert.equal(s.vessel.name, 'Arlequin')
})

// O servidor não abre portas série por conta dele: para o Windows, o B330 e as caixas são o mesmo
// aparelho, e uma porta escrita à mão acabava a abrir o cabo da caixa 1 (visto a 30/11/2026). Quem
// procura o B330 é o plugin das caixas, pelo que ele diz; a entrada "b330" lê do plugin, nesta máquina.
test('a entrada b330 do servidor lê da procura do plugin das caixas: a mesma máquina e a mesma porta', () => {
  const { PORTO_B330, MAQUINA } = require('../../signalk-arlequin-caixas/lib/b330')
  const b330 = json(CONFIG, 'settings.json').pipedProviders.find(p => p.id === 'b330')
  assert.equal(b330.enabled, true, 'ligada de fábrica: liga-se o cabo e funciona')
  assert.deepEqual(b330.pipeElements.map(e => e.options.subOptions), [{ type: 'tcp', host: MAQUINA, port: PORTO_B330, validateChecksum: true }])
  assert.equal(plugin('signalk-arlequin-caixas').configuration.portaB330, 'auto')
})

// A única coisa que o modelo traz diferente do plugin é a montagem da caixa 1 tal como está na base: a
// seta X do sensor para a popa (provado na bancada a 28/11/2026). O valor por omissão do plugin, eixo y à
// proa, é o da caixa a fingir e dos ensaios.
test('as caixas arrancam com os valores por omissão do próprio plugin, e com a montagem da caixa 1 como está na base', () => {
  const esquema = require('../../signalk-arlequin-caixas')({}).schema.properties
  const omissao = Object.fromEntries(Object.entries(esquema).map(([k, v]) => [k, v.default]))
  assert.equal(omissao.eixoProa, '+y')
  assert.deepEqual(plugin('signalk-arlequin-caixas').configuration, { ...omissao, eixoProa: '-x' })
})

test('o motor lê pela caixa; a rota sem modo de teste; a caixa negra com os limites do dev', () => {
  const motor = plugin('signalk-arlequin-j1939')
  assert.equal(motor.enabled, true)
  assert.deepEqual(motor.configuration, { fonte: 'caixa', interface: 'can1', estimarConsumo: true, fatorConsumo: 1, mapaAlarmes: [] })
  const rota = plugin('signalk-arlequin-rota').configuration
  assert.notEqual(rota.modoTeste, true)
  assert.equal(rota.porta, 3000)
  const cn = plugin('signalk-arlequin-caixanegra').configuration
  assert.deepEqual([cn.limiteAviso, cn.limiteParar], [80, 95])
})

// O signalk-derived-data (id "derived-data") faz só as contas que os nossos plugins não fazem: a
// declinação pela posição e a proa verdadeira. O vento real (a força, o ângulo e a direção) era dele até
// 06/12/2026 e passou para o plugin das caixas, que o faz pela roda do log ou, sem ela, pelo GPS.
test('o derived-data só com as contas da declinação e da proa verdadeira', () => {
  const c = plugin('derived-data').configuration
  assert.deepEqual(c.heading, { magneticVariation: true, heading: true })
  const grupos = Object.keys(c).filter(k => c[k] && typeof c[k] === 'object')
  assert.deepEqual(grupos.sort(), ['heading'], 'nenhum outro grupo de contas ligado (o vento real é do plugin das caixas)')
})

// Visto no ensaio geral de 22/11/2026: o GPS manda a declinação magnética vazia (null) de segundo a
// segundo, na frase RMC, e isso atropelava a declinação que o derived-data calcula de 10 em 10 s; a proa
// verdadeira só se atualizava nesse instante. O ficheiro de prioridades do servidor (priorities.json)
// diz que, para este caminho, o derived-data vale mais: outra fonte só entra se ele se calar 2 minutos.
test('prioridades: a declinação calculada vale mais do que a declinação vazia do GPS', () => {
  const p = json(CONFIG, 'priorities.json')
  assert.deepEqual(p, { priorityOverrides: { 'navigation.magneticVariation': [{ sourceRef: 'derived-data', timeout: 120000 }] } })
})

// A rede do piloto automático (SeaTalk ng) chega pela caixa 1, e o plugin das caixas serve-a numa porta
// desta máquina como se fosse um adaptador da Yacht Devices (lib/rede.js). O servidor apresenta-se na rede
// com um endereço dele (createDevice): sem isso não podia escrever nela.
test('a entrada piloto do servidor lê da porta do plugin das caixas, e apresenta-se na rede', () => {
  const { PORTO_REDE, MAQUINA } = require('../../signalk-arlequin-caixas/lib/rede')
  const piloto = json(CONFIG, 'settings.json').pipedProviders.find(p => p.id === 'piloto')
  assert.equal(piloto.enabled, true)
  assert.deepEqual(piloto.pipeElements.map(e => e.options.subOptions), [{ type: 'ydwg02-canboatjs', host: MAQUINA, port: PORTO_REDE, createDevice: true }])
  assert.equal(plugin('signalk-arlequin-caixas').configuration.redePiloto, 'desligada', 'de fábrica a caixa não mexe na rede: liga-se quando o módulo estiver montado')
})

// Para a rede do piloto vai só o que ele precisa de nós: o vento (modo de vento), a posição e o rumo no
// fundo, a rota (o desvio e o próximo ponto), a declinação e a hora. A proa, o adornamento e a velocidade
// de rotação nunca: quem as mede para o piloto é a bússola dele.
test('para a rede do piloto só vai o vento, o GPS, a rota, a declinação e a hora; a proa nunca', () => {
  const c = plugin('sk-to-nmea2000')
  assert.equal(c.enabled, true)
  const ligadas = Object.entries(c.configuration).filter(([, v]) => v && v.enabled === true).map(([k]) => k).sort()
  assert.deepEqual(ligadas, ['COG_SOGv2', 'GPS_LOCATIONv2', 'SYSTEM_TIMEv2', 'WINDv2', 'magneticvariation', 'navigationdata', 'xte'])
  for (const nunca of ['HEADINGv2', 'TRUE_HEADING', 'ATTITUDEv2', 'RATE_OF_TURN', 'SPEED']) assert.equal(nunca in c.configuration, false, nunca)
})

test('ligado o que conta agora; desligado o que fica para depois', () => {
  const ligados = ['signalk-arlequin-caixas', 'signalk-arlequin-j1939', 'signalk-arlequin-caixanegra', 'signalk-arlequin-ia', 'signalk-arlequin-rota',
    'arlequin-ecra', 'signalk-arlequin-ais', 'signalk-logbook', 'course-provider', 'resources-provider', 'derived-data', 'sk-to-nmea2000']
  const paraDepois = ['signalk-arlequin-energia', 'signalk-arlequin-gasoleo', 'signalk-arlequin-agua', 'signalk-arlequin-porto']
  for (const id of ligados) assert.equal(plugin(id).enabled, true, `${id} devia estar ligado`)
  for (const id of paraDepois) assert.equal(plugin(id).enabled, false, `${id} devia estar desligado`)
  assert.deepEqual(configs().map(c => c.nome.replace(/\.json$/, '')).sort(), [...ligados, ...paraDepois].sort())
})
