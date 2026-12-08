// Carta: no Pi o OpenCPN ocupa os 58% da esquerda e esta página é o painel.
// Com ?demo mostra onde fica a carta do OpenCPN, para testar no portátil.
//
// Sem o OpenCPN ao lado (o portátil e o telemóvel; pedido do Ivo de 05/12/2026: "mete a nossa costa, a
// linha costeira e alguns perigos com siglas, para ficar mais parecido possível ao original"), a página
// desenha a nossa carta (lib/carta.js) nesse lugar: a costa, os baixios e separadores que conhecemos, os
// portos, a rota do plano ativo, o AIS e o barco, com + e − para o zoom. Sabe-se que o OpenCPN está ao
// lado pela resposta do plugin do ecrã ao pedido das janelas (ctx.opencpn: true quando o comando do Pi
// correu, false no portátil, null enquanto não se sabe); com ele ao lado a nossa carta não se desenha.

import { mostradorVento } from '../lib/desenho.js'
import { percentagem } from '../lib/polar.js'
import { ZOOMS, ZOOM_PADRAO, CASA, zoomValido, mudarZoom, pedido, precisaPedir, endereco, desenharCarta } from '../lib/carta.js'
import { tile, ventoTexto, tileGasoleo, motorResumo, linhaAlvo, proximoWp, proa, marcaMag, velocidade, distancia, duracao, num, rumo, rumoNoFundo, percPolar, anguloBordo, ok, esc } from './comum.js'

const CHAVE_ZOOM = 'arlequin.carta.zoom'
const TENTAR_MS = 10000 // depois de uma falha, a carta pede-se outra vez daqui a 10 s
const GPS_VELHO_MS = 30000
const FONTE = 'Costa e marcas: © OpenStreetMap. Baixios aproximados, sem sondas: não substitui a carta oficial.'

const zoomDe = (ctx) => zoomValido(typeof ctx.guardado === 'function' ? ctx.guardado(CHAVE_ZOOM, ZOOM_PADRAO) : ZOOM_PADRAO)

// O barco para a carta: a posição do GPS, a proa (a verdadeira, ou a da bússola com a declinação) e o rumo no fundo.
function barcoDe (ctx) {
  const pos = ctx.v('navigation.position')
  if (!ok(pos?.latitude) || !ok(pos?.longitude)) return null
  return { lat: pos.latitude, lon: pos.longitude, proa: proa(ctx)?.valor ?? null, cog: ctx.v('navigation.courseOverGroundTrue'), sog: ctx.v('navigation.speedOverGround') }
}

// Pede a carta ao plugin da rota quando é preciso (lib/carta.js, precisaPedir): um pedido de cada vez;
// depois de uma falha espera 10 s. Quando chega (ou falha), o ecrã desenha logo.
function atualizar (ctx, centro, zoom) {
  const e = ctx.estado
  if (typeof ctx.pedir !== 'function' || e.aPedir) return
  const agora = Date.now()
  if (e.falha && agora - e.falha.em < TENTAR_MS) return
  if (!precisaPedir({ dados: e.dados, centro, zoom, ecra: ctx.ecra, agora })) return
  const p = pedido({ centro, zoom, ecra: ctx.ecra })
  e.aPedir = true
  let resposta
  try { resposta = Promise.resolve(ctx.pedir(endereco(p))) } catch (err) { resposta = Promise.reject(err) }
  resposta
    .then((r) => { e.dados = { ...r, zoom, centro, em: Date.now() }; e.falha = null })
    .catch((err) => { e.falha = { texto: String(err?.message ?? err), em: Date.now() } })
    .then(() => { e.aPedir = false; ctx.refrescar?.() })
}

// A nossa carta, no lugar da do OpenCPN: o desenho, o aviso de que não é a oficial e os botões do zoom.
function nossaCarta (ctx) {
  const e = ctx.estado
  const zoom = zoomDe(ctx)
  const barco = barcoDe(ctx)
  // o centro: o barco; sem GPS, a última posição que a carta teve; sem nenhuma, Oeiras
  const centro = barco ? { lat: barco.lat, lon: barco.lon } : e.centro || { lat: CASA.lat, lon: CASA.lon }
  if (barco) e.centro = centro
  atualizar(ctx, centro, zoom)
  const notas = []
  if (!barco) notas.push(`<div class="carta-nota">Sem posição do GPS: ${e.centro ? 'carta na última posição conhecida' : `carta centrada em ${CASA.nome}`}</div>`)
  else if (typeof ctx.idade === 'function' && ctx.idade('navigation.position') > GPS_VELHO_MS) notas.push('<div class="carta-nota">GPS sem novas: o barco está na última posição recebida</div>')
  if (e.falha) notas.push(`<div class="carta-nota falha">Sem carta: ${esc(e.falha.texto)}</div>`)
  else if (!e.dados) notas.push('<div class="carta-nota">A carregar a carta…</div>')
  const i = ZOOMS.indexOf(zoom)
  return `<div class="carta-nossa">${desenharCarta({ dados: e.dados, centro, zoom, ecra: ctx.ecra, barco, alvos: ctx.alvos })}
<div class="carta-avisos"><div class="carta-fonte">${esc(typeof e.dados?.fonte === 'string' ? e.dados.fonte : FONTE)}</div>${notas.join('')}</div>
<div class="carta-zoom"><button class="acao" data-acao="carta-menos"${i <= 0 ? ' disabled' : ''} title="Afastar">−</button><button class="acao" data-acao="carta-mais"${i >= ZOOMS.length - 1 ? ' disabled' : ''} title="Aproximar">+</button></div>
</div>`
}

export default {
  // ao entrar, a carta pede-se outra vez (a rota do plano ativo pode ter mudado noutra página)
  aoEntrar (ctx) {
    if (ctx.estado?.dados) ctx.estado.dados = { ...ctx.estado.dados, em: 0 }
  },
  acao (acao, dados, ctx) {
    if ((acao === 'carta-mais' || acao === 'carta-menos') && typeof ctx.guardar === 'function') ctx.guardar(CHAVE_ZOOM, mudarZoom(zoomDe(ctx), acao === 'carta-mais' ? 1 : -1))
  },
  render (ctx) {
    const w = ventoTexto(ctx)
    const stw = ctx.v('navigation.speedThroughWater')
    const perc = ctx.polar ? percentagem(ctx.polar, stw, ctx.v('environment.wind.angleTrueWater'), ctx.v('environment.wind.speedTrue')) : null
    const m = motorResumo(ctx)
    const wp = proximoWp(ctx)
    const alvos = ctx.alvos.slice(0, 2)
    const pr = proa(ctx)
    const xteTxt = ok(wp.xte) ? `XTE ${distancia(Math.abs(wp.xte), 2)} MN ${wp.xte > 0 ? 'EB' : 'BB'}` : ''
    const painel = `<div class="col estica">
<div class="tile" style="flex-direction:row;align-items:center;justify-content:flex-start;gap:.8rem;">
  <div style="width:8rem;height:8rem;flex:none;">${mostradorVento(ctx.v('environment.wind.angleApparent'), ctx.v('environment.wind.angleTrueWater'))}</div>
  <div style="flex:1;"><div class="lab">Vento aparente</div><div class="vv">${w.aparente}</div><div class="azul">${w.real}</div></div>
</div>
<div class="g3">
  ${tile(`Proa${marcaMag(pr)}`, rumo(pr?.valor))}
  ${tile('COG · SOG', `${rumoNoFundo(ctx.v('navigation.courseOverGroundTrue'), ctx.v('navigation.speedOverGround'))} · ${velocidade(ctx.v('navigation.speedOverGround'))}`)}
  ${tile('Fundo', `${num(ctx.v('environment.depth.belowTransducer'), 0)} m`)}
  ${tile('Vel. água', `${velocidade(stw)} nós`)}
  ${tile('Polar', `<span class="amarelo">${percPolar(perc, ctx.amarradoEmPorto === true)}</span>`)}
  ${tile('Abatim.', `<span class="amarelo">${anguloBordo(ctx.v('navigation.leewayAngle'))}</span>`)}
</div>
<div class="tile"><div class="linha"><span class="lab">${wp.ativo ? esc(wp.nome) : 'Sem rota ativa'}</span><span>${wp.ativo ? `${distancia(wp.dist)} MN · ${duracao(wp.ttg)}` : ''}</span></div><div class="lab">${xteTxt}</div></div>
<div class="tile"><div class="linha"><span class="lab">AIS</span><span class="lab">CPA · TCPA</span></div>${alvos.length ? alvos.map(linhaAlvo).join('') : '<div class="lab">sem alvos</div>'}</div>
<div class="tile"><div class="linha"><span class="lab">Motor</span>${m.estado}</div><div class="lab">${m.detalhe}</div></div>
${tileGasoleo(ctx)}
</div>`
    const cartaDemo = ctx.demo ? '<div class="carta-demo">Carta do OpenCPN<br>(no Pi, 58% do ecrã)</div>' : ''
    // a nossa carta só sem o OpenCPN ao lado (e fora da demonstração, que mostra o lugar dele)
    if (!ctx.demo && ctx.opencpn === false) return `<div class="carta-pag">${nossaCarta(ctx)}${painel}</div>`
    return cartaDemo + painel
  }
}
