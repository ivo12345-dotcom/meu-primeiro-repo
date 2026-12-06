'use strict'
// A rota por dentro (decisão do Ivo de 06/12/2026, "Muda"): dois portos que entram pelo mesmo largo
// (Cascais, Oeiras e Algés, todos pela Barra Norte do Tejo) ligam-se sem ir ao largo. Até aqui a
// rota saía até ao largo comum e voltava a entrar (Oeiras → Cascais: 10,8 MN, todas a motor) ou era
// recusada ("sem rota dentro do Tejo", Oeiras ↔ Algés). Agora junta-se a saída de um à entrada do
// outro pelo troço livre mais curto entre os pontos de fora das bocas, e nesses troços abertos pode
// ir-se à vela: com o corredor dos bordos estreito e, junto à costa aberta ao mar (a oeste de
// S. Julião), só com vento de terra.
const test = require('node:test')
const assert = require('node:assert/strict')
const c = require('../lib/costa')
const r = require('../lib/rotas')
const { simularPassagem } = require('../lib/passagem')

const real = c.carregarCosta()
const D = (id) => real.destinos.find(d => d.id === id)
const LARGO = c.P(D('oeiras').largo)
const passaNoLargo = (alt) => alt.pontos.some(p => c.distanciaMn(p, LARGO) < 0.5)
const S_JULIAO_LON = -9.326
const NOTA = 'por dentro, sem ir ao largo: o troço de ligação está por confirmar na carta'
const dif = (a, b) => { let d = (((a - b) % 360) + 360) % 360; if (d > 180) d -= 360; return d }

// A terra mais perto ao longo do troço a–b (sem as pontas), de 0,02 em 0,02 MN.
function folgaNoMeio (a, b) {
  const n = Math.max(2, Math.ceil(c.distanciaMn(a, b) / 0.02))
  let mn = Infinity
  for (let k = 1; k < n; k++) mn = Math.min(mn, real.distanciaTerra({ lat: a.lat + (b.lat - a.lat) * k / n, lon: a.lon + (b.lon - a.lon) * k / n }, 5))
  return mn
}

// Os troços da alternativa que não são de nenhuma das duas aproximações: a ligação nova.
function ligacoesNovas (alt, portos) {
  const seguidos = new Set()
  for (const d of portos) {
    const ap = d.aproximacao
    for (let i = 1; i < ap.length; i++) { seguidos.add(`${ap[i - 1]}|${ap[i]}`); seguidos.add(`${ap[i]}|${ap[i - 1]}`) }
  }
  const out = []
  for (let i = 1; i < alt.pontos.length; i++) {
    const a = alt.pontos[i - 1]; const b = alt.pontos[i]
    if (!seguidos.has(`${[a.lat, a.lon]}|${[b.lat, b.lon]}`)) out.push([a, b])
  }
  return out
}

test('Oeiras → Cascais: a direito, 5 a 6 MN, sem ir ao largo (eram 10,8 MN pelo largo)', () => {
  const alt = r.gerarRota(real, { partida: D('oeiras'), destino: D('cascais'), afastamento: 5 })
  assert.equal(alt.excluida, false, alt.motivo)
  assert.equal(alt.direto, true)
  assert.equal(alt.porDentro, true)
  assert.equal(alt.afastamento, null)
  assert.equal(alt.costaMinMn, null)
  assert.ok(alt.milhas > 5.2 && alt.milhas < 5.8, `${alt.milhas} MN`)
  assert.equal(passaNoLargo(alt), false)
  const p = alt.pontos
  assert.equal(p[0].nome, 'Oeiras (partida)')
  assert.equal(p.at(-1).nome, 'Cascais')
  assert.ok(alt.avisos.includes(NOTA), JSON.stringify(alt.avisos))
  assert.ok(alt.avisos.includes('salto curto entre portos vizinhos: rota direta junto à costa'))
  // nenhum troço fora dos portos toca em terra nem em zonas; todos fora do mínimo à costa (são aproximações)
  for (let i = 1; i < p.length; i++) {
    assert.ok(['porto', 'aproximacao'].includes(p[i].perna), `p[${i}].perna = ${p[i].perna}`)
    if (p[i].perna !== 'porto') assert.equal(real.verificarTroco(p[i - 1], p[i]), null, `troço ${i}`)
  }
  assert.ok(p.every(x => x.costaLivre === true))
  // dentro de cada porto continua tudo como era: os mesmos pontos, a motor (perna 'porto')
  const oeiras = D('oeiras'); const cascais = D('cascais')
  const nPortoO = oeiras.aproximacao.length - 1 - oeiras.entrada
  for (let k = 1; k <= nPortoO; k++) assert.equal(p[k].perna, 'porto')
  const nPortoC = cascais.aproximacao.length - 1 - cascais.entrada
  for (let k = 1; k <= nPortoC; k++) assert.equal(p.at(-k).perna, 'porto')
})

test('a mesma rota a qualquer afastamento, uma só vez; e ao contrário (Cascais → Oeiras) é o mesmo caminho', () => {
  const ida = r.gerarRota(real, { partida: D('oeiras'), destino: D('cascais'), afastamento: 3 })
  for (const d of [3, 5, 8]) {
    const alts = r.gerarAlternativas(real, { partida: D('oeiras'), destino: D('cascais'), afastamento: d })
    assert.equal(alts.length, 1)
    assert.deepEqual(alts[0].pontos.map(q => [q.lat, q.lon]), ida.pontos.map(q => [q.lat, q.lon]))
  }
  const todas = r.gerarRotas(real, { posicao: c.P(D('oeiras').aproximacao.at(-1)), destino: D('cascais') })
  assert.equal(todas.length, 1)
  assert.equal(todas[0].porDentro, true)
  const volta = r.gerarRota(real, { partida: D('cascais'), destino: D('oeiras'), afastamento: 5 })
  assert.equal(volta.excluida, false, volta.motivo)
  assert.ok(Math.abs(volta.milhas - ida.milhas) < 0.02, `${volta.milhas} e ${ida.milhas}`)
  assert.deepEqual(volta.pontos.map(q => [q.lat, q.lon]), ida.pontos.map(q => [q.lat, q.lon]).reverse())
  assert.equal(volta.pontos[0].nome, 'Cascais (partida)')
  assert.equal(volta.pontos.at(-1).nome, 'Oeiras')
})

test('Oeiras ↔ Algés: por dentro do rio (4 a 5 MN); já não diz "sem rota dentro do Tejo"', () => {
  for (const [a, b] of [['oeiras', 'alges'], ['alges', 'oeiras']]) {
    const alt = r.gerarRota(real, { partida: D(a), destino: D(b), afastamento: 5 })
    assert.equal(alt.excluida, false, `${a} → ${b}: ${alt.motivo}`)
    assert.equal(alt.porDentro, true)
    assert.ok(alt.milhas > 4.1 && alt.milhas < 4.8, `${a} → ${b}: ${alt.milhas} MN`)
    assert.equal(passaNoLargo(alt), false)
    assert.ok(alt.pontos.every(q => q.lon > -9.34), 'não sai para oeste de S. Julião')
  }
})

test('Cascais ↔ Algés: 9 a 10 MN por dentro (eram 14,8 pelo largo)', () => {
  for (const [a, b] of [['cascais', 'alges'], ['alges', 'cascais']]) {
    const alt = r.gerarRota(real, { partida: D(a), destino: D(b), afastamento: 5, twd: 225 })
    // também com vento do mar: a rota existe (vai a motor nos troços junto à costa), não fica excluída
    assert.equal(alt.excluida, false, `${a} → ${b}: ${alt.motivo}`)
    assert.ok(alt.milhas > 9.2 && alt.milhas < 9.8, `${a} → ${b}: ${alt.milhas} MN`)
    assert.equal(passaNoLargo(alt), false)
  }
})

test('a ligação nova não se chega mais a terra do que as pontas dela (0,15 MN chegam), e segue os pontos já validados', () => {
  for (const [a, b] of [['oeiras', 'cascais'], ['oeiras', 'alges'], ['cascais', 'alges']]) {
    const alt = r.gerarRota(real, { partida: D(a), destino: D(b), afastamento: 5 })
    const novas = ligacoesNovas(alt, [D(a), D(b)])
    assert.equal(novas.length, 1, `${a} → ${b}: ${novas.length} troços novos`)
    const [p, q] = novas[0]
    const exigida = Math.min(0.15, real.distanciaTerra(p, 5), real.distanciaTerra(q, 5)) - 0.03
    assert.ok(folgaNoMeio(p, q) >= exigida, `${a} → ${b}: a ligação passa a ${folgaNoMeio(p, q)} MN de terra (exigido ${exigida})`)
    // a ligação é curta: o resto do caminho faz-se pelos pontos das duas aproximações
    assert.ok(c.distanciaMn(p, q) < 2.5, `${a} → ${b}: ligação de ${c.distanciaMn(p, q)} MN`)
  }
})

test('no mar, no canal ao largo de Paço de Arcos, a caminho de Oeiras: vai a direito para a boca, não ao largo', () => {
  const pos = { lat: 38.684, lon: -9.28 }
  const alt = r.gerarRota(real, { partida: pos, destino: D('oeiras'), afastamento: 5 })
  assert.equal(alt.excluida, false, alt.motivo)
  assert.equal(alt.direto, true)
  assert.ok(alt.milhas < 2.6, `${alt.milhas} MN`)
  assert.equal(passaNoLargo(alt), false)
  assert.equal(alt.pontos[0].nome, 'Posição atual')
  assert.equal(alt.pontos.at(-1).nome, 'Oeiras')
  assert.ok(alt.avisos.includes(NOTA))
  assert.ok(alt.avisos.includes('destino perto da posição atual: rota direta'))
})

test('fora do Tejo nada muda: Oeiras → Peniche continua a sair pelo largo, e Peniche → Cascais a entrar por ele', () => {
  const sai = r.gerarRota(real, { partida: D('oeiras'), destino: D('peniche'), afastamento: 5 })
  assert.equal(sai.excluida, false, sai.motivo)
  assert.equal(!!sai.porDentro, false)
  assert.equal(passaNoLargo(sai), true)
  const entra = r.gerarRota(real, { partida: D('peniche'), destino: D('cascais'), afastamento: 5 })
  assert.equal(!!entra.porDentro, false)
  assert.equal(passaNoLargo(entra), true)
  // os troços das aproximações de uma rota normal não levam marca nenhuma de vela (vão a motor, como sempre)
  assert.ok(sai.pontos.every(q => q.vela === undefined && q.terra === undefined && q.corredor === undefined))
})

test('os troços abertos da rota por dentro podem ir à vela, com o corredor dos bordos estreito; dentro dos portos não', () => {
  for (const [a, b] of [['oeiras', 'cascais'], ['oeiras', 'alges']]) {
    const alt = r.gerarRota(real, { partida: D(a), destino: D(b), afastamento: 5 })
    assert.equal(alt.excluida, false, alt.motivo)
    assert.ok(alt.pontos.length > 4, `${alt.pontos.length} pontos`)
    for (const q of alt.pontos.slice(1)) {
      if (q.perna === 'porto') {
        assert.equal(q.vela, undefined)
        assert.equal(q.corredor, undefined)
      } else {
        assert.equal(q.vela, true)
        assert.equal(q.corredor, 0.2)
      }
    }
  }
})

test('junto à costa aberta ao mar (a oeste de S. Julião) cada troço leva o rumo da terra: só à vela com vento de terra; dentro do rio não leva', () => {
  const cascais = r.gerarRota(real, { partida: D('oeiras'), destino: D('cascais'), afastamento: 5 })
  const p = cascais.pontos
  let costeiros = 0
  for (let i = 1; i < p.length; i++) {
    if (p[i].perna === 'porto') { assert.equal(p[i].terra, undefined); continue }
    const aOeste = p[i - 1].lon < S_JULIAO_LON || p[i].lon < S_JULIAO_LON
    if (!aOeste) { assert.equal(p[i].terra, undefined, `troço ${i} (dentro do rio)`); continue }
    costeiros++
    assert.ok(Number.isFinite(p[i].terra), `troço ${i}: sem o rumo da terra`)
    // os troços compridos correm ao longo da costa de Cascais a S. Julião: a terra fica a norte
    if (c.distanciaMn(p[i - 1], p[i]) > 0.5) assert.ok(Math.abs(dif(p[i].terra, 10)) <= 45, `troço ${i}: terra a ${p[i].terra}°`)
  }
  assert.ok(costeiros >= 3, `${costeiros} troços junto à costa`)
  const rio = r.gerarRota(real, { partida: D('oeiras'), destino: D('alges'), afastamento: 5 })
  assert.ok(rio.pontos.every(q => q.terra === undefined), 'dentro do rio há terra dos dois lados: não há "vento do mar"')
})

// ---------- a simulação nesses troços (lib/passagem.js) ----------

const ventoFixo = (tws, twd) => () => ({ tws, rajada: tws * 1.2, twd, chuva: 0, visibilidade: 20000, radiacao: 0, ondas: 1, periodo: 8, ondasDir: twd, corrente: 0, correnteDir: 0 })
const sim = (rota, tws, twd) => simularPassagem({ rota, partida: Date.UTC(2026, 11, 6, 14), tempo: ventoFixo(tws, twd), velocidadeVela: () => 6, consumo: ({ rpm }) => rpm / 1000 })
const A = { nome: 'A', lat: 39, lon: -9.5 }
const para = (mn, extra) => ({ nome: 'B', lat: 39 + mn / 60, lon: -9.5, ...extra })

test('passagem: uma aproximação marcada "vela" vai à vela com vento que chegue; sem a marca continua a motor', () => {
  const comMarca = sim([A, para(5, { perna: 'aproximacao', vela: true })], 12, 270)
  assert.equal(comMarca.resumo.horasMotor, 0)
  assert.ok(comMarca.resumo.horasVela > 0.8)
  const semMarca = sim([A, para(5, { perna: 'aproximacao' })], 12, 270)
  assert.equal(semMarca.resumo.horasVela, 0)
  // com pouco vento vai a motor na mesma
  assert.equal(sim([A, para(5, { perna: 'aproximacao', vela: true })], 5, 270).resumo.horasVela, 0)
  // e dentro do porto nunca à vela, com marca ou sem ela
  assert.equal(sim([A, para(1, { perna: 'porto', vela: true })], 12, 270).resumo.horasVela, 0)
})

test('passagem: num troço com o rumo da terra só vai à vela com vento de terra (±60°); com vento do mar vai a motor e o evento diz porquê', () => {
  // o troço vai para norte; a terra fica a leste (90°)
  const troco = (twd) => sim([A, para(5, { perna: 'aproximacao', vela: true, terra: 90 })], 12, twd)
  assert.equal(troco(90).resumo.horasMotor, 0, 'vento de terra em cheio')
  assert.equal(troco(140).resumo.horasMotor, 0, 'vento a 50° do rumo da terra')
  assert.equal(troco(160).resumo.horasVela, 0, 'vento a 70° do rumo da terra')
  assert.equal(troco(270).resumo.horasVela, 0, 'vento do mar')
  // vinha à vela em mar aberto e chega a um troço junto à costa com vento do mar
  const r2 = sim([A, para(3, { perna: 'linha' }), { nome: 'C', lat: 39 + 6 / 60, lon: -9.5, perna: 'aproximacao', vela: true, terra: 90 }], 12, 270)
  assert.ok(r2.eventos.some(e => e.texto === 'Motor ligado (vento do mar junto à costa)'), JSON.stringify(r2.eventos.map(e => e.texto)))
  // com vento de terra continua à vela ao entrar no troço junto à costa
  const r3 = sim([A, para(3, { perna: 'linha' }), { nome: 'C', lat: 39 + 6 / 60, lon: -9.5, perna: 'aproximacao', vela: true, terra: 90 }], 12, 90)
  assert.equal(r3.resumo.horasMotor, 0)
})

test('passagem: o corredor próprio do troço manda nos bordos (0,2 MN em vez dos 0,7 de mar aberto)', () => {
  const lado = (p) => Math.abs((p.lon + 9.5) * 60 * Math.cos(39 * Math.PI / 180))
  const estreito = sim([A, para(10, { corredor: 0.2 })], 12, 0)
  assert.equal(estreito.resumo.chegou, true)
  for (const p of estreito.pontos) assert.ok(lado(p) < 0.32, `${lado(p)} MN ao lado`)
  const largo = sim([A, para(10)], 12, 0)
  assert.ok(Math.max(...largo.pontos.map(lado)) > 0.6)
  assert.ok(estreito.resumo.viragens > largo.resumo.viragens, `${estreito.resumo.viragens} e ${largo.resumo.viragens} viragens`)
})
