'use strict'
// Plugin SignalK: o que a caixa 1 manda pelo cabo USB (a roda do log, o mostrador do vento, o sensor
// de movimento e as tramas do motor que a caixa 2 lhe passa pelo rádio) → SignalK.
//
// As caixas só leem e mandam em bruto; as contas e as calibrações são daqui (lib/contas.js), com os
// números na configuração do plugin, para se corrigirem sem regravar as placas.
//
// Regras:
//   - Nunca um valor velho (K-07): cada grandeza vale enquanto a última linha dela tiver 5 s ou menos;
//     depois publica-se a null, a medida e o que veio em bruto. O relógio é o do portátil, para um
//     salto de hora (o portátil adormeceu e acordou) envelhecer tudo de uma vez.
//   - Sem o batimento da caixa 1 há 5 s ou menos nada sai como medição: é por ele que se sabe se a
//     caixa finge, e uma caixa calada não pode deixar valores a parecer atuais.
//   - Dados a fingir nunca ensinam a AI: com "ensaio" ligado, ou com uma das duas caixas a dizer que
//     finge, todas as atualizações levam o $source 'arlequin-simulador.caixas' (a caixa negra marca
//     "simulado" o que vem de 'arlequin-simulador' ou 'arlequin-simulador.*').
//   - A proa só sai quando o sensor confia na bússola dele: com a confiança a 0, ou com o erro que ele
//     próprio estima acima do limite da configuração, a proa vai a null e o estado do plugin diz porquê.
//     O adornamento e o caimento vêm da gravidade e saem na mesma.
//   - As tramas do motor seguem logo para o plugin do motor, pelo evento 'arlequin-j1939', com a hora
//     do portátil. O estado de cada caixa vai em arlequin.caixas.N.estado; o aviso da caixa 2 calada
//     é do plugin do motor, daqui só sai o da caixa 1 (lib/caixas.js).
//   - O sensor de movimento: a caixa 1 diz no batimento como ele está, e isso vai em
//     arlequin.caixas.1.sensor, com o motivo do último arranque da placa e os toques no RST. Um sensor
//     que não volta acende o aviso notifications.arlequin.caixas.sensor.
//   - Linhas que não se percebem contam-se e mostram-se no estado do plugin e no /estado; nunca uma
//     mensagem por linha no registo.
//   - As cópias da ponte USB das placas deitam-se fora: uma linha igual à anterior, chegada menos de
//     20 ms depois dela, não conta. Neste portátil, ao abrir a porta depois de uns segundos fechada com
//     a caixa a mandar poucas linhas, chegam até 200 KB de cópias das últimas linhas no primeiro
//     segundo, mais depressa do que o fio leva (visto a 23/11/2026, com duas bibliotecas de porta
//     série). São linhas válidas, só que repetidas aos milhares, e enchiam o bloco do movimento. A caixa
//     nunca manda duas linhas iguais tão juntas, e a mesma frase do vento um décimo de segundo depois
//     continua a contar.
//
//   - O B330 (AIS e GPS) também se liga por USB, e é este plugin que lhe procura a porta (lib/b330.js):
//     para o Windows ele e as caixas são o mesmo aparelho, e só pelo que cada um diz se sabe qual é
//     qual. As frases dele não se leem aqui: seguem para a entrada "b330" do servidor. As duas procuras
//     provam as portas uma de cada vez, a da caixa 1 primeiro.
//
//   - As ordens de LIGAR e PARAR o motor saem daqui para a caixa 1, pelo mesmo cabo, e ela passa-as
//     pelo rádio à caixa 2 (lib/ordens.js). Quem decide é a caixa 2: daqui só se pede (POST /motor/ligar
//     e /motor/parar, que é o que os botões do ecrã fazem) e se conta o que ela respondeu. O que os
//     botões mostram vai em arlequin.motor.botoes: de segundo a segundo e logo que muda. Com o plugin em
//     ensaio, com uma caixa a fingir ou com "motorASeco" ligado, as ordens vão a seco: a caixa 2 faz as
//     contas todas sem dar corrente a nenhum relé.
//
//   - O barómetro (um BME280 nos pinos D32 e D33 da caixa 1) só existe com "barometro" ligado na
//     configuração: desligado, daqui não sai nada sobre a pressão e a caixa não recebe comando nenhum (os
//     dois pinos ficam quietos). Ligado, a caixa manda os bytes do sensor ($AQP) e as contas são de
//     lib/barometro.js: environment.outside.pressure, environment.inside.temperature e
//     environment.inside.relativeHumidity (o sensor está dentro da caixa). Enquanto a caixa não mandar
//     leituras, pede-se-lhe de 10 em 10 s que ligue o barómetro (ela esquece-o quando perde a corrente).
//
//   - A velocidade na água é a da roda do log. Parada com o barco a andar pelo GPS (3 nós ou mais, 2 min
//     seguidos) é roda sem sinal: a velocidade na água sai a null e arlequin.caixas.log.estado diz
//     'sem-sinal', até ao primeiro impulso (lib/contas.js, avaliarRoda). O GPS não é das caixas (vem do
//     B330): lê-se da árvore, e vale enquanto a hora dele mudou há 10 s ou menos.
//   - O vento real faz-se aqui (era do signalk-derived-data, que o fazia sempre com a velocidade na
//     água: com a roda a zero saía igual ao aparente). Com a roda a contar, pela roda; se não, pela
//     velocidade do GPS; sem GPS e com a roda parada sem estar dada por avariada, barco parado.
//     arlequin.caixas.vento.realPor diz qual: 'roda' ou 'gps'. A direção (environment.wind.directionTrue)
//     é pela bússola quando o sensor confia nela e há declinação na árvore; se não, pelo rumo do GPS a
//     partir de 1,5 nós (arlequin.caixas.vento.direcaoPor: 'bussola' ou 'gps').
//
//   - O acerto da bússola: o sensor de movimento acerta-a sozinho, com o barco a rodar, mas só grava
//     esse acerto a pedido (a gravação periódica está desligada na caixa), e sem o gravar perde-o quando
//     fica sem corrente. O POST /bussola/guardar (o botão do ecrã) pergunta ao sensor quantas gravações
//     já fez, manda-lhe guardar e só responde "guardado" quando ele confirma mais uma; com a confiança
//     da bússola abaixo de 2 (de 0 a 3) recusa, para não se gravar um acerto mau.
//     arlequin.caixas.bussola.guardadoEm diz quando foi a última, desde que o programa arrancou.
//
// A proa e a atitude saem 2 vezes por segundo; o resto, 1 vez. O bloco do movimento (as leituras do
// sensor de um segundo, tal como chegaram) sai num caminho só, para a caixa negra o gravar.

const { ler, linhaMotor, escrever } = require('./lib/linhas')
const contas = require('./lib/contas')
const { novoBloco, juntar, fechar, emFalta } = require('./lib/movimento')
const { novoEstadoCaixas, anotarBatimento, anotarPorta, avaliarCaixas } = require('./lib/caixas')
const { abrirFonte: abrirFonteVerdadeira, novaVez } = require('./lib/fonte')
const { abrirB330: abrirB330Verdadeiro } = require('./lib/b330')
const { novasOrdens } = require('./lib/ordens')
const { LIGAR, PARAR, lerChave: lerChaveVerdadeira } = require('./lib/assinatura')
const barometro = require('./lib/barometro')
const { abrirRede: abrirRedeVerdadeira, ordemDoPiloto, MODOS: MODOS_DA_REDE } = require('./lib/rede')

const VELHO = 5000 // uma linha mais velha do que isto já não vale
const PASSO = 500 // ms: a atitude sai a cada passo, o resto de dois em dois
const COPIA = 20 // ms: uma linha igual à anterior e mais junta do que isto é cópia da ponte USB
const SIMULADO = 'arlequin-simulador.caixas'
const BOTOES = 'arlequin.motor.botoes' // o que os botões LIGAR e PARAR do ecrã mostram
const CHAVE_VALE = 2000 // ms: a chave do motor relê-se do ficheiro, no máximo, de 2 em 2 s
const PEDIR_BAROMETRO = 10000 // ms: com o barómetro calado, de quanto em quanto tempo se pede à caixa 1 que o ligue
const BAROMETRO = 'arlequin.caixas.barometro' // 'a-medir', 'a-ligar', 'sem-sensor', 'programa-antigo' ou 'sem-resposta'
const GPS_VELHO = 10000 // ms: a velocidade e o rumo do GPS valem enquanto a hora deles mudou há isto ou menos
const RUMO_GPS_DESDE = 1.5 * contas.NO // m/s: abaixo disto o rumo do GPS não serve para a direção do vento
const PRAZO_DA_CAIXA = 2000 // ms: quanto se espera pela resposta da caixa 1 a uma pergunta
const CONFIRMAR_DE = 1000 // ms: depois de mandar guardar, de quanto em quanto tempo se pergunta ao sensor se gravou
const CONFIRMAR_VEZES = 5 // e quantas vezes, antes de desistir
const CONFIANCA_PARA_GUARDAR = 2 // a confiança do sensor na bússola dele (0 a 3) a partir da qual o acerto se guarda
const GUARDADO = 'arlequin.caixas.bussola.guardadoEm' // quando se guardou o acerto da bússola pela última vez (null: ainda não)
const PARADO = { ligar: false, parar: false, estado: 'O programa das caixas está parado', ultima: null, ma: false, seco: false }
const GRAU = Math.PI / 180
const EIXOS = ['+x', '-x', '+y', '-y', '+z', '-z']
const DIZER = { 'a-receber': 'a receber', 'sem-ligacao': 'sem ligação' }
const POR_OMISSAO = {
  porta: 'auto',
  portaB330: 'auto',
  redePiloto: 'desligada',
  ensaio: false,
  motorASeco: false,
  barometro: false,
  nosPorHz: 0.2,
  desvioVento: 0,
  fatorVento: 1,
  eixoProa: '+y',
  eixoCima: '+z',
  desvioProa: 0,
  desvioAdorno: 0,
  desvioCaimento: 0,
  erroMaxProa: 20,
  tabelaDesvios: [],
  posicaoSensor: { vante: 0, estibordo: 0, acima: 0 },
  acelerometro: { desvio: [0, 0, 0], escala: [1, 1, 1] }
}

const fresco = (visto, agora) => agora - visto <= VELHO
const numero = (v) => (Number.isFinite(v) ? v : null)

// Um pedido de mexer no motor só vale vindo da página que este servidor serviu: uma página de outro sítio,
// aberta no mesmo browser, podia mandá-lo sem ninguém ver. O browser diz sempre de onde vem um POST (o
// cabeçalho Origin); um programa do portátil, como os ensaios, não o manda, e passa.
const TECLAS_DO_PILOTO = ['-10', '-1', '+1', '+10', 'standby', 'auto', 'vento', 'rota', 'virar-bombordo', 'virar-estibordo']
const TECLAS_DE_RUMO = ['-10', '-1', '+1', '+10']
const VIRAR = { 'virar-bombordo': -1, 'virar-estibordo': 1 } // o lado para onde o barco roda
const ENTRE_TECLAS = 150 // ms: o mínimo entre duas teclas de rumo seguidas
const ENTRE_MANOBRAS = 2000 // ms: o mínimo entre dois modos ou viragens de bordo seguidos
// A trava de cambar do nosso lado: daqui só se vira de bordo para o lado de onde vem o vento (passando a
// proa pelo vento), e com ele a menos disto da proa. Para o outro lado, ou com o vento pela popa, era cambar.
const VIRAR_ATE = 120 * Math.PI / 180

function mesmaOrigem (req) {
  const origem = req.headers?.origin
  if (!origem) return true
  try {
    return new URL(origem).host === req.headers.host
  } catch {
    return false
  }
}

// deps (só para os testes): abrirFonte (o de lib/fonte.js), abrirB330 (o de lib/b330.js) e lerChave (o
// de lib/assinatura.js: a chave do motor que está no ficheiro deste portátil, ou null).
module.exports = function (app, { abrirFonte = abrirFonteVerdadeira, abrirB330 = abrirB330Verdadeiro, abrirRede = abrirRedeVerdadeira, lerChave = lerChaveVerdadeira } = {}) {
  const plugin = {
    id: 'signalk-arlequin-caixas',
    name: 'Arlequin · caixas',
    description: 'Caixas ESP32 do Arlequin: vento, velocidade na água, proa, adornamento, movimento e motor, por USB'
  }

  const tres = (titulo, omissao) => ({ type: 'array', title: titulo, items: { type: 'number' }, minItems: 3, maxItems: 3, default: omissao })
  plugin.schema = {
    type: 'object',
    properties: {
      porta: { type: 'string', title: 'Porta da caixa 1: "auto" (procura-a sozinho), o nome de uma porta (COM7) ou tcp://máquina:porta (a caixa a fingir)', default: POR_OMISSAO.porta },
      portaB330: { type: 'string', title: 'Porta do B330 (AIS e GPS): "auto" (procura-o sozinho), o nome de uma porta (COM5), tcp://máquina:porta ou "desligada"', default: POR_OMISSAO.portaB330 },
      redePiloto: { type: 'string', title: 'Rede do piloto automático (o módulo de linha da caixa 1 ligado ao cabo do piloto): "desligada" (a caixa não mexe nesses pinos), "escuta" (só ouve) ou "escreve" (ouve e escreve: vento, GPS e rota para o piloto, e as teclas do ecrã)', enum: Object.keys(MODOS_DA_REDE), default: POR_OMISSAO.redePiloto },
      ensaio: { type: 'boolean', title: 'Ensaio: marca tudo como simulado (em casa, com a caixa verdadeira), para não ensinar a AI', default: POR_OMISSAO.ensaio },
      motorASeco: { type: 'boolean', title: 'Motor: as ordens de LIGAR e PARAR vão a seco (a caixa do motor faz as contas todas sem dar corrente aos relés)', default: POR_OMISSAO.motorASeco },
      barometro: { type: 'boolean', title: 'Barómetro: a caixa 1 tem o sensor de pressão ligado (3V3, GND, D32 e D33). Desligado, a caixa não mexe nesses pinos', default: POR_OMISSAO.barometro },
      nosPorHz: { type: 'number', title: 'Roda do log: nós por impulso por segundo (acerta-se contra o GPS)', default: POR_OMISSAO.nosPorHz },
      desvioVento: { type: 'number', title: 'Vento: graus a somar ao ângulo do mostrador', default: POR_OMISSAO.desvioVento },
      fatorVento: { type: 'number', title: 'Vento: fator a multiplicar pela velocidade', default: POR_OMISSAO.fatorVento },
      eixoProa: { type: 'string', title: 'Sensor: eixo que aponta à proa', enum: EIXOS, default: POR_OMISSAO.eixoProa },
      eixoCima: { type: 'string', title: 'Sensor: eixo que aponta para cima', enum: EIXOS, default: POR_OMISSAO.eixoCima },
      desvioProa: { type: 'number', title: 'Proa: graus a somar (o sensor não ficou bem apontado)', default: POR_OMISSAO.desvioProa },
      desvioAdorno: { type: 'number', title: 'Adornamento: graus que o sensor marca com o barco direito', default: POR_OMISSAO.desvioAdorno },
      desvioCaimento: { type: 'number', title: 'Caimento: graus que o sensor marca com o barco de nível', default: POR_OMISSAO.desvioCaimento },
      erroMaxProa: { type: 'number', title: 'Proa: o maior erro, em graus, que o sensor pode estimar para a proa ainda se publicar (acima disto fica sem proa, e o estado diz porquê)', default: POR_OMISSAO.erroMaxProa },
      tabelaDesvios: {
        type: 'array',
        title: 'Tabela de desvios da bússola (o ferro do barco): graus a somar em cada rumo',
        default: POR_OMISSAO.tabelaDesvios,
        items: { type: 'object', properties: { rumo: { type: 'number', title: 'Rumo (graus)' }, desvio: { type: 'number', title: 'Desvio (graus)' } } }
      },
      posicaoSensor: {
        type: 'object',
        title: 'Posição do sensor, em metros (só se guarda: é para a conta da onda)',
        default: POR_OMISSAO.posicaoSensor,
        properties: {
          vante: { type: 'number', title: 'Para vante do meio do barco' },
          estibordo: { type: 'number', title: 'Para estibordo do eixo do barco' },
          acima: { type: 'number', title: 'Acima da linha de água' }
        }
      },
      acelerometro: {
        type: 'object',
        title: 'Calibração do acelerómetro pelas seis faces (só se guarda)',
        default: POR_OMISSAO.acelerometro,
        properties: { desvio: tres('Desvio (m/s²) em x, y, z', [0, 0, 0]), escala: tres('Escala em x, y, z', [1, 1, 1]) }
      }
    }
  }

  let o = { ...POR_OMISSAO }
  let aCorrer = false
  let fonte = null
  let b330 = null
  let rede = null // a rede do piloto pela caixa 1 (lib/rede.js)
  let ultimaTecla = -Infinity
  let ultimaManobra = -Infinity
  let temporizador = null
  let montagem = null // os eixos do barco no referencial do sensor
  let porta, estadoCaixas, avaliado, info
  let log, logVisto, impulsos
  let roda, gps
  let vento, ventoVisto
  let mov, movVisto
  let bloco, nAnterior
  let nLinhas, invalidas, faltam, ultimas
  let ultimaLinha, horaDaUltima, repetidas
  let ultimasInvalidas
  let meio, queixou, avisoAceso, avisoSensorAceso
  let ordens = null // as ordens do motor (lib/ordens.js), enquanto o plugin corre
  let chaveLida, chaveEm, botoesDitos
  let baro, baroVisto, baroPedido, baroResposta
  let perguntas = new Map() // de cada comando: quem está à espera da resposta da caixa 1, por ordem
  let aGuardar = false // está um pedido de guardar o acerto da bússola a decorrer
  let guardadoEm = null

  function zerar (agora) {
    porta = { aberta: false, nome: '' }
    estadoCaixas = novoEstadoCaixas(agora)
    avaliado = null // o último avaliarCaixas
    info = { 1: null, 2: null } // o que cada caixa disse de si no último batimento
    log = contas.novoLog()
    logVisto = -Infinity
    impulsos = null
    roda = contas.novaRoda() // a roda conta, está parada ou não dá sinal (lib/contas.js)
    gps = {} // de cada caminho do GPS: a última hora que ele trouxe e quando a vimos mudar
    vento = null
    ventoVisto = -Infinity
    mov = null // a última leitura do sensor de movimento
    movVisto = -Infinity
    bloco = novoBloco()
    nAnterior = null
    nLinhas = 0
    invalidas = 0
    faltam = 0
    ultimas = []
    ultimaLinha = null
    horaDaUltima = -Infinity
    repetidas = 0
    ultimasInvalidas = [] // as últimas 10 linhas que não se perceberam, com a hora (cortadas aos 120 caracteres)
    meio = false
    queixou = false
    avisoAceso = false
    avisoSensorAceso = false
    chaveLida = null
    chaveEm = -Infinity
    botoesDitos = null // os últimos botões publicados, em texto, para só sair o que muda
    baro = null // a última linha do barómetro
    baroVisto = -Infinity
    baroPedido = -Infinity // quando se pediu à caixa 1, pela última vez, que ligasse o barómetro
    baroResposta = null // o que ela respondeu a esse pedido
    guardadoEm = null
  }
  zerar(0)

  const aFingir = () => o.ensaio === true || avaliado?.sim === true

  // O que o estado do plugin diz do B330: onde está, ou porque não está (nada, se estiver desligado).
  const doB330 = () => (b330 ? b330.estado() : { desligado: true })
  // A rede do piloto: como está, e porque é que uma ordem ao piloto não pode sair ('' se pode).
  const daRede = () => (rede ? rede.estado() : { modo: 'desligada' })
  function porqueNaoPiloto (e = daRede()) {
    if (e.modo === 'desligada') return 'A ligação ao piloto está desligada na configuração'
    if (e.modo === 'escuta') return 'A ligação ao piloto está só em escuta: daqui não se manda nada'
    if (e.modoDaCaixa !== MODOS_DA_REDE.escreve) return 'A caixa 1 ainda não pôs a rede do piloto a escrever'
    if (!(e.clientes > 0)) return 'O servidor não está ligado à rede do piloto'
    if (!e.aOuvir) return 'Na rede do piloto não se ouve nada: o piloto está ligado?'
    if (!Number.isInteger(e.piloto)) return 'Ainda não apareceu o piloto na rede'
    if (!Number.isInteger(e.nosso)) return 'O servidor ainda não tem endereço na rede do piloto'
    return ''
  }
  const ligacaoDoPiloto = () => { const porque = porqueNaoPiloto(); return { pode: porque === '', porque } }
  function dizerRede () {
    const e = daRede()
    if (e.modo === 'desligada') return ''
    if (e.modo === 'escuta') return ` · piloto: ${e.aOuvir ? 'só a ouvir' : 'em escuta, mas não se ouve nada'}`
    const porque = porqueNaoPiloto(e)
    return ` · piloto: ${porque === '' ? 'a ouvir e a escrever' : porque}`
  }
  function dizerB330 () {
    const e = doB330()
    if (e.desligado) return ''
    if (!e.aEscutar && e.motivoDoPorto) return ` · AIS: ${e.motivoDoPorto}`
    if (!e.aberta) return ` · AIS: ${e.motivo || 'à procura'}`
    return ` · AIS em ${e.nome}${e.clientes === 0 ? ', mas a entrada "b330" do servidor não o está a ler' : ''}`
  }

  function enviar (values) {
    if (!values.length) return
    app.handleMessage(plugin.id, { updates: [{ ...(aFingir() ? { $source: SIMULADO } : {}), values }] })
  }

  function publicarNotificacoes (ns) {
    for (const n of ns) {
      if (n.id === 'caixa1') avisoAceso = n.state !== 'normal'
      if (n.id === 'sensor') avisoSensorAceso = n.state !== 'normal'
    }
    enviar(ns.map(n => ({
      path: `notifications.arlequin.caixas.${n.id}`,
      value: { state: n.state, method: n.method, message: n.message, ...(n.apito ? { apito: n.apito } : {}) }
    })))
  }

  // A chave do motor deste portátil. Relê-se do ficheiro de vez em quando, para uma chave acabada de
  // criar (software/caixas/ensaio/chave.js) valer sem reiniciar o servidor.
  function chave () {
    const agora = Date.now()
    if (agora - chaveEm >= CHAVE_VALE || agora < chaveEm) {
      chaveLida = lerChave()
      chaveEm = agora
    }
    return chaveLida
  }

  // As ordens vão a seco com tudo o que seja ensaio: nenhum relé mexe enquanto alguma coisa finge.
  const ordensASeco = () => o.motorASeco === true || aFingir()

  // O que os botões LIGAR e PARAR mostram agora. "seco": a ordem que está a decorrer é a seco, ou as
  // que se derem agora vão a seco.
  function botoesAgora () {
    if (!aCorrer || !ordens) return PARADO
    const caixas = (avaliado || avaliarCaixas(estadoCaixas, Date.now())).caixas
    const b = ordens.botoes({ caixa1: caixas[1].estado === 'a-receber', caixa2: caixas[2].estado === 'a-receber' })
    return { ...b, seco: b.seco || ordensASeco() }
  }

  // Publica os botões se mudaram desde a última vez (o passo publica-os todos os segundos, mudem ou não).
  function publicarBotoes () {
    if (!aCorrer || !ordens) return
    const b = botoesAgora()
    const dito = JSON.stringify(b)
    if (dito === botoesDitos) return
    botoesDitos = dito
    enviar([{ path: BOTOES, value: b }])
  }

  function aoEstado (e) {
    if (!aCorrer) return
    porta = { aberta: e.aberta === true, nome: e.nome || '', ...(e.motivo ? { motivo: e.motivo } : {}) }
    estadoCaixas = anotarPorta(estadoCaixas, porta, Date.now())
  }

  function aoLinha (texto) {
    if (!aCorrer) return
    try {
      const agora = Date.now()
      if (texto === ultimaLinha && agora - horaDaUltima < COPIA) { // uma cópia da ponte USB
        horaDaUltima = agora
        repetidas++
        return
      }
      ultimaLinha = texto
      horaDaUltima = agora
      ultimas = [...ultimas.slice(-19), String(texto)]
      const l = ler(texto)
      if (!l) {
        invalidas++
        ultimasInvalidas = [...ultimasInvalidas.slice(-9), { hora: new Date(agora).toISOString(), linha: String(texto).slice(0, 120) }]
        return
      }
      nLinhas++
      if (l.tipo === 'batimento') {
        estadoCaixas = anotarBatimento(estadoCaixas, l, agora)
        info[l.caixa] = { fw: l.fw, perdidos: l.perdidos, rssi: l.rssi, arranque: l.arranque ?? null, rsts: l.rsts ?? null }
        if (rede) rede.aoBatimento(l)
      } else if (l.tipo === 'rede') {
        if (rede) rede.aoTrama(l, agora)
      } else if (l.tipo === 'log') {
        log = contas.juntarLog(log, l)
        logVisto = agora
        impulsos = l.impulsos
      } else if (l.tipo === 'vento') {
        vento = l
        ventoVisto = agora
      } else if (l.tipo === 'movimento') {
        faltam += emFalta(nAnterior, l.n)
        nAnterior = l.n
        bloco = juntar(bloco, l)
        mov = l
        movVisto = agora
      } else if (l.tipo === 'motor') {
        app.emit('arlequin-j1939', linhaMotor(l, agora))
      } else if (l.tipo === 'ordens') {
        ordens.aoEstado(l)
        publicarBotoes()
      } else if (l.tipo === 'barometro') {
        baro = l
        baroVisto = agora
      } else if (l.tipo === 'resposta') {
        if (l.comando === 'barometro') baroResposta = l.resultado
        const fila = perguntas.get(l.comando)
        if (fila && fila.length) fila.shift().responder(l.resultado)
        ordens.aoResposta(l)
        publicarBotoes()
      }
    } catch (erro) {
      // uma linha nunca pode rebentar com a fonte; e no registo fica uma queixa só, não uma por linha
      if (!queixou) (app.error || app.debug)(`uma linha da caixa deu erro: ${erro.message}`)
      queixou = true
    }
  }

  // Um número que outro pôs na árvore (o GPS do B330, a declinação): o valor, ou null se não há. Com
  // "fresco", só enquanto a hora dele mudou há GPS_VELHO ou menos pelo relógio do portátil (o GPS fala de
  // segundo a segundo; calado, o último valor fica na árvore para sempre).
  function daArvore (caminho, agora, { fresco: pedeFresco = false } = {}) {
    const no = typeof app.getSelfPath === 'function' ? app.getSelfPath(caminho) : null
    if (!no || !Number.isFinite(no.value)) return null
    if (!pedeFresco) return no.value
    if (!gps[caminho] || gps[caminho].hora !== no.timestamp) gps[caminho] = { hora: no.timestamp, em: agora }
    const idade = agora - gps[caminho].em
    return idade >= 0 && idade <= GPS_VELHO ? no.value : null
  }

  // Uma pergunta à caixa 1 (um comando sem argumentos). → o que ela respondeu, ou null se não respondeu a
  // tempo (ou não se conseguiu mandar).
  function perguntar (comando) {
    return new Promise((resolve) => {
      if (!aCorrer || !fonte || fonte.enviar(escrever('C', [comando])) !== true) return resolve(null)
      const fila = perguntas.get(comando) || []
      perguntas.set(comando, fila)
      const espera = {}
      espera.temporizador = setTimeout(() => {
        const i = fila.indexOf(espera)
        if (i >= 0) fila.splice(i, 1)
        resolve(null)
      }, PRAZO_DA_CAIXA)
      espera.responder = (resultado) => { clearTimeout(espera.temporizador); resolve(resultado) }
      fila.push(espera)
    })
  }

  // Do que a caixa responde ao comando "sensor": quantas gravações do acerto o sensor confirmou e quantas falhou.
  function gravacoes (texto) {
    const guardadas = /(?:^|;)guardadas=(\d+)/.exec(texto || '')
    const porGuardar = /(?:^|;)por-guardar=(\d+)/.exec(texto || '')
    return guardadas && porGuardar ? { guardadas: Number(guardadas[1]), porGuardar: Number(porGuardar[1]) } : null
  }

  // Guarda o acerto da bússola no sensor. → { ok, texto }
  async function guardarBussola () {
    const agora = Date.now()
    if ((avaliado || avaliarCaixas(estadoCaixas, agora)).caixas[1].estado !== 'a-receber') return { ok: false, texto: 'Sem a caixa dos instrumentos (o cabo USB da caixa 1)' }
    const semMedir = 'O sensor de movimento não está a medir: não há acerto para guardar'
    const confianca = mov && fresco(movVisto, agora) ? mov.estado : null
    if (confianca === null) return { ok: false, texto: semMedir }
    if (confianca < CONFIANCA_PARA_GUARDAR) return { ok: false, texto: `A bússola ainda não está acertada (confiança ${confianca} de 3): dá duas voltas lentas com o barco e tenta outra vez` }
    const antes = gravacoes(await perguntar('sensor'))
    if (!antes) return { ok: false, texto: 'A caixa dos instrumentos não respondeu: o acerto não ficou guardado' }
    const resposta = await perguntar('guardar')
    if (resposta === null) return { ok: false, texto: 'A caixa dos instrumentos não respondeu ao pedido de guardar: o acerto não ficou guardado' }
    if (resposta !== 'ok') return { ok: false, texto: semMedir }
    for (let i = 0; i < CONFIRMAR_VEZES && aCorrer; i++) {
      await new Promise(resolve => setTimeout(resolve, CONFIRMAR_DE))
      const depois = gravacoes(await perguntar('sensor'))
      if (depois && depois.guardadas > antes.guardadas) {
        guardadoEm = new Date(Date.now()).toISOString()
        enviar([{ path: GUARDADO, value: guardadoEm }])
        return { ok: true, texto: 'Acerto da bússola guardado na caixa: já não se perde ao desligar o cabo' }
      }
      if (depois && depois.porGuardar > antes.porGuardar) return { ok: false, texto: 'O sensor não conseguiu guardar o acerto: tenta outra vez' }
    }
    return { ok: false, texto: 'Não consegui confirmar que o acerto ficou guardado: tenta outra vez' }
  }

  // A orientação que o chip calcula → adornamento, caimento e proa do barco, já com os desvios.
  function atitudeDe (q) {
    const a = contas.atitude(q, montagem)
    if (!a) return null
    const { roll, pitch } = contas.corrigirInclinacao(a, o)
    const r = { roll, pitch, yaw: contas.corrigirProa(a.heading, o) }
    return Object.values(r).every(Number.isFinite) ? r : null
  }

  function passo () {
    const agora = Date.now()
    avaliado = avaliarCaixas(estadoCaixas, agora)
    estadoCaixas = avaliado.estado
    const c1 = avaliado.caixas[1]
    const c2 = avaliado.caixas[2]
    const viva1 = c1.estado === 'a-receber'
    publicarNotificacoes(avaliado.notificacoes)

    // 2 vezes por segundo: a atitude e a proa
    const m = viva1 && mov && fresco(movVisto, agora) ? mov : null
    const a = m ? atitudeDe(m.q) : null
    // A proa só sai com o sensor a dar alguma confiança à bússola dele (1 a 3) e com o erro que ele
    // próprio estima dentro do limite. O adornamento e o caimento vêm da gravidade: saem na mesma.
    const erroProa = m ? m.precisao / 10000 / GRAU : null
    const semProa = !a
      ? null
      : m.estado < 1
        ? 'o sensor ainda não confia na bússola dele'
        : erroProa > o.erroMaxProa ? `o sensor estima ${Math.round(erroProa)}° de erro (o limite é ${o.erroMaxProa}°)` : null
    const proaDaCaixa = a && !semProa ? a.yaw : null
    // Com o piloto ligado à nossa rede, a proa e o movimento que valem no sistema são os da bússola dele
    // (lib/rede.js diz se estão a chegar). A caixa fica de reserva: enquanto os do piloto se ouvirem, não
    // publica os dela, que dois a escrever o mesmo valor faziam o ecrã saltar de um para o outro.
    const doPiloto = rede ? rede.estado() : {}
    const proaDoPiloto = doPiloto.proaDoPiloto === true
    const proa = proaDoPiloto ? daArvore('navigation.headingMagnetic', agora) : proaDaCaixa
    const duasVezes = [{ path: 'arlequin.caixas.proaPor', value: proaDoPiloto ? 'piloto' : proaDaCaixa !== null ? 'caixa' : null }]
    if (doPiloto.atitudeDoPiloto !== true) duasVezes.push({ path: 'navigation.attitude', value: a ? { roll: a.roll, pitch: a.pitch, yaw: proaDaCaixa } : null })
    if (!proaDoPiloto) duasVezes.push({ path: 'navigation.headingMagnetic', value: proaDaCaixa })
    enviar(duasVezes)
    meio = !meio
    if (meio) return

    // 1 vez por segundo: o resto
    const logVivo = viva1 && fresco(logVisto, agora)
    const hz = logVivo ? contas.hzLog(log) : null
    const v = viva1 && vento && fresco(ventoVisto, agora) ? vento : null
    const aparente = v ? contas.ventoAparente(v, o) : null
    // a roda: a contar, parada, ou sem sinal (parada com o barco a andar pelo GPS)
    const sog = daArvore('navigation.speedOverGround', agora, { fresco: true })
    roda = contas.avaliarRoda(roda, { hz, sog, agora })
    const naAgua = hz === null || roda.semSinal ? null : numero(contas.velocidadeNaAgua(hz, o.nosPorHz))
    // o vento real: pela roda se ela conta; se não, pelo GPS; sem GPS, a roda parada é o barco parado
    let doBarco = null
    let realPor = null
    if (aparente && Number.isFinite(aparente.angleApparent) && Number.isFinite(aparente.speedApparent)) {
      if (naAgua !== null && hz > 0) { doBarco = naAgua; realPor = 'roda' } else if (sog !== null) { doBarco = sog; realPor = 'gps' } else if (naAgua !== null) { doBarco = naAgua; realPor = 'roda' }
    }
    const real = doBarco === null ? null : contas.ventoReal(aparente, doBarco)
    // a direção de onde ele vem: pela bússola; sem ela, pelo rumo do GPS (só com o barco a andar)
    let direcao = null
    let direcaoPor = null
    if (real) {
      const declinacao = daArvore('navigation.magneticVariation', agora)
      const rumoGps = daArvore('navigation.courseOverGroundTrue', agora, { fresco: true })
      if (proa !== null && declinacao !== null) { direcao = proa + declinacao + real.angleTrue; direcaoPor = 'bussola' } else if (sog !== null && sog >= RUMO_GPS_DESDE && rumoGps !== null) { direcao = rumoGps + real.angleTrue; direcaoPor = 'gps' }
      if (direcao !== null) direcao = ((direcao % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
    }
    const valores = [
      { path: 'navigation.speedThroughWater', value: naAgua },
      { path: 'environment.wind.angleApparent', value: aparente ? numero(aparente.angleApparent) : null },
      { path: 'environment.wind.speedApparent', value: aparente ? numero(aparente.speedApparent) : null },
      { path: 'environment.wind.speedTrue', value: real ? numero(real.speedTrue) : null },
      { path: 'environment.wind.angleTrueWater', value: real ? numero(real.angleTrue) : null },
      { path: 'environment.wind.directionTrue', value: numero(direcao) },
      { path: 'arlequin.caixas.vento.realPor', value: real ? realPor : null },
      { path: 'arlequin.caixas.vento.direcaoPor', value: direcao === null ? null : direcaoPor },
      { path: 'arlequin.caixas.log.impulsos', value: logVivo ? impulsos : null },
      { path: 'arlequin.caixas.log.hz', value: numero(hz) },
      { path: 'arlequin.caixas.log.estado', value: roda.diz },
      { path: 'arlequin.caixas.vento.angulo', value: v ? v.angulo : null },
      { path: 'arlequin.caixas.vento.velocidade', value: v ? v.velocidade : null },
      { path: 'arlequin.caixas.atitude.precisao', value: m ? m.precisao / 10000 : null },
      { path: 'arlequin.caixas.atitude.estado', value: m ? m.estado : null },
      { path: GUARDADO, value: guardadoEm }
    ]
    for (const n of [1, 2]) {
      const c = avaliado.caixas[n]
      const dela = c.estado === 'a-receber' ? info[n] : null
      valores.push(
        { path: `arlequin.caixas.${n}.estado`, value: c.estado },
        { path: `arlequin.caixas.${n}.fw`, value: dela ? dela.fw : null },
        { path: `arlequin.caixas.${n}.perdidos`, value: dela ? dela.perdidos : null }
      )
      if (n === 2) valores.push({ path: 'arlequin.caixas.2.rssi', value: dela ? dela.rssi : null })
      if (n === 1) {
        valores.push(
          { path: 'arlequin.caixas.1.sensor', value: avaliado.sensor },
          { path: 'arlequin.caixas.1.arranque', value: dela ? dela.arranque : null },
          { path: 'arlequin.caixas.1.sensorRsts', value: dela ? dela.rsts : null }
        )
      }
    }
    // o bloco do movimento deste segundo; sem a caixa 1 a dizer quem é, deita-se fora
    const b = fechar(bloco)
    bloco = novoBloco()
    if (b && viva1) valores.push({ path: 'arlequin.caixas.movimento', value: b })
    // os botões do motor: todos os segundos, para o ecrã saber que quem os diz está vivo
    const botoes = botoesAgora()
    botoesDitos = JSON.stringify(botoes)
    valores.push({ path: BOTOES, value: botoes })
    // o barómetro, só com "barometro" ligado na configuração (desligado, nem uma palavra sobre a pressão)
    let dizBarometro = ''
    if (o.barometro === true) {
      const calado = !(baro && fresco(baroVisto, agora))
      const lido = viva1 && !calado ? barometro.compensar(baro) : null
      // a caixa viva e o barómetro calado: pede-se-lhe que o ligue (ela esquece-o quando perde a corrente)
      if (viva1 && calado && (agora - baroPedido >= PEDIR_BAROMETRO || agora < baroPedido)) {
        baroPedido = agora
        if (fonte) fonte.enviar(escrever('C', ['barometro', 1]))
      }
      const estadoBarometro = !calado
        ? 'a-medir'
        : !viva1 ? 'sem-resposta' : baroResposta === 'sem-sensor' ? 'sem-sensor' : baroResposta === 'desconhecido' ? 'programa-antigo' : 'a-ligar'
      valores.push(
        { path: 'environment.outside.pressure', value: lido ? numero(lido.pressao) : null },
        { path: 'environment.inside.temperature', value: lido ? numero(lido.temperatura) : null },
        { path: 'environment.inside.relativeHumidity', value: lido ? numero(lido.humidade) : null },
        { path: BAROMETRO, value: estadoBarometro }
      )
      if (viva1 && calado) dizBarometro = ` · barómetro: ${(baroResposta && barometro.dizerResposta(baroResposta)) || 'à espera da primeira leitura'}`
    }
    valores.push({ path: 'arlequin.piloto.ligacao', value: ligacaoDoPiloto() })
    enviar(valores)

    if (!viva1) {
      app.setPluginError(`Sem a caixa dos instrumentos: ${c1.motivo}${dizerB330()}`)
    } else {
      app.setPluginStatus(`${porta.nome || o.porta} · caixa 1 ${DIZER[c1.estado]} · caixa 2 ${DIZER[c2.estado]} · ${nLinhas} linhas · ` +
        `${invalidas} inválidas · ${faltam} leituras em falta${repetidas ? ` · ${repetidas} cópias deitadas fora` : ''}${semProa ? ` · sem proa: ${semProa}` : ''}${roda.diz === 'sem-sinal' ? ' · roda do log sem sinal (parada com o barco a andar pelo GPS)' : ''}${realPor === 'gps' ? ' · vento real pelo GPS' : ''}${dizBarometro}${aFingir() ? ' · A FINGIR' : ''}${dizerB330()}${dizerRede()}`)
    }
  }

  plugin.start = function (props) {
    if (aCorrer) plugin.stop()
    const dadas = Object.fromEntries(Object.entries(props || {}).filter(([, valor]) => valor !== undefined && valor !== null))
    o = { ...POR_OMISSAO, ...dadas }
    zerar(Date.now())
    montagem = contas.eixos(o.eixoProa, o.eixoCima)
    if (!montagem) {
      app.setPluginError('o eixo da proa e o eixo de cima têm de ser diferentes e perpendiculares')
      return
    }
    aCorrer = true
    ordens = novasOrdens({ mandar: (linha) => (fonte ? fonte.enviar(linha) === true : false), chave })
    // a mesma vez para as duas procuras; a da caixa 1 pede-a primeiro, e por isso prova primeiro
    const vez = novaVez()
    fonte = abrirFonte({ porta: o.porta, aoLinha, aoEstado, deps: { vez } })
    b330 = abrirB330({ porta: o.portaB330, vez })
    rede = abrirRede({ modo: o.redePiloto, mandar: (linha) => (fonte ? fonte.enviar(linha) === true : false) })
    temporizador = setInterval(passo, PASSO)
  }

  plugin.stop = function () {
    if (temporizador) clearInterval(temporizador)
    temporizador = null
    if (fonte) fonte.fechar()
    fonte = null
    if (b330) b330.fechar()
    b330 = null
    if (rede) rede.fechar()
    rede = null
    // um aviso não pode ficar preso na árvore depois de o plugin parar (auditoria I-21)
    if (aCorrer && avisoAceso) publicarNotificacoes([{ id: 'caixa1', state: 'normal', method: [], message: 'Normal' }])
    if (aCorrer && avisoSensorAceso) publicarNotificacoes([{ id: 'sensor', state: 'normal', method: [], message: 'Normal' }])
    // os botões do motor saem do ecrã, e uma ordem a caminho acaba já (quem a pediu fica a saber porquê)
    if (aCorrer) enviar([{ path: BOTOES, value: null }])
    aCorrer = false
    // quem estava à espera de uma resposta da caixa 1 fica já a saber que ela não vem
    for (const fila of perguntas.values()) for (const espera of fila.splice(0)) espera.responder(null)
    perguntas = new Map()
    if (ordens) ordens.fechar()
    ordens = null
  }

  // Uma ordem do motor pedida pelo ecrã (ou por um ensaio). Responde quando a caixa 2 a aceitou ou
  // recusou, ou ao fim de pouco mais de um segundo sem resposta: 200 { ok, texto, seco } se o relé
  // fechou; 409 { erro, seco } com o porquê, se não.
  const ordem = (qual) => async (req, res) => {
    if (!mesmaOrigem(req)) return res.status(403).json({ erro: 'Pedido vindo de outra página: recusado' })
    if (!aCorrer || !ordens) return res.status(503).json({ erro: PARADO.estado })
    const seco = ordensASeco() || req.body?.seco === true
    const pedido = ordens.pedir(qual, { seco })
    publicarBotoes() // "A enviar a ordem…" já, sem esperar pela resposta
    const r = await pedido
    publicarBotoes()
    if (r.ok) res.json({ ok: true, texto: r.texto, seco })
    else res.status(409).json({ erro: r.texto, seco })
  }

  // Com a segurança do SignalK ligada (2.33), uma rota registada com o router simples só aceita admin;
  // com o router.access a leitura pede só uma sessão ("readonly"), como a conta do ecrã, e as ordens do
  // motor uma conta que possa escrever ("readwrite") (K-11, C2).
  plugin.registerWithRouter = function (router) {
    const comNivel = (nivel) => (typeof router.access === 'function' ? router.access(nivel) : router)
    const leitura = comNivel('readonly')
    const escrita = comNivel('readwrite')
    leitura.get('/estado', (req, res) => {
      const caixas = (avaliado || avaliarCaixas(estadoCaixas, Date.now())).caixas
      res.json({
        porta: { pedida: o.porta, ...porta },
        caixas: Object.fromEntries([1, 2].map(n => [n, { ...caixas[n], ...(info[n] || {}) }])),
        sim: aFingir(),
        b330: doB330(),
        rede: daRede(),
        linhas: nLinhas,
        invalidas,
        repetidas,
        ultimasInvalidas: [...ultimasInvalidas],
        emFalta: faltam,
        ultimas: [...ultimas]
      })
    })
    leitura.get('/motor', (req, res) => res.json(botoesAgora()))
    // As ordens ao piloto automático dadas do ecrã: as teclas −10, −1, +1, +10, o Standby e, a pedido do Ivo
    // (10/12/2026), os modos (Auto, Vento, Rota) e virar de bordo, com a trava de cambar acima. 200 { ok, tecla } se a mensagem saiu para a rede do piloto; 409
    // { erro } com o porquê, se não pode sair. Que o piloto obedeceu vê-se no rumo que ele próprio diz.
    leitura.get('/piloto', (req, res) => res.json(ligacaoDoPiloto()))
    escrita.post('/piloto/tecla', (req, res) => {
      if (!mesmaOrigem(req)) return res.status(403).json({ erro: 'Pedido vindo de outra página: recusado' })
      const tecla = req.body?.tecla
      if (typeof tecla !== 'string' || !TECLAS_DO_PILOTO.includes(tecla)) return res.status(400).json({ erro: 'Tecla desconhecida' })
      if (!aCorrer) return res.status(503).json({ erro: PARADO.estado })
      const porque = porqueNaoPiloto()
      if (porque) return res.status(409).json({ erro: porque })
      const agora = Date.now()
      const deRumo = TECLAS_DE_RUMO.includes(tecla)
      const manobra = !deRumo && tecla !== 'standby' // um modo ou uma viragem de bordo
      // um dedo preso num botão não pode encher a rede do piloto; o Standby passa sempre
      if (deRumo && agora - ultimaTecla < ENTRE_TECLAS) return res.status(409).json({ erro: 'Demasiado depressa: carrega outra vez' })
      if (manobra && agora - ultimaManobra < ENTRE_MANOBRAS) return res.status(409).json({ erro: 'Uma manobra de cada vez: espera 2 segundos' })
      // o vento do mostrador, se é de agora: sem ele não há modo de vento nem se sabe se virar era cambar
      const aparente = vento && fresco(ventoVisto, agora) ? contas.ventoAparente(vento, o).angleApparent : null
      if (tecla === 'vento' && aparente === null) return res.status(409).json({ erro: 'Sem leitura do vento do mostrador: o piloto não tinha por onde seguir o vento' })
      if (Object.hasOwn(VIRAR, tecla)) {
        if (aparente === null) return res.status(409).json({ erro: 'Sem leitura do vento do mostrador não se vira de bordo daqui: usa o comando do piloto' })
        if (Math.sign(aparente) !== VIRAR[tecla] || Math.abs(aparente) > VIRAR_ATE) return res.status(409).json({ erro: 'Isso era cambar, não virar de bordo: daqui não se camba' })
      }
      const e = daRede()
      const mensagem = ordemDoPiloto(tecla, { agora, nosso: e.nosso, piloto: e.piloto })
      if (!mensagem) return res.status(409).json({ erro: 'Não foi possível fazer a ordem para o piloto' })
      if (deRumo) ultimaTecla = agora
      if (manobra) ultimaManobra = agora
      app.emit('nmea2000out', mensagem)
      res.json({ ok: true, tecla })
    })
    escrita.post('/motor/ligar', ordem(LIGAR))
    escrita.post('/motor/parar', ordem(PARAR))
    // Guardar o acerto da bússola no sensor (o botão do ecrã): 200 { ok, texto } se o sensor confirmou a
    // gravação; 409 { erro } com o porquê, se não.
    escrita.post('/bussola/guardar', async (req, res) => {
      if (!mesmaOrigem(req)) return res.status(403).json({ erro: 'Pedido vindo de outra página: recusado' })
      if (!aCorrer) return res.status(503).json({ erro: PARADO.estado })
      if (aGuardar) return res.status(409).json({ erro: 'Já está a guardar o acerto da bússola: espera uns segundos' })
      aGuardar = true
      let r
      try {
        r = await guardarBussola()
      } catch (erro) {
        r = { ok: false, texto: `O acerto não ficou guardado: ${erro.message}` }
      } finally {
        aGuardar = false
      }
      if (r.ok) res.json({ ok: true, texto: r.texto })
      else res.status(409).json({ erro: r.texto })
    })
  }

  return plugin
}
