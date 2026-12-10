// A bússola nos Instrumentos (06/12/2026): o sensor acerta-a sozinho com o barco a rodar; o ecrã diz em
// que ponto vai (a confiança do sensor, de 0 a 3) e, com ela acertada, dá o botão para guardar o acerto
// na caixa (sem o guardar, perde-se ao desligar o cabo).
import test from 'node:test'
import assert from 'node:assert/strict'
import instr from '../public/paginas/instr.js'

const ctx = (valores, estado = {}, extra = {}) => ({ v: (c) => valores[c], baro: null, polar: null, estado, ...extra })
const BOTAO = /<button class="acao" data-acao="guardar-bussola">Guardar o acerto<\/button>/

test('sem leitura do sensor: diz-se, e não há botão', () => {
  const html = instr.render(ctx({}))
  assert.match(html, /bússola: sem leitura do sensor/)
  assert.doesNotMatch(html, /guardar-bussola/)
})

test('por acertar (0) e a acertar (1): o que fazer, sem botão', () => {
  let html = instr.render(ctx({ 'arlequin.caixas.atitude.estado': 0 }))
  assert.match(html, /bússola por acertar \(0 de 3\): dá duas voltas lentas com o barco/)
  assert.doesNotMatch(html, /guardar-bussola/)
  html = instr.render(ctx({ 'arlequin.caixas.atitude.estado': 1 }))
  assert.match(html, /bússola a acertar \(1 de 3\): continua a rodar devagar/)
  assert.doesNotMatch(html, /guardar-bussola/)
})

test('acertada (2 ou 3): o botão de guardar o acerto', () => {
  for (const n of [2, 3]) {
    const html = instr.render(ctx({ 'arlequin.caixas.atitude.estado': n }))
    assert.match(html, new RegExp(`bússola acertada \\(${n} de 3\\)`))
    assert.match(html, BOTAO)
  }
})

test('depois de guardado: diz a que horas (hora de Lisboa); o botão continua, para guardar outra vez', () => {
  const html = instr.render(ctx({ 'arlequin.caixas.atitude.estado': 3, 'arlequin.caixas.bussola.guardadoEm': '2026-12-12T15:02:10.000Z' }))
  assert.match(html, /bússola acertada \(3 de 3\) · acerto guardado às 15:02/)
  assert.match(html, BOTAO)
})

test('carregar no botão: pede ao plugin das caixas e mostra o que ele respondeu', async () => {
  const pedidos = []
  const estado = {}
  const c = ctx({ 'arlequin.caixas.atitude.estado': 3 }, estado, { pedir: async (url, o) => { pedidos.push([url, o.method]); return { ok: true, texto: 'Acerto da bússola guardado na caixa: já não se perde ao desligar o cabo' } } })
  await instr.acao('guardar-bussola', {}, c)
  assert.deepEqual(pedidos, [['/plugins/signalk-arlequin-caixas/bussola/guardar', 'POST']])
  const html = instr.render(c)
  assert.match(html, /<div class="ok">Acerto da bússola guardado na caixa: já não se perde ao desligar o cabo<\/div>/)
})

test('o plugin recusa (a bússola ainda não está acertada, a caixa não responde): mostra-se o porquê, a vermelho', async () => {
  const estado = {}
  const erro = Object.assign(new Error('O sensor não conseguiu guardar o acerto: tenta outra vez'), { status: 409 })
  const c = ctx({ 'arlequin.caixas.atitude.estado': 3 }, estado, { pedir: async () => { throw erro } })
  await instr.acao('guardar-bussola', {}, c)
  assert.match(instr.render(c), /<div class="perigo">O sensor não conseguiu guardar o acerto: tenta outra vez<\/div>/)
  // sem ligação ao servidor
  const c2 = ctx({ 'arlequin.caixas.atitude.estado': 3 }, {}, { pedir: async () => { throw new Error('sem ligação ao SignalK') } })
  await instr.acao('guardar-bussola', {}, c2)
  assert.match(instr.render(c2), /<div class="perigo">O acerto não ficou guardado: o programa das caixas não responde<\/div>/)
})

test('enquanto guarda, o botão diz "A guardar…" e fica travado', async () => {
  const estado = {}
  let largar
  const c = ctx({ 'arlequin.caixas.atitude.estado': 3 }, estado, { pedir: () => new Promise(resolve => { largar = resolve }) })
  const aDecorrer = instr.acao('guardar-bussola', {}, c)
  assert.match(instr.render(c), /<button class="acao" data-acao="guardar-bussola" disabled>A guardar…<\/button>/)
  largar({ ok: true, texto: 'Acerto da bússola guardado na caixa' })
  await aDecorrer
  assert.match(instr.render(c), BOTAO)
})

// 10/12/2026: com o piloto ligado à nossa rede, a proa que o ecrã mostra é a da bússola dele; a da caixa fica
// de reserva, e o ecrã diz as duas coisas (para o "por acertar" da caixa não parecer um problema da proa).
test('com a proa a vir do piloto: diz-se, e a bússola da caixa aparece como reserva', () => {
  const html = instr.render(ctx({ 'arlequin.caixas.proaPor': 'piloto', 'arlequin.caixas.atitude.estado': 0 }))
  assert.match(html, /proa pela bússola do piloto/)
  assert.match(html, /reserva: bússola da caixa por acertar \(0 de 3\)/)
  const semPiloto = instr.render(ctx({ 'arlequin.caixas.proaPor': 'caixa', 'arlequin.caixas.atitude.estado': 3 }))
  assert.doesNotMatch(semPiloto, /bússola do piloto|reserva/)
})
