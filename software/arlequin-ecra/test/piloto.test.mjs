// A página Piloto (10/12/2026): o piloto automático (Raymarine EV-100) visto e mandado do nosso ecrã. O
// que se mostra é o que o PILOTO diz (o estado e o rumo fixado), nunca o que nós pedimos; as teclas são as
// do comando dele (−10, −1, +1, +10 e Standby); os modos e virar de bordo são botões de segurar (mais abaixo).
import test from 'node:test'
import assert from 'node:assert/strict'
import piloto from '../public/paginas/piloto.js'
import { paginaDoAlarme } from '../public/lib/alarmes.js'

const RAD = Math.PI / 180
const PODE = { pode: true, porque: '' }
const ctx = (valores, estado = {}, extra = {}) => ({ v: (c) => valores[c], idade: () => 500, estado, aoVivo: true, refrescar: () => {}, ...extra })
// em Auto, com o vento do mostrador a 35° por estibordo e uma rota ativa
const EM_AUTO = { 'steering.autopilot.state': 'auto', 'steering.autopilot.target.headingMagnetic': 235 * RAD, 'navigation.headingMagnetic': 233 * RAD, 'arlequin.piloto.ligacao': PODE, 'environment.wind.angleApparent': 35 * RAD, 'navigation.course.calcValues.distance': 1200 }
// as teclas de um toque levam data-acao; as de segurar (modos e virar de bordo), data-segurar
const tecla = (html, t) => new RegExp(`<button class="acao[^"]*" data-(acao|segurar)="piloto-tecla" data-tecla="${t.replace('+', '\\+')}"( disabled)?>`).exec(html)
const ligada = (html, t) => { const m = tecla(html, t); assert.ok(m, `falta a tecla ${t}`); return !m[2] }
const deSegurar = (html, t) => tecla(html, t)[1] === 'segurar'
const MODOS = ['auto', 'vento', 'rota']
const VIRAR = ['virar-bombordo', 'virar-estibordo']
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
  assert.match(html, /engata a alavanca da roda/)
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
  for (const t of [...RUMO, ...MODOS, ...VIRAR, 'standby']) assert.equal(ligada(html, t), false, t)
  assert.match(html, /o comando do piloto funciona sempre/)
})

test('um estado antigo não vale: o piloto calou-se há mais de 5 s e passa a "sem leitura"', () => {
  const html = piloto.render(ctx(EM_AUTO, {}, { idade: (c) => (c === 'steering.autopilot.state' ? 9000 : 500) }))
  assert.match(html, /sem leitura do piloto/)
  assert.doesNotMatch(html, /piloto-nome">AUTO</)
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

test('uma tecla que não existe não pede nada', async () => {
  const pedidos = []
  const c = ctx(EM_AUTO, {}, { pedir: async (...a) => { pedidos.push(a) } })
  for (const t of ['wind', 'cambar', '+5', '', undefined]) await piloto.acao('piloto-tecla', { tecla: t }, c)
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

// --- Os modos e virar de bordo (10/12/2026, pedido do Ivo) -------------------------------------------------
// Auto, Vento e Rota engatam o piloto, e virar de bordo roda o barco uns 90°: são botões de SEGURAR (um toque
// sem querer não faz nada). As teclas de rumo e o Standby continuam de um toque.
// Mudou a 10/12 à noite, a pedido do Ivo depois de experimentar no barco: Auto, Vento e Rota passam a ser de
// um toque, como as teclas de rumo. Só virar de bordo fica de segurar (um toque sem querer rodava o barco).
test('virar de bordo é de segurar; os modos, as teclas de rumo e o Standby, de um toque', () => {
  const html = piloto.render(ctx(EM_AUTO))
  for (const t of VIRAR) assert.equal(deSegurar(html, t), true, t)
  for (const t of [...MODOS, ...RUMO, 'standby']) assert.equal(deSegurar(html, t), false, t)
  assert.match(html, /Virar de bordo: segurar o botão 1 segundo/)
})

test('a tecla em que se tocou fica acesa um instante, logo ao toque e antes de o pedido voltar', async () => {
  const largar = []
  const estado = {}
  let refrescos = 0
  const c = ctx(EM_AUTO, estado, { pedir: () => new Promise(resolve => largar.push(resolve)), refrescar: () => { refrescos++ } })
  const acesa = (html, t) => new RegExp(`<button class="acao[^"]* tocada[^"]*" data-(acao|segurar)="piloto-tecla" data-tecla="${t.replace('+', '\\+')}"`).test(html)
  assert.equal(acesa(piloto.render(c), '+10'), false)
  const aDecorrer = piloto.acao('piloto-tecla', { tecla: '+10' }, c)
  assert.equal(refrescos, 1, 'redesenha-se logo ao toque')
  assert.equal(acesa(piloto.render(c), '+10'), true)
  assert.equal(acesa(piloto.render(c), '-10'), false)
  largar[0]({ ok: true })
  await aDecorrer
  estado.tocada.em -= 5000 // passado o instante, apaga-se
  assert.equal(acesa(piloto.render(c), '+10'), false)
})

test('em espera pode-se pedir Auto, Vento ou Rota; o modo em que o piloto já está fica marcado e não se pede outra vez', () => {
  const espera = piloto.render(ctx({ ...EM_AUTO, 'steering.autopilot.state': 'standby' }))
  for (const t of MODOS) assert.equal(ligada(espera, t), true, t)
  const auto = piloto.render(ctx(EM_AUTO))
  assert.equal(ligada(auto, 'auto'), false)
  assert.match(auto, /<button class="acao[^"]* on[^"]*" data-acao="piloto-tecla" data-tecla="auto" disabled>/)
  assert.equal(ligada(auto, 'vento'), true)
  assert.equal(ligada(auto, 'rota'), true)
})

test('sem vento do mostrador não há modo de vento; sem rota ativa não há modo de rota; e diz-se porquê', () => {
  const semVento = piloto.render(ctx({ ...EM_AUTO, 'environment.wind.angleApparent': null }))
  assert.equal(ligada(semVento, 'vento'), false)
  assert.match(semVento, /sem leitura do vento/i)
  const semRota = piloto.render(ctx({ ...EM_AUTO, 'navigation.course.calcValues.distance': null }))
  assert.equal(ligada(semRota, 'rota'), false)
  assert.match(semRota, /sem rota ativa/i)
})

test('virar de bordo: só para o lado de onde vem o vento; o outro lado era cambar e fica travado', () => {
  const estibordo = piloto.render(ctx(EM_AUTO)) // vento a 35° por estibordo
  assert.equal(ligada(estibordo, 'virar-estibordo'), true)
  assert.equal(ligada(estibordo, 'virar-bombordo'), false)
  assert.match(estibordo, /era cambar/)
  const bombordo = piloto.render(ctx({ ...EM_AUTO, 'environment.wind.angleApparent': -40 * RAD }))
  assert.equal(ligada(bombordo, 'virar-bombordo'), true)
  assert.equal(ligada(bombordo, 'virar-estibordo'), false)
})

test('com o vento pela popa (mais de 120° da proa), em espera, em rota ou sem vento: não se vira de bordo daqui', () => {
  for (const [nome, mais] of [
    ['popa', { 'environment.wind.angleApparent': 150 * RAD }],
    ['em espera', { 'steering.autopilot.state': 'standby' }],
    ['em rota', { 'steering.autopilot.state': 'route' }],
    ['sem vento', { 'environment.wind.angleApparent': undefined }]
  ]) {
    const html = piloto.render(ctx({ ...EM_AUTO, ...mais }))
    for (const t of VIRAR) assert.equal(ligada(html, t), false, `${nome}: ${t}`)
  }
})

test('o vento aparente aparece ao lado do estado, com o bordo: é por ele que se sabe para onde se vira', () => {
  assert.match(piloto.render(ctx(EM_AUTO)), /vento aparente 35° por estibordo/)
})

test('segurar um modo ou uma viragem: pede-se ao programa das caixas e fica dito; enquanto não volta, não se pede outro', async () => {
  const pedidos = []
  const largar = []
  const estado = {}
  const c = ctx({ ...EM_AUTO, 'steering.autopilot.state': 'standby' }, estado, { pedir: (url, o) => { pedidos.push(o.body.tecla); return new Promise(resolve => largar.push(resolve)) } })
  const aDecorrer = piloto.acao('piloto-tecla', { tecla: 'vento' }, c)
  for (const t of MODOS) assert.equal(ligada(piloto.render(c), t), false, t)
  await piloto.acao('piloto-tecla', { tecla: 'auto' }, c)
  assert.deepEqual(pedidos, ['vento'])
  largar[0]({ ok: true })
  await aDecorrer
  assert.match(piloto.render(c), /<div class="ok">Modo de vento pedido ao piloto<\/div>/)
  const c2 = ctx(EM_AUTO, {}, { pedir: async () => ({ ok: true }) })
  await piloto.acao('piloto-tecla', { tecla: 'virar-estibordo' }, c2)
  assert.match(piloto.render(c2), /<div class="ok">Virar de bordo para estibordo pedido ao piloto<\/div>/)
})

// Viagem Oeiras–Figueira, 12/12/2026: a linha da rota tinha sido traçada uma hora antes, o barco estava 330 m
// ao lado dela e, ao tocar em ROTA, o piloto guinou 35° para a apanhar. Ao pedir ROTA a linha recomeça no barco.
test('ROTA: primeiro a linha recomeça onde o barco está, só depois vai a tecla ao piloto', async () => {
  const pedidos = []
  const c = ctx({ ...EM_AUTO }, {}, { pedir: async (url, o) => { pedidos.push([url, o.method, o.body?.tecla]); return { ok: true } } })
  await piloto.acao('piloto-tecla', { tecla: 'rota' }, c)
  assert.deepEqual(pedidos, [
    ['/signalk/v2/api/vessels/self/navigation/course/restart', 'PUT', undefined],
    ['/plugins/signalk-arlequin-caixas/piloto/tecla', 'POST', 'rota']
  ])
  assert.equal(c.estado.dito.erro, false)
})

test('ROTA: se a linha não recomeça, a tecla NÃO vai ao piloto e diz-se porquê', async () => {
  const pedidos = []
  const c = ctx({ ...EM_AUTO }, {}, { pedir: async (url, o) => { pedidos.push(url); if (url.endsWith('/restart')) throw new Error('sem ligação ao SignalK'); return { ok: true } } })
  await piloto.acao('piloto-tecla', { tecla: 'rota' }, c)
  assert.deepEqual(pedidos, ['/signalk/v2/api/vessels/self/navigation/course/restart'])
  assert.equal(c.estado.dito.erro, true)
  assert.match(c.estado.dito.texto, /linha da rota/i)
})

test('as outras teclas não mexem na linha da rota', async () => {
  const pedidos = []
  const c = ctx({ ...EM_AUTO }, {}, { pedir: async (url) => { pedidos.push(url); return { ok: true } } })
  await piloto.acao('piloto-tecla', { tecla: 'auto' }, c)
  await piloto.acao('piloto-tecla', { tecla: '+1' }, c)
  assert.ok(pedidos.every((u) => !u.endsWith('/restart')))
})
