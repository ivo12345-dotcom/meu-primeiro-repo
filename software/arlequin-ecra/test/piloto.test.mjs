// A página Piloto (10/12/2026): o piloto automático (Raymarine EV-100) visto e mandado do nosso ecrã. O
// que se mostra é o que o PILOTO diz (o estado e o rumo fixado), nunca o que nós pedimos; as teclas são as
// do comando dele (−10, −1, +1, +10 e Standby). Ligar o Auto fica no comando do piloto, à roda.
import test from 'node:test'
import assert from 'node:assert/strict'
import piloto from '../public/paginas/piloto.js'
import { paginaDoAlarme } from '../public/lib/alarmes.js'

const RAD = Math.PI / 180
const PODE = { pode: true, porque: '' }
const ctx = (valores, estado = {}, extra = {}) => ({ v: (c) => valores[c], idade: () => 500, estado, aoVivo: true, refrescar: () => {}, ...extra })
const EM_AUTO = { 'steering.autopilot.state': 'auto', 'steering.autopilot.target.headingMagnetic': 235 * RAD, 'navigation.headingMagnetic': 233 * RAD, 'arlequin.piloto.ligacao': PODE }
const tecla = (html, t) => new RegExp(`<button class="acao[^"]*" data-acao="piloto-tecla" data-tecla="${t.replace('+', '\\+')}"( disabled)?>`).exec(html)
const ligada = (html, t) => { const m = tecla(html, t); assert.ok(m, `falta a tecla ${t}`); return !m[1] }
const RUMO = ['-10', '-1', '+1', '+10']

test('em Auto: o estado, o rumo que o piloto diz ter fixado, a proa dele, e as cinco teclas ligadas', () => {
  const html = piloto.render(ctx(EM_AUTO))
  assert.match(html, />AUTO</)
  assert.match(html, /rumo fixado[\s\S]{0,80}235°/)
  assert.match(html, /proa 233°/)
  for (const t of [...RUMO, 'standby']) assert.equal(ligada(html, t), true, t)
  assert.match(html, /bombordo/)
  assert.match(html, /estibordo/)
})

test('em espera (Standby): diz-se que o Auto se liga no comando do piloto; as teclas de rumo ficam travadas', () => {
  const html = piloto.render(ctx({ ...EM_AUTO, 'steering.autopilot.state': 'standby' }))
  assert.match(html, />EM ESPERA</)
  assert.match(html, /o Auto liga-se no comando do piloto/)
  for (const t of RUMO) assert.equal(ligada(html, t), false, t)
  assert.equal(ligada(html, 'standby'), true)
})

test('em modo de vento: o ângulo ao vento que o piloto diz ter fixado, com o bordo', () => {
  const html = piloto.render(ctx({ ...EM_AUTO, 'steering.autopilot.state': 'wind', 'steering.autopilot.target.windAngleApparent': -38 * RAD }))
  assert.match(html, />VENTO</)
  assert.match(html, /vento fixado[\s\S]{0,80}38°[\s\S]{0,40}bombordo/)
  for (const t of RUMO) assert.equal(ligada(html, t), true, t)
})

test('em modo de rota: diz-se, e as teclas de rumo ficam travadas (quem manda é a rota)', () => {
  const html = piloto.render(ctx({ ...EM_AUTO, 'steering.autopilot.state': 'route' }))
  assert.match(html, />ROTA</)
  for (const t of RUMO) assert.equal(ligada(html, t), false, t)
  assert.equal(ligada(html, 'standby'), true)
})

test('sem leitura do piloto (desligado, ou a ligação por montar): diz-se o porquê e não há tecla que se possa carregar', () => {
  const html = piloto.render(ctx({ 'arlequin.piloto.ligacao': { pode: false, porque: 'A ligação ao piloto está desligada na configuração' } }))
  assert.match(html, /sem leitura do piloto/)
  assert.match(html, /A ligação ao piloto está desligada na configuração/)
  for (const t of [...RUMO, 'standby']) assert.equal(ligada(html, t), false, t)
  assert.match(html, /o comando do piloto funciona sempre/)
})

test('um estado antigo não vale: o piloto calou-se há mais de 5 s e passa a "sem leitura"', () => {
  const html = piloto.render(ctx(EM_AUTO, {}, { idade: (c) => (c === 'steering.autopilot.state' ? 9000 : 500) }))
  assert.match(html, /sem leitura do piloto/)
  assert.doesNotMatch(html, />AUTO</)
  for (const t of RUMO) assert.equal(ligada(html, t), false, t)
})

test('o programa das caixas diz que não pode mandar (só em escuta): mostra-se o estado, mas as teclas ficam travadas, com o porquê', () => {
  const html = piloto.render(ctx({ ...EM_AUTO, 'arlequin.piloto.ligacao': { pode: false, porque: 'A ligação ao piloto está só em escuta: daqui não se manda nada' } }))
  assert.match(html, />AUTO</)
  assert.match(html, /só em escuta: daqui não se manda nada/)
  for (const t of [...RUMO, 'standby']) assert.equal(ligada(html, t), false, t)
})

test('sem o servidor a falar agora (o telemóvel perdeu o Wi-Fi): nenhuma tecla, e diz-se', () => {
  const html = piloto.render(ctx(EM_AUTO, {}, { aoVivo: false }))
  assert.match(html, /Sem ligação ao portátil/)
  for (const t of [...RUMO, 'standby']) assert.equal(ligada(html, t), false, t)
})

test('carregar numa tecla: pede-se ao programa das caixas, e fica dito o que se pediu', async () => {
  const pedidos = []
  const estado = {}
  const c = ctx(EM_AUTO, estado, { pedir: async (url, o) => { pedidos.push([url, o.method, o.body]); return { ok: true, tecla: o.body.tecla } } })
  await piloto.acao('piloto-tecla', { tecla: '+10' }, c)
  assert.deepEqual(pedidos, [['/plugins/signalk-arlequin-caixas/piloto/tecla', 'POST', { tecla: '+10' }]])
  assert.match(piloto.render(c), /<div class="ok">\+10° pedido ao piloto<\/div>/)
  await piloto.acao('piloto-tecla', { tecla: 'standby' }, c)
  assert.deepEqual(pedidos[1][2], { tecla: 'standby' })
  assert.match(piloto.render(c), /<div class="ok">Standby pedido ao piloto<\/div>/)
})

test('uma tecla que não existe não pede nada (nem o Auto, que fica no comando do piloto)', async () => {
  const pedidos = []
  const c = ctx(EM_AUTO, {}, { pedir: async (...a) => { pedidos.push(a) } })
  for (const t of ['auto', '+5', '', undefined]) await piloto.acao('piloto-tecla', { tecla: t }, c)
  await piloto.acao('outra-coisa', { tecla: '+1' }, c)
  assert.deepEqual(pedidos, [])
})

test('o programa das caixas recusa (o piloto calou-se, por exemplo): mostra-se o porquê, a vermelho', async () => {
  const erro = Object.assign(new Error('Na rede do piloto não se ouve nada: o piloto está ligado?'), { status: 409 })
  const c = ctx(EM_AUTO, {}, { pedir: async () => { throw erro } })
  await piloto.acao('piloto-tecla', { tecla: '-1' }, c)
  assert.match(piloto.render(c), /<div class="perigo">Não seguiu: Na rede do piloto não se ouve nada: o piloto está ligado\?<\/div>/)
  const c2 = ctx(EM_AUTO, {}, { pedir: async () => { throw new Error('sem ligação ao SignalK') } })
  await piloto.acao('piloto-tecla', { tecla: '-1' }, c2)
  assert.match(piloto.render(c2), /<div class="perigo">Não seguiu: o programa das caixas não responde<\/div>/)
})

test('com um pedido de rumo a meio, as teclas de rumo esperam; o Standby nunca espera', async () => {
  const estado = {}
  const largar = []
  const pedidos = []
  const c = ctx(EM_AUTO, estado, { pedir: (url, o) => { pedidos.push(o.body.tecla); return new Promise(resolve => { largar.push(resolve) }) } })
  const aDecorrer = piloto.acao('piloto-tecla', { tecla: '+1' }, c)
  const html = piloto.render(c)
  for (const t of RUMO) assert.equal(ligada(html, t), false, t)
  assert.equal(ligada(html, 'standby'), true)
  await piloto.acao('piloto-tecla', { tecla: '+1' }, c) // um segundo toque enquanto o primeiro não voltou: não se pede
  assert.deepEqual(pedidos, ['+1'])
  const standby = piloto.acao('piloto-tecla', { tecla: 'standby' }, c)
  assert.deepEqual(pedidos, ['+1', 'standby'])
  for (const feito of largar) feito({ ok: true })
  await aDecorrer
  await standby
  for (const t of RUMO) assert.equal(ligada(piloto.render(c), t), true, t)
})

test('o que vem de fora passa pelo esc (o porquê do programa das caixas, o estado do piloto)', () => {
  const html = piloto.render(ctx({ 'steering.autopilot.state': '<img src=x>', 'arlequin.piloto.ligacao': { pode: false, porque: '<script>alert(1)</script>' } }))
  assert.doesNotMatch(html, /<img src=x>|<script>/)
})

test('um alarme do piloto leva à página Piloto', () => {
  assert.equal(paginaDoAlarme('notifications.autopilot.PilotOffCourse'), 'piloto')
})

// No telemóvel ao alto (o uso principal: à roda), a página fica numa coluna: o estado em cima e as teclas por
// baixo, a toda a largura. Como a página das Velas, por uma caixa à volta que o estilo vira em coluna.
test('a página vem dentro de uma caixa que o estilo arruma numa coluna no telemóvel ao alto', async () => {
  const { readFileSync } = await import('node:fs')
  const html = piloto.render(ctx(EM_AUTO))
  assert.match(html, /^<div class="piloto-pag">[\s\S]*<\/div>$/)
  const css = readFileSync(new URL('../public/estilo.css', import.meta.url), 'utf8')
  const aoAlto = css.slice(css.indexOf('@media (max-aspect-ratio: 1/1) {'))
  assert.match(aoAlto, /\.piloto-pag \{ flex-direction: column; \}/)
  assert.match(css, /\.piloto-pag \{ flex: 1 1 auto; min-width: 0; min-height: 0; display: flex; gap: \.3rem; \}/)
})
