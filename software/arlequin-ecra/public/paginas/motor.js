// Motor e energia: rotação, ligar e parar, temperatura, óleo, alternador, horas, alarmes,
// gasóleo; baterias, painéis e as últimas cargas pelo motor.

import { barra } from '../lib/desenho.js'
import { celsius } from '../lib/formato.js'
import { tile, gasoleo, corGasoleo, num, ok, esc, motorEstado, ESTADO_MOTOR, CLASSE_MOTOR, TEMPERATURA_ALARME_C } from './comum.js'
import { litrosPorMilha } from '../lib/consumo-milha.js'
import { motivo } from '../lib/erros.js'
import { diaHoraLisboa, dataLisboa } from '../lib/rota-texto.js'
import { porGravidade, COR_GRAVIDADE } from '../lib/alarmes.js'

// "06/12" (o dia de Lisboa) de uma data; '' sem ela
function diaMesLisboa (t) {
  const d = dataLisboa(t)
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : ''
}

// 2 × Tudor TK960 AGM 96 Ah (decisão do Ivo de 08/10); passa a 576 quando as 4 novas entrarem (o mesmo número está em
// signalk-arlequin-rota/lib/energia.js e em arlequin-simulador/lib/modelo.js).
const CAPACIDADE_SERVICO_AH = 192

function buscarSessoes (ctx) {
  if (ctx.estado.aBuscar || Date.now() - (ctx.estado.sessoesEm || 0) < 30000) return
  ctx.estado.aBuscar = true
  ctx.pedir('/plugins/signalk-arlequin-energia/sessoes?n=4')
    .then(r => { ctx.estado.sessoes = r.sessoes; ctx.estado.sessoesErro = null })
    .catch(err => { ctx.estado.sessoes = null; ctx.estado.sessoesErro = motivo(err, 'o plugin da energia') })
    .finally(() => { ctx.estado.aBuscar = false; ctx.estado.sessoesEm = Date.now() })
}

// Curva de consumo aprendida no barco (plugin J1939), de 30 em 30 s.
function buscarCurva (ctx) {
  if (ctx.estado.aBuscarCurva || Date.now() - (ctx.estado.curvaEm || 0) < 30000) return
  ctx.estado.aBuscarCurva = true
  ctx.pedir('/plugins/signalk-arlequin-j1939/consumo')
    .then(r => { ctx.estado.curva = r; ctx.estado.curvaErro = null })
    .catch(err => { ctx.estado.curva = null; ctx.estado.curvaErro = motivo(err, 'o plugin do J1939') })
    .finally(() => { ctx.estado.aBuscarCurva = false; ctx.estado.curvaEm = Date.now() })
}

// Estado do gasóleo (calibração), de 30 em 30 s.
function buscarGasoleo (ctx) {
  if (ctx.estado.aBuscarGas || Date.now() - (ctx.estado.gasEm || 0) < 30000) return
  ctx.estado.aBuscarGas = true
  ctx.pedir('/plugins/signalk-arlequin-gasoleo/estado')
    .then(r => { ctx.estado.gas = r; ctx.estado.gasErro = null })
    .catch(err => { ctx.estado.gas = null; ctx.estado.gasErro = motivo(err, 'o plugin do gasóleo') })
    .finally(() => { ctx.estado.aBuscarGas = false; ctx.estado.gasEm = Date.now() })
}

// Os litros escritos no teclado ("85,5" → 85,5), ou NaN.
const litrosDe = (valor) => (valor ? Number(String(valor).replace(',', '.')) : NaN)
// O OK do teclado (auditoria M-41): sem valor nunca grava (antes mandava '' e o gasóleo gravava um ponto de
// 0 L na tabela); o Abasteci precisa de litros > 0; o Calibrar com 0 L pergunta primeiro.
const okDoTeclado = (t) => Number.isFinite(litrosDe(t.valor)) && (t.modo !== 'abasteci' || litrosDe(t.valor) > 0)

// Teclado numérico no ecrã (o Pi não tem teclado; dá para usar com luvas).
function teclado (t) {
  if (t.confirmarZero) return `<div class="teclado"><div class="tile teclado-caixa">${pergunta('Calibrar com 0 L? Só com o depósito vazio.', 'teclado-zero-sim', 'Sim, está vazio', 'teclado-zero-nao')}</div></div>`
  const titulo = t.modo === 'abasteci' ? 'Quantos litros meteste?' : 'Quantos litros tem o depósito agora?'
  const teclas = ['7', '8', '9', '4', '5', '6', '1', '2', '3', ',', '0', '⌫']
  return `<div class="teclado"><div class="tile teclado-caixa">
<div class="lab" style="font-size:1.2rem;">${titulo}</div>
<div class="vvv" style="margin:.4rem 0;">${t.valor || '0'} L</div>
<div class="teclas">${teclas.map(k => `<button class="acao" data-acao="tecla" data-t="${k}">${k}</button>`).join('')}</div>
<div class="acoes" style="margin-top:.5rem;"><button class="acao go" data-acao="teclado-ok"${okDoTeclado(t) ? '' : ' disabled'}>OK</button><button class="acao stop" data-acao="teclado-cancelar">Cancelar</button></div>
</div></div>`
}

// Calibração completa do depósito (vazio e +5 L de cada vez): estado de 2 em 2 s.
function buscarCalib (ctx) {
  if (ctx.estado.aBuscarCalib || Date.now() - (ctx.estado.calibEm || 0) < 2000) return
  ctx.estado.aBuscarCalib = true
  ctx.pedir('/plugins/signalk-arlequin-gasoleo/calibracao')
    .then(r => { ctx.estado.calib = r; ctx.estado.calibErro = null })
    .catch(err => { ctx.estado.calib = null; ctx.estado.calibErro = motivo(err, 'o plugin do gasóleo') })
    .finally(() => { ctx.estado.aBuscarCalib = false; ctx.estado.calibEm = Date.now() })
}

// Uma pergunta dentro da página (auditoria I-10: a caixa de confirmação do browser parava o ciclo e o apito).
const pergunta = (texto, sim, rotuloSim, nao) => `<div class="tile atencao plano-confirmar"><div class="v">${texto}</div>
<div class="acoes"><button class="acao go" data-acao="${sim}">${rotuloSim}</button><button class="acao" data-acao="${nao}">Não</button></div></div>`

function painelCalib (c, msg, erro, confirmarCancelar = false) {
  // números do plugin do gasóleo: "—" se não forem números (nunca rebenta nem passa texto cru)
  const nf = (x, d = 0) => num(x, d)
  if (!c) return erro ? `<div class="perigo">${esc(erro)}</div><div class="acoes" style="margin-top:.6rem;"><button class="acao" data-acao="calib-fechar">Fechar</button></div>` : '<div class="lab">A ligar ao plugin do gasóleo…</div>'
  if (!c.ativa) {
    return `<div class="vv">Calibração completa do depósito</div>
<div style="font-size:1.15rem;margin:.5rem 0;">Com o depósito <b>vazio e limpo</b>, o barco direito e o motor desligado. Depois deitas o gasóleo aos 5 L e carregas em "+5 L" de cada vez: o sistema espera que a leitura estabilize e grava.</div>
<div class="lab">Tabela atual: ${num(c.tabela?.length || 0, 0)} pontos · capacidade ${num(c.capacidadeL, 0)} L</div>
<div class="acoes" style="margin-top:.6rem;"><button class="acao go" data-acao="calib-iniciar">Começar (depósito vazio)</button><button class="acao" data-acao="calib-fechar">Fechar</button></div>`
  }
  const ultimos = (Array.isArray(c.pontos) ? c.pontos : []).slice(-6).reverse().map(p => `<div class="linha"><span>${nf(p.litros)} L</span><span class="lab">razão ${nf(p.razao, 4)}</span></div>`).join('')
  const pronto = !c.pendente
  return `<div class="linha"><span class="vv">No depósito: ${nf(c.total)} L</span><span class="${pronto ? 'ok' : 'atencao'}" style="font-size:1.3rem;">${pronto ? '✓ pronto: deita mais' : '⏳ a estabilizar…'}</span></div>
<div class="lab">${num((c.pontos || []).length, 0)} pontos gravados · razão agora ${nf(c.razaoAtual, 4)}</div>
${c.boiaParada ? `<div class="atencao">A boia não mexeu entre ${nf(c.boiaParada.de)} e ${nf(c.boiaParada.ate)} L: aí o medidor não vê diferença.</div>` : ''}
<div class="acoes" style="margin:.6rem 0;"><button class="acao go" data-acao="calib-mais" data-l="5" ${pronto ? '' : 'disabled style="opacity:.5"'}>+5 L</button><button class="acao go" data-acao="calib-mais" data-l="10" ${pronto ? '' : 'disabled style="opacity:.5"'}>+10 L</button><button class="acao" data-acao="calib-desfazer">Desfazer</button></div>
<div class="rolar" data-rolar="motor-calib-pontos" style="max-height:9rem;">${ultimos}</div>
${msg ? `<div class="perigo">${esc(msg)}</div>` : ''}
${confirmarCancelar ? pergunta('Cancelar a calibração? Fica a tabela antiga.', 'calib-cancelar-sim', 'Sim, cancelar', 'calib-cancelar-nao')
  : '<div class="acoes" style="margin-top:.6rem;"><button class="acao go" data-acao="calib-terminar" data-cheio="1">Terminar: está cheio</button><button class="acao" data-acao="calib-terminar" data-cheio="">Terminar (não está cheio)</button><button class="acao stop" data-acao="calib-cancelar">Cancelar</button></div>'}`
}

// Água doce: ritmo e calibração da bomba (plugin signalk-arlequin-agua).
function buscarAgua (ctx, intervalo = 10000) {
  if (ctx.estado.aBuscarAgua || Date.now() - (ctx.estado.aguaEm || 0) < intervalo) return
  ctx.estado.aBuscarAgua = true
  ctx.pedir('/plugins/signalk-arlequin-agua/estado')
    .then(r => { ctx.estado.agua = r; ctx.estado.aguaErro = null })
    .catch(err => { ctx.estado.agua = null; ctx.estado.aguaErro = motivo(err, 'o plugin da água') })
    .finally(() => { ctx.estado.aBuscarAgua = false; ctx.estado.aguaEm = Date.now() })
}

// Porque é que um depósito não tem nível (revisão F3, Minor 8; o GET /estado do plugin da água diz semSensor — o
// contador não chegou há 10 min — e nivelConhecido — já houve um "Enchi" ou um nível posto à mão): "sem sensor"
// só quando não há sensor; com sensor mas sem nenhum "Enchi" ainda, o que fazer; sem o /estado (a 1.ª leitura, ou
// um plugin de antes) ou com o nível já conhecido mas ainda por chegar pelo stream, só "sem nível".
// (a frase do "Enchi" é comprida: vai debaixo do nome, e pode partir, para os botões da linha ficarem numa fila só)
function semNivelHtml (t) {
  if (t.semSensor === true) return '<span class="lab">sem sensor</span>'
  if (t.semSensor === false && t.nivelConhecido === false) return '<span class="lab atencao" style="display:block;">nível por confirmar: carrega Enchi</span>'
  return '<span class="lab">sem nível</span>'
}

function tileAgua (ctx) {
  const tanques = [0, 1].map(id => {
    const estado = ctx.estado.agua?.tanques?.find(t => t.id === id)
    return {
      id,
      nome: ctx.v(`tanks.freshWater.${id}.name`),
      litros: ctx.v(`tanks.freshWater.${id}.currentVolume`),
      frac: ctx.v(`tanks.freshWater.${id}.currentLevel`),
      ritmo: estado?.ritmo,
      semSensor: estado?.semSensor,
      nivelConhecido: estado?.nivelConhecido
    }
  }).filter(t => t.nome)
  const erro = ctx.estado.msgAgua || ctx.estado.aguaErro
  const erroHtml = erro && !(ctx.estado.bombaCalib !== undefined && ctx.estado.bombaCalib !== null) ? `<div class="perigo">${esc(erro)}</div>` : ''
  if (!tanques.length) return `<div class="tile"><div class="lab">Água doce</div><div class="lab">sem dados das bombas</div>${erroHtml}</div>`
  // os botões na linha do depósito (auditoria I-26: com 44 px, uma linha a mais por depósito não cabia a 1024×600)
  return `<div class="tile" style="flex:0 0 auto;"><div class="lab">Água doce</div>${erroHtml}${tanques.map(t => {
    const confirmar = ctx.estado.confirmarEncher === t.id
    // sem nível (auditoria I-29, decisão do Ivo n.º 23): o plugin da água publica null sem sensor, até ao 1.º
    // "Enchi" ou a um nível posto à mão — nunca "0 L" (null × 1000) a vermelho nem "cheio"; o porquê, em semNivelHtml
    const semNivel = !ok(t.litros) || !ok(t.frac)
    const botoes = confirmar ? '' : `<span class="acoes" style="flex:0 0 auto;"><button class="btn" style="padding:.3rem .8rem;" data-acao="agua-encher" data-id="${t.id}">Enchi</button><button class="btn" style="padding:.3rem .8rem;" data-acao="agua-calib" data-id="${t.id}">Calibrar bomba</button></span>`
    return `
<div class="linha" style="margin-top:.25rem;align-items:center;"><span>${esc(t.nome)} ${semNivel ? semNivelHtml(t) : `<span class="v">${num(t.litros * 1000, 0)} L</span>${t.ritmo?.dias ? ` <span class="lab">· ~${num(t.ritmo.dias, 1)} dias</span>` : ''}`}</span>${botoes}</div>
${semNivel ? barra(null, 'var(--linha)') : barra(t.frac, t.frac <= 0.2 ? 'var(--bb)' : 'var(--azul)')}
${confirmar ? pergunta(`Encheste o depósito ${esc(t.nome)}?`, 'agua-encher-sim', 'Sim, enchi', 'agua-encher-nao') : ''}`
  }).join('')}</div>`
}

function painelBomba (ctx) {
  const id = ctx.estado.bombaCalib
  const t = ctx.estado.agua?.tanques?.find(x => x.id === id)
  return `<div class="teclado"><div class="tile teclado-caixa">
<div class="vv">Calibrar a bomba: ${esc(t?.nome || '')}</div>
<div style="font-size:1.15rem;margin:.5rem 0;">Bombeia água para uma <b>jarra de 1 L</b> até encher e carrega em Terminar.</div>
<div class="vvv">${num(t?.pedaladasCalibracao, 0)} <span style="font-size:1.4rem;">pedaladas</span></div>
${ctx.estado.msgAgua ? `<div class="perigo">${esc(ctx.estado.msgAgua)}</div>` : ''}
<div class="acoes" style="margin-top:.6rem;"><button class="acao go" data-acao="bomba-terminar">Terminar (1 L)</button><button class="acao stop" data-acao="bomba-cancelar">Cancelar</button></div>
</div></div>`
}

// LIGAR e PARAR o motor. O plugin das caixas diz o que os botões mostram (arlequin.motor.botoes: se cada um
// vale, o estado numa frase e como acabou a última ordem) e recebe as ordens; quem decide é a caixa do motor.
// Os botões só valem segurados (data-segurar, lib/segurar.js): um toque simples não faz nada.
const BOTOES_MOTOR = 'arlequin.motor.botoes'
export const URL_MOTOR = '/plugins/signalk-arlequin-caixas/motor'
export const MOTOR_ESPERA_MS = 6000 // sem resposta do servidor ao fim disto, o botão deixa de esperar
export const MOTOR_MSG_MS = 10000 // o que falhou fica à vista este tempo

export function tileArranque (ctx) {
  const e = ctx.estado
  const dito = ctx.v(BOTOES_MOTOR)
  // sem o servidor a falar, o último valor guardado já não serve para carregar em nada
  const b = ctx.aoVivo !== false && dito && typeof dito === 'object' && typeof dito.estado === 'string' ? dito : null
  const aMandar = !!e.motorAMandar
  const estado = aMandar ? 'A enviar a ordem…' : b ? b.estado : ctx.aoVivo === false ? 'Sem ligação ao servidor do barco' : 'Sem o programa das caixas'
  // o que este ecrã acabou de pedir e falhou; senão, como acabou a última ordem (de qualquer ecrã)
  const falha = e.motorFalha && Date.now() < e.motorFalha.ate ? e.motorFalha.texto : null
  const ultima = falha ? { texto: falha, ma: true } : b && typeof b.ultima === 'string' && b.ultima ? { texto: b.ultima, ma: b.ma === true } : null
  const botao = (nome, rotulo, cls, vale) => `<button class="acao grande ${cls} segurar" data-segurar="${nome}"${vale && !aMandar ? '' : ' disabled'}>${rotulo}</button>`
  // cada frase é uma peça inteira numa fila que parte (.partes): no telemóvel, onde não cabem lado a lado, cada uma
  // passa inteira para a sua linha em vez de se partirem as duas ao meio
  return `<div class="tile" style="flex:0 0 auto;"><div class="partes"><span class="lab">Ligar e parar o motor</span><span class="motor-estado">${esc(estado)}</span></div>
  <div class="acoes" style="margin-top:.3rem;">${botao('motor-ligar', 'LIGAR', 'go', b?.ligar === true)}${botao('motor-parar', 'PARAR', 'stop', b?.parar === true)}</div>
  <div class="partes" style="margin-top:.3rem;"><span class="lab">Segura o botão 1 segundo</span>${b?.seco === true ? '<span class="atencao">A SECO: os relés não mexem</span>' : ''}${ultima ? `<span class="${ultima.ma ? 'perigo' : 'ok'}">${esc(ultima.texto)}</span>` : ''}</div></div>`
}

// o dia e a hora de Lisboa (auditoria I-31)
const hm = (iso) => diaHoraLisboa(iso)
// o SoC de uma sessão de carga, para baixo; sem ele "—" (auditoria M-42: dava "0→0%" ou "NaN")
const pctSoc = (x) => (ok(x) ? String(Math.floor(x * 100 + 1e-9)) : '—')

export default {
  aoEntrar (ctx) { ctx.estado.sessoesEm = 0; ctx.estado.curvaEm = 0; ctx.estado.gasEm = 0; buscarSessoes(ctx); buscarCurva(ctx); buscarGasoleo(ctx) },
  render (ctx) {
    buscarSessoes(ctx)
    buscarCurva(ctx)
    buscarGasoleo(ctx)
    if (ctx.estado.calibAberta) buscarCalib(ctx)
    buscarAgua(ctx, ctx.estado.bombaCalib !== undefined && ctx.estado.bombaCalib !== null ? 1500 : 10000)
    const rpm = ctx.v('propulsion.main.revolutions')
    const estadoMotor = motorEstado(ctx) // true | false | null (sem leitura: auditoria I-23, contrato C11)
    const ligado = estadoMotor === true
    const temp = ctx.v('propulsion.main.temperature')
    const oleo = ctx.v('propulsion.main.oilPressure')
    const alt = ctx.v('propulsion.main.alternatorVoltage')
    const horas = ctx.v('propulsion.main.runTime')
    const taxa = ctx.v('propulsion.main.fuel.rate')
    // o motor não mede o gasóleo: o consumo é estimado pelas rotações (a origem diz qual é), e o gasto é a soma
    // dele — nesta viagem (ctx.viagem) e desde que o contador do portátil existe (pedido do Ivo de 06/12/2026)
    const estimado = ctx.v('propulsion.main.fuel.rateOrigem') === 'estimado'
    const usado = ctx.v('propulsion.main.fuel.used')
    const desde = diaMesLisboa(ctx.v('propulsion.main.fuel.usedDesde'))
    const gasto = `${num(ok(ctx.viagem?.gasoleoL) ? ctx.viagem.gasoleoL : 0, 1)} L nesta viagem · ${ok(usado) ? num(usado * 1000, 1) : '—'} L${ok(usado) && desde ? ` desde ${desde}` : ''}`
    const soc = ctx.v('electrical.batteries.servico.capacity.stateOfCharge')
    const i = ctx.v('electrical.batteries.servico.current')
    const vs = ctx.v('electrical.batteries.servico.voltage')
    const vm = ctx.v('electrical.batteries.motor.voltage')
    const pv1 = ctx.v('electrical.solar.mppt1.panelPower')
    const pv2 = ctx.v('electrical.solar.mppt2.panelPower')
    // da mais grave para a menos (revisão F3, Important 3: vinham pela ordem de chegada e a fuga de gasóleo podia
    // ficar escondida por baixo dos botões de baixo)
    const alarmes = porGravidade(ctx.notificacoes.filter(n => /propulsion|energia|electrical|tanks/.test(n.caminho)))
    const corSoc = !ok(soc) ? 'var(--linha)' : soc < 0.5 ? 'var(--bb)' : soc < 0.55 ? 'var(--amarelo)' : 'var(--verde)'
    const sess = ctx.estado.sessoes
    const tempC = ok(temp) ? celsius(temp) : null
    const g = ctx.estado.gas
    // o depósito e a sonda num só mosaico (auditoria I-26: com os botões de 44 px não cabiam os dois a 1024×600)
    const gas = gasoleo(ctx)
    const gasInfo = g === undefined ? 'Sonda do gasóleo: a ligar…'
      : g === null ? `Sonda do gasóleo: ${ctx.estado.gasErro || 'o plugin do gasóleo não responde'}`
        : (g.tabela?.length || 0) < 2 ? `Sonda do gasóleo: falta calibrar (${g.tabela?.length || 0} pontos)`
          : `Sonda do gasóleo: ${g.tabela.length} pontos de calibração${g.ultimaSessao ? ` · última saída: ${num(g.ultimaSessao.medido, 1)} L medidos / ${num(g.ultimaSessao.esperado, 1)} L esperados` : ''}`
    // Litros por milha ao vivo: consumo ÷ velocidade (na água, senão no fundo).
    const vel = ctx.v('navigation.speedThroughWater') ?? ctx.v('navigation.speedOverGround')
    const lmn = litrosPorMilha(ligado && ok(taxa) ? taxa * 3600 * 1000 : null, vel)
    const c = ctx.estado.curva
    const regimes = c === null && ctx.estado.curvaErro ? `Por regime: ${ctx.estado.curvaErro}`
      : !c || !c.faixas?.length
      ? 'Por regime: a aprender (1 min estável em cada faixa de 200 rpm)'
      : 'Por regime: ' + c.faixas.map(f => `${num(f.de, 0)} rpm ${num(f.lmn, 2)}${c.melhor?.de === f.de ? ' ★' : ''}`).join(' · ') + ' L/MN'
    // Os alarmes no cimo da coluna, logo a seguir às rotações, com o número no título; as duas colunas rolam (com a
    // chave data-rolar): nada fica cortado em silêncio por baixo dos botões de baixo (revisão F3, Important 3)
    const tileAlarmes = `<div class="tile alarmes-motor"><div class="lab">Alarmes do motor, da energia e dos depósitos${alarmes.length ? ` (${alarmes.length})` : ''}</div>${alarmes.length ? alarmes.map(n => `<div class="alarme-linha${COR_GRAVIDADE[n.state] ? ` ${COR_GRAVIDADE[n.state]}` : ''}">${esc(n.message || n.caminho)}</div>`).join('') : '<div class="ok">sem alarmes</div>'}</div>`
    return `<div class="col estica rolar" data-rolar="motor-esq">
<div class="tile"><div class="linha"><span class="lab">Volvo Penta D1-20B</span><span class="${CLASSE_MOTOR[estadoMotor]}">${ESTADO_MOTOR[estadoMotor]}</span></div>
  <div class="vv">${ok(rpm) ? num(rpm * 60, 0) : '—'} <span style="font-size:1.4rem;">rpm</span></div></div>
${tileArranque(ctx)}
${tileAlarmes}
<div class="g2">
  ${tile('Líquido de refrigeração', `<span class="${ok(tempC) && tempC >= TEMPERATURA_ALARME_C ? 'perigo' : ''}">${ok(tempC) ? num(tempC, 0) + ' °C' : '—'}</span>`, '', 'vv')}
  ${tile('Pressão do óleo', ligado ? `${ok(oleo) ? num(oleo / 1e5, 1) + ' bar' : '—'}` : '—', '', 'vv')}
  ${tile('Alternador', ligado && ok(alt) ? `${num(alt, 1)} V` : '—', '', 'vv')}
  ${tile('Horas de motor', ok(horas) ? `${num(horas / 3600, 1)} h` : '—', '', 'vv')}
</div>
<div class="tile"><div class="linha"><span class="lab">Consumo${estimado ? ' estimado' : ''}</span><span class="v">${ligado && ok(taxa) ? `${num(taxa * 3600 * 1000, 1)} L/h · ${ok(lmn) ? num(lmn, 2) + ' L/MN' : '— L/MN'}` : '—'}</span></div>
  <div class="linha"><span class="lab">Gasto</span><span class="v">${esc(gasto)}</span></div>
  <div class="lab">${esc(regimes)}</div></div>
<div class="tile" style="flex:0 0 auto;"><div class="linha"><span class="lab">Gasóleo</span><span class="v">${gas.html}</span></div>${barra(gas.nivel, corGasoleo(gas))}
  <div class="lab" style="margin-top:.3rem;">${esc(gasInfo)}</div>
  <div class="acoes" style="margin-top:.2rem;"><button class="btn" style="padding:.4rem .9rem;" data-acao="abrir-teclado" data-modo="abasteci">Abasteci</button><button class="btn" style="padding:.4rem .9rem;" data-acao="abrir-teclado" data-modo="calibrar">Calibrar</button><button class="btn" style="padding:.4rem .9rem;" data-acao="calib-abrir">Calibração completa</button></div>
  ${ctx.estado.msgGas ? `<div class="${ctx.estado.msgGasErro ? 'perigo' : 'ok'}">${esc(ctx.estado.msgGas)}</div>` : ''}</div>
</div>
<div class="col estica rolar" data-rolar="motor-dir">
<div class="tile"><div class="linha"><span class="lab">Serviço · ${CAPACIDADE_SERVICO_AH} Ah AGM</span><span class="vv">${ok(soc) ? num(Math.floor(soc * 100 + 1e-9), 0) + ' %' : '—'}</span></div>${barra(soc, corSoc)}
  <div class="linha" style="margin-top:.3rem;"><span>${ok(i) ? (i >= 0 ? `<span class="ok">a carregar ${num(i, 1)} A</span>` : `a gastar ${num(-i, 1)} A`) : '—'}</span><span>${ok(vs) ? num(vs, 2) + ' V' : '—'}</span></div></div>
<div class="g2">
  ${tile('Painéis (2 × 625 W)', ok(pv1) || ok(pv2) ? `${num((pv1 || 0) + (pv2 || 0), 0)} W` : '—', `<div class="lab">BB ${num(pv1, 0)} W · EB ${num(pv2, 0)} W</div>`, 'vv')}
  ${tile('Bateria do motor', `<span class="${ok(vm) && vm < 12.2 && !ligado ? 'perigo' : ''}">${ok(vm) ? num(vm, 1) + ' V' : '—'}</span>`, '', 'vv')}
</div>
${tileAgua(ctx)}
<div class="tile" style="flex:1;"><div class="lab">Últimas cargas pelo motor</div>
${sess === undefined ? '<div class="lab">a carregar…</div>' : sess === null ? `<div class="lab">${esc(ctx.estado.sessoesErro || 'o plugin da energia não responde')}</div>` : sess.length === 0 ? '<div class="lab">ainda nenhuma</div>'
  : sess.map(s => `<div class="linha"><span>${hm(s.inicio)}</span><span>${ok(s.duracaoMin) ? `${Math.floor(s.duracaoMin / 60)} h ${String(Math.round(s.duracaoMin % 60)).padStart(2, '0')}` : '—'} · +${num(s.ah, 1)} Ah · ${pctSoc(s.socInicial)}→${pctSoc(s.socFinal)}%</span></div>`).join('')}
</div>
</div>${ctx.estado.teclado ? teclado(ctx.estado.teclado) : ''}${ctx.estado.bombaCalib !== undefined && ctx.estado.bombaCalib !== null ? painelBomba(ctx) : ''}${ctx.estado.calibAberta ? `<div class="teclado"><div class="tile teclado-caixa" style="width:min(44rem,94vw);">${painelCalib(ctx.estado.calib, ctx.estado.msgCalib, ctx.estado.calibErro, !!ctx.estado.confirmarCancelarCalib)}</div></div>` : ''}`
  },
  async acao (nome, dados, ctx) {
    const e = ctx.estado
    const calib = async (rota, corpo = {}) => {
      try {
        e.calib = await ctx.pedir(`/plugins/signalk-arlequin-gasoleo/calibracao${rota}`, { method: 'POST', body: corpo })
        e.msgCalib = null
      } catch (err) { e.msgCalib = motivo(err, 'o plugin do gasóleo') }
      e.calibEm = 0
    }
    const aguaPost = async (rota, corpo) => {
      try { await ctx.pedir(`/plugins/signalk-arlequin-agua/${rota}`, { method: 'POST', body: corpo }); e.msgAgua = null; return true } catch (err) { e.msgAgua = motivo(err, 'o plugin da água'); return false } finally { e.aguaEm = 0 }
    }
    // LIGAR e PARAR o motor (os botões de segurar): uma ordem de cada vez; a resposta é a da caixa do motor
    if (nome === 'motor-ligar' || nome === 'motor-parar') {
      if (e.motorAMandar) return
      e.motorAMandar = nome
      e.motorFalha = null
      try {
        await ctx.pedir(`${URL_MOTOR}/${nome === 'motor-ligar' ? 'ligar' : 'parar'}`, { method: 'POST', body: {}, signal: AbortSignal.timeout(MOTOR_ESPERA_MS) })
      } catch (err) {
        e.motorFalha = { texto: motivo(err, 'o programa das caixas'), ate: Date.now() + MOTOR_MSG_MS }
      } finally { e.motorAMandar = null }
      return
    }
    if (nome === 'agua-encher') { e.confirmarEncher = Number(dados.id); e.msgAgua = null }
    if (nome === 'agua-encher-nao') e.confirmarEncher = null
    if (nome === 'agua-encher-sim') {
      const id = e.confirmarEncher
      e.confirmarEncher = null
      if (Number.isInteger(id)) await aguaPost('encher', { id })
    }
    if (nome === 'agua-calib') { e.bombaCalib = Number(dados.id); e.msgAgua = null; await aguaPost('calibrar-bomba/iniciar', { id: e.bombaCalib }) }
    if (nome === 'bomba-cancelar') { await aguaPost('calibrar-bomba/cancelar', { id: e.bombaCalib }); e.bombaCalib = null }
    if (nome === 'bomba-terminar' && await aguaPost('calibrar-bomba/terminar', { id: e.bombaCalib, litros: 1 })) e.bombaCalib = null
    if (nome === 'calib-abrir') { e.calibAberta = true; e.calibEm = 0; e.msgCalib = null; e.confirmarCancelarCalib = false }
    if (nome === 'calib-fechar') { e.calibAberta = false; e.confirmarCancelarCalib = false }
    if (nome === 'calib-iniciar') await calib('/iniciar')
    if (nome === 'calib-mais') await calib('/adicionar', { litros: dados.l })
    if (nome === 'calib-desfazer') await calib('/desfazer')
    if (nome === 'calib-cancelar') e.confirmarCancelarCalib = true
    if (nome === 'calib-cancelar-nao') e.confirmarCancelarCalib = false
    if (nome === 'calib-cancelar-sim') { e.confirmarCancelarCalib = false; await calib('/cancelar'); e.calibAberta = false }
    if (nome === 'calib-terminar') {
      await calib('/terminar', { cheio: !!dados.cheio })
      if (!e.msgCalib) { e.calibAberta = false; e.msgGas = 'Calibração guardada'; e.msgGasErro = false; e.gasEm = 0 }
    }
    if (nome === 'abrir-teclado') e.teclado = { modo: dados.modo, valor: '' }
    if (nome === 'teclado-cancelar') e.teclado = null
    if (nome === 'tecla' && e.teclado) {
      const v = e.teclado.valor
      if (dados.t === '⌫') e.teclado.valor = v.slice(0, -1)
      else if (dados.t === ',') { if (!v.includes(',')) e.teclado.valor = (v || '0') + ',' }
      else if (v.length < 5) e.teclado.valor = v + dados.t
    }
    if (nome === 'teclado-zero-nao' && e.teclado) e.teclado = { ...e.teclado, confirmarZero: false }
    if ((nome === 'teclado-ok' || nome === 'teclado-zero-sim') && e.teclado) {
      const { modo, valor } = e.teclado
      if (!okDoTeclado(e.teclado)) return
      if (modo === 'calibrar' && litrosDe(valor) === 0 && nome !== 'teclado-zero-sim') { e.teclado = { ...e.teclado, confirmarZero: true }; return }
      e.teclado = null
      const rota = modo === 'abasteci' ? 'abastecimento' : 'calibrar'
      try {
        const r = await ctx.pedir(`/plugins/signalk-arlequin-gasoleo/${rota}`, { method: 'POST', body: { litros: valor } })
        // os litros de antes e de depois só se a resposta os trouxer (revisão F3, Minor 14: dava "NaN → NaN L")
        e.msgGas = modo === 'abasteci' ? `Abastecimento registado${ok(r?.antes) && ok(r?.depois) ? `: ${Math.round(r.antes)} → ${Math.round(r.depois)} L` : ''}` : `Calibrado: ${valor} L`
        e.msgGasErro = false
        e.gasEm = 0
      } catch (err) {
        e.msgGas = err.status === 409 ? 'Ainda a medir: espera 3 min com o barco direito' : `Não gravou: ${motivo(err, 'o plugin do gasóleo')}`
        e.msgGasErro = true
      }
    }
  }
}
