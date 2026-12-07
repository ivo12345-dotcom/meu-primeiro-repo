'use strict'
// Estado do motor (ligado/parado, com histerese) e alarmes calculados a partir
// dos valores, até se conhecer o mapa dos alarmes próprios do MDI, e do estado da ligação (C11).
// Limites aprovados pelo Ivo (29/09): 95 °C e 13,0 V.
//
// O sobreaquecimento só é alarme com 15 s seguidos a 95 °C ou mais. A 06/12/2026, ao carregar no STOP, a
// leitura que o MDI dá saltou de 90 para 110 °C durante 4 s e voltou aos 90 (o solenoide de paragem a
// puxar corrente), e o apito contínuo tocou por nada. Os 15 s passam o máximo que o relé de parar da
// caixa 2 pode ficar fechado (10 s). Um motor a aquecer a sério sobe graus por minuto e fica lá.
// O que a regra NÃO faz, de propósito:
//   - não olha às rotações: com a correia partida as rotações vão a zero (vêm do alternador) e a bomba
//     de água para — é quando o motor aquece a sério, e o alarme tem de tocar;
//   - não recomeça por faltar uma leitura: só uma leitura abaixo dos 95 °C, ou mais de 30 s sem
//     nenhuma, recomeçam a contagem (com as leituras a falhar, o alarme toca na mesma).

const K = 273.15
const SEG = 1000
const MIN = 60000

const LIMITES = Object.freeze({
  rpmLiga: 300, rpmPara: 200,
  tempAlarme: 95, tempLimpa: 92, // °C
  tempEspera: 15 * SEG, // seguidos a tempAlarme ou mais, antes de ser alarme
  tempBuraco: 30 * SEG, // sem leitura há mais do que isto, a contagem recomeça
  voltMin: 13.0, voltLimpa: 13.3, // V
  alternadorEspera: 2 * MIN
})

const num1 = (v) => v.toFixed(1).replace('.', ',')

// O apito de cada alarme (decisão n.º 2 do Ivo, contrato C1 da auditoria): o motor a sobreaquecer é
// perigo imediato (contínuo); os outros alarmes, curto. Os avisos não precisam do campo.
const apitoDe = (id, estado) => (estado === 'alarm' || estado === 'emergency' ? { apito: id === 'overTemperature' ? 'continuo' : 'curto' } : {})

// quenteDesde: desde quando todas as leituras são de tempAlarme ou mais; quenteVista: a última dessas.
function novoEstadoMotor () {
  return { ligado: false, ligadoDesde: null, ativos: {}, quenteDesde: null, quenteVista: null }
}

// l: { rpm (rpm), temp (K), volt (V), ligacao } — qualquer um pode faltar (null).
// ligacao (contrato C11, o estado da ligação que o plugin calcula: lib/ligacao.js):
//   'calado' (a ignição desligada): o motor está parado e os alarmes calculados voltam a normal (o
//     sobreaquecimento já não apita em contínuo com o motor desligado);
//   'sem-ligacao', ou null (ainda não se sabe): nada muda — um alarme ativo não se dá por resolvido nem se
//     acende um novo (não há leitura);
//   'a-receber', ou sem o campo: as regras de sempre.
function avaliarMotor (e, l, agora, lim = LIMITES) {
  if (l.ligacao === 'sem-ligacao' || l.ligacao === null) return { estado: e, estadoMudou: null, notificacoes: [] }
  let { ligado, ligadoDesde } = e
  let estadoMudou = null
  if (l.ligacao === 'calado') {
    const notificacoes = Object.keys(e.ativos).map(id => ({ id, state: 'normal', method: [], message: 'Normal' }))
    return { estado: novoEstadoMotor(), estadoMudou: ligado ? 'stopped' : null, notificacoes }
  }
  if (typeof l.rpm === 'number') {
    if (!ligado && l.rpm > lim.rpmLiga) { ligado = true; ligadoDesde = agora; estadoMudou = 'started' }
    else if (ligado && l.rpm < lim.rpmPara) { ligado = false; ligadoDesde = null; estadoMudou = 'stopped' }
  }

  const ativos = { ...e.ativos }
  const notificacoes = []
  const mudar = (id, deve, estado, mensagem) => {
    if (deve === null || deve === !!ativos[id]) return
    if (deve) { ativos[id] = true; notificacoes.push({ id, state: estado, method: ['visual', 'sound'], message: mensagem, ...apitoDe(id, estado) }) }
    else { delete ativos[id]; notificacoes.push({ id, state: 'normal', method: [], message: 'Normal' }) }
  }

  let quenteDesde = e.quenteDesde ?? null
  let quenteVista = e.quenteVista ?? null
  if (typeof l.temp === 'number') {
    const c = l.temp - K
    if (c >= lim.tempAlarme) {
      if (quenteDesde === null || agora - quenteVista > lim.tempBuraco) quenteDesde = agora
      quenteVista = agora
    } else {
      quenteDesde = null
      quenteVista = null
    }
    const deve = ativos.overTemperature ? c >= lim.tempLimpa : quenteDesde !== null && agora - quenteDesde >= lim.tempEspera
    mudar('overTemperature', deve, 'alarm', `Motor a ${Math.round(c)} °C — sobreaquecimento`)
  }

  let alt = null
  if (!ligado) alt = false
  else if (typeof l.volt === 'number' && agora - ligadoDesde >= lim.alternadorEspera) {
    alt = ativos.alternadorNaoCarrega ? l.volt < lim.voltLimpa : l.volt < lim.voltMin
  }
  mudar('alternadorNaoCarrega', alt, 'warn', `Alternador a ${typeof l.volt === 'number' ? num1(l.volt) : '—'} V — não está a carregar`)

  return { estado: { ligado, ligadoDesde, ativos, quenteDesde, quenteVista }, estadoMudou, notificacoes }
}

module.exports = { LIMITES, novoEstadoMotor, avaliarMotor, apitoDe }
