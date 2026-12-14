// Página Diário: o botão "Perguntar" (falar com o barco). Usa a mesma caixa de texto das notas.
import test from 'node:test'
import assert from 'node:assert/strict'
import diario from '../public/paginas/diario.js'

function contexto (respostas = {}) {
  const pedidos = []
  const ctx = {
    estado: { em: Date.now(), iaEm: Date.now(), entradas: [], ia: { modelos: {} } },
    agora: Date.parse('2026-12-13T16:00:00Z'),
    desenhos: 0,
    refrescar () { this.desenhos++ },
    logbook: async () => { throw new Error('não era para gravar pelo botão das notas') },
    pedir: async (url, o = {}) => {
      pedidos.push([o.method || 'GET', url, o.body])
      const r = respostas[`${o.method || 'GET'} ${url}`]
      if (r instanceof Error) throw r
      return r ?? {}
    }
  }
  return { ctx, pedidos }
}

test('a página tem o botão Perguntar ao lado do Gravar', () => {
  const { ctx } = contexto()
  const html = diario.render(ctx)
  assert.match(html, /data-acao="perguntar"[^>]*>Perguntar</)
  assert.match(html, /data-acao="nota"[^>]*>Gravar</)
})

test('Perguntar: manda o que está escrito ao barco, limpa a caixa e mostra a pergunta e a resposta', async () => {
  const { ctx, pedidos } = contexto({ 'POST /plugins/arlequin-ecra/falar': { ok: true, resposta: 'O motor tem 1401,9 horas.' } })
  ctx.estado.nota = 'Quantas horas tem o motor?'
  await diario.acao('perguntar', {}, ctx)
  assert.deepEqual(pedidos.find(p => p[0] === 'POST'), ['POST', '/plugins/arlequin-ecra/falar', { texto: 'Quantas horas tem o motor?' }])
  assert.equal(ctx.estado.nota, '')
  const html = diario.render(ctx)
  assert.match(html, /Quantas horas tem o motor\?/)
  assert.match(html, /O motor tem 1401,9 horas\./)
  assert.doesNotMatch(html, /a pensar/)
})

test('enquanto o barco pensa, a página diz que está a pensar (a primeira resposta demora cerca de um minuto)', async () => {
  let soltar
  const { ctx } = contexto()
  ctx.pedir = (url) => (url.endsWith('/falar') ? new Promise((resolve) => { soltar = resolve }) : Promise.resolve({}))
  ctx.estado.nota = 'olá'
  const aCorrer = diario.acao('perguntar', {}, ctx)
  assert.match(diario.render(ctx), /a pensar/)
  soltar({ ok: true, resposta: 'Olá.' })
  await aCorrer
  assert.doesNotMatch(diario.render(ctx), /a pensar/)
})

test('"tira a rota": aparece o botão de confirmar; só ao carregar nele é que a rota é tirada', async () => {
  const { ctx, pedidos } = contexto({ 'POST /plugins/arlequin-ecra/falar': { ok: true, resposta: 'Queres que eu tire a rota ativa?', confirmar: 'tirar_rota' } })
  ctx.estado.nota = 'tira a rota'
  await diario.acao('perguntar', {}, ctx)
  assert.ok(!pedidos.some(p => p[0] === 'DELETE'))
  assert.match(diario.render(ctx), /data-acao="confirmar-ordem"[^>]*data-ordem="tirar_rota"/)
  await diario.acao('confirmar-ordem', { ordem: 'tirar_rota' }, ctx)
  assert.deepEqual(pedidos.find(p => p[0] === 'DELETE'), ['DELETE', '/signalk/v2/api/vessels/self/navigation/course', undefined])
  const html = diario.render(ctx)
  assert.match(html, /Rota tirada/)
  assert.doesNotMatch(html, /data-acao="confirmar-ordem"/)
})

test('se o barco não responde, a página diz porquê e a pergunta volta para a caixa', async () => {
  const { ctx } = contexto({ 'POST /plugins/arlequin-ecra/falar': Object.assign(new Error('o modelo de linguagem do portátil (Ollama) não responde'), { status: 502 }) })
  ctx.estado.nota = 'quanto gasóleo gastei?'
  await diario.acao('perguntar', {}, ctx)
  assert.match(diario.render(ctx), /Não respondeu/)
  assert.equal(ctx.estado.nota, 'quanto gasóleo gastei?')
})

test('uma resposta com letras de HTML não parte a página', async () => {
  const { ctx } = contexto({ 'POST /plugins/arlequin-ecra/falar': { ok: true, resposta: '<b>olá</b>' } })
  ctx.estado.nota = '<i>x</i>'
  await diario.acao('perguntar', {}, ctx)
  const html = diario.render(ctx)
  assert.doesNotMatch(html, /<b>olá<\/b>|<i>x<\/i>/)
})

test('a segunda pergunta leva a conversa anterior, para o barco saber do que se está a falar', async () => {
  const { ctx, pedidos } = contexto({ 'POST /plugins/arlequin-ecra/falar': { ok: true, resposta: 'De 200 em 200 horas.' } })
  ctx.estado.nota = 'A manutenção do óleo e filtro'
  await diario.acao('perguntar', {}, ctx)
  ctx.estado.nota = 'Quando é que tenho de fazer?'
  await diario.acao('perguntar', {}, ctx)
  const segundo = pedidos.filter(p => p[0] === 'POST')[1][2]
  assert.deepEqual(segundo, { texto: 'Quando é que tenho de fazer?', anteriores: [{ eu: 'A manutenção do óleo e filtro', ela: 'De 200 em 200 horas.' }] })
})

test('os botões Gravar e Perguntar não ficam cortados num ecrã estreito: a linha parte-se', () => {
  const { ctx } = contexto()
  assert.match(diario.render(ctx), /flex-wrap:wrap[^>]*><input type="text" id="nota"/)
})
