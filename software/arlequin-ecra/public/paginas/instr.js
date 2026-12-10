// Instrumentos: vento grande com VMG, polar com o desempenho, a velocidade do GPS em grande (com o rumo
// no fundo e a velocidade na água), proa, fundo, adorno, abatimento, barómetro com tendência, corrente e
// cabine. A velocidade na água é a da roda do log: sem sinal dela fica um traço e o porquê
// (arlequin.caixas.log.estado), e o vento real e o VMG dizem quando são feitos pelo GPS.
// A bússola: o sensor de movimento acerta-a sozinho, com o barco a rodar. O bloco da proa diz em que ponto
// vai (a confiança do sensor, de 0 a 3) e, a partir de 2, dá o botão para guardar o acerto na caixa (o
// plugin das caixas só responde "guardado" quando o sensor confirma): sem o guardar, perde-se ao desligar
// o cabo. Com o piloto ligado à nossa rede, a proa é a da bússola dele e a da caixa fica de reserva: o
// bloco di-lo (arlequin.caixas.proaPor).

import { mostradorVento, polarSvg } from '../lib/desenho.js'
import { percentagem, velocidadeAlvo, melhoresAngulos } from '../lib/polar.js'
import { ventoTexto, proa, marcaMag, velocidade, num, rumo, rumoNoFundo, percPolar, anguloBordo, graus, nos, ok, esc } from './comum.js'
import { hpa, celsius, hora } from '../lib/formato.js'
import { motivo } from '../lib/erros.js'

const URL_BUSSOLA = '/plugins/signalk-arlequin-caixas/bussola/guardar'

// A bússola do sensor: em que ponto vai o acerto, o botão de o guardar e o que o último pedido deu.
function bussola (ctx) {
  const e = ctx.estado || {}
  const n = ctx.v('arlequin.caixas.atitude.estado')
  const guardado = ctx.v('arlequin.caixas.bussola.guardadoEm')
  // com o piloto ligado à nossa rede, a proa do ecrã é a da bússola dele; a da caixa fica de reserva
  const doPiloto = ctx.v('arlequin.caixas.proaPor') === 'piloto'
  const dito = (doPiloto ? 'proa pela bússola do piloto · reserva: ' : '') + (!ok(n)
    ? 'bússola: sem leitura do sensor'
    : n < 1
      ? `bússola por acertar (${n} de 3): dá duas voltas lentas com o barco`
      : n < 2
        ? `bússola a acertar (${n} de 3): continua a rodar devagar`
        : `bússola acertada (${n} de 3)${typeof guardado === 'string' ? ` · acerto guardado às ${hora(guardado)}` : ''}`).replace(/^bússola/, doPiloto ? 'bússola da caixa' : 'bússola')
  const botao = !(ok(n) && n >= 2)
    ? ''
    : e.aGuardarBussola
      ? '<div class="acoes"><button class="acao" data-acao="guardar-bussola" disabled>A guardar…</button></div>'
      : '<div class="acoes"><button class="acao" data-acao="guardar-bussola">Guardar o acerto</button></div>'
  const dado = e.bussola ? `<div class="${e.bussola.erro ? 'perigo' : 'ok'}">${esc(e.bussola.texto)}</div>` : ''
  return `<div class="lab">${dito}</div>${botao}${dado}`
}

export default {
  render (ctx) {
    const w = ventoTexto(ctx)
    const twa = ctx.v('environment.wind.angleTrueWater')
    const tws = ctx.v('environment.wind.speedTrue')
    const stw = ctx.v('navigation.speedThroughWater')
    const sog = ctx.v('navigation.speedOverGround')
    const cog = ctx.v('navigation.courseOverGroundTrue')
    const semSinal = ctx.v('arlequin.caixas.log.estado') === 'sem-sinal'
    // o vento real ou a direção dele feitos com o GPS (a roda não conta, ou a bússola ainda não é de fiar)
    const realPeloGps = ctx.v('arlequin.caixas.vento.realPor') === 'gps' || ctx.v('arlequin.caixas.vento.direcaoPor') === 'gps'
    const alvo = ctx.polar && ok(twa) && ok(tws) ? velocidadeAlvo(ctx.polar, twa, tws) : null
    const perc = ctx.polar ? percentagem(ctx.polar, stw, twa, tws) : null
    // o VMG pela velocidade na água; sem ela (a roda sem sinal), pela do GPS, e diz-se
    const vmgPeloGps = !ok(stw) && ok(sog)
    const doBarco = ok(stw) ? stw : ok(sog) ? sog : null
    const vmg = ok(doBarco) && ok(twa) ? doBarco * Math.cos(twa) : null
    const marcaGps = vmgPeloGps && ok(vmg) ? ' (pelo GPS)' : ''
    // os melhores ângulos ao vento (09/12, com o piloto): o real e o que o mostrador mostra nesse ângulo
    const melhor = ctx.polar && ok(tws) ? melhoresAngulos(ctx.polar, tws) : null
    const g0 = (r) => num(Math.abs(graus(r)), 0) + '°'
    const linhaMelhor = !ctx.polar || !ok(tws) ? ''
      : !melhor ? `<div class="lab">vento fraco (menos de ${num(ctx.polar.tws[0], 0)} nós): a polar não dá o melhor ângulo</div>`
        : `<div class="lab">melhor bolina <b>${g0(melhor.bolina.real)}</b> ao vento real · <b>${g0(melhor.bolina.aparente)}</b> no mostrador</div>
  <div class="lab">melhor popa <b>${g0(melhor.popa.real)}</b> ao vento real · <b>${g0(melhor.popa.aparente)}</b> no mostrador</div>`
    const roll = ctx.v('navigation.attitude')?.roll
    const cur = ctx.v('environment.current')
    const p = ctx.v('environment.outside.pressure')
    const t = ctx.baro
    const tend = !t ? 'a medir (3 h)' : `${t.sentido === 'sobe' ? '▲' : t.sentido === 'desce' ? '▼' : '▬'} ${num(Math.abs(t.hpa3h), 1)} hPa/3 h`
    const tIn = ctx.v('environment.inside.temperature')
    const hIn = ctx.v('environment.inside.relativeHumidity')
    const pr = proa(ctx)
    return `<div class="tile centro" style="flex:1.15;">
  <div style="width:min(30rem,90%);aspect-ratio:1;">${mostradorVento(ctx.v('environment.wind.angleApparent'), twa)}</div>
  <div class="vv">${w.aparente}</div><div class="lab">aparente</div>
  <div class="azul" style="font-size:1.2rem;margin-top:.3rem;">${w.real}${realPeloGps ? ' (pelo GPS)' : ''} · TWA ${ok(twa) ? num(Math.abs(graus(twa)), 0) + '°' : '—'}</div>
  <div style="font-size:1.2rem;margin-top:.2rem;">${ok(vmg) && vmg < 0 ? `VMG a favor do vento ${velocidade(-vmg)} nós` : `VMG ao vento ${velocidade(vmg)} nós`}${marcaGps}</div>
</div>
<div class="tile" style="flex:1;display:flex;flex-direction:column;">
  <div class="lab">Polar do Arlequin · vento real ${velocidade(tws, 0)} nós (estimada)</div>
  <div style="flex:1;min-height:0;">${polarSvg(ctx.polar, ok(tws) ? nos(tws) : 10, { twa, v: ok(alvo) ? nos(alvo) : null }, { twa, v: ok(stw) ? nos(stw) : null })}</div>
  <div class="lab"><span class="amarelo">●</span> alvo ${velocidade(alvo)} nós · ○ real ${velocidade(stw)} nós · ${ctx.amarradoEmPorto === true ? percPolar(perc, true) : percPolar(perc) + ' da polar'}</div>
  ${linhaMelhor}
</div>
<div class="col estica" style="flex:1;">
  <div class="tile"><div class="lab">Velocidade no fundo (GPS)</div><div class="vvv amarelo">${velocidade(sog)}<span class="unidade"> nós</span></div>
    <div class="lab">rumo no fundo ${rumoNoFundo(cog, sog)} · na água ${semSinal ? '— · <span class="atencao">roda sem sinal</span>' : velocidade(stw) + ' nós'}</div></div>
  <div class="tile"><div class="lab">Proa${marcaMag(pr)} · fundo</div><div class="vv">${rumo(pr?.valor)} · ${num(ctx.v('environment.depth.belowTransducer'), 0)} m</div>
    <div class="lab">adorno ${ok(roll) ? anguloBordo(roll) : '—'} · abatimento ${anguloBordo(ctx.v('navigation.leewayAngle'))}</div>
    ${bussola(ctx)}</div>
  <div class="tile"><div class="lab">Barómetro · corrente</div><div class="vv" style="font-size:1.6rem;">${p ? num(hpa(p), 0) : '—'} hPa</div><div>${tend}</div>
    <div class="azul">corrente ${ok(cur?.drift) ? velocidade(cur.drift) + ' nós → ' + rumo(cur.setTrue) : '—'}</div>
    <div class="lab">cabine ${ok(tIn) ? num(celsius(tIn), 0) + ' °C' : '—'} · ${ok(hIn) ? num(hIn * 100, 0) + ' %' : '—'}</div></div>
</div>`
  },
  async acao (nome, dados, ctx) {
    if (nome !== 'guardar-bussola') return
    const e = ctx.estado
    if (e.aGuardarBussola) return
    e.aGuardarBussola = true
    e.bussola = null
    try {
      const r = await ctx.pedir(URL_BUSSOLA, { method: 'POST' })
      e.bussola = { texto: r?.texto || 'Acerto da bússola guardado na caixa', erro: false }
    } catch (err) {
      // o plugin diz o porquê (409: a bússola por acertar, o sensor não gravou…); o resto é não ter chegado lá
      const m = motivo(err, 'o programa das caixas')
      e.bussola = { texto: err?.status === 409 ? m : `O acerto não ficou guardado: ${m}`, erro: true }
    } finally {
      e.aGuardarBussola = false
    }
  }
}
