// AIS: todos os alvos por ordem de perigo, detalhe ao tocar e silenciar.

import { LIMITES_ALARME } from '../lib/cpa.js'
import { acaoCalar, dadosCalar } from '../lib/alarmes.js'
import { tipoAis, leituraCpa, semONossoRumo, semRumoTexto, SEM_O_NOSSO_RUMO, EM_PORTO_AVISO, AMARRADO_EM_PORTO_AVISO } from '../lib/ais.js'
import { velocidade, distancia, duracao, rumo, tile, esc } from './comum.js'

// o amarelo chama-se "a vigiar": é o que a regra larga de antes (CPA < 0,5 MN e TCPA < 20 min) apitava e já não apita
const ESTADO = { perigo: 'PERIGO', atencao: 'a vigiar', seguro: 'seguro', afasta: 'afasta-se', desconhecido: '—' }
// um número sem zeros a mais à direita: 0,25 · 0,1 · 12 · 7,5
const curto = (x, casas) => { const s = x.toFixed(casas); return (casas > 0 ? s.replace(/\.?0+$/, '') : s).replace('.', ',') }
// quando é que apita: "< 0,25 MN · 12 min"
const quando = (l) => `&lt; ${curto(l.cpa / 1852, 2)} MN · ${curto(l.tcpa / 60, 1)} min`

// O CPA e o TCPA de um alvo na tabela (revisão F3, Minor 7; lib/ais.js leituraCpa): sem o rumo de um dos barcos
// uma só célula, com a distância na coluna ao lado e o porquê aqui (antes: "— MN" e "—", sem explicação).
function celulasCpa (r) {
  const l = leituraCpa(r)
  if (l.tipo === 'cpa') return `<td>${distancia(l.cpa)} MN</td><td>${duracao(l.tcpa)}</td>`
  if (l.tipo === 'paralelo') return `<td>${distancia(l.cpa)} MN</td><td>—</td>`
  if (l.tipo === 'distancia') return `<td colspan="2" class="lab">${semRumoTexto(l.semVelocidade)}</td>`
  return '<td>—</td><td>—</td>'
}
// e no detalhe do alvo escolhido
function textoCpa (r) {
  const l = leituraCpa(r)
  if (l.tipo === 'cpa') return `${distancia(l.cpa, 2)} MN · ${duracao(l.tcpa)}`
  if (l.tipo === 'paralelo') return `${distancia(l.cpa, 2)} MN · —`
  if (l.tipo === 'afasta') return 'afasta-se'
  if (l.tipo === 'distancia') return semRumoTexto(l.semVelocidade)
  return '—'
}

export default {
  render (ctx) {
    const sel = ctx.estado.sel
    const linhas = ctx.alvos.map(a => {
      const cls = a.classe === 'perigo' ? 'perigo' : a.classe === 'atencao' ? 'atencao' : ''
      return `<tr data-mmsi="${esc(a.mmsi)}" data-acao="sel" class="${cls} ${sel === a.mmsi ? 'sel' : ''}">
<td>${esc(a.name || a.mmsi)}</td><td>${esc(tipoAis(a.tipo))}</td><td>${a.r ? distancia(a.r.distancia) + ' MN' : '—'}</td><td>${a.r ? rumo(a.r.marcacao) : '—'}</td>
<td>${velocidade(a.sog)} / ${rumo(a.cog)}</td>${celulasCpa(a.r)}<td>${ESTADO[a.classe]}</td></tr>`
    }).join('')
    const a = ctx.alvos.find(x => x.mmsi === sel)
    const n = a && ctx.notificacoes.find(x => x.caminho === `notifications.arlequin.ais.${a.mmsi}` && x.state !== 'normal')
    // as mesmas regras do botão da barra (auditoria I-08): silenciar onde o servidor deixa, senão reconhecer
    const calar = n ? acaoCalar(n) : null
    const detalhe = a
      ? `<div class="tile"><div class="linha"><span class="v">${esc(a.name || a.mmsi)}</span><span class="lab">MMSI ${esc(a.mmsi)} · ${esc(tipoAis(a.tipo) === '—' ? 'tipo desconhecido' : tipoAis(a.tipo))}</span></div>
<div class="g3" style="margin-top:.3rem;">${tile('Distância · marcação', `${a.r ? distancia(a.r.distancia) : '—'} MN · ${a.r ? rumo(a.r.marcacao) : '—'}`)}${tile('CPA · TCPA', textoCpa(a.r))}${tile('SOG · COG', `${velocidade(a.sog)} nós · ${rumo(a.cog)}`)}</div>
<div class="acoes" style="margin-top:.4rem;">${calar ? `<button class="acao stop" data-acao="${calar}" ${dadosCalar(n)}>${calar === 'reconhecer' ? 'Reconhecer alarme' : 'Silenciar alarme'}</button>` : ''}<button class="acao" data-acao="fechar">Fechar</button></div></div>`
      : ''
    // sem o nosso COG/SOG (o GPS não o dá) não há CPA nem TCPA de nenhum alvo: diz-se numa linha, por cima da tabela
    const semRumo = semONossoRumo(ctx.alvos) ? `<div class="tile atencao" style="flex:0 0 auto;">${SEM_O_NOSSO_RUMO}</div>\n` : ''
    // em porto (contrato C12): os parados ficam a amarelo e não apitam; diz-se porquê (uma linha, como a de cima)
    // amarrados ou fundeados dentro de um porto nada apita: diz-se isso em vez da linha do porto
    const emPorto = ctx.amarradoEmPorto
      ? `<div class="tile atencao" style="flex:0 0 auto;">${AMARRADO_EM_PORTO_AVISO}</div>\n`
      : ctx.emPorto ? `<div class="tile atencao" style="flex:0 0 auto;">${EM_PORTO_AVISO}</div>\n` : ''
    const lim = ctx.aisLimites || LIMITES_ALARME
    return `<div class="col">
${emPorto}${semRumo}<div class="tile rolar" data-rolar="ais-alvos" style="flex:1;"><table class="grande"><tr><th>Nome</th><th>Tipo</th><th>Dist.</th><th>Marc.</th><th>SOG/COG</th><th>CPA</th><th>TCPA</th><th>Estado</th></tr>${linhas || '<tr><td colspan="8" class="lab">Sem alvos AIS</td></tr>'}</table></div>
${detalhe}
<div class="g4">${tile('Apita: navio ou barco rápido', quando(lim.grande))}${tile('Apita: barco pequeno a andar', quando(lim.pequeno))}${tile('Apita: parado, fora dos portos', quando(lim.parado), '<div class="lab">mais o comprimento dele</div>')}${tile('Alvos à vista', `${ctx.alvos.length} · ${ctx.alvos.filter(x => x.classe === 'perigo').length} em perigo`)}</div>
</div>`
  },
  acao (nome, dados, ctx) {
    if (nome === 'sel') ctx.estado.sel = dados.mmsi
    if (nome === 'fechar') ctx.estado.sel = null
  }
}
