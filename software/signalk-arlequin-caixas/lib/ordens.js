'use strict'
// As ordens de LIGAR e PARAR o motor, do lado do portátil.
//
// O caminho de uma ordem: ecrã → este plugin → cabo USB → caixa 1 → rádio → caixa 2 → relé em paralelo com
// o botão do painel. Quem decide é a caixa 2 (software/caixas/caixa2/ordens.h): só obedece a uma ordem
// assinada com a chave (lib/assinatura.js) e com a "vez" do momento, e é ela que larga o relé, sozinha,
// quando o motor pega ou para. Daqui só se pede e se conta o que ela respondeu.
//
// A caixa 2 diz como está de segundo a segundo (e logo que alguma coisa muda), numa linha $AQO que a
// caixa 1 passa pelo cabo: a vez que a próxima ordem tem de trazer, o que respondeu à última, o relé que
// tem fechado, como acabou a última ordem e se vê as rotações do motor. Tudo o que aqui se sabe vem daí.
//
// Uma ordem:
//   1. assina-se com a vez do último estado e manda-se à caixa 1 ($AQC,ordem,...);
//   2. espera-se por um estado em que a "vez da última ordem" seja a nossa: é a resposta;
//   3. sem resposta, repete-se a mesma ordem (a caixa 2 só obedece a uma cópia: às outras responde o que
//      respondeu à primeira). Se entretanto a vez mudou sem a ordem ter sido tratada, assina-se de novo
//      com a vez nova. Ao todo TENTATIVAS envios; depois desiste-se e diz-se porquê.
// Depois de aceite, o relé é da caixa 2: aqui só se fica à espera de que ela diga como acabou, para o
// mostrar uns segundos no ecrã.
//
// O que o ecrã mostra sai de botoes(): se cada botão vale, o estado numa frase e o resultado da última
// ordem. As frases são para o Ivo ler ao leme: dizem o que se passa e, quando há, o que fazer.

const { escrever } = require('./linhas')
const { camposDaOrdem, LIGAR, PARAR, A_SECO } = require('./assinatura')

// Os números são os de software/caixas/comum/src/arlequin_radio.h (test/ordens.test.js compara-os).
const RESULTADO = { NENHUMA: 0, ACEITE: 1, ASSINATURA: 2, VEZ: 3, SEM_CHAVE: 4, SEM_MOTOR: 5, A_TRABALHAR: 6, OCUPADA: 7, FORA_DOS_LIMITES: 8, SEM_RELOGIO: 9, A_FINGIR: 10 }
const FIM = { NENHUM: 0, PEGOU: 1, NAO_PEGOU: 2, SEM_DADOS: 3, PAROU: 4, NAO_PAROU: 5, DADA: 6 }

const FRESCO = 3000 // ms: um estado da caixa 2 mais velho do que isto já não serve para decidir nada
const ESPERA = 400 // ms à espera da resposta a uma ordem, antes de a repetir
const TENTATIVAS = 3 // envios de uma ordem, ao todo
const ULTIMA = 20000 // ms que o resultado da última ordem fica à vista
const RPM_PARADO = 50 // até aqui o motor conta como parado (o ROTACOES_PARADO da caixa 2)
const CURSO = 15000 // ms à espera de saber como acabou uma ordem aceite (a mais comprida dura 8 s)

const RECUSAS = {
  [RESULTADO.ASSINATURA]: 'A caixa do motor não reconheceu a chave: é preciso dar-lha outra vez',
  [RESULTADO.SEM_CHAVE]: 'A caixa do motor ainda não tem chave',
  [RESULTADO.SEM_MOTOR]: 'Sem dados do motor (painel desligado?)',
  [RESULTADO.A_TRABALHAR]: 'O motor já está a trabalhar',
  [RESULTADO.OCUPADA]: 'Há uma ordem a decorrer',
  [RESULTADO.FORA_DOS_LIMITES]: 'A caixa do motor não conhece esta ordem',
  [RESULTADO.SEM_RELOGIO]: 'A caixa do motor recusou: o relógio dos relés falhou',
  [RESULTADO.A_FINGIR]: 'A caixa do motor está a fingir o motor: só aceita ordens a seco'
}
// O que a caixa 1 responde ($AQR,ordem,...) quando a ordem nem chega a sair pelo rádio.
const DA_CAIXA_1 = {
  'sem-radio': 'O rádio da caixa dos instrumentos está desligado',
  falhou: 'A caixa dos instrumentos não conseguiu mandar a ordem pelo rádio',
  desconhecido: 'A caixa dos instrumentos tem o programa antigo: falta gravá-la'
}

const segundos = (ms) => (ms / 1000).toFixed(1).replace('.', ',')

// Como acabou a última ordem aceite, por palavras, e se é má notícia.
function comoAcabou (l) {
  const fins = {
    [FIM.PEGOU]: [`Pegou em ${segundos(l.duracaoMs)} s`, false],
    [FIM.NAO_PEGOU]: [`Não pegou em ${segundos(l.duracaoMs)} s`, true],
    [FIM.SEM_DADOS]: ['Arranque interrompido: a caixa deixou de ver as rotações', true],
    [FIM.PAROU]: ['Parado', false],
    [FIM.NAO_PAROU]: ['Não parou: usa o STOP do painel', true],
    [FIM.DADA]: ['Ordem de parar dada', false]
  }
  const [texto, ma] = fins[l.fim] || [`A ordem acabou (${l.fim})`, false]
  return { texto: l.seco ? `${texto} (a seco)` : texto, ma }
}

// mandar(linha): escreve uma linha no cabo da caixa 1 e diz se o cabo a aceitou (true/false).
// chave(): a chave do motor deste portátil (um Buffer), ou null se ainda não há.
function novasOrdens ({ mandar, chave }) {
  let estado = null // o último $AQO, já lido (lib/linhas.js)
  let visto = -Infinity // e a hora dele
  let pendente = null // a ordem que está a ser enviada: { qual, seco, chave, vez, tentativas, prazo, resolver }
  let curso = null // uma ordem aceite de que ainda não se sabe o fim: { ate }
  let ultima = null // o que há a dizer da última ordem: { texto, ma, em }
  let aEsperaDesde = null // desde quando a caixa 2 dá sinal de vida sem dizer o estado das ordens

  const nao = (texto) => Promise.resolve({ ok: false, texto })

  // A ordem pendente acabou (aceite, recusada ou sem resposta). O que correu mal fica à vista no ecrã.
  function acabar (r) {
    const p = pendente
    pendente = null
    clearTimeout(p.prazo)
    if (!r.ok) ultima = { texto: r.texto, ma: true, em: Date.now() }
    p.resolver(r)
  }
  const falhar = (texto) => acabar({ ok: false, texto })

  // Manda a ordem pendente (a primeira vez ou uma repetição) assinada para a vez dada.
  function sair (vez) {
    const p = pendente
    p.vez = vez
    p.tentativas++
    clearTimeout(p.prazo)
    const linha = escrever('C', ['ordem', ...camposDaOrdem(p.chave, p.qual | (p.seco ? A_SECO : 0), vez)])
    if (!mandar(linha)) return falhar('O cabo da caixa dos instrumentos não aceitou a ordem')
    p.prazo = setTimeout(() => {
      if (pendente !== p) return
      if (p.tentativas >= TENTATIVAS) return falhar('A caixa do motor não respondeu à ordem')
      sair(p.vez)
    }, ESPERA)
  }

  // A vez mudou antes de a ordem valer: assina-se de novo com a vez nova, enquanto houver tentativas.
  function outraVez (vez) {
    if (pendente.tentativas >= TENTATIVAS) return falhar('A ordem não chegou a tempo: tenta outra vez')
    sair(vez)
  }

  // Pede uma ordem (LIGAR ou PARAR). Devolve sempre uma promessa de { ok, texto }: ok quer dizer que a
  // caixa 2 a aceitou e fechou o relé; como acaba vê-se depois, em botoes().ultima.
  function pedir (qual, { seco = false } = {}) {
    if (qual !== LIGAR && qual !== PARAR) return nao('Ordem desconhecida')
    if (pendente) return nao('Há uma ordem a ser enviada')
    if (estado === null || Date.now() - visto > FRESCO) return nao('A caixa do motor não responde')
    if (!estado.chave) return nao('A caixa do motor ainda não tem chave')
    const k = chave()
    if (!k) return nao('O portátil ainda não tem a chave do motor')
    // O que a caixa 2 ia recusar nem chega a sair. Quem manda continua a ser ela: isto só poupa uma ida
    // ao rádio e dá a mesma resposta mais depressa.
    if (qual === LIGAR) {
      if (estado.rele !== 0) return nao('Há uma ordem a decorrer')
      if (!estado.motor) return nao(RECUSAS[RESULTADO.SEM_MOTOR])
      if (estado.rpm > RPM_PARADO) return nao(RECUSAS[RESULTADO.A_TRABALHAR])
    } else if (estado.rele === PARAR) {
      return nao('Há uma ordem a decorrer')
    }
    return new Promise((resolve) => {
      pendente = { qual, seco: seco === true, chave: k, vez: 0, tentativas: 0, prazo: null, resolver: resolve }
      ultima = null // uma ordem nova tira da vista o resultado da anterior
      sair(estado.vez)
    })
  }

  // Chegou um estado da caixa 2 ($AQO).
  function aoEstado (l) {
    estado = l
    visto = Date.now()
    if (pendente) {
      const p = pendente
      if (l.vezUltima === p.vez) {
        // a caixa 2 tratou a nossa ordem: é a resposta
        if (l.resultado === RESULTADO.ACEITE) {
          curso = { ate: visto + CURSO }
          acabar({ ok: true, texto: p.qual === LIGAR ? 'A dar ao arranque…' : 'A parar…' })
        } else if (l.resultado === RESULTADO.VEZ) {
          outraVez(l.vez) // a vez mudou mesmo antes de a ordem lá chegar
        } else {
          falhar(RECUSAS[l.resultado] || `A caixa do motor recusou a ordem (${l.resultado})`)
        }
      } else if (l.vez !== p.vez) {
        outraVez(l.vez) // a vez mudou sozinha e a nossa ordem ainda não foi tratada
      }
    }
    if (curso) {
      if (l.rele === 0 && l.fim !== FIM.NENHUM) {
        ultima = { ...comoAcabou(l), em: visto }
        curso = null
      } else if (visto > curso.ate) {
        curso = null // nunca se soube o fim (a caixa recomeçou a meio): não se inventa
      }
    }
  }

  // Chegou a resposta da caixa 1 a um comando ($AQR). Só interessa a que diz que a ordem não saiu.
  function aoResposta (l) {
    if (!pendente || l.comando !== 'ordem' || l.resultado === 'enviada') return
    falhar(DA_CAIXA_1[l.resultado] || `A caixa dos instrumentos recusou a ordem (${l.resultado})`)
  }

  // O que o ecrã mostra. caixa1 e caixa2: se cada caixa está a dar sinal de vida (o batimento).
  function botoes ({ caixa1, caixa2 }) {
    const agora = Date.now()
    const u = ultima && agora - ultima.em <= ULTIMA ? ultima : null
    const r = (ligar, parar, texto, seco = false) => ({ ligar, parar, estado: texto, ultima: u ? u.texto : null, ma: u ? u.ma : false, seco })
    if (!caixa1 || !caixa2) aEsperaDesde = null
    if (!caixa1) return r(false, false, 'Sem a caixa dos instrumentos (o cabo USB da caixa 1)')
    if (estado === null) {
      if (!caixa2) return r(false, false, 'A caixa do motor não responde')
      // A caixa 2 dá sinal de vida mas não o estado das ordens. Nos primeiros segundos é só ele que ainda
      // não chegou; se não vier, é porque uma das caixas tem o programa de antes de 04/12/2026.
      if (aEsperaDesde === null) aEsperaDesde = agora
      return r(false, false, agora - aEsperaDesde <= FRESCO ? 'À espera da caixa do motor…' : 'Falta gravar o programa novo nas caixas')
    }
    if (agora - visto > FRESCO) return r(false, false, 'A caixa do motor não responde')
    const e = estado
    if (!e.chave) return r(false, false, 'A caixa do motor ainda não tem chave')
    if (!chave()) return r(false, false, 'O portátil ainda não tem a chave do motor')
    const seco = e.rele !== 0 && e.seco
    if (pendente) return r(false, false, 'A enviar a ordem…', seco)
    if (e.rele === LIGAR) return r(false, true, 'A dar ao arranque…', seco) // PARAR passa à frente de um LIGAR a meio
    if (e.rele === PARAR) return r(false, false, 'A parar…', seco)
    if (!e.motor) return r(false, true, 'Sem dados do motor (painel desligado?)')
    if (e.rpm > RPM_PARADO) return r(false, true, 'Motor a trabalhar')
    return r(true, true, 'Motor parado')
  }

  // O plugin parou: uma ordem a caminho acaba já, sem ficar nada marcado.
  function fechar () {
    if (!pendente) return
    const p = pendente
    pendente = null
    clearTimeout(p.prazo)
    p.resolver({ ok: false, texto: 'O programa das caixas parou' })
  }

  return { pedir, aoEstado, aoResposta, botoes, fechar }
}

module.exports = { novasOrdens, RESULTADO, FIM, FRESCO, ESPERA, TENTATIVAS, ULTIMA, RPM_PARADO, CURSO }
