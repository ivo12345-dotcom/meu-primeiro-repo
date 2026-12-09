// Melhor rota, estado Leme (com uma rota ativa): o rumo a seguir ao leme, em grande, e contra o
// vento os dois bordos ótimos da polar e quando virar. "Novo cálculo" volta ao estado Pedir.
// (Era a página melhor.js antes da 3b-1.) A navegar (3b-2), o plano ativo por cima do rumo
// (melhor/navegar.js: a faixa, Recalcular, Terminar, a caixa da rota mudada); com o plano ativo o Leme
// fica limpo (Tarefa 8.2): sem o "Novo cálculo", só o Recalcular. (A frase "a rota ótima calcula-se no
// OpenCPN" saiu, auditoria M-40: a página calcula a rota.) Pausado sem
// rota ativa: "a rota do plano já não está ativa" (não a espera pelo rumo).

import { angulosOtimos, melhoresAngulos } from '../../lib/polar.js'
import { correcaoLeme, bordejo } from '../../lib/rumo.js'
import { barraXte } from '../../lib/desenho.js'
import { proximoWp, proa as proaDe, marcaMag, velocidade, distancia, duracao, rumo, num, graus, ok } from '../comum.js'
import { esc } from '../../lib/rota-texto.js'
import * as navegar from './navegar.js'
import { avisosTerra } from './terra.js'

const NOVO = '<button class="acao" data-acao="rota-novo">Novo cálculo</button>'

export default {
  render (ctx) {
    const wp = proximoWp(ctx)
    // a proa verdadeira, ou a magnética + a declinação (auditoria I-11)
    const pr = proaDe(ctx)
    const proa = pr?.valor ?? null
    const twd = ctx.v('environment.wind.directionTrue')
    const tws = ctx.v('environment.wind.speedTrue')
    const plano = navegar.render(ctx)
    // os avisos da rota ativos (auditoria I-24), num mosaico à parte: o rumo nunca sai do ecrã
    const avisos = navegar.avisosRota(ctx)
    // o que pede uma ação do Ivo em relação a terra (F3b item 1: o relógio, o «cheguei bem» por entregar, a quem se
    // desistiu de entregar, o plano que terra tem e não é o ativo): outro mosaico, antes dos avisos da rota
    const terra = avisosTerra(ctx)
    // com o plano ativo (Tarefa 8.2), só o Recalcular da faixa: sem o "Novo cálculo"
    const comPlano = !!navegar.planoAberto(ctx)
    if (!wp.ativo) {
      // acabou de se ativar, ou o SignalK ainda não mandou o rumo ao próximo ponto; em pausa sem rota
      // ativa, a rota do plano já não está ativa (não se espera rumo nenhum)
      const nome = ctx.v('navigation.course.activeRoute')?.name
      const titulo = ctx.estado?.ativada ? 'Rota ativada' : nome ? 'Rota ativa' : 'Sem rota ativa'
      const explica = navegar.pausado(ctx) && !nome
        ? 'a rota do plano já não está ativa: Continuar volta a ativá-la.'
        : 'À espera do rumo do SignalK (o OpenCPN mostra a rota ativa). Aqui aparece o rumo a seguir ao leme.'
      return `<div class="col rolar" data-rolar="leme-unica" style="flex:1;">${plano}${terra}${avisos}<div class="tile centro" style="flex:1;"><div class="vv">${titulo}</div>
${nome ? `<div class="v" style="margin-top:.4rem;">${esc(nome)}</div>` : ''}
<div style="font-size:1.3rem;max-width:40rem;margin:.6rem 0;">${explica}</div>
${ctx.estado?.msgAtivar ? `<div class="lab" style="max-width:40rem;">${esc(ctx.estado.msgAtivar)}</div>` : ''}
${comPlano ? '' : `<div class="acoes">${NOVO}</div>`}</div></div>`
    }
    let alvo = wp.rumoWp
    let bordos = ''
    if (ctx.polar && ok(twd) && ok(tws) && ok(wp.rumoWp)) {
      const ang = angulosOtimos(ctx.polar, tws)
      // o que o mostrador do vento mostra na bolina ótima (o que o piloto segura); com vento fraco a polar não sabe
      const noMostrador = melhoresAngulos(ctx.polar, tws)?.bolina.aparente
      const b = bordejo({ rumoWp: wp.rumoWp, direcaoVento: twd, anguloBolina: ang.bolina, proa })
      if (b.contraVento) {
        const atual = b.bordoAtual === 'BB' ? b.amuraBB : b.amuraEB
        const outro = b.bordoAtual === 'BB' ? b.amuraEB : b.amuraBB
        alvo = b.virar ? outro : atual
        bordos = `<div class="tile ${b.virar ? 'perigo' : ''}" style="font-size:1.3rem;">
<div class="lab">WP contra o vento · bolina ótima ${num(graus(ang.bolina), 0)}° do vento real${ok(noMostrador) ? ` · ${num(graus(noMostrador), 0)}° no mostrador` : ''}</div>
<div class="linha"><span>Amurado a EB: <b>${rumo(b.amuraEB)}</b></span><span>Amurado a BB: <b>${rumo(b.amuraBB)}</b></span></div>
<div class="vv" style="margin-top:.3rem;">${b.virar ? 'VIRA AGORA — chegaste à layline' : `Continua amurado a ${b.bordoAtual}; vira na layline`}</div></div>`
      }
    }
    const c = correcaoLeme(alvo, proa)
    const grande = !c ? '—'
      : c.lado === null ? '<span class="ok">✓ no rumo</span>'
        : c.lado === 'BB' ? `<span class="bb-txt">◀ ${c.graus}° BB</span>` : `<span class="eb-txt">${c.graus}° EB ▶</span>`
    return `<div class="col" style="flex:1.3;">
${plano}
<div class="tile centro rumo-tile">
  <div class="lab rumo-lab">Rumo a seguir</div>
  <div class="vvv rumo-valor">${rumo(alvo)}</div>
  <div class="vvv rumo-corr">${grande}</div>
  <div class="rumo-proa">proa atual ${rumo(proa)}${marcaMag(pr)}</div>
</div>
${bordos}
</div>
<div class="col estica rolar" data-rolar="leme-dir">
${terra}${avisos}<div class="tile"><div class="lab">${esc(wp.nome)}</div><div class="vv">${distancia(wp.dist)} MN · ${duracao(wp.ttg)}</div><div class="lab">rumo direto ${rumo(wp.rumoWp)}</div></div>
<div class="tile"><div class="lab">XTE ${ok(wp.xte) ? `${distancia(Math.abs(wp.xte), 2)} MN ${wp.xte > 0 ? 'EB' : 'BB'}` : '—'}</div>${barraXte(wp.xte)}</div>
<div class="tile"><div class="lab">VMG ao WP</div><div class="vv">${velocidade(wp.vmg)} nós</div></div>
<div class="tile"><div class="lab">Vento real</div><div class="vv">${velocidade(tws)} nós de ${rumo(twd)}</div></div>
${comPlano ? '' : `<div class="tile" style="flex:0 0 auto;">${NOVO}</div>`}
</div>`
  }
}
