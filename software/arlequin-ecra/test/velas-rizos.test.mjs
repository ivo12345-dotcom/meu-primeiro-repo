// A página Velas com a genoa em rizos e a borboleta (pedido do Ivo, 06/12/2026, depois de uma viagem):
//   - a genoa do Arlequin tem 3 bolinhas que marcam os rizos: marca-se "Toda · 1 rizo · 2 rizos · 3 rizos · Enrolada",
//     como a grande, em vez de 100/70/50 %;
//   - foi em borboleta (vento pela popa, uma vela de cada bordo) e não tinha onde o marcar: um botão "Borboleta",
//     aceso quando está ligada, apagado e sem efeito com uma vela recolhida;
//   - o guia do Recolher velas ("o passo a seguir") metia-se à frente e a meio da viagem não o deixava marcar o
//     resto: o estado das velas vem PRIMEIRO e em grande; o guia fica depois (segunda coluna no ecrã largo, por
//     baixo no telemóvel) e nunca tapa nem desliga os botões do estado.
// O que a caixa negra faz com isto (os rizos, a percentagem nominal, a borboleta que se desliga sozinha) está em
// signalk-arlequin-caixanegra/test/genoa-rizos.test.js.
import test from 'node:test'
import assert from 'node:assert/strict'
import { lerFonte, corte } from './ajuda-fonte.mjs'
import { ancestrais, dentroDeRolar } from './ajuda-html.mjs'
import velas from '../public/paginas/velas.js'
import { estados } from '../verificar-ecra/estados.mjs'

const GRAU = Math.PI / 180
const URL_VELAS = '/plugins/signalk-arlequin-caixanegra/velas'
const REV = 'propulsion.main.revolutions'

// um contexto só com o que se pede: os valores por caminho e o estado da página
function ctx (valores = {}, estado = {}, extra = {}) {
  return {
    v: (p) => valores[p],
    idade: (p) => (p in valores ? 0 : Infinity),
    notificacoes: [],
    alvos: [],
    estado,
    polar: null,
    baro: null,
    demo: false,
    pedir: () => new Promise(() => {}),
    logbook: async () => {},
    refrescar: () => {},
    ...extra
  }
}

// os botões de uma ação, pela ordem em que aparecem: [{ valor, texto, classes, desligado, estilo }]
function botoes (html, acao) {
  return [...html.matchAll(/<button\b([^>]*)>([^<]*)<\/button>/g)]
    .filter(m => m[1].includes(`data-acao="${acao}"`))
    .map(m => ({
      valor: /\bdata-valor="([^"]*)"/.exec(m[1])?.[1],
      texto: m[2].trim(),
      classes: (/\bclass="([^"]*)"/.exec(m[1])?.[1] || '').split(/\s+/),
      desligado: /\sdisabled\b/.test(m[1]),
      estilo: /\bstyle="([^"]*)"/.exec(m[1])?.[1] ?? null
    }))
}
const aceso = (b) => b.classes.includes('go')
const classesDe = (cadeia) => cadeia.flatMap(a => a.classe.split(/\s+/))

const VELAS_EM_CIMA = { 'sails.grande.rizos': 1, 'sails.genoa.rizos': 2, 'sails.borboleta': false }

test('Velas: a genoa marca-se em rizos — Toda · 1 rizo · 2 rizos · 3 rizos · Enrolada —, como a grande; o que está marcado vem aceso', () => {
  const html = velas.render(ctx(VELAS_EM_CIMA))
  const grande = botoes(html, 'grande')
  const genoa = botoes(html, 'genoa')
  assert.deepEqual(grande.map(b => [b.valor, b.texto]), [['0', 'Inteira'], ['1', '1 rizo'], ['2', '2 rizos'], ['3', '3 rizos'], ['-1', 'Arriada']])
  assert.deepEqual(genoa.map(b => [b.valor, b.texto]), [['0', 'Toda'], ['1', '1 rizo'], ['2', '2 rizos'], ['3', '3 rizos'], ['-1', 'Enrolada']])
  assert.deepEqual(grande.filter(aceso).map(b => b.valor), ['1'])
  assert.deepEqual(genoa.filter(aceso).map(b => b.valor), ['2'])
  // nada de percentagens na página
  assert.doesNotMatch(html.replace(/<[^>]+>/g, ' '), /\d\s?%/)
  // enrolada e arriada também se acendem
  const recolhidas = velas.render(ctx({ 'sails.grande.rizos': -1, 'sails.genoa.rizos': -1 }))
  assert.deepEqual(botoes(recolhidas, 'grande').filter(aceso).map(b => b.texto), ['Arriada'])
  assert.deepEqual(botoes(recolhidas, 'genoa').filter(aceso).map(b => b.texto), ['Enrolada'])
  // lê os rizos (sails.genoa.rizos), não a percentagem nominal que a caixa negra continua a publicar para a AI
  const tres = velas.render(ctx({ 'sails.grande.rizos': 0, 'sails.genoa.rizos': 3, 'sails.genoa.percentagem': 30 }))
  assert.deepEqual(botoes(tres, 'genoa').filter(aceso).map(b => b.texto), ['3 rizos'])
  // sem a caixa negra a falar (nenhum valor) nada vem aceso, e a página desenha-se na mesma
  const calada = velas.render(ctx({}))
  assert.equal([...botoes(calada, 'grande'), ...botoes(calada, 'genoa'), ...botoes(calada, 'borboleta')].filter(aceso).length, 0)
  assert.doesNotMatch(calada, /undefined|NaN/)
})

test('Velas: os toques mandam os rizos da genoa e a borboleta para a caixa negra (já não a percentagem)', async () => {
  const pedidos = []
  const c = ctx(VELAS_EM_CIMA, {}, { pedir: async (url, op) => { pedidos.push({ url, ...op }); return { ok: true } } })
  await velas.acao('genoa', { valor: '1' }, c)
  await velas.acao('genoa', { valor: '0' }, c)
  await velas.acao('genoa', { valor: '-1' }, c)
  await velas.acao('grande', { valor: '3' }, c)
  await velas.acao('borboleta', { valor: 'true' }, c)
  await velas.acao('borboleta', { valor: 'false' }, c)
  assert.deepEqual(pedidos.map(p => [p.url, p.method]), Array(6).fill([URL_VELAS, 'POST']))
  assert.deepEqual(pedidos.map(p => p.body), [{ genoaRizos: 1 }, { genoaRizos: 0 }, { genoaRizos: -1 }, { grandeRizos: 3 }, { borboleta: true }, { borboleta: false }])
})

test('Borboleta: apagada, o toque liga-a; ligada, vem acesa e o toque desliga-a', () => {
  const apagada = botoes(velas.render(ctx(VELAS_EM_CIMA)), 'borboleta')
  assert.equal(apagada.length, 1)
  assert.match(apagada[0].texto, /^Borboleta/)
  assert.equal(aceso(apagada[0]), false)
  assert.equal(apagada[0].valor, 'true')
  assert.equal(apagada[0].desligado, false)
  const html = velas.render(ctx({ ...VELAS_EM_CIMA, 'sails.borboleta': true }))
  const ligada = botoes(html, 'borboleta')
  assert.equal(ligada.length, 1)
  assert.equal(aceso(ligada[0]), true)
  assert.equal(ligada[0].valor, 'false')
  assert.equal(ligada[0].desligado, false)
  // diz-se ali que se desliga sozinha (a regra é da caixa negra: uma vela recolhida, ou o vento fora da popa 2 min)
  assert.match(html, /[Dd]esliga-se sozinha/)
  // rizadas as duas (sem estarem recolhidas) continua a poder ir em borboleta
  const rizadas = botoes(velas.render(ctx({ 'sails.grande.rizos': 3, 'sails.genoa.rizos': 3, 'sails.borboleta': false })), 'borboleta')
  assert.equal(rizadas[0].desligado, false)
})

test('Borboleta com uma vela recolhida: apagada e sem efeito (o botão desligado), e diz porquê', () => {
  for (const [nome, valores] of [
    ['genoa enrolada', { 'sails.grande.rizos': 0, 'sails.genoa.rizos': -1, 'sails.borboleta': false }],
    ['grande arriada', { 'sails.grande.rizos': -1, 'sails.genoa.rizos': 1, 'sails.borboleta': false }],
    // (o valor antigo da borboleta ainda a chegar: com uma vela recolhida nunca vem acesa)
    ['as duas, e a borboleta ainda por chegar a falso', { 'sails.grande.rizos': -1, 'sails.genoa.rizos': -1, 'sails.borboleta': true }]
  ]) {
    const html = velas.render(ctx(valores))
    const [b] = botoes(html, 'borboleta')
    assert.equal(b.desligado, true, nome)
    assert.equal(aceso(b), false, nome)
    assert.match(html, /Só com a grande e a genoa em cima/, nome)
    // os outros botões das velas continuam a valer
    for (const o of [...botoes(html, 'grande'), ...botoes(html, 'genoa')]) assert.equal(o.desligado, false, `${nome}: ${o.texto}`)
  }
})

test('o estado das velas vem primeiro e o guia do Recolher velas depois; com o guia a meio, os botões do estado continuam todos lá, ligados, fora do guia', () => {
  const casos = [
    ['parado', {}, {}],
    ['parado, motor ligado', {}, { [REV]: 30 }],
    ['liga o motor', { passo: 0 }, { [REV]: 0 }],
    ['liga o motor, sem leitura', { passo: 0 }, {}],
    ['aproa ao vento', { passo: 1 }, { [REV]: 30, 'environment.wind.directionTrue': 20 * GRAU, 'navigation.headingTrue': 95 * GRAU, 'environment.wind.speedTrue': 6 }],
    ['recolhe', { passo: 2 }, { [REV]: 30 }],
    ['terminado', { passo: 3 }, { [REV]: 30 }],
    ['a meio, com uma mensagem do diário', { passo: 1, msg: 'Diário: Início de recolher velas', msgErro: false }, { [REV]: 30 }]
  ]
  for (const [nome, estado, extra] of casos) {
    const html = velas.render(ctx({ ...VELAS_EM_CIMA, ...extra }, { ...estado }))
    // uma caixa só, com duas colunas: a do estado e a do guia, por esta ordem
    assert.match(html, /^<div class="velas-pag">/, nome)
    const colunas = [...html.matchAll(/<div class="col ([^"]*)"/g)].map(m => m[1].split(/\s+/).find(x => x.startsWith('velas-')))
    assert.deepEqual(colunas, ['velas-estado', 'velas-guia'], nome)
    const guia = html.indexOf('velas-guia')
    // os 11 botões do estado: todos antes do guia, todos ligados, nenhum com um estilo na linha (nada os esbate)
    const estado11 = [...botoes(html, 'grande'), ...botoes(html, 'genoa'), ...botoes(html, 'borboleta')]
    assert.equal(estado11.length, 11, nome)
    for (const b of estado11) {
      assert.equal(b.desligado, false, `${nome}: ${b.texto}`)
      assert.equal(b.estilo, null, `${nome}: ${b.texto}`)
    }
    for (const acao of ['grande', 'genoa', 'borboleta']) {
      assert.ok(html.lastIndexOf(`data-acao="${acao}"`) < guia, `${nome}: ${acao} antes do guia`)
      const cadeia = ancestrais(html, `data-acao="${acao}"`)
      assert.ok(classesDe(cadeia).includes('velas-estado'), `${nome}: ${acao} na coluna do estado`)
      assert.ok(!classesDe(cadeia).includes('velas-guia'), `${nome}: ${acao} fora do guia`)
      // nunca numa parte que rola: estão sempre no ecrã (o verificar-ecra dá por um botão cortado)
      assert.equal(dentroDeRolar(cadeia), false, `${nome}: ${acao} não está numa parte que rola`)
    }
    // o guia (os passos e os botões dele) está todo na segunda coluna, que rola se não couber
    for (const pedaco of ['Liga o motor', 'Terminado', 'data-acao="comecar"', 'data-acao="aproado"', 'data-acao="recolhidas"', 'data-acao="cancelar"']) {
      if (!html.includes(pedaco)) continue
      assert.ok(html.indexOf(pedaco) > guia, `${nome}: ${pedaco} no guia`)
      const cadeia = ancestrais(html, pedaco)
      assert.ok(cadeia.some(a => a.classe.split(/\s+/).includes('velas-guia') && a.rolar === 'velas-guia'), `${nome}: ${pedaco} na coluna do guia`)
    }
    // nada na página se põe por cima do resto
    assert.doesNotMatch(html, /position\s*:/, nome)
  }
  // os passos do guia continuam a dar o que davam: o rumo para aproar e a correção ao leme
  const aproar = velas.render(ctx({ ...VELAS_EM_CIMA, [REV]: 30, 'environment.wind.directionTrue': 20 * GRAU, 'navigation.headingTrue': 95 * GRAU, 'environment.wind.speedTrue': 6 }, { passo: 1 }))
  assert.match(aproar, /Aproa ao vento: rumo/)
  assert.match(aproar, /020°/)
  assert.match(aproar, /◀ 75° BB/)
  assert.match(aproar, /proa 095°/)
  assert.equal(botoes(aproar, 'aproado').length, 1)
  assert.equal(botoes(aproar, 'cancelar').length, 1)
  assert.equal(botoes(velas.render(ctx(VELAS_EM_CIMA)), 'comecar').length, 1)
})

test('o estilo: os botões do estado em grande, 5 por linha e com 44 px no mínimo; no telemóvel ao alto a página passa a uma coluna, o estado em cima sem encolher e o guia por baixo', () => {
  const css = lerFonte('estilo.css')
  const regra = (seletor) => corte(css, `\n${seletor} {`, '}', `a regra ${seletor}`)
  assert.match(regra('.velas-pag'), /display: flex/)
  assert.match(regra('.velas-opcoes'), /display: grid/)
  assert.match(regra('.velas-opcoes'), /grid-template-columns: repeat\(5, /)
  // maiores do que os outros botões de ação (1,1 rem) e nunca abaixo dos 44 px
  const botao = regra('.velas-opcoes .acao, .velas-borboleta')
  assert.match(botao, /min-height: max\(44px, [\d.]+rem\)/)
  const letra = Number(/font-size: (?:min\()?([\d.]+)rem/.exec(botao)?.[1])
  assert.ok(letra > 1.1, `a letra dos botões das velas: ${letra} rem`)
  // nada do estado nem do guia se põe por cima do resto
  for (const [, seletor, corpo] of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    if (/\.velas-/.test(seletor)) assert.doesNotMatch(corpo, /position\s*:\s*(absolute|fixed|sticky)/, seletor.trim())
  }
  // o telemóvel ao alto
  const alto = corte(css, '@media (max-aspect-ratio: 1/1) {', '\n}\n', 'os ecrãs ao alto')
  assert.match(alto, /\.velas-pag \{ flex-direction: column; \}/)
  assert.match(alto, /\.velas-pag > \.velas-estado \{ flex: 0 0 auto; \}/, 'o estado fica com a altura dele: não encolhe para dar lugar ao guia')
  // a página usa essas classes
  const html = velas.render(ctx(VELAS_EM_CIMA))
  assert.equal([...html.matchAll(/class="velas-opcoes"/g)].length, 2, 'uma grelha para a grande e outra para a genoa')
  assert.ok(botoes(html, 'borboleta')[0].classes.includes('velas-borboleta'))
})

test('"Velas não gravadas" aparece junto aos botões das velas, a vermelho; o que o guia grava no diário diz-se no guia', async () => {
  const falha = ctx(VELAS_EM_CIMA, {}, { pedir: async () => { throw new Error('Failed to fetch') } })
  await velas.acao('genoa', { valor: '1' }, falha)
  assert.equal(falha.estado.msg, 'Velas não gravadas: a caixa negra não responde')
  let html = velas.render(falha)
  let cadeia = ancestrais(html, 'Velas não gravadas: a caixa negra não responde')
  assert.ok(classesDe(cadeia).includes('velas-estado'), 'na coluna do estado')
  assert.match(html, /<div class="[^"]*\bperigo\b[^"]*">Velas não gravadas: a caixa negra não responde<\/div>/)
  assert.equal([...html.matchAll(/Velas não gravadas/g)].length, 1, 'uma vez só')
  // a caixa negra recusa a borboleta (ex.: a vela foi recolhida noutro ecrã): o motivo dela
  const recusa = ctx(VELAS_EM_CIMA, {}, { pedir: async () => { throw Object.assign(new Error('Borboleta: só com a grande e a genoa em cima'), { status: 400 }) } })
  await velas.acao('borboleta', { valor: 'true' }, recusa)
  assert.equal(recusa.estado.msg, 'Velas não gravadas: Borboleta: só com a grande e a genoa em cima')
  assert.equal(recusa.estado.msgErro, true)
  // o guia: a mensagem do diário fica na coluna do guia
  await velas.acao('comecar', {}, falha)
  assert.equal(falha.estado.msg, 'Diário: Início de recolher velas')
  html = velas.render(falha)
  cadeia = ancestrais(html, 'Diário: Início de recolher velas')
  assert.ok(classesDe(cadeia).includes('velas-guia'), 'na coluna do guia')
  assert.ok(!classesDe(cadeia).includes('velas-estado'))
  // um toque nas velas que grava bem limpa o erro
  const boa = ctx(VELAS_EM_CIMA, { msg: 'Velas não gravadas: a caixa negra não responde', msgErro: true, msgDe: 'velas' }, { pedir: async () => ({ ok: true }) })
  await velas.acao('grande', { valor: '0' }, boa)
  assert.equal(boa.estado.msg, null)
  assert.doesNotMatch(velas.render(boa), /Velas não gravadas/)
  // uma mensagem com HTML dentro (o motivo vem do plugin) nunca vai crua para a página
  const mau = velas.render(ctx(VELAS_EM_CIMA, { msg: 'Velas não gravadas: <img src=x onerror=alert(1)>', msgErro: true, msgDe: 'velas' }))
  assert.doesNotMatch(mau, /<img/)
})

test('verificar-ecra: a página Velas mede-se com a borboleta ligada, com uma vela recolhida, com o erro à vista, de noite e com o guia em cada passo', () => {
  const lista = estados()
  const nomes = lista.map(e => e.nome)
  for (const n of ['velas-passo--1', 'velas-passo-0', 'velas-passo-1', 'velas-passo-2', 'velas-passo-3', 'velas-borboleta', 'velas-recolhida', 'velas-erro', 'velas-noite']) assert.ok(nomes.includes(n), `falta o estado ${n}`)
  const de = (n) => lista.find(e => e.nome === n)
  for (const e of lista.filter(x => x.nome.startsWith('velas-'))) {
    assert.equal([...botoes(e.pagina, 'grande'), ...botoes(e.pagina, 'genoa'), ...botoes(e.pagina, 'borboleta')].length, 11, `${e.nome}: os 11 botões do estado`)
  }
  assert.equal(aceso(botoes(de('velas-borboleta').pagina, 'borboleta')[0]), true)
  assert.equal(botoes(de('velas-recolhida').pagina, 'borboleta')[0].desligado, true)
  assert.match(de('velas-erro').pagina, /Velas não gravadas/)
  assert.equal(de('velas-noite').noite, true)
  // com o guia a meio as velas vêm marcadas (o caso do pedido: marcar o resto a meio da viagem)
  assert.equal(botoes(de('velas-passo-1').pagina, 'genoa').filter(aceso).length, 1)
})
