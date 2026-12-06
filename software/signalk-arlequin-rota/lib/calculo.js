'use strict'
// O cálculo da melhor rota, do princípio ao fim (desenho 3a):
//   instrumentos + destino + tripulação (+ "sair agora") → previsão → maré → cenários →
//   partidas × afastamentos × propulsão, cada uma nos 3 cenários → segurança → custo →
//   3 melhores e veredicto → avisos, precauções e pontos de desistência → `resultado`.
//
// calcular(entrada, deps) é assíncrona e NUNCA lança: um erro dá { erro: 'mensagem' }.
// Entre partidas e em cada ponto de desistência cede o event loop (setImmediate), para o SignalK
// não parar, e chama deps.progresso(fração 0–1, texto).
//
// entrada: {
//   instrumentos: { posicao: { lat, lon }, socPct?, gasoleoL?, tendPressao3h? },
//     (tendPressao3h: hPa, pressão agora − há 3 h, ou null — lib/cenarios.js tendenciaPressao3h com as
//     amostras do barómetro; vai para o modelo do vento da AI como no treino)
//     (gasoleoL em falta ou null: o nível do gasóleo é DESCONHECIDO e nunca se assume — decisão do dono: cada
//     alternativa leva o aviso vermelho "gasóleo inicial desconhecido: confirma o depósito", sem litros; a regra do
//     mínimo à chegada não corre, nem exclui nem aprova, e não há o aviso da reserva a meio da passagem; a
//     simulação corre com um número de trabalho, GASOLEO_DE_TRABALHO_L, que nunca decide nem se mostra)
//     (socPct em falta ou null: a bateria é DESCONHECIDA e também nunca se assume — a mesma decisão, 05/10: a
//     simulação corre sem o modelo da energia, a regra dos 50 % à chegada não corre, não há o aviso da reserva a
//     meio, o cartão fica sem "bateria mín." (bateriaMin null) e cada alternativa leva o aviso vermelho "estado da
//     bateria desconhecido: confirma a carga", sem percentagem)
//   destino: 'id' | { lat, lon, nome? } | { rotaAtiva: [[lat, lon] | { lat, lon }, …] },
//   tripulacao: 'so' | 'acompanhado', pessoas: 1 | 2 | 3 (quantos vão a bordo; lib/tripulacao.js), sairAgora: bool, agora: ms }
// deps: {
//   costa (lib/costa.js), polar (lib/base.js), modelos: { velocidade, ventoForca, ventoDirecao, consumo },
//   versoes: { nome: 'v0001' | null },
//   obterPrevisao: async ({ pontos, desde, ate, agora }) → { previsao, obtida, idadeH, aviso, texto } | { erro },
//   opcoes: ver PADRAO, progresso(f, texto), aoCandidatos(lista) (diagnóstico: todos os candidatos avaliados),
//   aoAbrigo({ destino, distanciaMn, candidatos, escolhido }) (diagnóstico: no mar, o abrigo mais perto
//   avaliado para o "Volta ou abriga-te em X"; abrigoMaisPerto, abaixo),
//   log(msg, erro)? (o registo dos erros de programação da geometria; no plugin, app.error) }
//
// As alternativas vêm de lib/rotas.js gerarAlternativas (a linha de cada afastamento e as variantes
// por canais, hoje o Canal da Berlenga; a rota direta dos saltos curtos; a saída pelo canal de
// aproximação quando o barco já está nele), com a hora da partida e o vento previsto (P50 corrigido)
// à hora estimada de passagem em cada ponto. A regra do vento de terra (3 MN e a rota direta perto
// da costa) depende da hora da partida: essas geram-se de novo em cada partida. As de 5 e 8 MN
// pela linha não dependem do vento: geram-se uma vez. Depois de simuladas, a mesma regra
// (rotas.ventoDoMar) volta a verificar-se com a hora a que o barco passa em cada ponto nos rastos
// dos 3 cenários (a estimativa a 5 nós do rotas.js é otimista; e o cenário otimista pode ser o mais
// lento): se falhar em qualquer um, fica excluída.

const { setImmediate: ceder } = require('node:timers/promises')
const c = require('./costa')
const rotas = require('./rotas')
const prev = require('./previsao')
const mare = require('./mare')
const passagem = require('./passagem') // passagem.simularPassagem pelo módulo (os testes contam as simulações)
const { criarEnergia } = require('./energia')
const { RPM_CRUZEIRO } = require('./base')
const { nasceresPores } = require('./sol')
const { criarCenarios, notaIa, NOMES: CENARIOS } = require('./cenarios')
const seguranca = require('./seguranca')
const decisao = require('./decisao')
const { pontosDesistencia } = require('./desistencia')
const avisos = require('./avisos')
const mapa = require('./mapa')
const { pessoasDe } = require('./tripulacao')

const H = 3600000
const MOTIVO_SEM_ROTA_ATIVA = 'não há rota ativa no OpenCPN'
const PADRAO = Object.freeze({
  afastamentoMinimo: seguranca.PADRAO.afastamentoMinimo, // 5 MN (M-20: um só número, o da segurança)
  afastamentos: [3, 5, 8],
  rpmCruzeiro: RPM_CRUZEIRO, // lib/base.js
  horasPartidas: prev.HORAS_PREVISAO, // as partidas até ao fim da previsão (48 h)
  passoPartidasH: 3,
  energia: {}, // lib/energia.js PADRAO (capacidadeAh, consumoDiaA, …)
  passagem: {}, // lib/passagem.js PADRAO (stwMotor, …)
  // as opções de lib/rotas.js (gerar): valem para as alternativas e para as rotas de fuga da
  // desistência. Ex.: { dentro: null } desliga a rota por dentro entre portos do mesmo largo
  rotas: {},
  // os limites de segurança que o plugin pode mudar (auditoria M-13): só as chaves de lib/seguranca.js
  // LIMITES (ventoMedioMax, rajadaMax, ondasMax, ventoMaxAcompanhado, rajadaMaxAcompanhado,
  // ondasMaxAcompanhado, gasoleoMinL, bateriaMinPct, lemeMaxH) e só números; o resto fica no PADRAO
  // de lib/seguranca.js. Valem para a segurança, para os avisos da reserva e para o desconhecido no custo.
  seguranca: {},
  fuso: 'Europe/Lisbon'
})

// Os limites de segurança a usar: os de opcoes.seguranca que são limites e números, sobre o PADRAO de
// lib/seguranca.js, mais o afastamento mínimo (a sua opção). → { afastamentoMinimo, ventoMedioMax, … }
function limitesSeguranca (o) {
  const out = { ...seguranca.PADRAO, afastamentoMinimo: o.afastamentoMinimo }
  for (const k of seguranca.LIMITES) if (Number.isFinite(o.seguranca?.[k])) out[k] = o.seguranca[k]
  return out
}

const iso = (t) => new Date(t).toISOString()
const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null)
const r1 = (x) => (Number.isFinite(x) ? Math.round(x * 10) / 10 : null)
// O gasóleo desconhecido nunca se assume (decisão do dono, F9): a simulação precisa de um depósito para gastar, e
// corre com este número de trabalho (o consumo, gasoleoGasto, não depende dele), que nunca decide — a regra do
// mínimo à chegada recebe o nível desconhecido (null) — nem se mostra: nem na regra, nem nos avisos, nem nos textos.
const GASOLEO_DE_TRABALHO_L = 100
// o aviso geral do resultado (o ecrã di-lo uma só vez, com o vermelho de cada alternativa: seguranca.AVISO_GASOLEO_DESCONHECIDO)
const AVISO_GASOLEO_GERAL = 'Sem nível do gasóleo: confirma o depósito'
// A bateria desconhecida também nunca se assume (auditoria I-14, decisão do dono de 05/10): sem SoC a simulação corre
// sem o modelo da energia (soc null em todos os pontos, socFinal e socMin null) — a segurança dá o aviso vermelho
// seguranca.AVISO_BATERIA_DESCONHECIDA em cada alternativa, sem a regra dos 50 %; o aviso geral do resultado:
const AVISO_BATERIA_GERAL = 'Sem estado da bateria: confirma a carga'

function resolverDestino (costa, destino) {
  if (typeof destino === 'string') {
    const d = costa.destinos.find(x => x.id === destino)
    return d ? { destino: d, aviso: null } : { erro: `destino desconhecido: ${destino}` }
  }
  if (destino && 'rotaAtiva' in destino) {
    if (!Array.isArray(destino.rotaAtiva) || !destino.rotaAtiva.length) return { erro: MOTIVO_SEM_ROTA_ATIVA }
    const r = rotas.destinoDaRotaAtiva(costa, destino.rotaAtiva)
    if (!r) return { erro: MOTIVO_SEM_ROTA_ATIVA }
    if (!r.destino.largo.every(Number.isFinite)) return { erro: 'o fim da rota ativa não tem latitude e longitude válidas' }
    return { destino: r.destino, aviso: r.aviso }
  }
  if (destino && Number.isFinite(destino.lat) && Number.isFinite(destino.lon)) {
    return {
      destino: { id: null, nome: destino.nome || 'Destino', abrigo: false, conhecido: false, largo: [destino.lat, destino.lon], aproximacao: [[destino.lat, destino.lon]], entrada: 0, porConfirmar: true },
      aviso: rotas.AVISO_ROTA_ATIVA
    }
  }
  return { erro: 'falta o destino' }
}

// O limite de horas de uma passagem (auditoria I-19, decisão do Ivo n.º 5): até ao fim da previsão
// (48 h; eram 30 h, ~120 MN a motor, e Peniche → Lagos ou Leixões → Peniche nunca se calculavam). Fora
// do "Sair agora" simula-se só até ao fim da previsão: a passagem que não chega antes dele fica "fora
// da previsão" (peloFim), como a que chega depois; em "Sair agora" vai até ao limite e fica, com o
// aviso vermelho. → { horas, peloFim }
function limitePassagem (ctx, partida) {
  const max = ctx.o.passagem.maxHoras ?? passagem.PADRAO.maxHoras
  if (ctx.sairAgora) return { horas: max, peloFim: false }
  const ate = (ctx.previsao.fim - partida) / H
  return ate < max ? { horas: Math.max(0, ate), peloFim: true } : { horas: max, peloFim: false }
}

// Simula a passagem de uma geometria num cenário (nome). prop: 'vela' | 'motor'.
function simular (ctx, alt, partida, prop, nome) {
  const k = ctx.cenarios[nome]
  // gasoleoSimulacao: o nível, ou o número de trabalho quando é desconhecido (só a simulação o vê)
  const opcoes = { ...ctx.o.passagem, rpmCruzeiro: ctx.o.rpmCruzeiro, gasoleoInicial: ctx.gasoleoSimulacao, fuso: ctx.o.fuso, nomeChegada: ctx.destino.nome, maxHoras: limitePassagem(ctx, partida).horas }
  if (prop === 'motor') opcoes.limiarVentoMotor = Infinity // só motor
  return passagem.simularPassagem({
    rota: alt.pontos,
    partida,
    tempo: k.tempo,
    correnteExtra: ctx.correnteExtra,
    velocidadeVela: k.velocidadeVela,
    consumo: k.consumo,
    noite: ctx.noite,
    // sem estado da bateria não há modelo da energia (ctx.socDesconhecido): nada se simula com um SoC inventado
    energia: ctx.socDesconhecido ? null : criarEnergia({ ...ctx.o.energia, socInicial: ctx.soc }),
    opcoes
  })
}

// As 3 passagens (cenários) de uma geometria.
function simular3 (ctx, alt, partida, prop) {
  return Object.fromEntries(CENARIOS.map(nome => [nome, simular(ctx, alt, partida, prop, nome)]))
}

// O rasto provável de um candidato, simulado outra vez (os candidatos não guardam os rastos, que
// pesam): só para as 3 melhores (a linha do tempo, e a desistência da 1.ª).
const simularProvavel = (ctx, cand) => simular(ctx, cand.geometria, cand.partida, cand.propulsao, 'provavel')

// "Canal da Berlenga" → "canal-da-berlenga" (sem acentos, minúsculas, hífenes).
const { slug } = require('./slug')

// O id de uma alternativa: "20260930T0530-5mn-vela", "…-5mn-canal-da-berlenga-motor", "…-direto-vela"
// (a rota direta não tem afastamento: nunca "nullmn"; o nome do canal, para os ids não se repetirem
// com mais canais no mesmo afastamento).
function idAlternativa (partida, alt, prop) {
  const quando = new Date(partida).toISOString().slice(0, 16).replace(/[-:]/g, '')
  const onde = alt.direto || !Number.isFinite(alt.afastamento) ? 'direto' : `${alt.afastamento}mn${alt.canal ? `-${slug(alt.canal)}` : ''}`
  return `${quando}-${onde}-${prop}`
}

// A hora (ms) a que um rasto simulado passa mais perto de (lat, lon).
function horaNoRasto (pontos, lat, lon) {
  const k = Math.cos(lat * Math.PI / 180)
  let melhor = null; let d = Infinity
  for (const p of pontos) {
    const dx = (p.lon - lon) * k; const dy = p.lat - lat
    const di = dx * dx + dy * dy
    if (di < d) { d = di; melhor = p }
  }
  return melhor ? melhor.t : NaN
}

// A regra do vento de terra (3 MN e rota direta perto da costa) outra vez, agora com a hora a que o
// barco passa de facto em cada ponto nos rastos dos 3 cenários: o rotas.js só a verifica à hora
// estimada a 5 nós, e o barco anda mais devagar. Os 3, e não só o pessimista e o provável: os
// cenários não são monótonos na hora (o otimista tem menos vento, vai mais a motor e pode ser o mais
// lento; ver ordenarChegadas). A mesma função e os mesmos motivos do rotas.js (ventoDoMar).
// → o motivo, ou null.
function ventoDoMarNosRastos (ctx, alt, sims) {
  for (const nome of CENARIOS) {
    const pontos = sims[nome].pontos
    const motivo = rotas.ventoDoMar(ctx.costa, alt, { twd: (lat, lon) => ctx.twd(lat, lon, horaNoRasto(pontos, lat, lon)) })
    if (motivo) return motivo
  }
  return null
}

// As chegadas dos três cenários como intervalo por ordem de hora: p10 a mais cedo, p90 a mais
// tarde, p50 a do provável (que fica sempre entre as duas). Os cenários NÃO são monótonos na hora
// de chegada: o otimista tem menos vento, e com menos vento vai mais a motor e pode chegar depois
// do pessimista (Peniche → Cascais, 29/09). O corte do fim da previsão é pela p90 (a mais tarde).
function ordenarChegadas (sims) {
  const t = CENARIOS.map(n => Date.parse(sims[n].resumo.chegada))
  return { p10: iso(Math.min(...t)), p50: sims.provavel.resumo.chegada, p90: iso(Math.max(...t)) }
}

// Avalia uma geometria numa partida e propulsão → candidato (sem a linha do tempo, que pesa).
function avaliarCandidato (ctx, alt, partida, prop, costaMinMn) {
  const sims = simular3(ctx, alt, partida, prop)
  const pe = sims.pessimista; const pr = sims.provavel; const ot = sims.otimista
  // não chegou: dentro do limite de horas (naoChega) ou antes do fim da previsão (foraDaPrevisao)
  if (!pe.resumo.chegou || !pr.resumo.chegou || !ot.resumo.chegou) return limitePassagem(ctx, partida).peloFim ? { foraDaPrevisao: true } : { foraDaPrevisao: false, naoChega: true }
  const chegadas = ordenarChegadas(sims)
  // uma passagem que acaba depois do fim da previsão fica de fora; em "Sair agora" (o Ivo quer a
  // melhor para este momento, mesmo contra as recomendações) fica, com aviso vermelho
  const passaDaPrevisao = Date.parse(chegadas.p90) > ctx.previsao.fim
  if (passaDaPrevisao && !ctx.sairAgora) return { foraDaPrevisao: true }
  const seg = seguranca.avaliar({ alternativa: alt, pessimista: pe, provavel: pr, otimista: ot, destino: ctx.destino, tripulacao: ctx.tripulacao, sairAgora: ctx.sairAgora, gasoleoInicial: ctx.gasoleoInicial, costaMinMn, opcoes: ctx.limites })
  // exclusão dura (também em "sair agora"), como no rotas.js
  const ventoMar = ventoDoMarNosRastos(ctx, alt, sims)
  if (ventoMar) { seg.excluida = true; seg.motivos = [ventoMar, ...seg.motivos] }
  // sem nível do depósito (ctx.gasoleoInicial null) a segurança não corre a regra do mínimo e dá o aviso vermelho
  // (lib/seguranca.js, em seg.avisosVermelhos); sem estado da bateria (ctx.socDesconhecido) a simulação não tem
  // energia (socFinal null) e a segurança dá o aviso vermelho da mesma maneira, sem a regra dos 50 %
  const avisosVermelhos = [...seg.avisosVermelhos]
  if (passaDaPrevisao) {
    // a exclusão levantada pelo "Sair agora" (K-06, decisão do Ivo n.º 1): aviso vermelho e "não
    // recomendada", como as do lib/seguranca.js (gasóleo, bateria, previsão sem dados)
    const texto = `a previsão acaba antes da chegada (${decisao.hora(Date.parse(chegadas.p90), ctx.o.fuso)}): o fim da passagem é sem previsão`
    avisosVermelhos.push(texto)
    seg.excluidaSemSairAgora = true
    seg.naoRecomendada = true
    seg.motivos = [...seg.motivos, texto]
  }
  // as horas equivalentes ao leme vêm só de lib/seguranca.js (a mesma regra da calma para o custo e para os limites)
  const lemeEqProvavel = seguranca.horasLemeEquivalentes(pr.pontos)
  const contraVentoH = decisao.horasContraVento(pr.pontos)
  const esperaH = (partida - ctx.agora) / H
  // a previsão incompleta no rasto provável pesa no custo (M-05): a rajada e as ondas desconhecidas
  // contam como os limites a solo (só pesa em "Sair agora": fora dele, a alternativa fica excluída)
  const semDados = [...seguranca.previsaoIncompleta([pr]).semDados]
  const desconhecido = { rajada: ctx.limites.rajadaMax, ondas: ctx.limites.ondasMax }
  const custo = decisao.custo({ resumo: pr.resumo, esperaH, tripulacao: ctx.tripulacao, lemeEq: lemeEqProvavel, contraVentoH, semDados, desconhecido })
  const socMinPe = pe.resumo.socMin
  return {
    id: idAlternativa(partida, alt, prop),
    partida,
    esperaH,
    afastamento: alt.afastamento,
    direto: !!alt.direto,
    canal: alt.canal || null,
    propulsao: prop,
    milhas: alt.milhas,
    geometria: alt,
    excluida: seg.excluida,
    // em "Sair agora": seria excluída sem ele (gasóleo, bateria, previsão); fica não recomendada
    excluidaSemSairAgora: !!seg.excluidaSemSairAgora,
    naoRecomendada: seg.naoRecomendada,
    motivos: seg.motivos,
    avisosVermelhos,
    // os avisos que não excluem: os da geometria (lib/rotas.js: salto curto, canal por confirmar,
    // rota ativa) e os da segurança (previsão aproximada ou sem dados em campos não críticos)
    avisosRota: [...(alt.avisos || []), ...seg.avisos],
    costaMinMn: seg.costaMinMn,
    horasLemeEq: { pessimista: seg.horasLemeEq, provavel: lemeEqProvavel },
    contraVentoH,
    // a da segurança: de noite em qualquer um dos 3 cenários (a mesma do motivo "chegada de noite")
    chegadaNoite: seg.chegadaNoite,
    chegadaNoiteProvavel: !!pr.pontos.at(-1)?.noite,
    bateriaMinPct: Number.isFinite(socMinPe) ? socMinPe * 100 : null,
    resumos: { pessimista: pe.resumo, provavel: pr.resumo, otimista: ot.resumo },
    chegadas,
    custo
  }
}

// "Amanhã às 06:30, 5 MN, só motor", "Agora, 5 MN pelo Canal da Berlenga, vela e motor",
// "Às 18:30, direta (salto curto), só motor".
const nomeAlternativa = (cand, agora, fuso) => {
  const q = cand.partida === agora ? 'Agora' : decisao.quando(cand.partida, agora, fuso).replace(/^às/, 'Às').replace(/^amanhã/, 'Amanhã').replace(/^dia/, 'Dia')
  const onde = cand.direto || !Number.isFinite(cand.afastamento) ? 'direta (salto curto)' : `${cand.afastamento} MN${cand.canal ? ` pelo ${cand.canal}` : ''}`
  return `${q}, ${onde}, ${cand.propulsao === 'motor' ? 'só motor' : 'vela e motor'}`
}

// O rasto provável para o mini-mapa (desenho 3b-1): de 10 em 10 min desde a partida, mais a chegada
// (no último ponto da rota, à hora de chegada do resumo). → [{ lat, lon, t, motor, noite, twd?, tws?, vis? }]
// twd (graus) e vis (m, à centena): o vento e a visibilidade previstos, quando a previsão os tem (os
// lembretes da rotação do vento e da chuva a navegar, lib/acompanhamento.js, Tarefa 8.5).
const PASSO_RASTO = 10 * 60000
function rastoProvavel (pr, pontosRota) {
  const out = []
  const tempo = (p) => ({
    ...(Number.isFinite(p.twd) ? { twd: Math.round(((p.twd % 360) + 360) % 360) % 360 } : {}),
    // o vento previsto (nós, à décima): a rotação do vento a navegar só conta com 6 nós ou mais (revisão final I4)
    ...(Number.isFinite(p.tws) ? { tws: Math.round(p.tws * 10) / 10 } : {}),
    ...(Number.isFinite(p.vis) ? { vis: Math.round(p.vis / 100) * 100 } : {})
  })
  const ponto = (p, t, lat = p.lat, lon = p.lon) => ({ lat: Math.round(lat * 1e4) / 1e4, lon: Math.round(lon * 1e4) / 1e4, t: iso(t), motor: !!p.motor, noite: !!p.noite, ...tempo(p) })
  let alvo = pr.pontos[0]?.t
  for (const p of pr.pontos) if (p.t >= alvo) { out.push(ponto(p, p.t)); alvo = p.t + PASSO_RASTO }
  const ultimo = pr.pontos.at(-1)
  const chegada = Date.parse(pr.resumo.chegada)
  const fim = pontosRota.at(-1)
  if (ultimo && Number.isFinite(chegada) && fim && out.at(-1)?.t !== iso(chegada)) out.push(ponto(ultimo, chegada, fim.lat, fim.lon))
  return out
}

function eventosComHora (eventos, fuso) {
  const hm = new Intl.DateTimeFormat('pt-PT', { timeZone: fuso, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  return eventos.map(e => ({ t: iso(e.t), hora: hm.format(e.t), tipo: e.tipo, texto: e.texto }))
}

// O objeto de uma alternativa para o resultado. pr: o rasto provável (simularProvavel), para a linha
// do tempo, os avisos e as precauções. desistenciaResumo: o da 1.ª (os pontos de desistência só se
// calculam para ela); nas outras null, e a precaução diz para qual foram calculados.
function montarAlternativa (ctx, cand, pr, desistenciaResumo, primeira = true) {
  const R = cand.resumos
  const alt = {
    id: cand.id,
    nome: nomeAlternativa(cand, ctx.agora, ctx.o.fuso),
    afastamento: cand.afastamento,
    direto: cand.direto,
    canal: cand.canal,
    nota: cand.geometria.nota || null,
    partida: iso(cand.partida),
    esperaH: r2(cand.esperaH),
    propulsao: cand.propulsao,
    // sem vela (< 0,1 h no provável, nas horas em bruto): o critério da junção das repetidas
    // (lib/decisao.js); o ecrã e o plano usam este campo, não o horas.vela arredondado
    semVela: decisao.semVela(cand),
    chegada: cand.chegadas,
    milhas: r2(cand.milhas),
    milhasSimuladas: r2(R.provavel.milhas),
    horas: { total: r2(R.provavel.duracaoH), vela: r2(R.provavel.horasVela), motor: r2(R.provavel.horasMotor), noite: r2(R.provavel.horasNoite), leme: r2(cand.horasLemeEq.provavel), lemePessimista: r2(cand.horasLemeEq.pessimista) },
    maximos: { vento: r1(R.provavel.ventoMax), rajada: r1(R.provavel.rajadaMax), ondas: r1(Number.isFinite(R.provavel.ondasMax) ? R.provavel.ondasMax : null) },
    maximosPessimista: { vento: r1(R.pessimista.ventoMax), rajada: r1(R.pessimista.rajadaMax), ondas: r1(Number.isFinite(R.pessimista.ondasMax) ? R.pessimista.ondasMax : null) },
    // P90 do gasóleo: o do pessimista, ou mais se outro cenário gastar mais (o pessimista pode ir mais
    // à vela); desconhecido no pessimista → null, e um cenário sem número não o apaga
    gasoleoL: { p50: r1(R.provavel.gasoleoGasto), p90: r1(Number.isFinite(R.pessimista.gasoleoGasto) ? Math.max(...[R.pessimista.gasoleoGasto, R.provavel.gasoleoGasto, R.otimista.gasoleoGasto].filter(Number.isFinite)) : null) },
    bateriaMin: r1(cand.bateriaMinPct),
    chegadaNoite: cand.chegadaNoite,
    excluida: cand.excluida,
    excluidaSemSairAgora: cand.excluidaSemSairAgora,
    naoRecomendada: cand.naoRecomendada,
    motivos: cand.motivos,
    avisosVermelhos: cand.avisosVermelhos,
    avisosRota: cand.avisosRota,
    costaMinMn: r2(cand.costaMinMn),
    custo: { total: r2(cand.custo.total), partes: Object.fromEntries(Object.entries(cand.custo.partes).map(([k, v]) => [k, r2(v)])) },
    rota: cand.geometria.pontos.map(p => [Math.round(p.lat * 1e5) / 1e5, Math.round(p.lon * 1e5) / 1e5]),
    rasto: rastoProvavel(pr, cand.geometria.pontos),
    pontosRota: cand.geometria.pontos.map(p => ({ lat: Math.round(p.lat * 1e5) / 1e5, lon: Math.round(p.lon * 1e5) / 1e5, nome: p.nome ?? null, perna: p.perna ?? null })),
    eventos: eventosComHora(pr.eventos, ctx.o.fuso),
    // a reserva dos avisos é o mínimo à chegada da segurança (M-13: o mesmo número, também configurado); com o
    // nível do gasóleo desconhecido não há reserva (null): a linha do tempo corre com o número de trabalho, que nunca
    // dá um aviso (F9)
    avisos: avisos.avisosDaPassagem({ passagem: pr, destino: ctx.destino, tripulacao: ctx.tripulacao, opcoes: { fuso: ctx.o.fuso, reservaGasoleoL: ctx.gasoleoDesconhecido ? null : ctx.limites.gasoleoMinL, reservaBateriaPct: ctx.socDesconhecido ? null : ctx.limites.bateriaMinPct } }),
    precaucoes: avisos.precaucoes({ passagem: pr, tripulacao: ctx.tripulacao, sairAgora: ctx.sairAgora, desistenciaResumo: primeira ? desistenciaResumo : null, desistenciaDaPrimeira: !primeira })
  }
  return alt
}

// No mar, o abrigo para "Volta ou abriga-te em X" (decisão do Ivo n.º 9, auditoria M-14): o abrigo
// mais perto da posição, medido ao porto (a ponta da aproximação: Cascais, Oeiras e Algés partilham o
// mesmo largo), que pode ser o próprio destino. Avalia-se para partir agora em todas as rotas do
// cálculo até ele (as linhas dos afastamentos, a direta e o canal, como em gerarAlternativas) e nas
// duas propulsões, e fica a melhor recomendada pelo custo (sem nenhuma recomendada, a mais barata, que
// não dá "Volta"). Antes nunca era o destino (ia para o seguinte) e só se tentava "vela e motor" a 5 e
// 8 MN, ficando a primeira que se simulava: perdia-se o "Volta" quando só a motor ou pela direta dava.
// Quando o abrigo é o destino, os candidatos são as partidas de agora do cálculo (as mesmas rotas): o
// "Volta" nunca aponta para ele, porque com uma delas recomendada o veredicto já é "Segue".
// → { destino, distanciaMn, candidatos, escolhido } | null
async function abrigoMaisPerto (ctx, { pos, partidaGeo, candidatos, distancia, log }) {
  const porto = (d) => c.P(Array.isArray(d.aproximacao) && d.aproximacao.length ? d.aproximacao.at(-1) : d.largo)
  const perto = ctx.costa.destinos.filter(d => d.abrigo).map(d => ({ d, mn: c.distanciaMn(pos, porto(d)) })).sort((a, b) => a.mn - b.mn)[0]
  if (!perto) return null
  let lista = []
  if (ctx.destino.id != null && perto.d.id === ctx.destino.id) lista = candidatos.filter(k => k.partida === ctx.agora)
  else {
    const ctxA = { ...ctx, destino: perto.d }
    let direta = false // a rota direta é a mesma a qualquer afastamento: só uma vez
    for (const af of ctx.o.afastamentos) {
      for (const alt of rotas.gerarAlternativas(ctx.costa, { partida: partidaGeo, destino: perto.d, afastamento: af, twd: ctx.twd, horaPartida: ctx.agora, log, opcoes: ctx.o.rotas })) {
        if (alt.excluida) continue
        if (alt.direto) { if (direta) continue; direta = true }
        await ceder()
        for (const prop of ['vela', 'motor']) {
          const k = avaliarCandidato(ctxA, alt, ctx.agora, prop, distancia(alt))
          if (k.resumos) lista.push(k)
        }
      }
    }
  }
  if (!lista.length) return null
  const porCusto = (a, b) => a.custo.total - b.custo.total || a.id.localeCompare(b.id)
  const recomendadas = lista.filter(k => decisao.recomendada(k, ctx.tripulacao)).sort(porCusto)
  const escolhido = recomendadas[0] || lista.filter(k => !k.excluida).sort(porCusto)[0] || [...lista].sort(porCusto)[0]
  return { destino: perto.d, distanciaMn: perto.mn, candidatos: lista, escolhido }
}

// A mensagem quando nenhuma das passagens simuladas serve: pelo que lhes aconteceu.
function semPassagens (estat, { fim, agora, o, nome }) {
  const quando = decisao.quando(fim, agora, o.fuso)
  const maxH = String(o.passagem.maxHoras ?? passagem.PADRAO.maxHoras).replace('.', ',')
  // "até à Nazaré", "chega à Nazaré" (auditoria M-19)
  if (!estat.naoChega) return `A previsão acaba ${quando}: não cobre nenhuma passagem ${c.sitio.ate(nome)}.`
  if (!estat.foraDaPrevisao) return `Nenhuma das ${estat.naoChega} passagens simuladas chega ${c.sitio.a(nome)} dentro de ${maxH} h.`
  return `Nenhuma passagem ${c.sitio.ate(nome)}: ${estat.foraDaPrevisao} acabam depois do fim da previsão (${quando}) e ${estat.naoChega} não chegam dentro de ${maxH} h.`
}

// Uma exceção é um erro de programação (com a mensagem do JavaScript, em inglês: "Cannot read
// properties of undefined…"): ao Ivo, uma frase fixa em português; o erro verdadeiro vai para o
// registo (deps.log; no plugin, app.error), como o lib/rotas.js faz (auditoria I-32).
const ERRO_INTERNO = 'Erro interno no cálculo da rota: o pormenor ficou no registo do SignalK.'
const ERRO_PREVISAO = 'erro interno ao obter a previsão (o pormenor ficou no registo do SignalK)'
function registar (deps, msg, e) {
  try { if (typeof deps?.log === 'function') deps.log(`signalk-arlequin-rota: ${msg}`, e) } catch { /* o registo nunca derruba o cálculo */ }
}

async function calcular (entrada, deps) {
  try {
    return await calcularSemRede(entrada, deps)
  } catch (e) {
    registar(deps, 'erro no cálculo', e)
    return { erro: ERRO_INTERNO }
  }
}

async function calcularSemRede (entrada = {}, deps = {}) {
  const o = { ...PADRAO, ...(deps.opcoes || {}) }
  // o progresso nunca derruba o cálculo: nem a lançar, nem a rejeitar (um callback async; sem o
  // await, uma rejeição ficava por tratar e derrubava o processo do SignalK)
  const progresso = async (f, texto) => { try { await deps.progresso?.(f, texto) } catch { /* só informa */ } }
  const agora = Number.isFinite(entrada.agora) ? entrada.agora : Date.now()
  const { costa, polar } = deps
  if (!costa) return { erro: 'sem dados da costa' }
  if (!polar) return { erro: 'sem polar' }
  const tripulacao = entrada.tripulacao === 'acompanhado' ? 'acompanhado' : 'so'
  const pessoas = pessoasDe(entrada.pessoas, tripulacao)
  const sairAgora = !!entrada.sairAgora
  const inst = entrada.instrumentos || {}
  const pos = inst.posicao
  if (!pos || !Number.isFinite(pos.lat) || !Number.isFinite(pos.lon)) return { erro: 'Sem GPS: não sei onde está o barco, por isso não calculo a rota.' }
  const avisosGerais = []

  const rd = resolverDestino(costa, entrada.destino)
  if (rd.erro) return { erro: rd.erro }
  const destino = rd.destino
  if (rd.aviso) avisosGerais.push(rd.aviso)
  const porto = rotas.portoDePartida(costa, pos)
  const emMar = !porto
  if (porto && destino.id && porto.id === destino.id) return { erro: `Já estás ${c.sitio.em(destino.nome)}.` }
  if (!porto && costa.emTerra(pos)) return { erro: 'A posição do GPS fica em terra e não é nenhum porto da lista: confirma o GPS.' }
  const partidaGeo = porto || { lat: pos.lat, lon: pos.lon, nome: 'Posição atual' }

  // ---------- previsão ----------
  await progresso(0.02, 'a obter a previsão')
  const pontosPrev = prev.pontosPrevisao(costa.linha(5), { partida: pos, destino: c.P(destino.largo) })
  let pv
  try {
    pv = await deps.obterPrevisao({ pontos: pontosPrev, desde: agora, ate: agora + 12 * H, agora })
  } catch (e) {
    // o obterPrevisao do plugin nunca lança (devolve { erro } em português): uma exceção é um erro
    // de programação — frase fixa e o erro no registo (I-32)
    registar(deps, 'erro a obter a previsão', e)
    pv = { erro: ERRO_PREVISAO }
  }
  if (!pv || pv.erro || !pv.previsao) return { erro: `Sem previsão que cubra a rota: ${pv?.erro || 'sem resposta'}. Não calculo sem previsão.` }
  if (pv.aviso && pv.texto) avisosGerais.push(pv.texto)
  const previsao = pv.previsao
  const tempoBruto = prev.criarTempo(previsao)
  const temMar = previsao.pontos.some(p => p.ondas?.some(x => x != null))
  if (!temMar) avisosGerais.push('Sem previsão do mar (ondas e corrente): as ondas ficam desconhecidas, e desconhecido não conta como calmo')
  // M-11: o pedido do mar falhou e as ondas vieram da previsão guardada mais recente (previsao.juntarMarDoArquivo)
  else if (previsao.marDoArquivo && Number.isFinite(Date.parse(previsao.marDoArquivo))) avisosGerais.push(`Ondas da previsão guardada há ${Math.max(0, Math.round((agora - Date.parse(previsao.marDoArquivo)) / H))} h (o pedido do mar falhou)`)

  // maré na barra do Tejo (sem dados do mar: corrente 0, com aviso)
  const nivel = prev.nivelDoMar(previsao)
  const preias = nivel ? mare.preiaMares(nivel.t, nivel.nivel) : []
  let correnteExtra
  if (preias.length) correnteExtra = mare.criarMareTejo(preias)
  else {
    correnteExtra = () => ({ v: 0, dir: 0 })
    avisosGerais.push('Sem dados do mar: a corrente de maré na barra do Tejo fica a 0')
  }
  // a maré para mostrar (05/12/2026: o Ivo decide "rio ou mar" por ela): a que está a decorrer e as do dia seguinte
  const resumoMare = nivel ? mare.resumoMare(nivel.t, nivel.nivel, { desde: agora - 13 * H, ate: agora + 36 * H }) : null
  const mareResultado = resumoMare && {
    local: resumoMare.local,
    aproximada: resumoMare.aproximada,
    eventos: resumoMare.eventos.map(e => ({ t: iso(e.t), tipo: e.tipo, altura: e.altura })),
    viragens: resumoMare.viragens.map(v => ({ t: iso(v.t), para: v.para }))
  }

  // noite pelo nascer e pôr do sol calculados (a meio caminho)
  const meio = { lat: (pos.lat + destino.largo[0]) / 2, lon: (pos.lon + destino.largo[1]) / 2 }
  const sol = nasceresPores(meio.lat, meio.lon, agora, Math.max(previsao.fim, agora) + 36 * H)
  const noite = passagem.noitePeloSol(sol.nasceres, sol.pores)

  const modelos = deps.modelos || {}
  const obtida = Date.parse(pv.obtida || previsao.obtida)
  const cenarios = criarCenarios({ tempoBruto, modelos, polar, obtida, tendPressao3h: Number.isFinite(inst.tendPressao3h) ? inst.tendPressao3h : null })

  // a bateria desconhecida (sem SoC fresco, ou o sensor perdido: inst.socPct null) nunca se assume (decisão do dono de
  // 05/10, como o gasóleo): soc null, a simulação corre sem o modelo da energia e a segurança dá o aviso vermelho
  const soc = Number.isFinite(inst.socPct) ? inst.socPct / 100 : null
  const socDesconhecido = soc == null
  if (socDesconhecido) avisosGerais.push(AVISO_BATERIA_GERAL)
  // o gasóleo desconhecido (sonda perdida ou sem leitura) nunca se assume (decisão do dono, F9): gasoleoInicial fica
  // null para a segurança, e a simulação corre com o número de trabalho
  const gasoleoInicial = Number.isFinite(inst.gasoleoL) ? inst.gasoleoL : null
  const gasoleoDesconhecido = gasoleoInicial == null
  if (gasoleoDesconhecido) avisosGerais.push(AVISO_GASOLEO_GERAL)

  // o vento previsto (a direção P50 corrigida, a mesma nos três cenários) para a regra do vento de terra
  const twd = (lat, lon, t) => cenarios.provavel.tempo(lat, lon, t).twd
  const ctx = { o, limites: limitesSeguranca(o), agora, costa, destino, tripulacao, sairAgora, previsao, cenarios, correnteExtra, noite, soc, socDesconhecido, gasoleoInicial, gasoleoDesconhecido, gasoleoSimulacao: gasoleoInicial ?? GASOLEO_DE_TRABALHO_L, twd }
  const log = typeof deps.log === 'function' ? deps.log : undefined

  // ---------- as alternativas ----------
  const horas = decisao.partidas(agora, { sairAgora, horas: o.horasPartidas, passoH: o.passoPartidasH, fim: previsao.fim })
  // As alternativas de um afastamento numa partida (lib/rotas.js gerarAlternativas). As que não
  // dependem do vento (acima dos 3 MN e sem rota direta) ficam guardadas; a distância à costa de
  // cada geometria mede-se uma vez (é a mesma em todas as partidas).
  const fixas = new Map() // afastamento → [alt]
  const distancias = new Map() // geometria → costaMinMn
  const distancia = (alt) => {
    if (alt.excluida) return null
    const k = alt.pontos.map(p => `${p.lat},${p.lon}`).join(';')
    if (!distancias.has(k)) distancias.set(k, seguranca.distanciaRotaCosta(costa, alt.pontos)?.mn ?? null)
    return distancias.get(k)
  }
  const alternativasDe = (d, tp) => {
    if (fixas.has(d)) return fixas.get(d)
    const alts = rotas.gerarAlternativas(costa, { partida: partidaGeo, destino, afastamento: d, twd, horaPartida: tp, log, opcoes: o.rotas })
    if (d > seguranca.PADRAO.afastamentoVentoTerra && !alts.some(a => a.direto)) fixas.set(d, alts)
    return alts
  }
  const candidatos = []
  const excluidasAgora = []
  const estat = { partidas: horas.length, simuladas: 0, excluidasRota: 0, foraDaPrevisao: 0, naoChega: 0, velaSemVela: 0 }
  for (let k = 0; k < horas.length; k++) {
    const tp = horas[k]
    await progresso(0.05 + 0.75 * k / horas.length, `a simular a partida ${decisao.quando(tp, agora, o.fuso)} (${k + 1} de ${horas.length})`)
    await ceder()
    let direta = false // a rota direta é a mesma a qualquer afastamento: só uma vez por partida
    for (const d of o.afastamentos) {
      for (const alt of alternativasDe(d, tp)) {
        if (alt.direto) { if (direta) continue; direta = true }
        if (alt.excluida) {
          estat.excluidasRota++
          if (tp === agora) excluidasAgora.push(alt.motivo)
          continue
        }
        for (const prop of ['vela', 'motor']) {
          estat.simuladas++
          const cand = avaliarCandidato(ctx, alt, tp, prop, distancia(alt))
          if (cand.foraDaPrevisao) { estat.foraDaPrevisao++; continue }
          if (cand.naoChega) { estat.naoChega++; continue }
          // "vela e motor" que nunca chega a pôr as velas (vento fraco em todos os cenários) é a
          // mesma passagem que "só motor": fica só a de motor, para as 3 melhores não se repetirem
          if (prop === 'vela' && CENARIOS.every(n => cand.resumos[n].horasVela === 0)) { estat.velaSemVela++; continue }
          candidatos.push(cand)
        }
      }
    }
  }
  // nenhuma passagem avaliada: com passagens simuladas, explica-se a causa verdadeira (a previsão
  // curta, não chegar dentro do tempo simulado, ou as duas); sem nenhuma simulada, todas as rotas
  // foram excluídas e segue para o veredicto "Não recomendado" com o motivo
  if (!candidatos.length && estat.simuladas > 0) return { erro: semPassagens(estat, { fim: previsao.fim, agora, o, nome: destino.nome }) }

  try { await deps.aoCandidatos?.(candidatos) } catch { /* só para diagnóstico (também se rejeitar) */ }

  // ---------- no mar: o abrigo mais perto (para "Volta ou abriga-te em X") ----------
  // também com "sair agora" (decisão do Ivo de 01/10: o Recalcular a navegar só pede a partida imediata)
  let abrigo = null
  if (emMar) {
    await progresso(0.82, 'a ver o abrigo mais perto')
    const a = await abrigoMaisPerto(ctx, { pos, partidaGeo, candidatos, distancia, log })
    if (a) {
      abrigo = { destino: a.destino, candidato: a.escolhido }
      try { await deps.aoAbrigo?.(a) } catch { /* só para diagnóstico (também se rejeitar) */ }
    }
  }

  // ---------- decisão ----------
  await progresso(0.85, 'a escolher as 3 melhores')
  const { top, veredicto } = decisao.decidir({ candidatos, agora, tripulacao, sairAgora, emMar, abrigo, fuso: o.fuso, excluidasAgora, horasPartidas: o.horasPartidas })

  // ---------- desistência (da melhor) e o objeto de cada alternativa ----------
  let desistencia = []
  let desistenciaResumo = null
  const rastos = new Map() // cand → o rasto provável (o da 1.ª serve a desistência e a alternativa)
  if (top.length) {
    await progresso(0.9, 'pontos de desistência')
    await ceder()
    rastos.set(top[0], simularProvavel(ctx, top[0]))
    const etaMotor = (pontosRota, t0) => {
      const r = passagem.simularPassagem({
        rota: pontosRota, partida: t0, tempo: cenarios.provavel.tempo, correnteExtra, velocidadeVela: cenarios.provavel.velocidadeVela, consumo: cenarios.provavel.consumo, noite,
        opcoes: { ...o.passagem, rpmCruzeiro: o.rpmCruzeiro, limiarVentoMotor: Infinity, fuso: o.fuso, maxHoras: 24 }
      })
      return r.resumo.chegou ? Date.parse(r.resumo.chegada) : null
    }
    const d = await pontosDesistencia({
      costa, rota: top[0].geometria, linhaTempo: rastos.get(top[0]).pontos, partida: porto, destino, eta: etaMotor,
      twd, log, opcoes: { fuso: o.fuso, rotas: o.rotas }
    })
    desistencia = d.pontos.map(p => ({ ...p, lat: Math.round(p.lat * 1e4) / 1e4, lon: Math.round(p.lon * 1e4) / 1e4, milhas: r1(p.milhas), abrigo: p.abrigo && { ...p.abrigo, milhas: r1(p.abrigo.milhas), rumo: Math.round(p.abrigo.rumo), twa: p.abrigo.twa == null ? null : Math.round(p.abrigo.twa) }, voltar: p.voltar && { ...p.voltar, milhas: r1(p.voltar.milhas), rumo: Math.round(p.voltar.rumo), twa: p.voltar.twa == null ? null : Math.round(p.voltar.twa) } }))
    desistenciaResumo = d.resumo
  }
  await progresso(0.95, 'avisos e precauções')
  const alternativas = []
  for (const [i, cand] of top.entries()) {
    await ceder()
    alternativas.push(montarAlternativa(ctx, cand, rastos.get(cand) || simularProvavel(ctx, cand), desistenciaResumo, i === 0))
  }
  // em "Sair agora" os avisos vermelhos da 1.ª vão também para os gerais (o gasóleo e a bateria
  // desconhecidos já lá estão, "Sem nível do gasóleo: confirma o depósito" e "Sem estado da bateria: confirma a
  // carga": não se repetem; os dois continuam a ser um aviso vermelho em cada alternativa)
  const jaNosGerais = new Set([...(gasoleoDesconhecido ? [seguranca.AVISO_GASOLEO_DESCONHECIDO] : []), ...(socDesconhecido ? [seguranca.AVISO_BATERIA_DESCONHECIDA] : [])])
  if (sairAgora && alternativas[0]?.avisosVermelhos?.length) avisosGerais.push(...alternativas[0].avisosVermelhos.filter(x => !jaNosGerais.has(x)))

  // o mini-mapa (desenho 3b-1): a janela das rotas, dos rastos e dos pontos de desistência; nunca
  // derruba o cálculo (sem mapa, o ecrã desativa o botão Mapa)
  let mapaResultado = null
  try {
    const pontosMapa = [...alternativas.flatMap(a => [...a.rota, ...a.rasto.map(p => [p.lat, p.lon])]), ...desistencia.map(p => [p.lat, p.lon])]
    if (!pontosMapa.length) pontosMapa.push([pos.lat, pos.lon], destino.largo)
    // o registo também para quando o mini-mapa não cabe ou não consegue proteger um ponto da rota
    mapaResultado = mapa.montarMapa(costa, { pontos: pontosMapa }, { log: (msg) => log?.(msg) })
  } catch (e) { log?.('mini-mapa', e) }

  const versoes = deps.versoes || {}
  const resultado = {
    calculadoEm: iso(agora),
    destino: { id: destino.id, nome: destino.nome, conhecido: destino.conhecido, abrigo: destino.abrigo, confirmado: !!destino.confirmado },
    partida: porto ? { id: porto.id, nome: porto.nome, emMar: false } : { nome: 'Posição atual', lat: pos.lat, lon: pos.lon, emMar: true },
    tripulacao,
    pessoas,
    sairAgora,
    veredicto,
    alternativas,
    desistencia,
    desistenciaResumo,
    previsao: { obtida: pv.obtida || previsao.obtida, idadeH: r2(Number.isFinite(pv.idadeH) ? pv.idadeH : (agora - Date.parse(previsao.obtida)) / H), aviso: pv.aviso || null, fim: iso(previsao.fim) },
    // I-16: com um modelo do vento, a parte da previsão a mais de 12 h foi sem ele (a nota di-lo)
    ia: { versoes, nota: notaIa(modelos, { previsaoAlemDoTreino: cenarios.previsaoAlemDoTreino }) },
    avisos: avisosGerais,
    estatisticas: { ...estat, candidatos: candidatos.length, recomendadas: candidatos.filter(x => decisao.recomendada(x, tripulacao)).length },
    mapa: mapaResultado,
    // a maré da barra para mostrar (lib/mare.js resumoMare); null sem dados do mar
    mare: mareResultado || null
  }
  await progresso(1, 'pronto')
  return resultado
}

module.exports = { PADRAO, calcular, resolverDestino, ventoDoMarNosRastos }
