'use strict'
// A rede do piloto (SeaTalk ng): as tramas que a caixa 1 traz e leva, e a porta desta máquina por onde
// o servidor as lê e escreve como se a caixa fosse um adaptador da Yacht Devices.
const test = require('node:test')
const assert = require('node:assert/strict')
const net = require('node:net')
const { ler, escrever } = require('../lib/linhas')
const { linhaYd, lerYd, pgnDe, abrirRede, ordemDoPiloto, PORTO_REDE, FILA_MAX } = require('../lib/rede')

const espera = (ms) => new Promise(resolve => setTimeout(resolve, ms))
async function ate (condicao, oQue, prazo = 2000) {
  const fim = Date.now() + prazo
  while (!condicao()) {
    if (Date.now() > fim) assert.fail(`não aconteceu a tempo: ${oQue}`)
    await espera(5)
  }
}

// Uma rede aberta numa porta livre qualquer, com um cliente (o servidor a fingir) ligado a ela. A rede do
// piloto já a falar (ouviu-se uma trama), a não ser que se peça calada.
async function comRede (t, { calada = false, ...opcoes } = {}) {
  const mandadas = []
  const rede = abrirRede({ porto: 0, modo: 'escreve', mandar: (linha) => { mandadas.push(linha); return true }, deps: { passo: 1 }, ...opcoes })
  t.after(() => rede.fechar())
  await ate(() => rede.estado().aEscutar, 'a porta a escutar')
  const cliente = net.connect({ host: '127.0.0.1', port: rede.estado().porto })
  t.after(() => cliente.destroy())
  let recebido = ''
  cliente.on('data', (d) => { recebido += d.toString('latin1') })
  await ate(() => rede.estado().clientes === 1, 'o cliente ligado')
  if (!calada) {
    rede.aoTrama({ id: 0x09F11223, dados: '00' })
    if (opcoes.modo !== 'desligada') await ate(() => recebido.includes('\r\n'), 'a primeira trama no servidor')
    recebido = ''
  }
  return { rede, cliente, mandadas, linhas: () => recebido.split('\r\n').filter(Boolean) }
}

test('linhas: uma trama da rede do piloto ($AQN) lê-se com o identificador e os dados', () => {
  assert.deepEqual(ler(escrever('N', ['09FD0223', '01FE015A17FAFFFF'])), { tipo: 'rede', id: 0x09FD0223, dados: '01FE015A17FAFFFF' })
  assert.deepEqual(ler(escrever('N', ['18eaff23', ''])), { tipo: 'rede', id: 0x18EAFF23, dados: '' })
})

test('linhas: uma trama estragada não vale', () => {
  assert.equal(ler(escrever('N', ['29FD0223', '01'])), null, 'identificador com mais de 29 bits')
  assert.equal(ler(escrever('N', ['9FD0223', '01'])), null, 'identificador com 7 letras')
  assert.equal(ler(escrever('N', ['09FD0223', '012'])), null, 'meio byte')
  assert.equal(ler(escrever('N', ['09FD0223', '010203040506070809'])), null, 'nove bytes')
  assert.equal(ler(escrever('N', ['09FD0223'])), null, 'sem o campo dos dados')
})

test('linhas: o batimento da caixa 1 pode dizer o modo da rede do piloto', () => {
  assert.equal(ler(escrever('B', [1, 1000, '0.5.0', 0, 0, 0, 0, 1, 0, 2])).rede, 2)
  assert.equal(ler(escrever('B', [1, 1000, '0.4.1', 0, 0, 0, 0, 1, 0])).rede, undefined, 'o programa antigo não o diz')
  assert.equal(ler(escrever('B', [1, 1000, '0.5.0', 0, 0, 0, 0, 1, 0, 7])).rede, undefined, 'um modo que não existe não se aceita')
})

test('pgnDe: o tipo da mensagem e quem a mandou', () => {
  assert.deepEqual(pgnDe(0x09FD0223), { pgn: 130306, origem: 0x23, destino: 255 })
  assert.deepEqual(pgnDe(0x1CFF63CC), { pgn: 65379, origem: 204, destino: 255 })
  assert.deepEqual(pgnDe(0x18EEFF23), { pgn: 60928, origem: 0x23, destino: 255 })
  assert.deepEqual(pgnDe(0x1DEFCC23), { pgn: 126720, origem: 0x23, destino: 204 })
})

test('linhaYd: a trama como um adaptador da Yacht Devices a escreve', () => {
  assert.equal(linhaYd(0x09FD0223, '01FE015A17FAFFFF', Date.UTC(2026, 11, 9, 17, 33, 21, 107)), '17:33:21.107 R 09FD0223 01 FE 01 5A 17 FA FF FF')
  assert.equal(linhaYd(0x18EAFF23, '', Date.UTC(2026, 11, 9, 0, 0, 0, 0)), '00:00:00.000 R 18EAFF23')
})

test('lerYd: o que o servidor manda escrever, com ou sem a hora à frente', () => {
  assert.deepEqual(lerYd('1defcc23 40 16 3b 9f f0 81 86 21'), { id: 0x1DEFCC23, dados: '40163B9FF0818621' })
  assert.deepEqual(lerYd('10:45:32.573 R 1defcc23 40 16 3b 9f f0 81 86 21'), { id: 0x1DEFCC23, dados: '40163B9FF0818621' })
  assert.deepEqual(lerYd('18eaff23'), { id: 0x18EAFF23, dados: '' })
  for (const mau of ['', 'YDRAW', '3defcc23 01', '1defcc23 1', '1defcc23 01 02 03 04 05 06 07 08 09', '1defcc23 zz', '10:45 R 1defcc23 01']) {
    assert.equal(lerYd(mau), null, mau)
  }
})

test('o que a caixa traz da rede chega ao servidor tal e qual', async (t) => {
  const { rede, linhas } = await comRede(t)
  rede.aoTrama({ id: 0x09FD0223, dados: '01FE015A17FAFFFF' }, Date.UTC(2026, 11, 9, 17, 33, 21, 107))
  await ate(() => linhas().length === 1, 'a linha no servidor')
  assert.equal(linhas()[0], '17:33:21.107 R 09FD0223 01 FE 01 5A 17 FA FF FF')
  assert.equal(rede.estado().recebidas, 2, 'com a que acordou a rede')
})

test('o que o servidor manda escrever segue para a caixa, uma trama de cada vez e pela ordem', async (t) => {
  const { rede, cliente, mandadas } = await comRede(t)
  cliente.write('1defcc23 40 16 3b 9f f0 81 86 21\r\n1defcc23 41 07 f8 ff ff ff ff ff\r\nlixo\r\n1defcc23 42 c1')
  cliente.write(' c2 cd 66 80 d3 42\r\n')
  await ate(() => mandadas.length === 3, 'as três tramas na caixa')
  assert.deepEqual(mandadas, [
    escrever('N', ['1DEFCC23', '40163B9FF0818621']),
    escrever('N', ['1DEFCC23', '4107F8FFFFFFFFFF']),
    escrever('N', ['1DEFCC23', '42C1C2CD6680D342'])
  ])
  assert.equal(rede.estado().mandadas, 3)
  assert.equal(rede.estado().deitadasFora, 1, 'o lixo conta-se')
})

// Uma ordem (mais dez graus, por exemplo) nunca pode ficar guardada à espera de o piloto acordar, e sair
// minutos depois. Regra: só se escreve na rede enquanto se ouve alguém nela.
test('com a rede do piloto calada nada se escreve: o que o servidor mandar perde-se e conta-se', async (t) => {
  const { rede, cliente, mandadas } = await comRede(t, { calada: true })
  cliente.write('1defcc23 40 16 3b 9f f0 81 86 21\r\n')
  await ate(() => rede.estado().caladas === 1, 'a trama perdida')
  assert.equal(rede.estado().fila, 0)
  rede.aoTrama({ id: 0x09F11223, dados: '00' }) // a rede acorda: o que se perdeu não volta
  await espera(30)
  assert.deepEqual(mandadas, [])
})

test('a rede cala-se a meio (desligou-se o piloto): 2 s depois já não se escreve nela', async (t) => {
  let relogio = 1_000_000
  const { rede, cliente, mandadas } = await comRede(t, { deps: { passo: 1, agora: () => relogio } })
  cliente.write('1defcc23 40 16 3b 9f f0 81 86 21\r\n')
  await ate(() => mandadas.length === 1, 'a trama com a rede a falar')
  relogio += 2000
  cliente.write('1defcc23 41 07 f8 ff ff ff ff ff\r\n')
  await ate(() => rede.estado().caladas === 1, 'a trama perdida')
  assert.equal(mandadas.length, 1)
  assert.equal(rede.estado().aOuvir, false)
})

// O servidor apresenta-se na rede uma vez, ao arrancar. Se nessa altura o piloto estava desligado, ninguém
// o ouviu: quando a rede acorda, repete-se o último anúncio dele, para os outros saberem quem escreve.
test('quando a rede do piloto acorda, repete-se o último anúncio do servidor', async (t) => {
  const { rede, cliente, mandadas } = await comRede(t, { calada: true })
  cliente.write('18eeff23 01 02 03 04 05 06 07 08\r\n18eeff24 01 02 03 04 05 06 07 08\r\n')
  await ate(() => rede.estado().caladas === 2, 'os anúncios perdidos')
  assert.equal(rede.estado().nosso, 0x24)
  rede.aoTrama({ id: 0x09F11223, dados: '00' })
  await ate(() => mandadas.length === 1, 'o anúncio repetido')
  assert.deepEqual(mandadas, [escrever('N', ['18EEFF24', '0102030405060708'])])
  rede.aoTrama({ id: 0x09F11223, dados: '00' }) // a rede a falar: não se repete outra vez
  await espera(30)
  assert.equal(mandadas.length, 1)
})

test('em escuta não se repete anúncio nenhum quando a rede acorda', async (t) => {
  const { rede, cliente, mandadas } = await comRede(t, { calada: true, modo: 'escuta' })
  cliente.write('18eeff23 01 02 03 04 05 06 07 08\r\n')
  await ate(() => rede.estado().recusadas === 1, 'o anúncio recusado')
  rede.aoTrama({ id: 0x09F11223, dados: '00' })
  await espera(30)
  assert.deepEqual(mandadas, [])
})

test('em escuta nada se escreve na rede, venha o que vier do servidor', async (t) => {
  const { rede, cliente, mandadas } = await comRede(t, { modo: 'escuta' })
  cliente.write('1defcc23 40 16 3b 9f f0 81 86 21\r\n')
  await ate(() => rede.estado().recusadas === 1, 'a trama recusada')
  await espera(20)
  assert.deepEqual(mandadas, [])
})

test('sem caixa por onde mandar, as tramas não ficam à espera: perdem-se e contam-se', async (t) => {
  const { rede, cliente } = await comRede(t, { mandar: () => false })
  cliente.write('1defcc23 40 16 3b 9f f0 81 86 21\r\n')
  await ate(() => rede.estado().semCaixa === 1, 'a trama perdida')
  assert.equal(rede.estado().fila, 0)
})

test('uma enxurrada do servidor não enche a memória: a fila tem um limite', async (t) => {
  const { rede, cliente, mandadas } = await comRede(t, { deps: { passo: 1000 } })
  const muitas = Array.from({ length: FILA_MAX + 50 }, () => '1defcc23 40 16 3b 9f f0 81 86 21').join('\r\n') + '\r\n'
  cliente.write(muitas)
  await ate(() => rede.estado().deitadasFora >= 49, 'as que não couberam')
  assert.ok(rede.estado().fila <= FILA_MAX)
  assert.ok(mandadas.length <= 1)
})

test('o modo da caixa: pede-se-lhe o da configuração quando ela diz outro, sem insistir de segundo a segundo', async (t) => {
  let agora = 1_000_000
  const { rede, mandadas } = await comRede(t, { deps: { passo: 1, agora: () => agora } })
  rede.aoBatimento({ caixa: 1, rede: 0 })
  assert.deepEqual(mandadas, [escrever('C', ['rede', 2])])
  agora += 1000
  rede.aoBatimento({ caixa: 1, rede: 0 })
  assert.equal(mandadas.length, 1, 'um segundo depois não repete')
  agora += 5000
  rede.aoBatimento({ caixa: 1, rede: 0 })
  assert.equal(mandadas.length, 2)
  rede.aoBatimento({ caixa: 1, rede: 2 })
  rede.aoBatimento({ caixa: 2 })
  assert.equal(mandadas.length, 2, 'já está no modo pedido: não se pede outra vez')
  assert.equal(rede.estado().modoDaCaixa, 2)
})

test('uma caixa com o programa antigo (não diz o modo) recebe o pedido de minuto a minuto, não mais', async (t) => {
  let agora = 1_000_000
  const { rede, mandadas } = await comRede(t, { deps: { passo: 1, agora: () => agora } })
  rede.aoBatimento({ caixa: 1 })
  agora += 10_000
  rede.aoBatimento({ caixa: 1 })
  assert.equal(mandadas.length, 1)
  agora += 60_000
  rede.aoBatimento({ caixa: 1 })
  assert.equal(mandadas.length, 2)
  assert.equal(rede.estado().modoDaCaixa, null)
})

test('desligada: não abre porta nenhuma, pede à caixa que não mexa na rede, e o que ela ainda mandar não conta', async (t) => {
  const mandadas = []
  const rede = abrirRede({ porto: 0, modo: 'desligada', mandar: (linha) => { mandadas.push(linha); return true } })
  t.after(() => rede.fechar())
  await espera(30)
  assert.equal(rede.estado().aEscutar, false)
  rede.aoBatimento({ caixa: 1, rede: 2 })
  assert.deepEqual(mandadas, [escrever('C', ['rede', 0])])
  rede.aoBatimento({ caixa: 1 })
  assert.equal(mandadas.length, 1, 'a uma caixa com o programa antigo não se pede nada')
  rede.aoTrama({ id: 0x09FD0223, dados: '01' }, 0)
  assert.equal(rede.estado().recebidas, 0)
})

test('descobre o endereço do piloto pelo estado que ele manda, e o nosso pelo que o servidor anuncia', async (t) => {
  const { rede, cliente, mandadas } = await comRede(t)
  assert.equal(rede.estado().piloto, null)
  assert.equal(rede.estado().nosso, null)
  rede.aoTrama({ id: 0x1CFF63CC, dados: '3B9F400000000000' }, 0)
  assert.equal(rede.estado().piloto, 204)
  cliente.write('18eeff23 01 02 03 04 05 06 07 08\r\n')
  await ate(() => mandadas.length === 1, 'o anúncio na caixa')
  assert.equal(rede.estado().nosso, 0x23)
  cliente.write('18eefffe 01 02 03 04 05 06 07 08\r\n') // "não consegui endereço": não é um endereço
  await ate(() => mandadas.length === 2, 'o segundo anúncio')
  assert.equal(rede.estado().nosso, 0x23)
})

test('as ordens ao piloto: as mensagens exatas das teclas e do Standby', () => {
  const de = { agora: Date.UTC(2026, 11, 9, 17, 0, 0, 0), nosso: 35, piloto: 204 }
  const cabeca = '2026-12-09T17:00:00.000Z'
  assert.equal(ordemDoPiloto('+1', de), `${cabeca},7,126720,35,204,22,3b,9f,f0,81,86,21,07,f8,ff,ff,ff,ff,ff,c1,c2,cd,66,80,d3,42,b1,c8`)
  assert.equal(ordemDoPiloto('+10', de), `${cabeca},7,126720,35,204,22,3b,9f,f0,81,86,21,08,f7,ff,ff,ff,ff,ff,c1,c2,cd,66,80,d3,42,b1,c8`)
  assert.equal(ordemDoPiloto('-1', de), `${cabeca},7,126720,35,204,22,3b,9f,f0,81,86,21,05,fa,ff,ff,ff,ff,ff,c1,c2,cd,66,80,d3,42,b1,c8`)
  assert.equal(ordemDoPiloto('-10', de), `${cabeca},7,126720,35,204,22,3b,9f,f0,81,86,21,06,f9,ff,ff,ff,ff,ff,c1,c2,cd,66,80,d3,42,b1,c8`)
  assert.equal(ordemDoPiloto('standby', de), `${cabeca},3,126208,35,204,17,01,63,ff,00,f8,04,01,3b,07,03,04,04,00,00,05,ff,ff`)
  assert.equal(ordemDoPiloto('+1', { ...de, piloto: null }), null, 'sem saber quem é o piloto não há ordem')
  assert.equal(ordemDoPiloto('+1', { ...de, nosso: null }), null, 'sem endereço nosso não há ordem')
})

test('a porta por omissão é só desta máquina e não é a do AIS', () => {
  assert.equal(PORTO_REDE, 8769)
})

// O piloto traz a bússola dele (a proa, 10 vezes por segundo) e o movimento. Enquanto se ouvirem, são os
// dele que valem no sistema: o plugin pergunta aqui se estão a chegar.
test('diz se a proa e o movimento do piloto estão a chegar (ouvidos há menos de 3 s)', async (t) => {
  let relogio = 1_000_000
  const { rede } = await comRede(t, { calada: true, deps: { passo: 1, agora: () => relogio } })
  assert.equal(rede.estado().proaDoPiloto, false)
  assert.equal(rede.estado().atitudeDoPiloto, false)
  rede.aoTrama({ id: 0x09F11223, dados: '00E02EFF7FFF7FFD' }) // 127250: a proa
  assert.equal(rede.estado().proaDoPiloto, true)
  assert.equal(rede.estado().atitudeDoPiloto, false)
  rede.aoTrama({ id: 0x0DF11923, dados: '00FF7F00000000FF' }) // 127257: o movimento
  assert.equal(rede.estado().atitudeDoPiloto, true)
  relogio += 3000
  assert.equal(rede.estado().proaDoPiloto, false)
  assert.equal(rede.estado().atitudeDoPiloto, false)
})

// 10/12/2026, pedido do Ivo: os modos (Auto, Vento, Rota) e virar de bordo também do nosso ecrã. As mensagens
// são as do programa público signalk-autopilot para pilotos Raymarine: os modos por comando de grupo, e virar
// de bordo pelas teclas duplas do comando do piloto (−1 e −10 juntas: bombordo; +1 e +10 juntas: estibordo).
test('as ordens ao piloto: os modos e virar de bordo', () => {
  const o = { agora: Date.UTC(2026, 11, 10, 8, 0, 0), nosso: 35, piloto: 204 }
  const h = '2026-12-10T08:00:00.000Z'
  assert.equal(ordemDoPiloto('auto', o), `${h},3,126208,35,204,17,01,63,ff,00,f8,04,01,3b,07,03,04,04,40,00,05,ff,ff`)
  assert.equal(ordemDoPiloto('vento', o), `${h},3,126208,35,204,17,01,63,ff,00,f8,04,01,3b,07,03,04,04,00,01,05,ff,ff`)
  assert.equal(ordemDoPiloto('rota', o), `${h},3,126208,35,204,17,01,63,ff,00,f8,04,01,3b,07,03,04,04,80,01,05,ff,ff`)
  assert.equal(ordemDoPiloto('virar-bombordo', o), `${h},7,126720,35,204,22,3b,9f,f0,81,86,21,21,de,ff,ff,ff,ff,ff,c1,c2,cd,66,80,d3,42,b1,c8`)
  assert.equal(ordemDoPiloto('virar-estibordo', o), `${h},7,126720,35,204,22,3b,9f,f0,81,86,21,22,dd,ff,ff,ff,ff,ff,c1,c2,cd,66,80,d3,42,b1,c8`)
  for (const mal of ['wind', 'track', 'virar', 'cambar']) assert.equal(ordemDoPiloto(mal, o), null, mal)
})
