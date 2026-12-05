'use strict'
// A caixa do motor (caixa 2) a fingir: as regras das ordens de LIGAR e PARAR tal como estão na caixa
// verdadeira (software/caixas/caixa2/ordens.h, rotacoes.h, reles.h e o ciclo do caixa2.ino), e um motor a
// fingir que obedece aos relés a fingir.
//
// Serve para experimentar no portátil, sem placas nem barco, o caminho inteiro de uma ordem:
// ecrã → plugin das caixas → cabo → caixa 1 → caixa 2 → relé → motor → rotações → "Pegou em 1,4 s".
//
// Duas diferenças para a caixa verdadeira, de propósito:
//   - esta caixa diz que finge (o batimento dela vai marcado), e por isso só aceita ordens a seco, como a
//     verdadeira quando tem o gerador de bancada ligado;
//   - aqui o motor também é a fingir, e obedece ao relé mesmo nas ordens a seco (na caixa verdadeira uma
//     ordem a seco não dá corrente a nada). É o que deixa ver um arranque e uma paragem do princípio ao fim.
//
// Não tem relógio lá dentro: o tempo (ms desde o arranque) vem de fora e só anda para a frente. A sorte da
// "vez" também se pode dar de fora, para os ensaios darem sempre o mesmo.

const crypto = require('node:crypto')
const { escrever } = require('../../../signalk-arlequin-caixas/lib/linhas')
const { assinar, LIGAR, PARAR, A_SECO } = require('../../../signalk-arlequin-caixas/lib/assinatura')
const { RESULTADO: R, FIM: F } = require('../../../signalk-arlequin-caixas/lib/ordens')

// Os tempos e os limites da caixa 2 verdadeira (test/caixa2.test.js compara-os com os ficheiros dela).
const TEMPOS = {
  LIGAR_MS: 8000, // o mais que o relé de LIGAR fica fechado
  PARAR_MS: 6000, // o mais que o de PARAR fica fechado, com rotações à vista
  PARAR_SEM_DADOS_MS: 4000, // e sem elas
  PEGOU_MS: 100, // rotações de motor a trabalhar seguidas durante este tempo: pegou
  PARADO_MS: 1000, // rotações a zero seguidas durante este tempo: parou
  VEZ_MS: 10000, // de quanto em quanto tempo a vez muda sozinha
  FRESCAS_MS: 3000, // rotações mais velhas do que isto não contam
  RPM_PEGOU: 400, // daqui para cima o motor já trabalha sozinho
  RPM_PARADO: 50, // abaixo disto está parado
  ESTADO_MS: 1000, // o estado sai de segundo a segundo,
  ESTADO_COM_RELE_MS: 250, // quatro vezes por segundo com um relé fechado,
  ESTADO_INTERVALO_MS: 50 // e logo que muda, mas nunca mais do que 20 vezes por segundo
}

// O motor a fingir. Não vem de medida nenhuma: são números redondos, parecidos com os de um diesel pequeno.
const MOTOR = {
  ARRANQUE_RPM: 220, // as rotações a que o motor de arranque o roda
  ARRANQUE_MS: 1300, // quanto tempo de arranque seguido é preciso para ele pegar
  RALENTI: 850, // as rotações com que fica depois de pegar
  PARAGEM_MS: 1500 // quanto tempo de PARAR seguido é preciso para ele parar
}

const sorteVerdadeira = () => crypto.randomBytes(4).readUInt32BE(0)

// chave: a chave do motor (um Buffer de 16 bytes), ou null para uma caixa que ainda não a tem.
// sorte(): um número de 32 bits para a vez (por omissão, tirado à sorte a sério).
// painel: false é o painel do motor desligado (a caixa não vê rotações e o motor não trabalha).
// aTrabalhar: o motor começa a trabalhar, ao ralenti. pega: false é um motor que não pega.
// ciclo (s) e rpmCruzeiro: o programa automático de antes de haver ordens (parado na primeira metade do
// ciclo, a rpmCruzeiro na segunda). Vale até chegar a primeira ordem; 0 é não haver programa.
// rssi: a força do rádio que vai no estado, em dBm.
function criarCaixa2 ({ chave = null, sorte = sorteVerdadeira, painel = true, aTrabalhar = false, pega = true, ciclo = 0, rpmCruzeiro = 2100, rssi = -58 } = {}) {
  // ---------- o motor a fingir ----------
  let automatico = painel && ciclo > 0
  let aRodar = painel && aTrabalhar // trabalha sozinho
  let rpmProprio = MOTOR.RALENTI // a quantas trabalha, quando trabalha
  let arranqueDesde = null // desde quando o motor de arranque o roda (o relé de LIGAR fechado)
  let pararDesde = null // desde quando lhe cortam o gasóleo (o relé de PARAR fechado)

  function motorAvanca (t) {
    if (automatico) {
      aRodar = (t % (ciclo * 1000)) >= ciclo * 500
      rpmProprio = rpmCruzeiro
      return
    }
    if (arranqueDesde !== null && pega && t - arranqueDesde >= MOTOR.ARRANQUE_MS) {
      aRodar = true
      rpmProprio = MOTOR.RALENTI
      arranqueDesde = null
    }
    if (pararDesde !== null && aRodar && t - pararDesde >= MOTOR.PARAGEM_MS) aRodar = false
  }
  const motorRpm = () => (aRodar ? rpmProprio : arranqueDesde !== null ? MOTOR.ARRANQUE_RPM : 0)

  // ---------- os relés a fingir (reles.h): um de cada vez, e cada um abre sozinho no fim do tempo ----------
  let rele = 0 // 0: nenhum; LIGAR ou PARAR
  let releAte = 0 // a hora a que o fechado abre

  // É aqui que o motor a fingir "sente" os botões: largar o arranque antes de pegar deixa-o parado, e
  // largar o PARAR antes de ele parar deixa-o a trabalhar.
  function releMuda (qual, t) {
    rele = qual
    arranqueDesde = qual === LIGAR && !aRodar ? t : null
    pararDesde = qual === PARAR ? t : null
  }
  const relesLarga = (t) => releMuda(0, t)
  function relesFecha (qual, ms, t) {
    relesLarga(t)
    releAte = t + ms
    releMuda(qual, t)
  }
  function relesCorre (t) {
    if (rele !== 0 && t >= releAte) relesLarga(t)
  }
  const relesFalta = (t) => (rele === 0 || releAte <= t ? 0 : releAte - t)

  // ---------- as rotações que a caixa vê (rotacoes.h) ----------
  let rotHa = false // já chegou alguma leitura
  let rotRpm = 0 // a última
  let rotQuando = 0 // e a hora dela
  // as séries de leituras seguidas desde o princípio da ordem em curso: de motor a trabalhar e de motor parado
  let acima = 0; let abaixo = 0; let acimaDesde = 0; let abaixoDesde = 0

  function rotacoesVe (rpm, t) {
    if (rpm >= TEMPOS.RPM_PEGOU) {
      if (acima === 0) acimaDesde = t
      acima++
    } else {
      acima = 0
    }
    if (rpm < TEMPOS.RPM_PARADO) {
      if (abaixo === 0) abaixoDesde = t
      abaixo++
    } else {
      abaixo = 0
    }
    rotRpm = rpm
    rotQuando = t
    rotHa = true
  }
  const rotacoesFrescas = (t) => rotHa && t - rotQuando <= TEMPOS.FRESCAS_MS
  const rotacoesPegou = (ms) => acima >= 2 && rotQuando - acimaDesde >= ms
  const rotacoesParou = (ms) => abaixo >= 2 && rotQuando - abaixoDesde >= ms

  // ---------- as ordens (ordens.h) ----------
  let vez = 0 // a vez que a próxima ordem tem de trazer (nunca 0)
  let vezDesde = 0
  let vezUltima = 0 // a vez da última ordem que chegou (0: nenhuma)
  let resultado = R.NENHUMA
  let emCurso = 0 // 0: nenhuma; LIGAR ou PARAR
  let aSeco = false // a última ordem aceite foi a seco
  let comDados = false // a ordem em curso começou com rotações à vista
  let inicio = 0
  let fim = F.NENHUM
  let duracao = 0
  let porMandar = false // o estado mudou: é para mandar já

  // Tira uma vez nova: nunca 0, nem a que estava, nem a da última ordem.
  function roda (t) {
    let nova
    do { nova = sorte() >>> 0 } while (nova === 0 || nova === vez || nova === vezUltima)
    vez = nova
    vezDesde = t
    porMandar = true
  }

  function acaba (como, t) {
    duracao = Math.min(t - inicio, 0xFFFF)
    fim = como
    emCurso = 0
    porMandar = true
  }

  // A ordem vale (a vez e a assinatura já se viram): fecha o relé, se as regras do motor deixarem.
  function obedece (qual, seco, t) {
    if (!seco) return R.A_FINGIR // esta caixa finge o motor: a valer não fecha relé nenhum
    const ha = rotacoesFrescas(t)
    let ms
    if (qual === LIGAR) {
      if (rele !== 0) return R.OCUPADA
      if (!ha) return R.SEM_MOTOR
      if (rotRpm > TEMPOS.RPM_PARADO) return R.A_TRABALHAR
      ms = TEMPOS.LIGAR_MS
    } else {
      if (rele === PARAR) return R.OCUPADA // já está a parar
      ms = ha ? TEMPOS.PARAR_MS : TEMPOS.PARAR_SEM_DADOS_MS
    }
    relesFecha(qual, ms, t)
    acima = 0
    abaixo = 0
    emCurso = qual
    aSeco = seco
    comDados = ha
    inicio = t
    fim = F.NENHUM
    duracao = 0
    return R.ACEITE
  }

  const confere = (qualInteiro, v, a, b) => {
    const [x, y] = assinar(chave, qualInteiro, v)
    return x === (a >>> 0) && y === (b >>> 0)
  }

  // Chegou uma ordem (pelo rádio, da caixa 1). Devolve o que a caixa lhe respondeu, que é também o que
  // vai no estado. qualInteiro: LIGAR ou PARAR, mais A_SECO; v: a vez; a e b: a assinatura.
  function ordem (qualInteiro, v, a, b, t) {
    automatico = false // chegou uma ordem: daqui em diante o motor só faz o que lhe mandarem
    relesCorre(t)
    // A segunda cópia de uma ordem já tratada não é ordem nova: só se volta a dizer o que se respondeu.
    if (v !== vez && v === vezUltima && vezUltima !== 0) {
      porMandar = true
      return resultado
    }
    const qual = qualInteiro & ~A_SECO & 0xFF
    const seco = (qualInteiro & A_SECO) !== 0
    const aVezCerta = v === vez
    let r
    if (qual !== LIGAR && qual !== PARAR) r = R.FORA_DOS_LIMITES
    else if (!chave) r = R.SEM_CHAVE
    else if (!aVezCerta) r = R.VEZ
    else if (!confere(qualInteiro, v, a, b)) r = R.ASSINATURA
    else r = obedece(qual, seco, t)
    vezUltima = v
    resultado = r
    porMandar = true
    if (aVezCerta) roda(t) // cada vez serve para uma tentativa só, tenha valido ou não
    return r
  }

  // Muda a vez quando é tempo e larga o relé da ordem em curso quando o motor diz que já chega.
  function ordensCorre (t) {
    if (t - vezDesde >= TEMPOS.VEZ_MS) roda(t)
    if (emCurso === 0) return
    const ha = rotacoesFrescas(t)
    if (rele !== emCurso) {
      // o relé já abriu, pelo tempo dele
      if (emCurso === LIGAR) acaba(F.NAO_PEGOU, t)
      else if (!comDados || !ha) acaba(F.DADA, t)
      else acaba(rotRpm < TEMPOS.RPM_PARADO ? F.PAROU : F.NAO_PAROU, t)
      return
    }
    if (emCurso === LIGAR) {
      if (!ha) {
        relesLarga(t)
        acaba(F.SEM_DADOS, t)
      } else if (rotacoesPegou(TEMPOS.PEGOU_MS)) {
        relesLarga(t)
        acaba(F.PEGOU, t)
      }
    } else if (comDados && ha && rotacoesParou(TEMPOS.PARADO_MS)) {
      relesLarga(t)
      acaba(F.PAROU, t)
    }
  }

  // ---------- o estado, como a caixa 1 o passa ao portátil ($AQO) ----------
  function estado (t) {
    const ha = rotacoesFrescas(t)
    return escrever('O', [vez, vezUltima, resultado, rele, aSeco ? 1 : 0, fim, Math.min(relesFalta(t), 0xFFFF), duracao, chave ? 1 : 0, ha ? 1 : 0, ha ? rotRpm : 0, rssi])
  }

  let ultimoEstado = -Infinity
  let proximoEstado = 0

  // O estado, se for altura de o mandar: de segundo a segundo, mais vezes com um relé fechado, e logo que
  // alguma coisa muda. Devolve as linhas (uma ou nenhuma).
  function novidades (t) {
    if (!((porMandar && t - ultimoEstado >= TEMPOS.ESTADO_INTERVALO_MS) || t >= proximoEstado)) return []
    porMandar = false
    ultimoEstado = t
    proximoEstado = t + (rele !== 0 ? TEMPOS.ESTADO_COM_RELE_MS : TEMPOS.ESTADO_MS)
    return [estado(t)]
  }

  // Uma volta do ciclo da caixa, pela ordem da verdadeira: os relés, as rotações que chegam do motor (uma
  // leitura por volta, com o painel ligado), as ordens e o estado. Devolve as linhas do estado que
  // saíram e como está o motor a fingir, para quem escreve as tramas dele.
  function passo (t) {
    relesCorre(t)
    motorAvanca(t)
    if (painel) rotacoesVe(motorRpm(), t)
    ordensCorre(t)
    return { linhas: novidades(t), painel, rpm: motorRpm() }
  }

  roda(0) // como a caixa ao arrancar

  return { passo, ordem, novidades, estado }
}

module.exports = { criarCaixa2, TEMPOS, MOTOR }
