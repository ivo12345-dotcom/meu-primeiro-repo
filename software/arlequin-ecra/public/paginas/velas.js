// Velas: o estado atual das velas — a grande e a genoa em rizos e a borboleta —, que só o Ivo sabe e fica
// gravado na caixa negra para a AI, e recolher velas sem piloto, passo a passo. Motor ligado → aproar ao vento
// (rumo alvo = direção do vento real) → recolher → terminar. Tudo no diário.
//
// O estado vem PRIMEIRO e em grande (pedido do Ivo, 06/12/2026: o guia metia-se à frente e, a meio da viagem,
// não o deixava marcar o resto). A coluna do estado não rola nem encolhe: os botões dela estão sempre todos no
// ecrã, com o guia parado ou a meio. O guia fica na segunda coluna (por baixo no telemóvel ao alto: .velas-pag
// no estilo.css) e rola se não couber.

import { correcaoLeme, rumoAproar } from '../lib/rumo.js'
import { rumo, velocidade, esc, proa as proaDe, marcaMag, motorEstado } from './comum.js'
import { motivo } from '../lib/erros.js'

const PASSOS = ['Liga o motor', 'Aproa ao vento', 'Recolhe as velas', 'Terminado']

const URL_VELAS = '/plugins/signalk-arlequin-caixanegra/velas'
// [o valor que vai para a caixa negra, o que se lê no botão]; −1: a vela recolhida
const GRANDE = [[0, 'Inteira'], [1, '1 rizo'], [2, '2 rizos'], [3, '3 rizos'], [-1, 'Arriada']]
// a genoa em rizos (as 3 bolinhas que ela tem a marcá-los), já não em percentagem
const GENOA = [[0, 'Toda'], [1, '1 rizo'], [2, '2 rizos'], [3, '3 rizos'], [-1, 'Enrolada']]
// de quem é a mensagem da página (estado.msgDe): a do estado das velas diz-se junto aos botões dele; as outras
// (o que o guia grava no diário) dizem-se no guia
const DE_VELAS = 'velas'

function estadoVelas (ctx) {
  const e = ctx.estado
  const grande = ctx.v('sails.grande.rizos')
  const genoa = ctx.v('sails.genoa.rizos')
  const opcoes = (acao, lista, atual) => lista
    .map(([v, t]) => `<button class="acao${v === atual ? ' go' : ''}" data-acao="${acao}" data-valor="${v}">${t}</button>`)
    .join('')
  // a borboleta só vale com as duas velas em cima: com uma recolhida o botão fica apagado e sem efeito (a caixa
  // negra também a recusa, e desliga-a sozinha: signalk-arlequin-caixanegra/lib/velas.js)
  const recolhida = grande === -1 || genoa === -1
  const borboleta = ctx.v('sails.borboleta') === true && !recolhida
  const nota = e.msg && e.msgDe === DE_VELAS
    ? `<div class="velas-nota perigo">${esc(e.msg)}</div>`
    : `<div class="velas-nota">${recolhida
      ? 'Só com a grande e a genoa em cima.'
      : borboleta
        ? 'Desliga-se sozinha ao recolher uma vela, ou com o vento à frente dos 110° durante 2 min.'
        : 'Vento pela popa: a grande num bordo e a genoa no outro.'}</div>`
  return `<div class="col velas-estado">
<div class="tile velas-vela"><div class="lab velas-nome">Grande</div><div class="velas-opcoes">${opcoes('grande', GRANDE, grande)}</div></div>
<div class="tile velas-vela"><div class="lab velas-nome">Genoa</div><div class="velas-opcoes">${opcoes('genoa', GENOA, genoa)}</div></div>
<div class="tile velas-borb"><button class="acao velas-borboleta${borboleta ? ' go' : ''}" data-acao="borboleta" data-valor="${!borboleta}"${recolhida ? ' disabled' : ''}>Borboleta${borboleta ? ' ✓' : ''}</button>${nota}</div>
</div>`
}

export default {
  render (ctx) {
    const e = ctx.estado
    const passo = e.passo ?? -1
    const estadoMotor = motorEstado(ctx) // null: sem leitura (auditoria I-23, contrato C11)
    const motor = estadoMotor === true
    const twd = ctx.v('environment.wind.directionTrue')
    const pr = proaDe(ctx)
    const proa = pr?.valor ?? null
    const alvo = rumoAproar(twd)
    const c = correcaoLeme(alvo, proa)
    const aproado = c && c.graus <= 10
    if (passo === 0 && motor) e.passo = 1 // o motor ligou: avança sozinho
    const p = e.passo ?? -1

    const lista = PASSOS.map((t, i) => `<div class="passo ${i < p ? 'feito' : ''} ${i === p ? 'atual' : ''}"><span class="n">${i < p ? '✓' : i + 1}</span><span>${t}${i === 0 && p === 0 ? (estadoMotor === null ? ' — sem leitura do motor' : ' — à espera das rotações') : ''}</span></div>`).join('')
    // o passo atual: na coluna do guia (mais estreita do que a página) as letras do rumo acompanham a altura do
    // cartão, como as do Leme (.rumo-tile), em vez de saírem dele
    const guia = p === 0
      ? `<div class="tile centro velas-passo"><div class="velas-titulo">Liga o motor</div><div class="velas-texto">${motor ? '<span class="ok">Motor ligado ✓</span>' : estadoMotor === null ? '<span class="lab">sem leitura do motor: confirma-o no painel do motor</span>' : 'à espera das rotações do motor…'}</div></div>`
      : p === 1
        ? `<div class="tile centro rumo-tile"><div class="lab rumo-lab">Aproa ao vento: rumo</div><div class="vvv rumo-valor">${rumo(alvo)}</div>
<div class="vvv rumo-corr">${!c ? '—' : aproado ? '<span class="ok">✓ aproado</span>' : c.lado === 'BB' ? `◀ ${c.graus}° BB` : `${c.graus}° EB ▶`}</div>
<div class="rumo-proa">proa ${rumo(proa)}${marcaMag(pr)} · vento real ${velocidade(ctx.v('environment.wind.speedTrue'))} nós</div></div>`
        : p === 2
          ? '<div class="tile centro velas-passo"><div class="velas-titulo">Mantém aproado e recolhe as velas.</div><div class="velas-texto">Quando acabares, carrega em "Velas recolhidas".</div></div>'
          : p === 3
            ? '<div class="tile centro velas-passo"><div class="velas-titulo ok">Velas recolhidas.</div><div class="lab">Ficou registado no diário.</div></div>'
            : `<div class="tile centro velas-passo"><div class="velas-titulo">Recolher velas</div><div class="velas-texto">Sem piloto: o ecrã guia-te. Liga o motor, aproa ao vento com o rumo indicado e recolhe. Cada passo fica no diário.</div>
${!motor ? '' : '<div class="ok">Motor já está ligado.</div>'}</div>`
    const botoes = p === -1 || p === 3
      ? '<button class="acao go" data-acao="comecar">Começar</button>'
      : `${p === 1 ? `<button class="acao go" data-acao="aproado" ${aproado ? '' : 'style="opacity:.6"'}>Estou aproado</button>` : ''}${p === 2 ? '<button class="acao go" data-acao="recolhidas">Velas recolhidas</button>' : ''}<button class="acao stop" data-acao="cancelar">Cancelar</button>`
    const msgGuia = e.msg && e.msgDe !== DE_VELAS ? `<div class="tile ${e.msgErro ? 'perigo' : 'lab'}">${esc(e.msg)}</div>` : ''
    return `<div class="velas-pag">${estadoVelas(ctx)}
<div class="col velas-guia rolar" data-rolar="velas-guia">${guia}<div class="tile">${lista}</div>${msgGuia}<div class="acoes">${botoes}</div></div></div>`
  },
  async acao (nome, dados, ctx) {
    const e = ctx.estado
    if (nome === 'grande' || nome === 'genoa' || nome === 'borboleta') {
      const body = nome === 'grande'
        ? { grandeRizos: Number(dados.valor) }
        : nome === 'genoa' ? { genoaRizos: Number(dados.valor) } : { borboleta: dados.valor === 'true' }
      try {
        await ctx.pedir(URL_VELAS, { method: 'POST', body })
        e.msg = null
      } catch (err) {
        e.msg = `Velas não gravadas: ${motivo(err, 'a caixa negra')}`
        e.msgErro = true
        e.msgDe = DE_VELAS
      }
      return
    }
    const registar = async (t) => {
      e.msgDe = null
      try { await ctx.logbook(t, 'navigation'); e.msg = `Diário: ${t}`; e.msgErro = false } catch (err) { e.msg = `Diário não gravou: ${motivo(err, 'o diário')}`; e.msgErro = true }
    }
    if (nome === 'comecar') { e.passo = 0; await registar('Início de recolher velas') }
    if (nome === 'aproado') { const pr = proaDe(ctx); e.passo = 2; await registar(`Aproado ao vento (${rumo(pr?.valor)}${marcaMag(pr)})`) }
    if (nome === 'recolhidas') { e.passo = 3; await registar('Velas recolhidas') }
    if (nome === 'cancelar') { e.passo = -1; await registar('Recolher velas cancelado') }
  }
}
