'use strict'
// Falar com o barco: o dono escreve uma pergunta ou uma ordem no ecrã (como escreve uma nota no diário) e um
// modelo de linguagem que corre no próprio portátil (Ollama, sem Internet) responde em português, só com os
// dados que este ficheiro lhe dá: a ficha do barco, as leituras de agora, as últimas saídas e o diário de hoje.
// O modelo só traduz o pedido e explica os dados: as contas e as leituras são do sistema.
// Ordens que aceita (lista fechada, validada aqui e nunca pelo modelo): escrever uma nota no diário e tirar a
// rota ativa (esta só com a confirmação do dono no ecrã). No piloto, no motor e nos relés não toca.

const OLLAMA = 'http://localhost:11434'
const PRAZO_MS = 180000 // a primeira resposta carrega o modelo para a memória (cerca de um minuto)
const MAX_PERGUNTA = 500
const MAX_RESPOSTA = 800
const MAX_NOTA = 300

const FICHA = `FICHA DO BARCO (fixa):
- ARLEKIN, veleiro Jeanneau Melody 34 (sloop de topo), 10,55 m de comprimento, 3,38 m de boca, 1,90 m de calado, cerca de 6 t (7,2 t carregado).
- Mastro com 14,2 m acima do convés. Vela grande com 3 rizos; genoa de enrolar.
- Motor Volvo Penta D1-20B (diesel, 3 cilindros), inversor MS10A-B. Depósito de gasóleo: 200 L.
- Regime do motor: máximo 2800 a 3200 rpm; cruzeiro até cerca de 2700 rpm; para muitas horas seguidas, 2000 a 2200 rpm.
- Consumo estimado por regime (viagem Oeiras → Figueira da Foz, 12/12/2026): 1800-2000 rpm 1,2 L/h a 5,0 nós; 2000-2200 rpm 1,4 L/h a 5,5 nós; 2200-2400 rpm 1,9 L/h a 6,1 nós; 2400-2600 rpm 2,2 L/h a 6,3 nós. O consumo é uma estimativa: nunca foi conferido a atestar o depósito.
- Roda de leme. Piloto automático Raymarine EV-100 Wheel. AIS classe B. Sistema de bordo num portátil com duas caixas (instrumentos e motor).
- O sistema não mede: a pressão do óleo, o nível do gasóleo no depósito, o nível da água doce.`

const REGRAS = `És o sistema de bordo do veleiro ARLEKIN e falas com o dono, que está a bordo.
Regras:
1. Respondes em português de Portugal, em 1 a 3 frases curtas e diretas, tratando-o por tu. Quem navegou, gastou e fez foi ele (segunda pessoa), não tu.
2. Usas só a ficha e os dados que recebes. Se não chegam para responder, dizes que não sabes ou que o sistema não mede isso. Nunca inventas números. Se ele pedir um conselho de segurança (fundo mínimo, distância à costa, se pode sair), dás só os factos que tens (o calado, a profundidade, o vento) e dizes que a margem é ele que a escolhe: não propões números teus.
3. "sem leitura" quer dizer que o sistema não tem esse valor agora.
4. Só podes dar duas ordens: escrever uma nota no diário de bordo ("diario") e tirar a rota ativa ("tirar_rota"). Só as dás se ele o pedir claramente.
5. Não ligas nem desligas o piloto, não mudas o rumo, não ligas nem paras o motor, não mexes em alarmes. Se ele pedir uma coisa dessas, a ordem é null e dizes-lhe que isso se faz nos botões do ecrã (página Piloto ou página Motor). Nunca dizes que fizeste uma coisa que não podes fazer.
6. Respondes SEMPRE neste JSON e mais nada:
{"resposta": "frase para o dono", "ordem": null}
ou {"resposta": "...", "ordem": {"tipo": "diario", "texto": "a nota, tal como ele a ditou"}}
ou {"resposta": "...", "ordem": {"tipo": "tirar_rota"}}`

const KN = 0.514444
const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null)
const virgula = (x, casas = 0) => x.toFixed(casas).replace('.', ',')
const graus = (rad) => String(((Math.round(rad * 180 / Math.PI) % 360) + 360) % 360).padStart(3, '0') + '°'
const horaLisboa = new Intl.DateTimeFormat('pt-PT', { timeZone: 'Europe/Lisbon', weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const hm = new Intl.DateTimeFormat('pt-PT', { timeZone: 'Europe/Lisbon', hour: '2-digit', minute: '2-digit' })
const dia = new Intl.DateTimeFormat('pt-PT', { timeZone: 'Europe/Lisbon', day: '2-digit', month: '2-digit', year: 'numeric' })

// As leituras de agora, as últimas saídas e o diário de hoje, em frases que o modelo lê sem contas a fazer.
function dados (app, { saidas = [], diario = [], agora = Date.now() } = {}) {
  const v = (p) => { const x = app.getSelfPath?.(p); return x && typeof x === 'object' && 'value' in x ? x.value : x }
  const n = (p) => num(v(p))
  const linha = (rotulo, valor) => `- ${rotulo}: ${valor ?? 'sem leitura'}`
  const com = (x, f) => (x === null ? null : f(x))
  const L = [`DADOS DE AGORA (${horaLisboa.format(new Date(agora))}, hora de Lisboa):`]
  const porto = v('navigation.arlequin.emPorto')
  L.push(linha('em porto', typeof porto === 'string' && porto ? porto : porto === true ? 'sim' : porto === false ? 'não' : null))
  L.push(linha('velocidade (GPS)', com(n('navigation.speedOverGround'), x => `${virgula(x / KN, 1)} nós`)))
  L.push(linha('rumo no fundo (GPS)', com(n('navigation.courseOverGroundTrue'), graus)))
  L.push(linha('proa', com(n('navigation.headingTrue') ?? n('navigation.headingMagnetic'), graus)))
  const tws = n('environment.wind.speedTrue'); const twd = n('environment.wind.directionTrue')
  L.push(linha('vento real', com(tws, x => `${virgula(x / KN)} nós${twd === null ? '' : ` de ${graus(twd)}`}`)))
  const aws = n('environment.wind.speedApparent'); const awa = n('environment.wind.angleApparent')
  L.push(linha('vento aparente', com(aws, x => `${virgula(x / KN)} nós${awa === null ? '' : `, a ${Math.abs(Math.round(awa * 180 / Math.PI))}° por ${awa < 0 ? 'bombordo' : 'estibordo'}`}`)))
  L.push(linha('profundidade', com(n('environment.depth.belowTransducer') ?? n('environment.depth.belowKeel'), x => `${virgula(x, 1)} m`)))
  L.push(linha('pressão atmosférica', com(n('environment.outside.pressure'), x => `${virgula(x / 100)} hPa`)))
  const rpm = com(n('propulsion.main.revolutions'), x => Math.round(x * 60))
  const estado = v('propulsion.main.state')
  L.push(linha('motor', rpm !== null && rpm > 0 ? `${rpm} rpm` : estado === 'started' ? 'a trabalhar' : estado === 'stopped' || rpm === 0 ? 'parado' : null))
  L.push(linha('temperatura do motor', com(n('propulsion.main.temperature'), x => `${virgula(x - 273.15)} °C`)))
  L.push(linha('horas do motor', com(n('propulsion.main.runTime'), x => virgula(x / 3600, 1))))
  L.push(linha('alternador', com(n('propulsion.main.alternatorVoltage'), x => `${virgula(x, 1)} V`)))
  L.push(linha('consumo de gasóleo agora (estimado)', com(n('propulsion.main.fuel.rate'), x => `${virgula(x * 3.6e6, 1)} L/h`)))
  const desde = v('propulsion.main.fuel.usedDesde')
  L.push(linha('gasóleo gasto (estimado)', com(n('propulsion.main.fuel.used'), x => `${virgula(x * 1000, 1)} L${typeof desde === 'string' && Number.isFinite(Date.parse(desde)) ? ` desde ${dia.format(new Date(desde))}` : ''}`)))
  L.push(linha('bateria de serviço', com(n('electrical.batteries.house.voltage') ?? n('electrical.batteries.0.voltage'), x => `${virgula(x, 1)} V`)))
  const piloto = v('steering.autopilot.state')
  const alvo = n('steering.autopilot.target.headingMagnetic') ?? n('steering.autopilot.target.headingTrue')
  const NOMES = { standby: 'em Standby (não governa)', auto: 'em Auto', wind: 'no modo Vento', route: 'no modo Rota' }
  L.push(linha('piloto automático', typeof piloto === 'string' ? `${NOMES[piloto] || piloto}${alvo !== null && piloto !== 'standby' ? `, rumo pedido ${graus(alvo)}` : ''}` : null))
  const falta = n('navigation.course.calcValues.distance')
  L.push(`- rota ativa: ${falta === null ? 'nenhuma' : `sim, faltam ${virgula(falta / 1852, 1)} MN para o ponto seguinte`}`)
  const rizos = n('sails.grande.rizos'); const genoa = n('sails.genoa.percentagem')
  L.push(linha('velas (o que o dono marcou)', rizos === null && genoa === null ? null : `grande com ${rizos ?? '?'} rizos, genoa a ${genoa ?? '?'} %`))
  const corrente = v('arlequin.portatil.naCorrente'); const carga = n('arlequin.portatil.carga')
  L.push(linha('portátil do sistema', typeof corrente === 'boolean' ? `${corrente ? 'ligado à corrente' : 'A BATERIA'}${carga === null ? '' : `, ${Math.round(carga <= 1 ? carga * 100 : carga)} %`}` : null))

  const boas = saidas.filter(s => s && num(s.milhas) !== null && !s.simulado)
  if (boas.length) {
    L.push('', 'SAÍDAS REGISTADAS (da mais recente para a mais antiga):')
    for (const s of boas.slice(-6).reverse()) {
      const quando = Number.isFinite(Date.parse(s.inicio)) ? dia.format(new Date(s.inicio)) : '?'
      const partes = [`${virgula(s.milhas, 1)} MN`]
      if (num(s.horasMotor) !== null) partes.push(`${virgula(s.horasMotor, 1)} h a motor`)
      if (num(s.horasVela) !== null && s.horasVela > 0) partes.push(`${virgula(s.horasVela, 1)} h à vela`)
      if (num(s.gasoleoL) !== null) partes.push(`${virgula(s.gasoleoL, 1)} L de gasóleo (estimado)`)
      L.push(`- ${quando}, ${s.de || '?'} → ${s.para || '?'}: ${partes.join(', ')}`)
    }
    L.push(`- total registado: ${virgula(boas.reduce((a, s) => a + s.milhas, 0), 1)} MN em ${boas.length} saídas`)
  }
  const notas = diario.filter(x => x && typeof x.text === 'string' && x.text.trim())
  if (notas.length) {
    L.push('', 'DIÁRIO DE BORDO DE HOJE:')
    for (const x of notas.slice(-12)) L.push(`- ${Number.isFinite(Date.parse(x.datetime)) ? hm.format(new Date(x.datetime)) : '?'}: ${x.text.trim().slice(0, 200)}`)
  }
  return L.join('\n')
}

// O que o modelo devolveu, arrumado: a frase e, só se for uma das duas ordens da lista, a ordem.
function arrumar (bruto) {
  const texto = typeof bruto === 'string' ? bruto.trim() : ''
  let j = null
  try { j = JSON.parse(texto) } catch { /* fora do formato: fica a frase tal como veio */ }
  if (!j || typeof j !== 'object') return { resposta: texto.slice(0, MAX_RESPOSTA), ordem: null }
  const resposta = typeof j.resposta === 'string' ? j.resposta.trim().slice(0, MAX_RESPOSTA) : ''
  const o = j.ordem && typeof j.ordem === 'object' ? j.ordem : null
  let ordem = null
  if (o?.tipo === 'tirar_rota') ordem = { tipo: 'tirar_rota' }
  if (o?.tipo === 'diario' && typeof o.texto === 'string' && o.texto.trim()) ordem = { tipo: 'diario', texto: o.texto.trim().slice(0, MAX_NOTA) }
  return { resposta, ordem }
}

class FalhaModelo extends Error {}

function criar ({ fetch: fetchFn = globalThis.fetch, registar = () => {} } = {}) {
  let escolhido = null
  async function pedir (url, o = {}) {
    let r
    try { r = await fetchFn(url, { ...o, signal: AbortSignal.timeout(PRAZO_MS) }) } catch (e) {
      registar(`falar: o Ollama não respondeu (${url}): ${e && e.message ? e.message : e}`)
      throw new FalhaModelo('o modelo de linguagem do portátil (Ollama) não responde: confirma que o Ollama está a correr no portátil')
    }
    if (!r.ok) {
      registar(`falar: o Ollama respondeu ${r.status} (${url})`)
      throw new FalhaModelo(`o modelo de linguagem do portátil (Ollama) deu um erro (HTTP ${r.status})`)
    }
    return r.json()
  }
  // o modelo: o da configuração; sem ele, o primeiro que o portátil tiver instalado
  async function modelo (base, pedido) {
    if (typeof pedido === 'string' && pedido.trim()) return pedido.trim()
    if (escolhido) return escolhido
    const t = await pedir(`${base}/api/tags`)
    const nome = Array.isArray(t?.models) ? t.models.map(m => m?.name).find(x => typeof x === 'string' && x) : null
    if (!nome) throw new FalhaModelo('o Ollama do portátil não tem nenhum modelo de linguagem instalado')
    escolhido = nome
    return nome
  }
  async function perguntar ({ texto, contexto, url, modelo: pedido }) {
    const base = (typeof url === 'string' && url.trim() ? url.trim() : OLLAMA).replace(/\/+$/, '')
    const r = await pedir(`${base}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: await modelo(base, pedido),
        stream: false,
        format: 'json',
        keep_alive: '2h',
        options: { temperature: 0.1, num_ctx: 4096 },
        messages: [{ role: 'system', content: REGRAS }, { role: 'user', content: `${FICHA}\n\n${contexto}\n\nO DONO ESCREVEU: ${texto}` }]
      })
    })
    return arrumar(r?.message?.content)
  }
  return { perguntar }
}

module.exports = { criar, dados, arrumar, FalhaModelo, MAX_PERGUNTA, OLLAMA }
