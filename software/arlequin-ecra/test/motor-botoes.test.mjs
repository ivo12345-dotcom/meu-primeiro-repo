// LIGAR e PARAR o motor na página Motor (04/12/2026).
//
// O plugin das caixas publica arlequin.motor.botoes ({ ligar, parar, estado, ultima, ma, seco }) e recebe as
// ordens em POST /plugins/signalk-arlequin-caixas/motor/ligar e /motor/parar; quem decide é a caixa do motor.
// No ecrã são dois botões que só valem segurados (lib/segurar.js): um toque sem querer não liga nem para o motor.
import test from 'node:test'
import assert from 'node:assert/strict'
import { lerFonte, corte } from './ajuda-fonte.mjs'
import { ancestrais } from './ajuda-html.mjs'
import { novoSegurar, SEGURAR_MS, CLASSE } from '../public/lib/segurar.js'
import motor, { tileArranque, URL_MOTOR, MOTOR_ESPERA_MS, MOTOR_MSG_MS } from '../public/paginas/motor.js'

// ---------- segurar ----------

// Um botão a fingir: o que o segurar usa de um elemento.
function elemento (nome, { naPagina = true, disabled = false } = {}) {
  const classes = new Set()
  const dentro = {} // um filho (o texto do botão)
  return {
    dataset: { segurar: nome },
    disabled,
    isConnected: naPagina,
    classes,
    dentro,
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) },
    contains: (x) => x === dentro
  }
}

function segurarDeTeste (t) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const feitas = []
  return { feitas, s: novoSegurar({ aoCumprir: (nome, dados) => feitas.push([nome, dados]) }) }
}

test('segurar: o botão só vale ao fim do tempo, e uma vez só', (t) => {
  const { s, feitas } = segurarDeTeste(t)
  const el = elemento('motor-ligar')
  assert.equal(s.comecar(el, 1), true)
  assert.ok(el.classes.has(CLASSE), 'a barra começa a encher')
  assert.equal(s.aSegurar(), true)
  t.mock.timers.tick(SEGURAR_MS - 1)
  assert.deepEqual(feitas, [])
  t.mock.timers.tick(1)
  assert.deepEqual(feitas, [['motor-ligar', el.dataset]])
  assert.equal(el.classes.has(CLASSE), false)
  assert.equal(s.aSegurar(), false)
  t.mock.timers.tick(10 * SEGURAR_MS) // continuar com o dedo lá não repete
  assert.equal(feitas.length, 1)
})

test('segurar: um toque, ou largar antes do tempo, não faz nada', (t) => {
  const { s, feitas } = segurarDeTeste(t)
  const el = elemento('motor-parar')
  s.comecar(el, 1)
  t.mock.timers.tick(SEGURAR_MS - 100)
  s.acabar(1)
  assert.equal(el.classes.has(CLASSE), false, 'a barra volta ao princípio')
  t.mock.timers.tick(10 * SEGURAR_MS)
  assert.deepEqual(feitas, [])
  // e o tempo não se soma de um toque para o outro
  s.comecar(el, 2)
  t.mock.timers.tick(SEGURAR_MS - 100)
  s.acabar(2)
  t.mock.timers.tick(10 * SEGURAR_MS)
  assert.deepEqual(feitas, [])
})

test('segurar: o levantar de outro dedo não larga este; sem dizer qual, larga', (t) => {
  const { s, feitas } = segurarDeTeste(t)
  const el = elemento('motor-ligar')
  s.comecar(el, 1)
  s.acabar(2)
  t.mock.timers.tick(SEGURAR_MS)
  assert.equal(feitas.length, 1)
  s.comecar(el, 1)
  s.acabar() // a janela perdeu o foco: larga seja de que dedo for
  t.mock.timers.tick(SEGURAR_MS)
  assert.equal(feitas.length, 1)
})

test('segurar: um botão desligado não começa; desligado ou fora da página ao fim do tempo, não vale', (t) => {
  const { s, feitas } = segurarDeTeste(t)
  const desligado = elemento('motor-ligar', { disabled: true })
  assert.equal(s.comecar(desligado, 1), false)
  assert.equal(desligado.classes.has(CLASSE), false)
  assert.equal(s.comecar(null, 1), false)
  const el = elemento('motor-ligar')
  s.comecar(el, 1)
  el.isConnected = false // a página foi redesenhada com o dedo lá: este botão já não é o que se vê
  t.mock.timers.tick(SEGURAR_MS)
  const outro = elemento('motor-ligar')
  s.comecar(outro, 1)
  outro.disabled = true // entretanto o botão deixou de valer
  t.mock.timers.tick(SEGURAR_MS)
  assert.deepEqual(feitas, [])
})

test('segurar: começar noutro botão larga o primeiro', (t) => {
  const { s, feitas } = segurarDeTeste(t)
  const ligar = elemento('motor-ligar')
  const parar = elemento('motor-parar')
  s.comecar(ligar, 1)
  t.mock.timers.tick(SEGURAR_MS - 200)
  s.comecar(parar, 2)
  assert.equal(ligar.classes.has(CLASSE), false)
  t.mock.timers.tick(SEGURAR_MS)
  assert.deepEqual(feitas.map(f => f[0]), ['motor-parar'])
})

test('segurar: dentro() diz se o dedo ainda está em cima do botão que se segura', (t) => {
  const { s } = segurarDeTeste(t)
  const el = elemento('motor-ligar')
  assert.equal(s.dentro(el), false, 'sem nada seguro')
  s.comecar(el, 1)
  assert.equal(s.dentro(el), true)
  assert.equal(s.dentro(el.dentro), true, 'o texto do botão é o botão')
  assert.equal(s.dentro(elemento('motor-parar')), false)
  assert.equal(s.dentro(null), false, 'o dedo saiu da janela')
  s.acabar(1)
})

// ---------- o mosaico ----------

const B = 'arlequin.motor.botoes'
const PARADO = { ligar: true, parar: true, estado: 'Motor parado', ultima: null, ma: false, seco: false }

function ctx (botoes, { aoVivo = true, estado = {}, pedir = () => new Promise(() => {}), valores = {} } = {}) {
  return {
    v: (p) => (p === B ? botoes : valores[p]),
    idade: () => 0,
    aoVivo,
    notificacoes: [],
    alvos: [],
    estado,
    polar: null,
    baro: null,
    demo: false,
    pedir,
    logbook: async () => {},
    refrescar: () => {}
  }
}

const botao = (html, nome) => new RegExp(`<button[^>]*data-segurar="${nome}"[^>]*>([^<]*)</button>`).exec(html)
const vale = (html, nome) => { const b = botao(html, nome); assert.ok(b, `falta o botão ${nome}`); return !/\sdisabled\b/.test(b[0]) }

test('mosaico: com o motor parado e o painel ligado, os dois botões valem', () => {
  const html = tileArranque(ctx(PARADO))
  assert.deepEqual([vale(html, 'motor-ligar'), vale(html, 'motor-parar')], [true, true])
  assert.equal(botao(html, 'motor-ligar')[1], 'LIGAR')
  assert.equal(botao(html, 'motor-parar')[1], 'PARAR')
  assert.match(html, /Motor parado/)
  assert.match(html, /Segura o botão 1 segundo/)
  assert.doesNotMatch(html, /data-acao/, 'um toque simples não pode fazer nada: nenhum botão com data-acao')
  assert.doesNotMatch(html, /A SECO/)
})

test('mosaico: cada botão vale só quando o plugin das caixas diz que vale', () => {
  const html = tileArranque(ctx({ ...PARADO, ligar: false, estado: 'Motor a trabalhar' }))
  assert.deepEqual([vale(html, 'motor-ligar'), vale(html, 'motor-parar')], [false, true])
  assert.match(html, /Motor a trabalhar/)
  const sem = tileArranque(ctx({ ...PARADO, ligar: false, parar: false, estado: 'A caixa do motor não responde' }))
  assert.deepEqual([vale(sem, 'motor-ligar'), vale(sem, 'motor-parar')], [false, false])
  // só o true vale: um valor estragado não liga um botão
  const torto = tileArranque(ctx({ ...PARADO, ligar: 1, parar: 'sim' }))
  assert.deepEqual([vale(torto, 'motor-ligar'), vale(torto, 'motor-parar')], [false, false])
})

test('mosaico: sem o valor do plugin, ou sem ligação ao servidor, nenhum botão vale e diz-se porquê', () => {
  for (const nada of [undefined, null, 'Motor parado', 7, [], {}]) {
    const html = tileArranque(ctx(nada))
    assert.deepEqual([vale(html, 'motor-ligar'), vale(html, 'motor-parar')], [false, false], JSON.stringify(nada))
    assert.match(html, /Sem o programa das caixas/)
  }
  // o servidor calou-se: o último valor guardado já não serve para carregar em nada
  const html = tileArranque(ctx(PARADO, { aoVivo: false }))
  assert.deepEqual([vale(html, 'motor-ligar'), vale(html, 'motor-parar')], [false, false])
  assert.match(html, /Sem ligação ao servidor do barco/)
  assert.doesNotMatch(html, /Motor parado/)
})

test('mosaico: o resultado da última ordem, a verde ou a vermelho', () => {
  const bem = tileArranque(ctx({ ...PARADO, ligar: false, estado: 'Motor a trabalhar', ultima: 'Pegou em 1,4 s' }))
  assert.match(bem, /<span class="ok">Pegou em 1,4 s<\/span>/)
  const mal = tileArranque(ctx({ ...PARADO, ultima: 'Não pegou em 8,0 s', ma: true }))
  assert.match(mal, /<span class="perigo">Não pegou em 8,0 s<\/span>/)
  assert.doesNotMatch(tileArranque(ctx(PARADO)), /class="(ok|perigo)"/)
})

test('mosaico: a seco, diz-se que os relés não mexem', () => {
  assert.match(tileArranque(ctx({ ...PARADO, seco: true })), /A SECO: os relés não mexem/)
})

// No telemóvel a coluna é estreita: duas frases lado a lado partiam-se as duas ao meio (visto a 05/12, em 375 px).
// Cada frase é uma peça inteira, numa fila que parte (.partes): cabendo, ficam lado a lado; não cabendo, cada uma
// passa inteira para a sua linha.
test('mosaico: cada frase é uma peça inteira, em filas que partem num ecrã estreito', () => {
  const html = tileArranque(ctx({ ...PARADO, ligar: false, estado: 'Motor a trabalhar', ultima: 'Pegou em 1,4 s', seco: true }))
  assert.doesNotMatch(html, /class="linha"/, 'a fila que não parte (.linha) aperta as frases no telemóvel')
  assert.equal(html.match(/<div class="partes"/g)?.length, 2)
  assert.match(html, /<div class="partes"><span class="lab">Ligar e parar o motor<\/span><span class="motor-estado">Motor a trabalhar<\/span><\/div>/)
  // por baixo dos botões: o que fazer, o aviso de a seco e o resultado, por esta ordem, cada um na sua peça
  assert.match(html, /<span class="lab">Segura o botão 1 segundo<\/span><span class="atencao">A SECO: os relés não mexem<\/span><span class="ok">Pegou em 1,4 s<\/span><\/div>/)
  assert.ok(html.indexOf('data-segurar="motor-parar"') < html.indexOf('Segura o botão'), 'os botões ficam por cima das frases de baixo')
  // sem aviso e sem resultado, a fila de baixo só tem o que fazer
  assert.match(tileArranque(ctx(PARADO)), /<span class="lab">Segura o botão 1 segundo<\/span><\/div>/)
})

test('mosaico: o texto que vem do servidor é escapado', () => {
  const html = tileArranque(ctx({ ...PARADO, estado: '<img src=x onerror=alert(1)>', ultima: '<b>x</b>' }))
  assert.doesNotMatch(html, /<img|<b>/)
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/)
  assert.match(html, /&lt;b&gt;x&lt;\/b&gt;/)
})

test('página Motor: os botões estão logo a seguir às rotações, antes dos alarmes', () => {
  const html = motor.render(ctx(PARADO))
  const rpm = html.indexOf('Volvo Penta D1-20B')
  const botoes = html.indexOf('data-segurar="motor-ligar"')
  const alarmes = html.indexOf('Alarmes do motor')
  assert.ok(rpm >= 0 && rpm < botoes && botoes < alarmes, `${rpm} < ${botoes} < ${alarmes}`)
  // dentro da coluna que rola, como o resto: o segurar (touch-action: none no botão) não deixa a página fugir
  assert.ok(ancestrais(html, 'data-segurar="motor-ligar"').some(a => a.rolar === 'motor-esq'))
})

// ---------- a ordem ----------

const erro = (status, message = String(status)) => Object.assign(new Error(message), status ? { status } : {})

test('ordem: segurar LIGAR pede POST /motor/ligar; enquanto não há resposta, nenhum botão vale', async () => {
  const pedidos = []
  let responder
  const c = ctx(PARADO, { pedir: (url, o) => { pedidos.push([url, o]); return new Promise((resolve) => { responder = resolve }) } })
  const feito = motor.acao('motor-ligar', {}, c)
  assert.equal(pedidos.length, 1)
  assert.equal(pedidos[0][0], `${URL_MOTOR}/ligar`)
  assert.equal(pedidos[0][0], '/plugins/signalk-arlequin-caixas/motor/ligar')
  assert.equal(pedidos[0][1].method, 'POST')
  assert.deepEqual(pedidos[0][1].body, {})
  assert.ok(pedidos[0][1].signal instanceof AbortSignal, 'um servidor que não responde não deixa o botão preso')
  const aMeio = tileArranque(c)
  assert.deepEqual([vale(aMeio, 'motor-ligar'), vale(aMeio, 'motor-parar')], [false, false])
  assert.match(aMeio, /A enviar a ordem…/)
  // um segundo pedido a meio não sai
  await motor.acao('motor-parar', {}, c)
  assert.equal(pedidos.length, 1)
  responder({ ok: true, texto: 'A dar ao arranque…', seco: false })
  await feito
  const depois = tileArranque(c)
  assert.deepEqual([vale(depois, 'motor-ligar'), vale(depois, 'motor-parar')], [true, true])
  assert.doesNotMatch(depois, /class="perigo"/)
})

test('ordem: segurar PARAR pede POST /motor/parar', async () => {
  const pedidos = []
  const c = ctx(PARADO, { pedir: async (url, o) => { pedidos.push([url, o.method]); return { ok: true } } })
  await motor.acao('motor-parar', {}, c)
  assert.deepEqual(pedidos, [[`${URL_MOTOR}/parar`, 'POST']])
})

test('ordem: uma recusa fica à vista, a vermelho, uns segundos, com a frase do plugin', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 })
  const c = ctx({ ...PARADO, ligar: true }, { pedir: async () => { throw erro(409, 'O motor já está a trabalhar') } })
  await motor.acao('motor-ligar', {}, c)
  assert.match(tileArranque(c), /<span class="perigo">O motor já está a trabalhar<\/span>/)
  t.mock.timers.tick(MOTOR_MSG_MS + 1)
  assert.doesNotMatch(tileArranque(c), /já está a trabalhar/)
})

test('ordem: sem resposta do servidor, diz-se que o programa das caixas não responde', async () => {
  const c = ctx(PARADO, { pedir: async () => { throw erro(0, 'sem ligação ao SignalK') } })
  await motor.acao('motor-parar', {}, c)
  assert.match(tileArranque(c), /<span class="perigo">o programa das caixas não responde<\/span>/)
})

test('ordem: uma ordem nova tira da vista a falha da anterior', async () => {
  let falha = true
  const c = ctx(PARADO, { pedir: async () => { if (falha) throw erro(409, 'A caixa do motor não respondeu à ordem'); return { ok: true } } })
  await motor.acao('motor-ligar', {}, c)
  assert.match(tileArranque(c), /não respondeu à ordem/)
  falha = false
  await motor.acao('motor-ligar', {}, c)
  assert.doesNotMatch(tileArranque(c), /não respondeu à ordem/)
})

test('ordem: o tempo de espera cobre as três tentativas do plugin e não deixa o botão preso', () => {
  assert.ok(MOTOR_ESPERA_MS >= 3000 && MOTOR_ESPERA_MS <= 10000, String(MOTOR_ESPERA_MS))
})

// ---------- as ligações no app.js, no signalk.js e no estilo.css ----------

test('app.js: os botões de segurar ligam-se ao dedo, e a ação corre ao fim do tempo', () => {
  const app = lerFonte('app.js')
  assert.match(app, /import \{ novoSegurar \} from '\.\/lib\/segurar\.js'/)
  const bloco = corte(app, '// ---------- botões que só valem segurados', '// ---------- ', 'os botões de segurar')
  assert.match(bloco, /novoSegurar\(\{ aoCumprir: cumprir \}\)/)
  assert.match(bloco, /closest\?\.\('\[data-segurar\]'\)/)
  for (const evento of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'contextmenu', 'blur']) assert.ok(bloco.includes(`'${evento}'`), `falta o ${evento}`)
  assert.match(bloco, /elementFromPoint/, 'o dedo que sai de cima do botão larga-o')
  // a ação da página corre já (o "A enviar a ordem…" desenha-se logo) e desenha-se outra vez no fim
  const cumprir = corte(bloco, 'function cumprir', '\n}\n', 'cumprir')
  assert.match(cumprir, /PAGINAS\[app\.pagina\]\.acao\?\.\(nome, dados, contexto\(\)\)/)
  assert.equal(cumprir.match(/render\(true\)/g)?.length, 2)
})

test('app.js: o contexto diz se o servidor está a falar (aoVivo), pela hora deste ecrã', () => {
  const app = lerFonte('app.js')
  assert.match(app, /aoVivo: store\.ligado && Date\.now\(\) - store\.ultimaMensagem <= SEM_NOVAS_MS/)
  assert.match(app, /const SEM_NOVAS_MS = 5000\b/)
})

test('signalk.js: os botões do motor pedem-se sem o atraso de um segundo dos outros valores', () => {
  const fonte = lerFonte('signalk.js')
  assert.match(fonte, /const CAMINHOS_JA = \['arlequin\.motor\.botoes', 'steering\.autopilot\.state'/)
  assert.match(fonte, /subscribe: CAMINHOS_JA\.map\(path => \(\{ path, policy: 'instant' \}\)\)/)
})

test('estilo.css: a barra do botão enche no mesmo tempo que o segurar leva, e o dedo não faz rolar a página', () => {
  const css = lerFonte('estilo.css')
  const regra = (seletor) => { const i = css.indexOf(`${seletor} {`); assert.ok(i >= 0, `falta a regra ${seletor}`); return css.slice(i, css.indexOf('}', i)) }
  assert.match(regra('.segurar'), /touch-action: none/)
  assert.match(regra(`.segurar.${CLASSE}::after`), new RegExp(`transition: width ${SEGURAR_MS}ms linear`))
  assert.match(regra('.segurar::after'), /width: 0/)
})

test('estilo.css: as frases do mosaico ficam lado a lado enquanto cabem e partem por inteiro quando não cabem', () => {
  const css = lerFonte('estilo.css')
  const regra = (seletor) => { const i = css.indexOf(`${seletor} {`); assert.ok(i >= 0, `falta a regra ${seletor}`); return css.slice(i, css.indexOf('}', i)) }
  assert.match(regra('.partes'), /display: flex/)
  assert.match(regra('.partes'), /flex-wrap: wrap/)
  assert.match(regra('.partes'), /justify-content: space-between/)
  assert.match(regra('.motor-estado'), /font-weight: bold/)
  // para o dedo: um botão de segurar nunca fica mais baixo do que os 44 px dos outros botões
  assert.match(regra('.segurar'), /min-height: 44px/)
})
