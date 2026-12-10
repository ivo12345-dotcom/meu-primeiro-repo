// Piloto: o piloto automático (Raymarine EV-100 Wheel) visto e mandado daqui, do portátil ou do telemóvel.
//
// O que se mostra é o que o PILOTO diz pela rede dele (o estado e o rumo que tem fixado), nunca o que nós
// pedimos: carrega-se em +10 e é o rumo fixado a mudar que confirma. As teclas são as do comando dele:
// −10, −1, +1, +10 e Standby. Ligar o Auto fica de propósito no comando do piloto, à roda (é lá que se
// engata o motor da roda).
//
// Quem leva as teclas ao piloto é o plugin das caixas (POST /piloto/tecla), pela caixa 1. Ele diz de
// segundo a segundo se pode mandar e, se não, porquê (arlequin.piloto.ligacao): com o piloto desligado, a
// ligação só em escuta ou a caixa calada, as teclas ficam travadas e diz-se o motivo. O comando do piloto
// funciona sempre, com ou sem este ecrã.

import { rumo, num, graus, ok, esc } from './comum.js'
import { motivo } from '../lib/erros.js'

const URL_TECLA = '/plugins/signalk-arlequin-caixas/piloto/tecla'
const TECLAS = ['-10', '-1', '+1', '+10', 'standby']
const VELHO_MS = 5000 // o piloto diz o estado de segundo a segundo: calado há mais do que isto, não se sabe
const DITO_MS = 6000 // quanto tempo fica escrito o que se pediu
const FALHA_MS = 20000 // e o que falhou

const NOMES = { standby: 'EM ESPERA', auto: 'AUTO', wind: 'VENTO', route: 'ROTA' }
const bordo = (rad) => (rad < 0 ? 'bombordo' : 'estibordo')

// O estado do piloto, se for de agora e for um dos que se conhecem; senão null.
function estadoDoPiloto (ctx) {
  const s = ctx.v('steering.autopilot.state')
  if (typeof s !== 'string' || !Object.hasOwn(NOMES, s)) return null
  return ctx.idade('steering.autopilot.state') <= VELHO_MS ? s : null
}

function oQueFaz (ctx, estado) {
  if (estado === 'standby') return '<div class="lab">governas tu · o Auto liga-se no comando do piloto, à roda</div>'
  if (estado === 'auto') {
    return `<div class="lab">rumo fixado</div><div class="vvv amarelo">${rumo(ctx.v('steering.autopilot.target.headingMagnetic'))}</div><div class="lab">da bússola do piloto (magnético)</div>`
  }
  if (estado === 'wind') {
    const a = ctx.v('steering.autopilot.target.windAngleApparent')
    const dito = ok(a) ? `${num(Math.abs(graus(a)), 0)}°<span class="unidade"> por ${bordo(a)}</span>` : '—'
    return `<div class="lab">vento fixado</div><div class="vvv amarelo">${dito}</div><div class="lab">o piloto mantém este ângulo ao vento aparente</div>`
  }
  if (estado === 'route') return '<div class="lab">a seguir a rota ativa: o rumo é o da rota</div>'
  return ''
}

export default {
  render (ctx) {
    const e = ctx.estado || {}
    const estado = estadoDoPiloto(ctx)
    const lig = ctx.v('arlequin.piloto.ligacao')
    const pode = ctx.aoVivo === true && lig?.pode === true
    const deRumo = pode && (estado === 'auto' || estado === 'wind') && !e.aMandar
    const proaDele = ctx.v('navigation.headingMagnetic')
    const leme = ctx.v('steering.rudderAngle')

    // porque é que não se pode mandar, ou porque é que as teclas de rumo estão travadas
    const porque = ctx.aoVivo !== true
      ? 'Sem ligação ao portátil: usa o comando do piloto'
      : lig?.pode !== true
        ? (typeof lig?.porque === 'string' && lig.porque.trim() ? lig.porque : 'O programa das caixas ainda não disse se pode mandar no piloto')
        : estado === 'standby'
          ? 'Em espera: as teclas de rumo só valem com o piloto em Auto ou em Vento'
          : estado === 'route'
            ? 'Em rota quem manda no rumo é a rota: para mudar à mão, Standby e Auto no comando do piloto'
            : estado === null
              ? 'O piloto não diz em que estado está'
              : ''
    const agora = Date.now()
    const dito = e.dito && agora - e.dito.em < (e.dito.erro ? FALHA_MS : DITO_MS)
      ? `<div class="${e.dito.erro ? 'perigo' : 'ok'}">${esc(e.dito.texto)}</div>`
      : ''
    const tecla = (t, texto, lado, ligada, extra = '') =>
      `<button class="acao piloto-tecla${extra}" data-acao="piloto-tecla" data-tecla="${t}"${ligada ? '' : ' disabled'}>${texto}<span>${lado}</span></button>`

    return `<div class="tile centro piloto-estado" style="flex:1;">
  <div class="lab">Piloto automático</div>
  ${estado ? `<div class="vv piloto-nome">${NOMES[estado]}</div>` : '<div class="vv piloto-nome atencao">sem leitura do piloto</div>'}
  ${oQueFaz(ctx, estado)}
  <div class="lab" style="margin-top:.6rem;">proa ${rumo(proaDele)} (mag.)${ok(leme) ? ` · leme ${num(Math.abs(graus(leme)), 0)}°${Math.round(Math.abs(graus(leme))) === 0 ? '' : ' a ' + bordo(leme)}` : ''}</div>
</div>
<div class="tile piloto-comando" style="flex:1.3;display:flex;flex-direction:column;gap:.5rem;">
  <div class="piloto-teclas">
    ${tecla('-10', '−10', 'bombordo', deRumo)}${tecla('-1', '−1', 'bombordo', deRumo)}${tecla('+1', '+1', 'estibordo', deRumo)}${tecla('+10', '+10', 'estibordo', deRumo)}
  </div>
  ${tecla('standby', 'STANDBY', 'largar o piloto: passas a governar tu', pode, ' stop piloto-standby')}
  ${porque ? `<div class="atencao">${esc(porque)}</div>` : ''}
  ${dito}
  <div class="lab">O que conta é o rumo fixado que o piloto mostra à esquerda. Se este ecrã falhar, o comando do piloto funciona sempre.</div>
</div>`
  },

  async acao (nome, dados, ctx) {
    if (nome !== 'piloto-tecla') return
    const t = dados?.tecla
    if (!TECLAS.includes(t)) return
    const e = ctx.estado
    const deRumo = t !== 'standby'
    if (deRumo && e.aMandar) return // um toque de cada vez; o Standby nunca espera
    if (deRumo) e.aMandar = true
    try {
      await ctx.pedir(URL_TECLA, { method: 'POST', body: { tecla: t } })
      e.dito = { texto: deRumo ? `${t}° pedido ao piloto` : 'Standby pedido ao piloto', erro: false, em: Date.now() }
    } catch (err) {
      e.dito = { texto: `Não seguiu: ${motivo(err, 'o programa das caixas')}`, erro: true, em: Date.now() }
    } finally {
      if (deRumo) e.aMandar = false
      ctx.refrescar?.()
    }
  }
}
