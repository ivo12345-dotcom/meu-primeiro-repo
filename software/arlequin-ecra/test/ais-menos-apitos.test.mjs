// Menos apitos no ecrã (decisão do Ivo de 06/12/2026: nesse dia o AIS apitou por 17 barcos e nenhum era perigo).
//   - os limites que dão alarme estão no cpa.js (LIMITES_ALARME, limiteDoAlvo, dentroDoLimite), os mesmos do plugin:
//     navio (40 m ou mais) ou rápido (10 nós ou mais) CPA < 0,25 MN e TCPA < 12 min; barco pequeno a andar
//     CPA < 0,1 MN e TCPA < 6 min; parado CPA < 0,05 MN + o comprimento dele e TCPA < 5 min;
//   - com o vigia do servidor vivo (o plugin AIS publica navigation.arlequin.emPorto de 2 em 2 s), vermelho só com o
//     alarme dele (notifications.arlequin.ais.<mmsi>); o que a regra larga de antes (CPA < 0,5 MN e TCPA < 20 min)
//     chamava perigo fica a amarelo, "a vigiar", sem som;
//   - sem o vigia (plugin parado) o ecrã classifica sozinho com os limites novos;
//   - o comprimento de cada alvo (design.length.overall) chega ao ecrã; a página AIS mostra os limites (os da
//     configuração do plugin, navigation.arlequin.aisLimites) e diz "Amarrado em porto: o AIS não apita".
// Todos os barcos são inventados.
import test from 'node:test'
import assert from 'node:assert/strict'
import { lerFonte } from './ajuda-fonte.mjs'
import { cpa, LIMITES_AIS, LIMITES_ALARME, limiteDoAlvo, dentroDoLimite } from '../public/lib/cpa.js'
import { alvosAis, vigiaVivoDe, amarradoEmPortoDe, limitesAisDe, EM_PORTO_VELHO_MS } from '../public/lib/ais.js'
import { criarStore, aplicarDelta } from '../public/signalk.js'
import ais from '../public/paginas/ais.js'
import carta from '../public/paginas/carta.js'

const NO = 1852 / 3600
const MN = 1852
const P = { latitude: 38.40, longitude: -9.60 }
// um ponto a `mn` milhas no rumo `g` (graus) de P
const desloc = (mn, g) => ({ latitude: P.latitude + mn / 60 * Math.cos(g * Math.PI / 180), longitude: P.longitude + mn / 60 * Math.sin(g * Math.PI / 180) / Math.cos(P.latitude * Math.PI / 180) })
const agora = Date.now()
const texto = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/\s+/g, ' ').trim()
const proibido = /undefined|NaN|Infinity|null|\[object/
const alvo = (mmsi, name, mn, g, extra = {}) => ({ mmsi, name, position: desloc(mn, g), em: agora, ...extra })
const alarme = (mmsi, state = 'alarm') => ({ caminho: `notifications.arlequin.ais.${mmsi}`, id: '0b6f3c2e-1d2a-4c55-9d1e-6a1f2b3c4d5e', state, method: ['visual', 'sound'], apito: 'continuo', message: `ALVO ${mmsi} em rota de colisão · CPA 0 m`, status: { silenced: false, acknowledged: false, canSilence: true, canAcknowledge: true } })
const EU = { position: P, cog: 0, sog: 5 * NO } // nós a 5 nós para norte
const classes = (lista) => Object.fromEntries(lista.map(a => [a.name, a.classe]))
// de proa, a vir para nós
const deProa = (mmsi, name, mn, nos, extra = {}) => alvo(mmsi, name, mn, 0, { sog: nos * NO, cog: Math.PI, ...extra })

// ---------- os limites (cpa.js) ----------

test('os limites que dão alarme: navio ou rápido 0,25 MN e 12 min; barco pequeno 0,1 MN e 6 min; parado 0,05 MN e 5 min; sem velocidade 0,1 MN; a regra larga de antes (0,5 MN e 20 min) fica para o amarelo', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(LIMITES_ALARME)), {
    grande: { cpa: 0.25 * MN, tcpa: 12 * 60 },
    pequeno: { cpa: 0.1 * MN, tcpa: 6 * 60 },
    parado: { cpa: 0.05 * MN, tcpa: 5 * 60 },
    distancia: 0.1 * MN,
    comprimentoGrande: 40,
    velocidadeRapido: 10 * 1852 / 3600
  })
  assert.ok(Object.isFrozen(LIMITES_ALARME) && Object.isFrozen(LIMITES_ALARME.grande) && Object.isFrozen(LIMITES_ALARME.pequeno) && Object.isFrozen(LIMITES_ALARME.parado))
  assert.deepEqual({ ...LIMITES_AIS }, { cpa: 0.5 * MN, tcpa: 20 * 60 })
})

test('limiteDoAlvo: parado → 0,05 MN mais o comprimento dele; a andar, grande com 40 m ou mais ou a 10 nós ou mais; os outros (e os de comprimento desconhecido) pequeno', () => {
  const andar = { alvoParado: false }
  const parado = { alvoParado: true }
  const grande = { tipo: 'grande', cpa: 0.25 * MN, tcpa: 720 }
  const pequeno = { tipo: 'pequeno', cpa: 0.1 * MN, tcpa: 360 }
  assert.deepEqual(limiteDoAlvo(andar, { sog: 7 * NO, comprimento: 120 }), grande)
  assert.deepEqual(limiteDoAlvo(andar, { sog: 7 * NO, comprimento: 40 }), grande)
  assert.deepEqual(limiteDoAlvo(andar, { sog: 7 * NO, comprimento: 39.9 }), pequeno)
  assert.deepEqual(limiteDoAlvo(andar, { sog: 10 * NO }), grande, 'rápido, sem comprimento conhecido')
  assert.deepEqual(limiteDoAlvo(andar, { sog: 9.9 * NO }), pequeno)
  assert.deepEqual(limiteDoAlvo(andar, {}), pequeno)
  assert.deepEqual(limiteDoAlvo(andar), pequeno)
  assert.deepEqual(limiteDoAlvo({ semVelocidade: 'alvo' }, { comprimento: 12 }), pequeno, 'sem velocidade não é "parado"')
  assert.deepEqual(limiteDoAlvo(parado, { sog: 0, comprimento: 179 }), { tipo: 'parado', cpa: 0.05 * MN + 179, tcpa: 300 })
  assert.deepEqual(limiteDoAlvo(parado, { sog: 0 }), { tipo: 'parado', cpa: 0.05 * MN, tcpa: 300 })
  // um comprimento que não é um número acima de zero não conta
  for (const c of [null, undefined, NaN, -5, 0, '120', Infinity]) {
    assert.equal(limiteDoAlvo(parado, { comprimento: c }).cpa, 0.05 * MN, String(c))
    assert.equal(limiteDoAlvo(andar, { sog: 3 * NO, comprimento: c }).tipo, 'pequeno', String(c))
  }
  // "parado" é o que o cálculo diz (SOG abaixo de 0,5 nó), não o comprimento nem a velocidade que se lhe passa
  const r = cpa(EU, alvo('1', 'FUNDEADO', 1, 0, { sog: 0.3 * NO }))
  assert.equal(limiteDoAlvo(r, { sog: 0.3 * NO, comprimento: 200 }).tipo, 'parado')
  // com os números da configuração do plugin
  const meus = { ...LIMITES_ALARME, grande: { cpa: 1000, tcpa: 900 }, parado: { cpa: 50, tcpa: 120 }, comprimentoGrande: 20, velocidadeRapido: 6 * NO }
  assert.deepEqual(limiteDoAlvo(andar, { sog: 3 * NO, comprimento: 25 }, meus), { tipo: 'grande', cpa: 1000, tcpa: 900 })
  assert.equal(limiteDoAlvo(andar, { sog: 6.5 * NO }, meus).tipo, 'grande')
  assert.deepEqual(limiteDoAlvo(parado, { comprimento: 30 }, meus), { tipo: 'parado', cpa: 80, tcpa: 120 })
})

test('dentroDoLimite: só com CPA e TCPA conhecidos, o alvo ainda por passar e os dois abaixo do limite', () => {
  const lim = { cpa: 185.2, tcpa: 360 }
  assert.equal(dentroDoLimite({ cpa: 100, tcpa: 200 }, lim), true)
  assert.equal(dentroDoLimite({ cpa: 100, tcpa: 0 }, lim), true)
  assert.equal(dentroDoLimite({ cpa: 185.2, tcpa: 200 }, lim), false, 'abaixo, não igual')
  assert.equal(dentroDoLimite({ cpa: 100, tcpa: 360 }, lim), false)
  assert.equal(dentroDoLimite({ cpa: 100, tcpa: -1 }, lim), false, 'já passou')
  assert.equal(dentroDoLimite({ cpa: 100, tcpa: Infinity }, lim), false, 'lado a lado ou os dois parados')
  assert.equal(dentroDoLimite({ cpa: null, tcpa: null, distancia: 50, semVelocidade: 'alvo' }, lim), false, 'sem velocidade não há CPA')
  assert.equal(dentroDoLimite(null, lim), false)
  assert.equal(dentroDoLimite({ cpa: 100, tcpa: 200 }, null), false)
})

// ---------- as cores no ecrã ----------

test('com o vigia do servidor vivo, vermelho só com o alarme dele: o que a regra larga chamava perigo fica "atenção" (amarelo, "a vigiar"); o alvo com alarme vai à frente', () => {
  const vessels = [
    deProa('1', 'VELEIRO', 2, 7, { comprimento: 12 }), // 10 min
    deProa('2', 'NAVIO', 3, 12, { comprimento: 120 }), // 10,6 min: o plugin apitaria (ainda não chegou o alarme dele)
    alvo('3', 'LONGE', 3, 110, { sog: 6 * NO, cog: 0 }),
    alvo('4', 'AFASTA', 1, 180, { sog: 8 * NO, cog: Math.PI })
  ]
  const vivo = alvosAis({ vessels, eu: EU, notificacoes: [], agora, vigia: true })
  assert.deepEqual(classes(vivo), { VELEIRO: 'atencao', NAVIO: 'atencao', LONGE: 'seguro', AFASTA: 'afasta' })
  const comAlarme = alvosAis({ vessels, eu: EU, notificacoes: [alarme('2')], agora, vigia: true })
  assert.deepEqual(comAlarme.map(a => [a.name, a.classe]), [['NAVIO', 'perigo'], ['VELEIRO', 'atencao'], ['LONGE', 'seguro'], ['AFASTA', 'afasta']])
  // um alarme já limpo (normal) não pinta de vermelho
  assert.equal(alvosAis({ vessels, eu: EU, notificacoes: [alarme('2', 'normal')], agora, vigia: true }).find(a => a.name === 'NAVIO').classe, 'atencao')
  // "em porto" verdadeiro só vem do plugin a falar: vale como vigia vivo
  assert.equal(alvosAis({ vessels, eu: EU, notificacoes: [], agora, emPorto: true }).find(a => a.name === 'NAVIO').classe, 'atencao')
  // um alvo parado mesmo à proa a 4 min: o plugin é que diz (fora dos portos apita, num porto não)
  const parado = [alvo('5', 'FUNDEADO', 0.3, 0, { sog: 0, comprimento: 30 })]
  assert.equal(alvosAis({ vessels: parado, eu: EU, notificacoes: [], agora, vigia: true })[0].classe, 'atencao')
  assert.equal(alvosAis({ vessels: parado, eu: EU, notificacoes: [alarme('5')], agora, vigia: true })[0].classe, 'perigo')
})

test('sem o vigia do servidor (plugin parado) o ecrã classifica sozinho com os limites novos: navio aos 12 min, barco pequeno aos 6, parado aos 5 e com o comprimento a contar; o resto da regra larga fica "atenção"', () => {
  const vessels = [
    deProa('1', 'NAVIO A 3 MN', 3, 12, { comprimento: 120 }), // 10,6 min
    deProa('2', 'NAVIO A 4 MN', 4, 12, { comprimento: 120 }), // 14,1 min
    deProa('3', 'VELEIRO A 2 MN', 2, 7, { comprimento: 12 }), // 10 min
    deProa('4', 'VELEIRO A 1 MN', 1, 7, { comprimento: 12 }), // 5 min
    deProa('5', 'RAPIDO SEM COMPRIMENTO', 3, 15), // 9 min
    alvo('6', 'FUNDEADO 179 M AO LADO', Math.hypot(0.3, 200 / MN), Math.atan2(200 / MN, 0.3) * 180 / Math.PI, { sog: 0, comprimento: 179 }), // passamos a 200 m, daqui a 3,6 min
    alvo('7', 'FUNDEADO 10 M AO LADO', Math.hypot(0.3, 200 / MN), -Math.atan2(200 / MN, 0.3) * 180 / Math.PI, { sog: 0, comprimento: 10 }),
    alvo('8', 'FUNDEADO NA PROA A 1 MN', 1, 0.5, { sog: 0 }), // 12 min
    alvo('9', 'FUNDEADO NA PROA A 0,3 MN', 0.3, 0.5, { sog: 0 }) // 3,6 min
  ]
  const esperado = {
    'NAVIO A 3 MN': 'perigo',
    'NAVIO A 4 MN': 'atencao',
    'VELEIRO A 2 MN': 'atencao',
    'VELEIRO A 1 MN': 'perigo',
    'RAPIDO SEM COMPRIMENTO': 'perigo',
    'FUNDEADO 179 M AO LADO': 'perigo',
    'FUNDEADO 10 M AO LADO': 'atencao',
    'FUNDEADO NA PROA A 1 MN': 'atencao',
    'FUNDEADO NA PROA A 0,3 MN': 'perigo'
  }
  for (const vigia of [false, undefined, null]) assert.deepEqual(classes(alvosAis({ vessels, eu: EU, notificacoes: [], agora, vigia })), esperado, String(vigia))
  assert.deepEqual(classes(alvosAis({ vessels, eu: EU, notificacoes: [], agora })), esperado, 'sem dizer nada do vigia')
  // os de perigo à frente, por distância
  assert.deepEqual(alvosAis({ vessels, eu: EU, notificacoes: [], agora }).filter(a => a.classe === 'perigo').map(a => a.mmsi), ['9', '6', '4', '1', '5'])
  // com os números da configuração do plugin (os últimos que ele publicou)
  const meus = { ...LIMITES_ALARME, pequeno: { cpa: 0.3 * MN, tcpa: 15 * 60 } }
  assert.equal(alvosAis({ vessels, eu: EU, notificacoes: [], agora, limites: meus }).find(a => a.name === 'VELEIRO A 2 MN').classe, 'perigo')
  // sem o nosso rumo não há CPA: nada fica vermelho sozinho
  assert.ok(alvosAis({ vessels, eu: { position: P }, notificacoes: [], agora }).every(a => a.classe !== 'perigo'))
})

test('o vigia está vivo quando navigation.arlequin.emPorto é verdadeiro ou falso e recente (o plugin publica-o de 2 em 2 s); null (o plugin sem a nossa posição não julga), velho ou em falta: o ecrã classifica sozinho', () => {
  const EP = 'navigation.arlequin.emPorto'
  const dos = (fn, valores, idades = {}) => fn({ v: (p) => valores[p], idade: (p) => idades[p] ?? (p in valores ? 0 : Infinity) })
  assert.equal(dos(vigiaVivoDe, { [EP]: true }), true)
  assert.equal(dos(vigiaVivoDe, { [EP]: false }), true, 'fora do porto, mas a falar')
  assert.equal(dos(vigiaVivoDe, { [EP]: false }, { [EP]: EM_PORTO_VELHO_MS - 1000 }), true)
  assert.equal(dos(vigiaVivoDe, { [EP]: false }, { [EP]: EM_PORTO_VELHO_MS + 1000 }), false, 'o plugin parou')
  for (const x of [null, undefined, 'true', 1, {}]) assert.equal(dos(vigiaVivoDe, { [EP]: x }), false, String(x))
  assert.equal(dos(vigiaVivoDe, {}), false)
  assert.equal(vigiaVivoDe({ v: () => true }), false, 'sem saber a idade não se sabe se fala')
  // amarrado em porto: só true e recente
  const AP = 'navigation.arlequin.amarradoEmPorto'
  assert.equal(dos(amarradoEmPortoDe, { [AP]: true }), true)
  assert.equal(dos(amarradoEmPortoDe, { [AP]: true }, { [AP]: EM_PORTO_VELHO_MS + 1000 }), false)
  for (const x of [false, null, undefined, 'true', 1]) assert.equal(dos(amarradoEmPortoDe, { [AP]: x }), false, String(x))
  // os limites: os que o plugin publicou, se tiverem a forma certa; senão os de origem
  const L = 'navigation.arlequin.aisLimites'
  const meus = { grande: { cpa: 900, tcpa: 1200 }, pequeno: { cpa: 300, tcpa: 600 }, parado: { cpa: 50, tcpa: 240 }, distancia: 200, comprimentoGrande: 30, velocidadeRapido: 4 }
  assert.deepEqual(dos(limitesAisDe, { [L]: meus }), meus)
  assert.equal(dos(limitesAisDe, {}), LIMITES_ALARME)
  for (const mau of [null, 'x', 12, {}, [], { ...meus, grande: { cpa: 'a', tcpa: 1 } }, { ...meus, distancia: -1 }, { ...meus, pequeno: undefined }, { ...meus, parado: { cpa: 50 } }, { ...meus, velocidadeRapido: NaN }]) {
    assert.equal(dos(limitesAisDe, { [L]: mau }), LIMITES_ALARME, JSON.stringify(mau))
  }
})

test('o comprimento de cada alvo chega ao ecrã (design.length.overall, em metros) e decide se conta como navio', () => {
  assert.match(lerFonte('signalk.js'), /const CAMINHOS_AIS = \[[^\]]*'design\.length'/)
  const store = criarStore()
  const iso = new Date(agora).toISOString()
  const delta = (id, values) => aplicarDelta(store, { context: `vessels.urn:mrn:imo:mmsi:${id}`, updates: [{ timestamp: iso, values }] })
  delta('900000001', [{ path: 'navigation.position', value: desloc(3, 0) }, { path: '', value: { name: 'NAVIO' } }, { path: 'navigation.speedOverGround', value: 7 * NO }, { path: 'navigation.courseOverGroundTrue', value: Math.PI }, { path: 'design.length', value: { overall: 120 } }])
  delta('900000002', [{ path: 'navigation.position', value: desloc(3, 1) }, { path: '', value: { name: 'SEM COMPRIMENTO' } }, { path: 'navigation.speedOverGround', value: 7 * NO }, { path: 'navigation.courseOverGroundTrue', value: Math.PI }])
  const por = (nome) => [...store.vessels.values()].find(v => v.name === nome)
  assert.equal(por('NAVIO').comprimento, 120)
  assert.equal(por('SEM COMPRIMENTO').comprimento, undefined)
  // a 3 MN, a 7 nós contra os nossos 5: 15 min — nem o navio; a 2,2 MN (11 min) só o navio
  delta('900000001', [{ path: 'navigation.position', value: desloc(2.2, 0) }])
  delta('900000002', [{ path: 'navigation.position', value: desloc(2.2, 1) }])
  assert.deepEqual(classes(alvosAis({ vessels: store.vessels.values(), eu: EU, notificacoes: [], agora })), { NAVIO: 'perigo', 'SEM COMPRIMENTO': 'atencao' })
  // um comprimento que não presta apaga o que havia
  for (const mau of [null, {}, { overall: 'x' }, { overall: -3 }, { overall: 0 }, 120, 'grande']) {
    delta('900000001', [{ path: 'design.length', value: { overall: 120 } }])
    delta('900000001', [{ path: 'design.length', value: mau }])
    assert.equal(por('NAVIO').comprimento, undefined, JSON.stringify(mau))
  }
})

// ---------- a página AIS ----------

test('a página AIS: o amarelo chama-se "a vigiar"; em baixo, quando é que apita (os limites novos, ou os da configuração do plugin); "Amarrado em porto: o AIS não apita" em vez da linha do porto', () => {
  const vessels = [deProa('1', 'VELEIRO', 2, 7, { comprimento: 12 }), alvo('3', 'LONGE', 3, 110, { sog: 6 * NO, cog: 0 })]
  const alvos = alvosAis({ vessels, eu: EU, notificacoes: [], agora, vigia: true })
  const html = ais.render({ alvos, estado: {}, notificacoes: [] })
  assert.match(html, /<tr data-mmsi="1"[^>]*class="atencao /)
  assert.match(html, /a vigiar<\/td><\/tr>/)
  assert.doesNotMatch(html, /atenção/)
  const t = texto(html)
  assert.match(t, /Apita: navio ou barco rápido < 0,25 MN · 12 min/)
  assert.match(t, /Apita: barco pequeno a andar < 0,1 MN · 6 min/)
  assert.match(t, /Apita: parado, fora dos portos < 0,05 MN · 5 min mais o comprimento dele/)
  assert.match(t, /Alvos à vista 2 · 0 em perigo/)
  assert.doesNotMatch(html, /Alarme CPA|Alarme TCPA|0,5 MN|20 min/, 'os limites de antes saíram')
  // com o alarme do plugin, o vermelho e a conta
  const comAlarme = ais.render({ alvos: alvosAis({ vessels, eu: EU, notificacoes: [alarme('1')], agora, vigia: true }), estado: {}, notificacoes: [alarme('1')] })
  assert.match(comAlarme, /<tr data-mmsi="1"[^>]*class="perigo /)
  assert.match(texto(comAlarme), /Alvos à vista 2 · 1 em perigo/)
  // os números da configuração do plugin (ctx.aisLimites)
  const meus = { ...LIMITES_ALARME, grande: { cpa: 0.5 * MN, tcpa: 20 * 60 }, pequeno: { cpa: 0.3 * MN, tcpa: 7.5 * 60 }, parado: { cpa: 100, tcpa: 4 * 60 } }
  const t2 = texto(ais.render({ alvos, estado: {}, notificacoes: [], aisLimites: meus }))
  assert.match(t2, /Apita: navio ou barco rápido < 0,5 MN · 20 min/)
  assert.match(t2, /Apita: barco pequeno a andar < 0,3 MN · 7,5 min/)
  assert.match(t2, /Apita: parado, fora dos portos < 0,05 MN · 4 min/)
  // amarrados em porto: uma linha só, em vez da do porto
  const amarrado = ais.render({ alvos, estado: {}, notificacoes: [], emPorto: true, amarradoEmPorto: true })
  assert.equal((amarrado.match(/Amarrado em porto: o AIS não apita/g) || []).length, 1)
  assert.doesNotMatch(amarrado, /Em porto: os alvos parados/)
  const emPorto = ais.render({ alvos, estado: {}, notificacoes: [], emPorto: true })
  assert.equal((emPorto.match(/Em porto: os alvos parados aparecem a amarelo e não apitam/g) || []).length, 1)
  assert.doesNotMatch(emPorto, /Amarrado em porto/)
  assert.doesNotMatch(html, /Em porto|Amarrado em porto/)
  assert.doesNotMatch(html + comAlarme + amarrado + emPorto, proibido)
  assert.doesNotMatch(t2, proibido)
})

test('o app.js entrega ao ecrã o que o vigia publica: se está vivo e os limites (ao alvosAis), o "amarrado em porto" e os limites (às páginas)', () => {
  const app = lerFonte('app.js')
  assert.match(app, /alvosAis\(\{[\s\S]*?vigia:\s*vigiaVivoDe\(/)
  assert.match(app, /alvosAis\(\{[\s\S]*?limites:\s*limitesAgora/)
  assert.match(app, /amarradoEmPorto:\s*amarradoEmPortoDe\(/)
  assert.match(app, /aisLimites:\s*limitesAgora/)
  assert.match(app, /limitesAgora = limitesAisDe\(/)
})

test('a Carta pinta pelo mesmo: sem alarme do plugin o alvo da regra larga fica a amarelo, com alarme a vermelho', () => {
  const vessels = [deProa('1', 'VELEIRO', 2, 7, { comprimento: 12 })]
  const ctx = (notificacoes) => ({ v: () => undefined, idade: () => 0, alvos: alvosAis({ vessels, eu: EU, notificacoes, agora, vigia: true }), notificacoes, polar: null, demo: false, estado: {} })
  const amarelo = carta.render(ctx([]))
  assert.match(amarelo, /<div class="linha atencao"><span>VELEIRO<\/span>/)
  assert.doesNotMatch(amarelo, /<div class="linha perigo">/)
  assert.match(carta.render(ctx([alarme('1')])), /<div class="linha perigo"><span>VELEIRO<\/span>/)
})
