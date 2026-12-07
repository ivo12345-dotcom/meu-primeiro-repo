// Menos apitos (decisão do Ivo de 06/12/2026): nesse dia o AIS apitou por 17 barcos e nenhum era perigo
// — o vizinho de 18 m amarrado a 40–60 m com o GPS aos saltos a dizer 5–9 nós; amarrados, os barcos a
// passar no rio; a sair a 7,4 nós, os barcos parados da marina a 200 m; lá fora, um navio fundeado a
// 5,5 km, os barcos da marina a 1,5 km e navios a 6–10 km com CPA 0,2–0,4 MN.
// As regras novas (lib/vigia.js; os números em arlequin-ecra/public/lib/cpa.js, LIMITES_ALARME):
//   1. zona de porto: a menos de 0,5 MN de um porto conhecido, só pela posição;
//   2. amarrados/fundeados dentro de uma zona de porto: nada apita;
//   3. um alvo pequeno dentro de uma zona de porto só conta como "a andar" com o rasto a confirmá-lo;
//   4. alvo parado: só fora das zonas de porto, CPA < 0,05 MN + o comprimento dele, TCPA < 5 min;
//   5. alvo a andar: grande (≥ 40 m) ou rápido (≥ 10 nós) CPA < 0,25 MN e TCPA < 12 min; os outros
//      CPA < 0,1 MN e TCPA < 6 min, e nunca com os dois na zona do mesmo porto;
//   6. sem velocidade: a regra da distância passa a 0,1 MN;
//   7. o que garra para cima de nós ("perto"): só fora das zonas de porto;
//   8. o alarme ativo continua até o CPA passar 1,25 × o limite que o fez nascer.
// Aqui: as quatro situações de 06/12 sem um único alarme em 30 min, e os alarmes que têm de continuar a
// tocar. Todos os barcos são inventados (letras), as posições também; os portos são os da rota.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import * as calc from '../../arlequin-ecra/public/lib/cpa.js'

const require = createRequire(import.meta.url)
const { avaliarAlvos } = require('../lib/vigia.js')
const criar = require('../index.js')

const NO = 1852 / 3600
const MN = 1852
const rad = (g) => g * Math.PI / 180
const T = 1_000_000

// os portos conhecidos como o plugin os lê: o cais (o último ponto da aproximação) de cada destino da rota
const DESTINOS = JSON.parse(fs.readFileSync(new URL('../../signalk-arlequin-rota/dados/destinos.json', import.meta.url), 'utf8'))
const PORTOS = DESTINOS.map(d => ({ nome: d.nome, lat: d.aproximacao.at(-1)[0], lon: d.aproximacao.at(-1)[1] }))
const OEIRAS = PORTOS.find(p => p.nome === 'Oeiras')
const MARINA = { latitude: OEIRAS.lat, longitude: OEIRAS.lon } // a origem dos cenários de porto: o cais de Oeiras
const MAR = { latitude: 38.40, longitude: -9.60 } // longe de qualquer porto conhecido
const ZONA = 0.5 * MN

// Um cenário de 2 em 2 s. eu(s) → { x, y, ...o que o GPS diz }; alvos(s) → [{ mmsi, nome, x, y, em?, ...o que o AIS diz }]
// (x para leste, y para norte, em metros a partir da origem; em: o segundo do cenário em que o alvo mandou essa
// posição — sem ele, manda uma a cada passo). → { ev: [{ s, d, mmsi, state, message }], embate (s | null), ult }
function simular ({ dur, passo = 2, eu, alvos, portos = PORTOS, origem = MARINA, limites, ateEmbate = false }) {
  const pt = (x, y) => ({ latitude: origem.latitude + y / 111320, longitude: origem.longitude + x / (111320 * Math.cos(rad(origem.latitude))) })
  let mem
  let ativos = {}
  let ult = null
  const ev = []
  for (let s = 0; s <= dur; s += passo) {
    const t = T + s * 1000
    const { x, y, ...gps } = eu(s)
    const lista = alvos(s, { x, y })
    ult = avaliarAlvos(ativos, { position: pt(x, y), ...gps }, lista.map(({ x: ax, y: ay, em, ...ais }) => ({ ...ais, position: pt(ax, ay), em: em === undefined ? t : T + em * 1000 })), t, calc, mem, { portos, ...(limites ? { limites } : {}) })
    ativos = ult.ativos
    mem = ult.memoria
    for (const n of ult.notificacoes) {
      const a = lista.find(z => z.mmsi === n.mmsi)
      ev.push({ s, d: a ? Math.hypot(a.x - x, a.y - y) : null, mmsi: n.mmsi, state: n.state, message: n.message })
    }
    if (ateEmbate && lista.some(a => Math.hypot(a.x - x, a.y - y) < 30)) return { ev, embate: s, ult }
  }
  return { ev, embate: null, ult }
}
const alarmes = (r) => r.ev.filter(e => e.state === 'alarm')
const texto = (r) => JSON.stringify(r.ev.slice(0, 6))
const aviso = (r, mmsi) => (r.embate - r.ev.find(e => e.state === 'alarm' && (!mmsi || e.mmsi === mmsi)).s) / 60 // minutos de aviso

// números "ao acaso" sempre iguais (os saltos do GPS do vizinho)
function dado (semente) {
  let x = semente >>> 0
  return () => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 2 ** 32 }
}

// O vizinho de 18 m amarrado com o GPS aos saltos: de 30 em 30 s uma posição a até 35 m do sítio dele, a
// dizer 5 a 9 nós (uma vez em seis, parado) e, três vezes em quatro, com o rumo apontado a nós.
function vizinhoAosSaltos (base, semente = 7) {
  const r = dado(semente)
  const tab = Array.from({ length: 400 }, (_, k) => ({ dx: (r() * 2 - 1) * 35, dy: (r() * 2 - 1) * 35, sog: (k % 6 === 5 ? 0 : 5 + r() * 4) * NO, aNos: k % 4 !== 3, rumo: r() * 2 * Math.PI }))
  return (s, nos) => {
    const k = Math.floor(s / 30)
    const j = tab[k % tab.length]
    const x = base.x + j.dx
    const y = base.y + j.dy
    return { mmsi: 'A', nome: 'VIZINHO A', comprimento: 18, x, y, sog: j.sog, cog: j.aNos ? (Math.atan2(nos.x - x, nos.y - y) + 2 * Math.PI) % (2 * Math.PI) : j.rumo, em: k * 30 }
  }
}
// os barcos parados da marina (classe B: uma posição de 3 em 3 min, SOG 0 a 0,3 nó)
const daMarina = (s) => [[150, 60], [190, -20], [210, -110], [180, -200], [-160, 40], [-200, -60], [-220, -150], [120, 130]]
  .map(([x, y], i) => ({ mmsi: `M${i}`, nome: `MARINA ${i}`, comprimento: 9 + i, x, y, sog: (i % 3) * 0.15 * NO, cog: rad(40 * i), em: s - s % 180 }))

const AMARRADO = { x: 0, y: 0, sog: 0.05 * NO, cog: 0 } // o nosso barco no lugar dele

// ---------- as quatro situações de 06/12: nem um alarme em 30 min ----------

test('06/12, na marina: o vizinho de 18 m amarrado a 50 m com o GPS aos saltos a dizer 5–9 nós em rota de colisão — nem um alarme em 30 min, nem nos primeiros 5 (ainda sem o "amarrado")', () => {
  const vizinho = vizinhoAosSaltos({ x: 30, y: 40 })
  const r = simular({ dur: 30 * 60, eu: () => AMARRADO, alvos: (s, nos) => [vizinho(s, nos)] })
  assert.deepEqual(r.ev, [], texto(r))
  assert.equal(r.ult.amarradoEmPorto, true)
})

test('06/12, amarrados na marina: os barcos a passar no rio (um rápido de 12 m a 17 nós a 0,2 MN, um de 7 nós a 0,3 MN, um navio de 225 m a 0,4 MN) — nem um alarme; fundeados fora de portos, o rápido a 0,2 MN apita', () => {
  const rio = (s) => {
    const t = s - 360 // os primeiros 6 min sozinhos (o "amarrado" pede 5 min parado)
    if (t < 0) return []
    return [
      { mmsi: 'B', nome: 'RAPIDO B', comprimento: 12, x: -4000 + 17 * NO * t, y: -0.2 * MN, sog: 17 * NO, cog: rad(90) },
      { mmsi: 'C', nome: 'BARCO C', comprimento: 11, x: 2500 - 7 * NO * t, y: -0.3 * MN, sog: 7 * NO, cog: rad(270) },
      { mmsi: 'D', nome: 'NAVIO D', comprimento: 225, x: 6600 - 10 * NO * t, y: -0.4 * MN, sog: 10 * NO, cog: rad(270) }
    ]
  }
  const r = simular({ dur: 36 * 60, eu: () => AMARRADO, alvos: rio })
  assert.deepEqual(r.ev, [], texto(r))
  // o mesmo trânsito com o barco fundeado longe dos portos: o rápido que vai passar a 0,2 MN apita (a regra 2 é só em porto)
  const fora = simular({ dur: 36 * 60, origem: MAR, eu: () => AMARRADO, alvos: rio })
  assert.deepEqual([...new Set(alarmes(fora).map(e => e.mmsi))], ['B'], texto(fora))
})

test('06/12, a sair da marina (2 min a 3 nós, depois a 7,4 nós): os barcos parados a 200 m e o vizinho com o GPS aos saltos — nem um alarme em 30 min, dentro e fora da zona do porto', () => {
  const vizinho = vizinhoAosSaltos({ x: 30, y: 40 })
  // 6 min no lugar; larga para sul a 3 nós durante 2 min; depois a 7,4 nós para sudoeste
  const nos = (s) => {
    if (s < 360) return AMARRADO
    if (s < 480) return { x: 0, y: -3 * NO * (s - 360), sog: 3 * NO, cog: rad(180) }
    const d = 7.4 * NO * (s - 480)
    return { x: -d * Math.sin(rad(45)), y: -3 * NO * 120 - d * Math.cos(rad(45)), sog: 7.4 * NO, cog: rad(225) }
  }
  const r = simular({ dur: 36 * 60, eu: nos, alvos: (s, p) => [...daMarina(s), vizinho(s, p)] })
  assert.deepEqual(r.ev, [], texto(r))
  const fim = nos(36 * 60)
  assert.ok(Math.hypot(fim.x, fim.y) > 3 * MN, 'acabou bem fora da zona do porto')
})

test('06/12, lá fora: um navio de 179 m fundeado a 5,5 km (CPA 0,1 MN), os barcos da marina a 1,5 km (a içar, devagar), um navio de 47 m a 14 nós a 9,6 km (CPA 0,4 MN) e um barco de 14 m a 7 nós a 6,5 km (CPA 0,2 MN) — nem um alarme em 30 min', () => {
  const vizinho = vizinhoAosSaltos({ x: 30, y: 40 })
  const INICIO = { x: -1000, y: -1100 } // a 1,5 km da marina, fora da zona
  const RUMO = rad(278)
  const u = { x: Math.sin(RUMO), y: Math.cos(RUMO) } // ao longo do nosso rumo
  const lado = { x: -u.y, y: u.x } // para o lado do mar (bombordo… o lado não interessa: é só um afastamento)
  // 4 min aproados a içar a 2 nós (para norte-noroeste), depois a 5 nós ao rumo 278
  const icar = (s) => ({ x: INICIO.x + 2 * NO * s * Math.sin(rad(350)), y: INICIO.y + 2 * NO * s * Math.cos(rad(350)) })
  const VELA = icar(240)
  const nos = (s) => (s < 240
    ? { ...icar(s), sog: 2 * NO, cog: rad(350) }
    : { x: VELA.x + 5 * NO * (s - 240) * u.x, y: VELA.y + 5 * NO * (s - 240) * u.y, sog: 5 * NO, cog: RUMO })
  const aoLongo = (d, afast) => ({ x: VELA.x + d * u.x + afast * lado.x, y: VELA.y + d * u.y + afast * lado.y })
  const fundeado = aoLongo(5500, 0.1 * MN)
  const alvos = (s, p) => {
    const t = Math.max(0, s - 240)
    const g = aoLongo(9600 - 14 * NO * t, 0.4 * MN) // de proa, a passar a 0,4 MN
    const h = aoLongo(6500 - 7 * NO * t, -0.2 * MN) // de proa, a passar a 0,2 MN pelo outro lado
    return [
      ...daMarina(s), vizinho(s, p),
      { mmsi: 'F', nome: 'FUNDEADO F', comprimento: 179, ...fundeado, sog: 0, em: s - s % 180 },
      { mmsi: 'G', nome: 'NAVIO G', comprimento: 47, ...g, sog: 14 * NO, cog: (RUMO + Math.PI) % (2 * Math.PI) },
      { mmsi: 'H', nome: 'BARCO H', comprimento: 14, ...h, sog: 7 * NO, cog: (RUMO + Math.PI) % (2 * Math.PI) }
    ]
  }
  const r = simular({ dur: 30 * 60, eu: nos, alvos })
  assert.deepEqual(r.ev, [], texto(r))
})

// ---------- os alarmes que têm de continuar a tocar ----------

test('toca: um navio de 120 m a 12 nós em rota de colisão — aos 12 min (regra 5, grande)', () => {
  const r = simular({ dur: 1500, origem: MAR, ateEmbate: true, eu: (s) => ({ x: 0, y: 5 * NO * s, sog: 5 * NO, cog: 0 }), alvos: (s) => [{ mmsi: 'N', nome: 'NAVIO N', comprimento: 120, x: 0, y: 5 * MN - 12 * NO * s, sog: 12 * NO, cog: Math.PI }] })
  assert.deepEqual(alarmes(r).map(e => e.mmsi), ['N'], texto(r))
  assert.ok(aviso(r) >= 11.8 && aviso(r) <= 12, `aviso ${aviso(r).toFixed(2)} min`)
  assert.equal(alarmes(r)[0].message, 'NAVIO N em rota de colisão · CPA 0 m')
})

test('toca: um barco sem comprimento conhecido mas rápido (15 nós) conta como grande — aos 12 min', () => {
  const r = simular({ dur: 1500, origem: MAR, ateEmbate: true, eu: () => ({ x: 0, y: 0, sog: 0, cog: 0 }), alvos: (s) => [{ mmsi: 'R', nome: 'RAPIDO R', x: 0, y: 5 * MN - 15 * NO * s, sog: 15 * NO, cog: Math.PI }] })
  assert.deepEqual(alarmes(r).map(e => e.mmsi), ['R'], texto(r))
  assert.ok(aviso(r) >= 11.8 && aviso(r) <= 12, `aviso ${aviso(r).toFixed(2)} min`)
})

test('toca: um veleiro de 12 m a 5 nós em rota de colisão — aos 6 min (regra 5, os outros); a passar a 0,15 MN não toca', () => {
  const veleiro = (lado) => (s) => [{ mmsi: 'V', nome: 'VELEIRO V', comprimento: 12, x: lado, y: 3 * MN - 5 * NO * s, sog: 5 * NO, cog: Math.PI }]
  const nos = (s) => ({ x: 0, y: 5 * NO * s, sog: 5 * NO, cog: 0 })
  const r = simular({ dur: 1500, origem: MAR, ateEmbate: true, eu: nos, alvos: veleiro(0) })
  assert.deepEqual(alarmes(r).map(e => e.mmsi), ['V'], texto(r))
  assert.ok(aviso(r) >= 5.8 && aviso(r) <= 6, `aviso ${aviso(r).toFixed(2)} min`)
  const aoLado = simular({ dur: 1500, origem: MAR, eu: nos, alvos: veleiro(0.15 * MN) })
  assert.deepEqual(aoLado.ev, [], texto(aoLado))
})

test('toca: um navio de 179 m fundeado mesmo na proa, fora de portos — aos 5 min; a passar a 200 m dele ainda toca (o comprimento conta), a 200 m de um barco de 10 m não', () => {
  const nos = (s) => ({ x: 0, y: 5 * NO * s, sog: 5 * NO, cog: 0 })
  const fundeado = (comprimento, lado) => (s) => [{ mmsi: 'F', nome: 'FUNDEADO F', comprimento, x: lado, y: 2 * MN, sog: 0, em: s - s % 180 }]
  const r = simular({ dur: 1800, origem: MAR, ateEmbate: true, eu: nos, alvos: fundeado(179, 0) })
  assert.deepEqual(alarmes(r).map(e => e.mmsi), ['F'], texto(r))
  assert.ok(aviso(r) >= 4.7 && aviso(r) <= 5, `aviso ${aviso(r).toFixed(2)} min`)
  const aoLado = simular({ dur: 1800, origem: MAR, eu: nos, alvos: fundeado(179, 200) })
  assert.deepEqual(alarmes(aoLado).map(e => e.mmsi), ['F'], 'a 200 m de um navio de 179 m (a posição dele é a da antena)')
  const pequeno = simular({ dur: 1800, origem: MAR, eu: nos, alvos: fundeado(10, 200) })
  assert.deepEqual(pequeno.ev, [], texto(pequeno))
})

test('toca: fundeados fora de portos, um barco a garrar a 0,45 nó para cima de nós (regra 7) — a menos de 0,05 MN, com minutos de aviso', () => {
  const v = 0.45 * NO
  const r = simular({ dur: 1200, origem: MAR, ateEmbate: true, eu: () => ({ x: 0, y: 0, sog: 0, cog: 0 }), alvos: (s) => [{ mmsi: 'G', nome: 'GARRA G', comprimento: 11, x: 0, y: 150 - v * s, sog: v, cog: Math.PI }] })
  assert.deepEqual(alarmes(r).map(e => e.mmsi), ['G'], texto(r))
  assert.ok(alarmes(r)[0].d < 0.05 * MN && alarmes(r)[0].d > 80, `a ${alarmes(r)[0].d} m`)
  assert.ok(aviso(r) >= 4, `aviso ${aviso(r).toFixed(1)} min`)
  assert.match(alarmes(r)[0].message, /^GARRA G a \d+ m e a aproximar-se devagar$/)
})

test('toca: um alvo sem velocidade (uma só posição) e nós a ir para ele — a menos de 0,1 MN (regra 6; antes 0,5 MN)', () => {
  const r = simular({ dur: 400, origem: MAR, ateEmbate: true, eu: (s) => ({ x: 0, y: 5 * NO * s, sog: 5 * NO, cog: 0 }), alvos: () => [{ mmsi: 'S', nome: 'SEM RUMO S', x: 0, y: 0.3 * MN, em: 0 }] })
  assert.deepEqual(alarmes(r).map(e => e.mmsi), ['S'], texto(r))
  assert.ok(alarmes(r)[0].d < 0.1 * MN && alarmes(r)[0].d > 0.09 * MN, `a ${alarmes(r)[0].d} m`)
  assert.equal(alarmes(r)[0].message, 'SEM RUMO S a 0,1 MN e a aproximar-se · alvo sem rumo')
})

test('toca: passamos lá fora (fora da zona do porto) e um barco pequeno sai mesmo da marina a andar para nós — o rasto confirma-o e toca perto dos 6 min, ainda ele dentro da zona; o mesmo barco só a "dizer" que anda (parado, GPS aos saltos) não toca', () => {
  // nós a 1100 m a sul do cais (fora dos 926 m), para oeste a 5 nós; cruzamos o enfiamento da marina aos 586 s
  const nos = (s) => ({ x: 1507 - 5 * NO * s, y: -1100, sog: 5 * NO, cog: rad(270) })
  // o barco de 10 m: parado no lugar até aos 100 s, depois para sul a 5 nós (1250 m até ao nosso caminho)
  const sai = (s) => [{ mmsi: 'P', nome: 'PEQUENO P', comprimento: 10, x: 0, y: 150 - 5 * NO * Math.max(0, s - 100), sog: s >= 100 ? 5 * NO : 0, cog: Math.PI }]
  const r = simular({ dur: 700, ateEmbate: true, eu: nos, alvos: sai })
  assert.deepEqual(alarmes(r).map(e => e.mmsi), ['P'], texto(r))
  assert.ok(aviso(r) >= 5.5 && aviso(r) <= 6, `aviso ${aviso(r).toFixed(2)} min`)
  const onde = sai(alarmes(r)[0].s)[0]
  assert.ok(Math.hypot(onde.x, onde.y) < ZONA, 'tocou com o alvo ainda dentro da zona do porto')
  // parado no lugar, mas a dizer 5 nós para sul desde os 100 s: o rasto não o confirma
  const diz = (s) => [{ mmsi: 'P', nome: 'PEQUENO P', comprimento: 10, x: 0, y: 150, sog: s >= 100 ? 5 * NO : 0, cog: Math.PI }]
  const calado = simular({ dur: 700, eu: nos, alvos: diz })
  assert.deepEqual(calado.ev, [], texto(calado))
})

// ---------- as regras, uma a uma ----------

test('regra 2: amarrados dentro de uma zona de porto nada apita, nem um navio de 120 m em rota de colisão; fundeados fora de portos apita', () => {
  const navio = (s) => (s < 360 ? [] : [{ mmsi: 'N', nome: 'NAVIO N', comprimento: 120, x: 0, y: -2 * MN + 12 * NO * (s - 360), sog: 12 * NO, cog: 0 }])
  const porto = simular({ dur: 900, eu: () => AMARRADO, alvos: navio })
  assert.deepEqual(porto.ev, [], texto(porto))
  assert.equal(porto.ult.amarradoEmPorto, true)
  const fora = simular({ dur: 900, origem: MAR, eu: () => AMARRADO, alvos: navio })
  assert.deepEqual(alarmes(fora).map(e => e.mmsi), ['N'], texto(fora))
  assert.equal(fora.ult.amarradoEmPorto, false)
})

test('regra 2: um alarme ativo quando ficamos amarrados em porto conta como seguro e limpa aos 30 s', () => {
  const pt = (x, y) => ({ latitude: MARINA.latitude + y / 111320, longitude: MARINA.longitude + x / (111320 * Math.cos(rad(MARINA.latitude))) })
  const eu = { position: pt(0, 0), sog: 0, cog: 0 }
  let mem
  for (let s = 0; s <= 320; s += 2) mem = avaliarAlvos({}, eu, [], T + s * 1000, calc, mem, { portos: PORTOS }).memoria
  assert.equal(mem.amarrado, true)
  const navio = (s) => ({ mmsi: 'N', nome: 'NAVIO N', comprimento: 120, position: pt(0, -MN + 12 * NO * (s - 322)), sog: 12 * NO, cog: 0, em: T + s * 1000 })
  const r1 = avaliarAlvos({ N: true }, eu, [navio(322)], T + 322000, calc, mem, { portos: PORTOS })
  assert.deepEqual(r1.notificacoes, [])
  assert.deepEqual(r1.ativos, { N: true })
  const r2 = avaliarAlvos(r1.ativos, eu, [navio(352)], T + 352000, calc, r1.memoria, { portos: PORTOS })
  assert.deepEqual(r2.notificacoes.map(n => n.state), ['normal'])
  assert.deepEqual(r2.ativos, {})
})

test('regra 3: um alvo pequeno visto pela primeira vez dentro de uma zona de porto a vir para nós (lá fora) espera pelos 90 s de rasto; um de 60 m toca logo', () => {
  const nos = () => ({ x: 0, y: -1500, sog: 0, cog: 0 }) // parados lá fora (há menos de 5 min: ainda não "amarrados")
  const vem = (comprimento) => (s) => [{ mmsi: 'X', nome: 'ALVO X', comprimento, x: 0, y: -200 - 6 * NO * s, sog: 6 * NO, cog: Math.PI }]
  const pequeno = simular({ dur: 200, eu: nos, alvos: vem(10) })
  assert.deepEqual(alarmes(pequeno).map(e => e.mmsi), ['X'], texto(pequeno))
  assert.ok(alarmes(pequeno)[0].s >= 90 && alarmes(pequeno)[0].s <= 94, `tocou aos ${alarmes(pequeno)[0].s} s (sem a regra: aos 62 s, com o TCPA abaixo dos 6 min)`)
  const grande = simular({ dur: 200, eu: nos, alvos: vem(60) })
  assert.equal(alarmes(grande)[0].s, 0, 'um alvo grande vale o SOG que diz')
  // sem comprimento conhecido conta como pequeno
  const semComp = simular({ dur: 200, eu: nos, alvos: vem(undefined) })
  assert.ok(alarmes(semComp)[0].s >= 90, texto(semComp))
})

test('regra 3: passamos lá fora, a 1100 m da marina, e o vizinho amarrado com o GPS aos saltos diz 5–9 nós apontado a nós — nem um alarme em 20 min', () => {
  const vizinho = vizinhoAosSaltos({ x: 30, y: 40 }, 11)
  const r = simular({ dur: 20 * 60, eu: (s) => ({ x: 1500 - 5 * NO * s, y: -1100, sog: 5 * NO, cog: rad(270) }), alvos: (s, p) => [vizinho(s, p)] })
  assert.deepEqual(r.ev, [], texto(r))
})

test('regra 4: um alvo parado dentro de uma zona de porto nunca apita, a 3 nem a 7 nós; o mesmo alvo fora das zonas apita aos 5 min', () => {
  const parado = () => [{ mmsi: 'Q', nome: 'PARADO Q', comprimento: 12, x: 0, y: 300, sog: 0 }]
  for (const nos of [3, 7]) {
    const r = simular({ dur: 200, eu: (s) => ({ x: 0, y: -600 + nos * NO * s, sog: nos * NO, cog: 0 }), alvos: parado })
    assert.deepEqual(r.ev, [], `${nos} nós: ${texto(r)}`)
  }
  const fora = simular({ dur: 700, origem: MAR, ateEmbate: true, eu: (s) => ({ x: 0, y: -600 + 3 * NO * s, sog: 3 * NO, cog: 0 }), alvos: parado })
  assert.deepEqual(alarmes(fora).map(e => e.mmsi), ['Q'], texto(fora))
  // (o "embate" do cenário é a menos de 30 m: a 3 nós, 20 s antes do TCPA zero)
  assert.ok(aviso(fora) >= 4.6 && aviso(fora) <= 5, `aviso ${aviso(fora).toFixed(2)} min`)
})

test('regra 5: dentro da zona do mesmo porto, um barco pequeno a andar em rota de colisão não apita; um de 60 m apita', () => {
  // nós a sair a 3 nós para sul; o outro atravessa à nossa frente a 5 nós (CPA ~30 m daqui a 4 min), há 3 min a andar
  const nos = (s) => ({ x: 0, y: -3 * NO * s, sog: 3 * NO, cog: Math.PI })
  const atravessa = (comprimento) => (s) => [{ mmsi: 'E', nome: 'ALVO E', comprimento, x: 600 - 5 * NO * s, y: -400, sog: 5 * NO, cog: rad(270) }]
  const pequeno = simular({ dur: 300, eu: nos, alvos: atravessa(9) })
  assert.deepEqual(pequeno.ev, [], texto(pequeno))
  const grande = simular({ dur: 300, eu: nos, alvos: atravessa(60) })
  assert.deepEqual(alarmes(grande).map(e => e.mmsi), ['E'], texto(grande))
  assert.equal(alarmes(grande)[0].s, 0)
})

test('regra 8: o alarme ativo continua até o CPA passar 1,25 × o limite que o fez nascer (0,31 MN para um navio, 0,125 MN para um barco pequeno) e 30 s seguidos', () => {
  const pt = (x, y) => ({ latitude: MAR.latitude + y / 111320, longitude: MAR.longitude + x / (111320 * Math.cos(rad(MAR.latitude))) })
  const eu = { position: pt(0, 0), sog: 5 * NO, cog: 0 }
  // um alvo a 1 MN a norte, a vir para sul, afastado para o lado: o CPA é esse afastamento
  const ao = (mmsi, comprimento, lado, em = T) => ({ mmsi, nome: mmsi, comprimento, position: pt(lado * MN, MN), sog: 7 * NO, cog: Math.PI, em })
  const nasce = (a) => avaliarAlvos({}, eu, [a], T, calc).notificacoes.map(n => n.state)
  const fica = (a) => {
    const r1 = avaliarAlvos({ [a.mmsi]: true }, eu, [a], T, calc)
    const r2 = avaliarAlvos(r1.ativos, eu, [{ ...a, em: T + 30000 }], T + 30000, calc, r1.memoria)
    return r2.notificacoes.map(n => n.state)
  }
  // navio de 120 m: nasce abaixo de 0,25 MN; ativo, fica a 0,30 e limpa a 0,33
  assert.deepEqual(nasce(ao('N', 120, 0.24)), ['alarm'])
  assert.deepEqual(nasce(ao('N', 120, 0.27)), [])
  // o alarme nasce a 0,24 e o navio afasta-se para 0,30 MN: continua; a 0,33 MN limpa
  const vivo = (lado2) => {
    const r1 = avaliarAlvos({}, eu, [ao('N', 120, 0.24)], T, calc)
    const r2 = avaliarAlvos(r1.ativos, eu, [ao('N', 120, lado2, T + 2000)], T + 2000, calc, r1.memoria)
    const r3 = avaliarAlvos(r2.ativos, eu, [ao('N', 120, lado2, T + 32000)], T + 32000, calc, r2.memoria)
    return [...r2.notificacoes, ...r3.notificacoes].map(n => n.state)
  }
  assert.deepEqual(vivo(0.30), [])
  assert.deepEqual(vivo(0.33), ['normal'])
  // barco de 12 m: nasce abaixo de 0,1 MN; um alarme reposto (sem o limite guardado) usa o limite do alvo: fica a 0,12, limpa a 0,13
  assert.deepEqual(nasce(ao('V', 12, 0.09)), ['alarm'])
  assert.deepEqual(nasce(ao('V', 12, 0.11)), [])
  assert.deepEqual(fica(ao('V', 12, 0.12)), [])
  assert.deepEqual(fica(ao('V', 12, 0.13)), ['normal'])
})

test('os números são os da configuração: com "barco pequeno a menos de 0,3 MN em 15 min", um veleiro que vai passar a 0,2 MN apita', () => {
  const veleiro = (s) => [{ mmsi: 'V', nome: 'VELEIRO V', comprimento: 12, x: 0.2 * MN, y: 2 * MN - 5 * NO * s, sog: 5 * NO, cog: Math.PI }]
  const nos = (s) => ({ x: 0, y: 5 * NO * s, sog: 5 * NO, cog: 0 })
  assert.deepEqual(simular({ dur: 600, origem: MAR, eu: nos, alvos: veleiro }).ev, [])
  const limites = { ...calc.LIMITES_ALARME, pequeno: { cpa: 0.3 * MN, tcpa: 15 * 60 } }
  assert.deepEqual(alarmes(simular({ dur: 600, origem: MAR, eu: nos, alvos: veleiro, limites })).map(e => e.mmsi), ['V'])
})

test('regra 3, fora dos portos: um barco fundeado numa baía com o GPS aos saltos a dizer 5–9 nós apontado a nós, a 250 m do nosso caminho — nem um alarme; mesmo no nosso caminho apita como parado, aos 5 min', () => {
  // nós para norte a 5 nós; ele a 4,5 km (visto de longe: quando interessa já tem rasto)
  const nos = (s) => ({ x: 0, y: -3000 + 5 * NO * s, sog: 5 * NO, cog: 0 })
  const aoLado = vizinhoAosSaltos({ x: 250, y: 1500 }, 3)
  const r = simular({ dur: 35 * 60, origem: MAR, eu: nos, alvos: (s, p) => [aoLado(s, p)] })
  assert.deepEqual(r.ev, [], texto(r))
  const naProa = vizinhoAosSaltos({ x: 0, y: 1500 }, 5)
  const p = simular({ dur: 35 * 60, origem: MAR, ateEmbate: true, eu: nos, alvos: (s, q) => [naProa(s, q)] })
  assert.deepEqual(alarmes(p).map(e => e.mmsi), ['A'], texto(p))
  assert.ok(alarmes(p)[0].d > 650 && alarmes(p)[0].d < 850, `a ${alarmes(p)[0].d} m (5 min a 5 nós são 770 m)`)
})

test('regra 3, fora dos portos: um barco pequeno parado há 5 min a 600 m do nosso caminho arranca a 20 nós para cima de nós — apita mal sai do sítio (menos de 10 s), sem esperar pelo rasto', () => {
  // nós para norte a 5 nós; ele parado em (600, 1500) e, aos 300 s, a 20 nós ao rumo 228,6° (embate 78 s depois)
  const rumo = rad(228.6)
  const arranca = (s) => {
    const t = Math.max(0, s - 300)
    return [{ mmsi: 'L', nome: 'LANCHA L', comprimento: 8, x: 600 + 20 * NO * t * Math.sin(rumo), y: 1500 + 20 * NO * t * Math.cos(rumo), sog: s >= 300 ? 20 * NO : 0.2 * NO, cog: rumo }]
  }
  const r = simular({ dur: 500, origem: MAR, ateEmbate: true, eu: (s) => ({ x: 0, y: 5 * NO * s, sog: 5 * NO, cog: 0 }), alvos: arranca })
  assert.deepEqual(alarmes(r).map(e => e.mmsi), ['L'], texto(r))
  assert.ok(alarmes(r)[0].s >= 300 && alarmes(r)[0].s <= 310, `tocou aos ${alarmes(r)[0].s} s (arrancou aos 300; só pelo rasto seria perto dos 355)`)
  assert.ok(r.embate !== null && r.embate - alarmes(r)[0].s >= 60, `aviso de ${r.embate - alarmes(r)[0].s} s`)
})

test('regra 3, fora dos portos: um veleiro que se afastava dá meia volta e vem para nós — apita logo na volta e o alarme não cai enquanto o rasto ainda mistura a ida e a vinda', () => {
  // nós para norte a 5 nós; ele 1200 m à proa, 4 min para norte a 6 nós e depois para sul a 6 nós
  const veleiro = (s) => [{ mmsi: 'V', nome: 'VELEIRO V', comprimento: 10, x: 0, y: 1200 + 6 * NO * (s < 240 ? s : 480 - s), sog: 6 * NO, cog: s < 240 ? 0 : Math.PI }]
  const r = simular({ dur: 600, origem: MAR, ateEmbate: true, eu: (s) => ({ x: 0, y: 5 * NO * s, sog: 5 * NO, cog: 0 }), alvos: veleiro })
  assert.deepEqual(r.ev.map(e => `${e.mmsi}:${e.state}`), ['V:alarm'], texto(r))
  assert.ok(r.ev[0].s >= 240 && r.ev[0].s <= 244, `tocou aos ${r.ev[0].s} s (a volta é aos 240)`)
  assert.ok(r.embate !== null)
})

test('regra 6: sem velocidade conhecida e os dois na zona do mesmo porto, a regra da distância não vale; fora dos portos, o mesmo cenário apita', () => {
  // nós para norte a 3 nós; o alvo 400 m à proa, com uma só posição e sem SOG nem COG
  const nos = (s) => ({ x: 0, y: -600 + 3 * NO * s, sog: 3 * NO, cog: 0 })
  const semRumo = () => [{ mmsi: 'S', nome: 'SEM RUMO S', x: 0, y: -200, em: 0 }]
  assert.deepEqual(simular({ dur: 200, eu: nos, alvos: semRumo }).ev, [])
  const fora = simular({ dur: 200, origem: MAR, eu: nos, alvos: semRumo })
  assert.deepEqual(alarmes(fora).map(e => e.mmsi), ['S'], texto(fora))
})

test('regra 7: o "muito perto" (um barco a garrar para cima de nós) só vale fora das zonas de porto, mesmo sem estarmos amarrados', () => {
  // nós sem sair do sítio mas com o GPS a dizer 0,6 nó para oeste (nunca "amarrados"); ele a garrar de leste a 0,45 nó
  const v = 0.45 * NO
  const nos = () => ({ x: 0, y: -300, sog: 0.6 * NO, cog: rad(270) })
  const garra = (s) => [{ mmsi: 'G', nome: 'GARRA G', comprimento: 11, x: 150 - v * s, y: -300, sog: v, cog: rad(270) }]
  const porto = simular({ dur: 500, eu: nos, alvos: garra })
  assert.deepEqual(porto.ev, [], texto(porto))
  assert.equal(porto.ult.amarradoEmPorto, false)
  const fora = simular({ dur: 500, origem: MAR, eu: nos, alvos: garra })
  assert.deepEqual(alarmes(fora).map(e => e.mmsi), ['G'], texto(fora))
  assert.match(alarmes(fora)[0].message, /a aproximar-se devagar$/)
})

// ---------- o plugin inteiro ----------

const T0 = Date.parse('2026-12-06T15:00:00Z')
function appFalso (posicao) {
  const app = { selfId: 'urn:mrn:signalk:uuid:arlequin', self: { 'navigation.position': posicao, 'navigation.courseOverGroundTrue': 0, 'navigation.speedOverGround': 0 }, vessels: {}, publicado: [], valores: {}, estado: '', erros: [] }
  app.dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arlequin-ais-'))
  app.getDataDirPath = () => app.dir
  app.getSelfPath = (p) => (p in app.self ? { value: app.self[p], timestamp: new Date().toISOString() } : undefined)
  app.getPath = (p) => (p === 'vessels' ? app.vessels : undefined)
  app.handleMessage = (id, d) => {
    for (const u of d.updates) {
      for (const v of u.values) {
        if (v.path.startsWith('notifications.')) app.publicado.push({ path: v.path, ...v.value })
        else app.valores[v.path] = v.value
      }
    }
  }
  app.setPluginStatus = (s) => { app.estado = s }
  app.setPluginError = (e) => { app.erros.push(e) }
  app.error = (e) => { app.erros.push(e) }
  app.debug = () => {}
  // um alvo na árvore, como o SignalK o guarda (o comprimento vem em design.length = { overall })
  app.alvo = (id, nome, pos, { cog, sog, comprimento } = {}) => {
    const ts = new Date().toISOString()
    app.vessels[`urn:mrn:imo:mmsi:${id}`] = {
      mmsi: id,
      name: nome,
      navigation: { position: { value: pos, timestamp: ts }, courseOverGroundTrue: { value: cog, timestamp: ts }, speedOverGround: { value: sog, timestamp: ts } },
      ...(comprimento === undefined ? {} : { design: { length: { value: { overall: comprimento }, timestamp: ts } } })
    }
  }
  return app
}
const norte = (mn, de) => ({ latitude: de.latitude + mn * MN / 111320, longitude: de.longitude })

test('o plugin lê o comprimento de cada alvo (design.length.overall): a 2 MN e 7 nós, de proa, o de 120 m apita (grande: 12 min) e o de 12 m não (6 min)', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: T0 })
  const app = appFalso(MAR)
  app.self['navigation.speedOverGround'] = 5 * NO
  const p = criar(app)
  p.start({})
  await p.pronto
  app.alvo('900000001', 'NAVIO N', norte(2, MAR), { cog: Math.PI, sog: 7 * NO, comprimento: 120 })
  app.alvo('900000002', 'VELEIRO V', norte(2, MAR), { cog: Math.PI, sog: 7 * NO, comprimento: 12 })
  app.alvo('900000003', 'SEM COMPRIMENTO', norte(2, MAR), { cog: Math.PI, sog: 7 * NO })
  t.mock.timers.tick(2000)
  p.stop()
  assert.deepEqual(app.publicado.filter(x => x.state === 'alarm').map(x => x.path), ['notifications.arlequin.ais.900000001'])
})

test('o plugin publica navigation.arlequin.amarradoEmPorto (verdadeiro com 5 min parado dentro de uma zona de porto; null sem a nossa posição), di-lo no estado, e o emPorto fica como estava', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: T0 })
  const app = appFalso(MARINA)
  const p = criar(app)
  p.start({})
  await p.pronto
  t.mock.timers.tick(2000)
  assert.equal(app.valores['navigation.arlequin.emPorto'], true)
  assert.equal(app.valores['navigation.arlequin.amarradoEmPorto'], false)
  for (let s = 0; s < 5 * 60 + 4; s += 2) t.mock.timers.tick(2000)
  assert.equal(app.valores['navigation.arlequin.amarradoEmPorto'], true)
  assert.equal(app.valores['navigation.arlequin.emPorto'], true)
  assert.match(app.estado, /amarrado em porto \(Oeiras\): nada apita/)
  delete app.self['navigation.position']
  t.mock.timers.tick(2000)
  assert.equal(app.valores['navigation.arlequin.amarradoEmPorto'], null)
  p.stop()
  // fundeado longe dos portos: amarrado, mas não em porto
  const mar = appFalso(MAR)
  const q = criar(mar)
  q.start({})
  await q.pronto
  for (let s = 0; s < 5 * 60 + 6; s += 2) t.mock.timers.tick(2000)
  q.stop()
  assert.equal(mar.valores['navigation.arlequin.amarradoEmPorto'], false)
  assert.match(mar.estado, /amarrado: os alvos parados não dão alarme/)
})

test('a configuração do plugin tem os números das regras, em palavras simples e com os valores por omissão; os que se mudam contam, e o plugin publica os que usa (navigation.arlequin.aisLimites) para o ecrã os mostrar', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: T0 })
  const app = appFalso(MAR)
  app.self['navigation.speedOverGround'] = 5 * NO
  const p = criar(app)
  const props = p.schema.properties
  const omissao = { cpaGrandeMn: 0.25, tcpaGrandeMin: 12, cpaPequenoMn: 0.1, tcpaPequenoMin: 6, cpaParadoMn: 0.05, tcpaParadoMin: 5, distanciaMn: 0.1, comprimentoGrandeM: 40, velocidadeRapidoNos: 10 }
  for (const [k, v] of Object.entries(omissao)) {
    assert.equal(props[k]?.type, 'number', k)
    assert.equal(props[k].default, v, k)
    assert.ok(props[k].title.length > 20 && !/cpa|tcpa/i.test(props[k].title), `${k}: "${props[k].title}"`)
  }
  assert.doesNotMatch(p.description, /0,5 MN e TCPA < 20 min/)
  // por omissão, um veleiro de 12 m que vai passar a 0,2 MN não apita
  p.start({})
  await p.pronto
  const lado = (mn) => ({ latitude: MAR.latitude + MN / 111320, longitude: MAR.longitude + mn * MN / (111320 * Math.cos(rad(MAR.latitude))) })
  app.alvo('900000002', 'VELEIRO V', lado(0.2), { cog: Math.PI, sog: 5 * NO, comprimento: 12 })
  t.mock.timers.tick(2000)
  assert.deepEqual(app.publicado, [])
  assert.deepEqual(app.valores['navigation.arlequin.aisLimites'], {
    grande: { cpa: 0.25 * MN, tcpa: 720 }, pequeno: { cpa: 0.1 * MN, tcpa: 360 }, parado: { cpa: 0.05 * MN, tcpa: 300 }, distancia: 0.1 * MN, comprimentoGrande: 40, velocidadeRapido: 10 * NO
  })
  p.stop()
  // com "barco pequeno: a menos de 0,3 MN nos próximos 15 min" apita; um número mal escrito fica no valor por omissão
  const outro = appFalso(MAR)
  outro.self['navigation.speedOverGround'] = 5 * NO
  const q = criar(outro)
  q.start({ cpaPequenoMn: 0.3, tcpaPequenoMin: 15, cpaGrandeMn: 'muito', tcpaGrandeMin: -3 })
  await q.pronto
  outro.alvo('900000002', 'VELEIRO V', lado(0.2), { cog: Math.PI, sog: 5 * NO, comprimento: 12 })
  t.mock.timers.tick(2000)
  q.stop()
  assert.deepEqual(outro.publicado.map(x => x.state), ['alarm', 'normal'])
  assert.deepEqual(outro.valores['navigation.arlequin.aisLimites'].pequeno, { cpa: 0.3 * MN, tcpa: 900 })
  assert.deepEqual(outro.valores['navigation.arlequin.aisLimites'].grande, { cpa: 0.25 * MN, tcpa: 720 })
})

test('o limite que fez nascer cada alarme fica no ficheiro dos alarmes ativos (para a regra 8 valer depois de um reinício)', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: T0 })
  const app = appFalso(MAR)
  app.self['navigation.speedOverGround'] = 5 * NO
  const p = criar(app)
  p.start({})
  await p.pronto
  app.alvo('900000001', 'NAVIO N', norte(2, MAR), { cog: Math.PI, sog: 7 * NO, comprimento: 120 })
  t.mock.timers.tick(2000)
  p.stop()
  const gravado = JSON.parse(fs.readFileSync(path.join(app.dir, 'alarmes-ativos.json'), 'utf8'))
  assert.equal(gravado['900000001'].limite, 0.25 * MN)
  assert.equal(gravado['900000001'].message, 'NAVIO N em rota de colisão · CPA 0 m')
})
