// Piloto: o piloto automático (Raymarine EV-100 Wheel) visto e mandado daqui, do portátil ou do telemóvel.
//
// O que se mostra é o que o PILOTO diz pela rede dele (o estado e o rumo que tem fixado), nunca o que nós
// pedimos: carrega-se em +10 e é o rumo fixado a mudar que confirma. As teclas são as do comando dele:
// −10, −1, +1, +10 e Standby, de um toque.
//
// A pedido do Ivo (10/12/2026) também saem daqui os modos (Auto, Vento, Rota) e virar de bordo. Depois de
// experimentar no barco (10/12 à noite) pediu os modos de UM TOQUE, como as teclas, e que o botão acenda
// logo ao toque (e.tocada): segurar um segundo fazia o piloto parecer lento. Só virar de bordo fica de
// SEGURAR (lib/segurar.js): roda o barco uns 90°, e um toque sem querer não pode fazê-lo. A alavanca do
// motor da roda continua a engatar-se à mão, à roda. Virar de bordo só se
// oferece para o lado de onde vem o vento e com ele a menos de VIRAR_ATE da proa: para o outro lado, ou com
// o vento pela popa, era cambar, e daqui não se camba (o programa das caixas recusa o mesmo).
//
// Quem leva as teclas ao piloto é o plugin das caixas (POST /piloto/tecla), pela caixa 1. Ele diz de
// segundo a segundo se pode mandar e, se não, porquê (arlequin.piloto.ligacao): com o piloto desligado, a
// ligação só em escuta ou a caixa calada, as teclas ficam travadas e diz-se o motivo. O comando do piloto
// funciona sempre, com ou sem este ecrã.

import { rumo, num, graus, ok, esc, proximoWp } from './comum.js'
import { motivo } from '../lib/erros.js'

const URL_TECLA = '/plugins/signalk-arlequin-caixas/piloto/tecla'
// Ao pedir ROTA, a linha recomeça onde o barco está (a API de rumo do SignalK): com a linha traçada antes e o
// barco ao lado dela, o piloto guinava para a apanhar (12/12/2026: 330 m ao lado, 35° de guinada).
const URL_RECOMECAR = '/signalk/v2/api/vessels/self/navigation/course/restart'
const RUMO = ['-10', '-1', '+1', '+10']
// os modos: a tecla que se pede → o estado que o piloto passa a dizer, e o que fica escrito ao pedir
const MODOS = {
  auto: { estado: 'auto', dito: 'Auto pedido ao piloto' },
  vento: { estado: 'wind', dito: 'Modo de vento pedido ao piloto' },
  rota: { estado: 'route', dito: 'Modo de rota pedido ao piloto' }
}
const VIRAR = { 'virar-bombordo': -1, 'virar-estibordo': 1 } // o lado para onde o barco roda
const TECLAS = [...RUMO, 'standby', ...Object.keys(MODOS), ...Object.keys(VIRAR)]
const VIRAR_ATE = 120 * Math.PI / 180 // com o vento mais atrás do que isto, virar era cambar
const VELHO_MS = 5000 // o piloto diz o estado de segundo a segundo: calado há mais do que isto, não se sabe
const DITO_MS = 6000 // quanto tempo fica escrito o que se pediu
const FALHA_MS = 20000 // e o que falhou
const TOQUE_MS = 600 // quanto tempo fica aceso o botão em que se tocou

const NOMES = { standby: 'EM ESPERA', auto: 'AUTO', wind: 'VENTO', route: 'ROTA' }
const bordo = (rad) => (rad < 0 ? 'bombordo' : 'estibordo')

// O estado do piloto, se for de agora e for um dos que se conhecem; senão null.
function estadoDoPiloto (ctx) {
  const s = ctx.v('steering.autopilot.state')
  if (typeof s !== 'string' || !Object.hasOwn(NOMES, s)) return null
  return ctx.idade('steering.autopilot.state') <= VELHO_MS ? s : null
}

function oQueFaz (ctx, estado) {
  if (estado === 'standby') return '<div class="lab">governas tu · antes de pedir Auto, Vento ou Rota engata a alavanca da roda</div>'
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
    // o vento do mostrador e a rota ativa: sem um não há modo de vento nem virar de bordo; sem a outra, não há modo de rota
    const va = ctx.v('environment.wind.angleApparent')
    const haVento = ok(va)
    const haRota = proximoWp(ctx).ativo
    const manobra = pode && estado !== null && !e.aManobrar
    const podeModo = { auto: manobra, vento: manobra && haVento, rota: manobra && haRota }
    const aGovernar = estado === 'auto' || estado === 'wind'
    const podeVirar = (lado) => manobra && aGovernar && haVento && Math.sign(va) === lado && Math.abs(va) <= VIRAR_ATE
    const notas = []
    if (pode && !haVento) notas.push('Sem leitura do vento do mostrador: daqui não há modo de vento nem virar de bordo')
    if (pode && !haRota) notas.push('Sem rota ativa: o modo de rota não tem o que seguir')
    if (pode && aGovernar && haVento) {
      notas.push(Math.abs(va) > VIRAR_ATE
        ? 'Vento pela popa: virar agora era cambar, e daqui não se camba'
        : `Vento por ${bordo(va)}: vira-se para ${bordo(va)}; para ${bordo(-va)} era cambar, e daqui não se camba`)
    }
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
            ? 'Em rota quem manda no rumo é a rota: para mudar à mão, passa a Auto'
            : estado === null
              ? 'O piloto não diz em que estado está'
              : ''
    const agora = Date.now()
    const dito = e.dito && agora - e.dito.em < (e.dito.erro ? FALHA_MS : DITO_MS)
      ? `<div class="${e.dito.erro ? 'perigo' : 'ok'}">${esc(e.dito.texto)}</div>`
      : ''
    const tocada = (t) => (e.tocada && e.tocada.tecla === t && agora - e.tocada.em < TOQUE_MS ? ' tocada' : '')
    const tecla = (t, texto, lado, ligada, extra = '') =>
      `<button class="acao piloto-tecla${extra}${tocada(t)}" data-acao="piloto-tecla" data-tecla="${t}"${ligada ? '' : ' disabled'}>${texto}<span>${lado}</span></button>`

    const segura = (t, texto, lado, ligada, extra = '') =>
      `<button class="acao piloto-tecla piloto-segura segurar${extra}${tocada(t)}" data-segurar="piloto-tecla" data-tecla="${t}"${ligada ? '' : ' disabled'}>${texto}<span>${lado}</span></button>`
    const modo = (t, texto, lado) => {
      const esse = estado === MODOS[t].estado // o piloto já está neste modo: fica marcado e não se pede outra vez
      return tecla(t, texto, lado, podeModo[t] && !esse, ` piloto-segura${esse ? ' on' : ''}`)
    }

    return `<div class="piloto-pag"><div class="tile centro piloto-estado">
  <div class="lab">Piloto automático</div>
  ${estado ? `<div class="vv piloto-nome">${NOMES[estado]}</div>` : '<div class="vv piloto-nome atencao">sem leitura do piloto</div>'}
  ${oQueFaz(ctx, estado)}
  <div class="lab" style="margin-top:.6rem;">proa ${rumo(proaDele)} (mag.)${ok(leme) ? ` · leme ${num(Math.abs(graus(leme)), 0)}°${Math.round(Math.abs(graus(leme))) === 0 ? '' : ' a ' + bordo(leme)}` : ''}</div>
  <div class="lab">${haVento ? `vento aparente ${num(Math.abs(graus(va)), 0)}° por ${bordo(va)}` : 'vento aparente —'}</div>
</div>
<div class="tile piloto-comando">
  <div class="piloto-teclas">
    ${tecla('-10', '−10', 'bombordo', deRumo)}${tecla('-1', '−1', 'bombordo', deRumo)}${tecla('+1', '+1', 'estibordo', deRumo)}${tecla('+10', '+10', 'estibordo', deRumo)}
  </div>
  ${tecla('standby', 'STANDBY', 'largar o piloto: passas a governar tu', pode, ' stop piloto-standby')}
  <div class="piloto-modos">
    ${modo('auto', 'AUTO', 'segue a bússola')}${modo('vento', 'VENTO', 'segue o vento')}${modo('rota', 'ROTA', 'segue a rota')}
  </div>
  <div class="piloto-virar">
    ${segura('virar-bombordo', '◀ VIRAR', 'de bordo, para bombordo', podeVirar(-1))}${segura('virar-estibordo', 'VIRAR ▶', 'de bordo, para estibordo', podeVirar(1))}
  </div>
  <div class="lab">Virar de bordo: segurar o botão 1 segundo. Tudo o resto é de um toque.</div>
  ${porque ? `<div class="atencao">${esc(porque)}</div>` : ''}
  ${notas.map((n) => `<div class="lab">${esc(n)}</div>`).join('')}
  ${dito}
  <div class="lab">O que conta é o rumo fixado que o piloto diz. Se este ecrã falhar, o comando do piloto funciona sempre.</div>
</div></div>`
  },

  async acao (nome, dados, ctx) {
    if (nome !== 'piloto-tecla') return
    const t = dados?.tecla
    if (!TECLAS.includes(t)) return
    const e = ctx.estado
    // uma tecla de rumo de cada vez, e um modo ou uma viragem de cada vez; o Standby nunca espera
    const espera = RUMO.includes(t) ? 'aMandar' : t === 'standby' ? null : 'aManobrar'
    if (espera && e[espera]) return
    if (espera) e[espera] = true
    // o botão acende já, antes de o pedido ir e voltar: é a resposta ao dedo
    e.tocada = { tecla: t, em: Date.now() }
    ctx.refrescar?.()
    setTimeout(() => ctx.refrescar?.(), TOQUE_MS + 50)?.unref?.()
    const texto = RUMO.includes(t)
      ? `${t}° pedido ao piloto`
      : t === 'standby'
        ? 'Standby pedido ao piloto'
        : MODOS[t]?.dito ?? `Virar de bordo para ${bordo(VIRAR[t])} pedido ao piloto`
    try {
      if (t === 'rota') {
        try { await ctx.pedir(URL_RECOMECAR, { method: 'PUT', body: {} }) } catch (err) {
          throw Object.assign(new Error(`não consegui recomeçar a linha da rota a partir do barco (${err?.message ?? 'sem resposta'}): a Rota não foi pedida`), { daLinha: true })
        }
      }
      await ctx.pedir(URL_TECLA, { method: 'POST', body: { tecla: t } })
      e.dito = { texto, erro: false, em: Date.now() }
    } catch (err) {
      e.dito = { texto: `Não seguiu: ${err?.daLinha ? err.message : motivo(err, 'o programa das caixas')}`, erro: true, em: Date.now() }
    } finally {
      if (espera) e[espera] = false
      ctx.refrescar?.()
    }
  }
}
