// Ligação ao SignalK: WebSocket com reconexão, e o "store" com os últimos
// valores do nosso barco, dos alvos AIS e das notificações.

import { SEM_AUTORIZACAO, SEM_LIGACAO, doServidor } from './lib/erros.js'

const CAMINHOS_AIS = ['navigation.position', 'navigation.courseOverGroundTrue', 'navigation.speedOverGround', 'name', 'mmsi', 'design.aisShipType', 'design.length']
// O que tem de chegar logo, sem esperar pelo segundo dos outros valores: o que os botões LIGAR e PARAR do motor
// mostram (o "A dar ao arranque…" e o "Pegou" de uma ordem que dura um segundo ou dois).
// E o que o piloto responde a uma tecla (o estado e o que tem fixado): carrega-se em +10 e o rumo fixado muda logo.
export const CAMINHOS_JA = ['arlequin.motor.botoes', 'steering.autopilot.state', 'steering.autopilot.target.headingMagnetic', 'steering.autopilot.target.windAngleApparent']
const RELIGAR_MS = 1000 // caiu a ligação: volta a tentar passado isto
const PARADO_MS = 2500 // ao voltar ao ecrã: sem mensagens há mais do que isto, a ligação morreu sem avisar

export function criarStore () {
  return {
    selfContext: null,
    self: new Map(), // caminho -> { value, timestamp }
    vessels: new Map(), // context -> { name, mmsi, tipo, comprimento, position, cog, sog, em }
    notificacoes: new Map(), // caminho -> { caminho, ...value }
    ligado: false,
    ultimaMensagem: 0
  }
}

// Aplica uma delta ao store (exportado para testes).
export function aplicarDelta (store, delta) {
  const ctx = delta.context || store.selfContext || 'self'
  const eSelf = !delta.context || ctx === store.selfContext || ctx === 'vessels.self'
  for (const u of delta.updates || []) {
    const ts = u.timestamp
    for (const { path, value } of u.values || []) {
      if (eSelf) {
        if (path.startsWith('notifications.')) {
          if (value && typeof value === 'object') store.notificacoes.set(path, { caminho: path, ...value, timestamp: ts })
        } else if (path === '') {
          for (const [k, v] of Object.entries(value || {})) store.self.set(k, { value: v, timestamp: ts })
        } else {
          store.self.set(path, { value, timestamp: ts })
        }
        continue
      }
      const v = store.vessels.get(ctx) || { mmsi: ctx.split(':').pop() }
      if (path === '') Object.assign(v, value?.name ? { name: value.name } : {}, value?.mmsi ? { mmsi: value.mmsi } : {})
      else if (path === 'name') v.name = value
      else if (path === 'mmsi') v.mmsi = value
      else if (path === 'navigation.position') { v.position = value; v.em = Date.parse(ts) || Date.now() }
      else if (path === 'navigation.courseOverGroundTrue') v.cog = value
      else if (path === 'navigation.speedOverGround') v.sog = value
      // o código e o nome do servidor (em inglês): o ecrã traduz pelo código (lib/ais.js, auditoria I-32)
      else if (path === 'design.aisShipType') v.tipo = value && typeof value === 'object' ? { id: value.id, name: value.name } : null
      // o comprimento do alvo, em metros (design.length = { overall }): decide se conta como navio (lib/cpa.js); um
      // valor que não presta apaga o que havia
      else if (path === 'design.length') {
        const c = value && typeof value === 'object' ? value.overall : undefined
        if (typeof c === 'number' && Number.isFinite(c) && c > 0) v.comprimento = c
        else delete v.comprimento
      }
      store.vessels.set(ctx, v)
    }
  }
}

// Sem ligação os alarmes guardados ficam velhos: esquecem-se, para o ecrã não
// continuar a apitar um alarme que já pode ter passado. Ao religar, o SignalK
// volta a mandar os que ainda estiverem ativos. A barra mostra "SEM LIGAÇÃO".
export function perderLigacao (store) {
  store.ligado = false
  store.notificacoes.clear()
}

// aoJa(): chegou um dos valores de CAMINHOS_JA (quem chama redesenha logo, sem esperar pelo segundo).
// Ao voltar ao ecrã (o telemóvel corta a ligação quando se muda de aplicação) religa-se na hora, sem esperar
// pela tentativa marcada: é o que devolve jaAgora, e também se chama sozinho nos avisos do browser.
export function ligar (store, { host = location.host, aoMudar = () => {}, aoJa = () => {} } = {}) {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws'
  let ws
  let marcada = null
  const abrir = () => {
    marcada = null
    const esta = ws = new WebSocket(`${proto}://${host}/signalk/v1/stream?subscribe=none`)
    ws.onopen = () => {
      store.ligado = true
      ws.send(JSON.stringify({ context: 'vessels.self', subscribe: [{ path: '*', period: 1000 }] }))
      ws.send(JSON.stringify({ context: 'vessels.self', subscribe: CAMINHOS_JA.map(path => ({ path, policy: 'instant' })) }))
      ws.send(JSON.stringify({ context: 'vessels.*', subscribe: CAMINHOS_AIS.map(path => ({ path, period: 2000 })) }))
      aoMudar()
    }
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data)
      store.ultimaMensagem = Date.now()
      if (m.self) { store.selfContext = m.self.startsWith('vessels.') ? m.self : `vessels.${m.self}`; return }
      if (m.updates) {
        aplicarDelta(store, m)
        if (m.updates.some(u => (u.values || []).some(v => CAMINHOS_JA.includes(v.path)))) aoJa()
      }
    }
    ws.onclose = () => {
      if (ws !== esta) return // uma ligação velha, já trocada por outra
      perderLigacao(store)
      aoMudar()
      marcada = setTimeout(abrir, RELIGAR_MS)
    }
    ws.onerror = () => esta.close()
  }
  const jaAgora = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
    const aAbrir = ws.readyState === 0
    const viva = ws.readyState === 1 && Date.now() - store.ultimaMensagem <= PARADO_MS
    if (aAbrir || viva) return
    if (marcada) clearTimeout(marcada)
    const velha = ws
    abrir()
    try { velha.close() } catch {}
    if (store.ligado) { perderLigacao(store); aoMudar() }
  }
  abrir()
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', jaAgora)
  if (typeof window !== 'undefined') for (const aviso of ['pageshow', 'online', 'focus']) window.addEventListener(aviso, jaAgora)
  return jaAgora
}

// Acesso rápido: valor de um caminho do nosso barco (ou undefined).
export const valor = (store, caminho) => store.self.get(caminho)?.value

// Idade em ms do último valor de um caminho (Infinity se nunca chegou).
export function idade (store, caminho) {
  const t = Date.parse(store.self.get(caminho)?.timestamp)
  return Number.isNaN(t) ? Infinity : Date.now() - t
}

// O pedido comum de todas as páginas. O erro fala pt-PT (auditoria K-11 e I-32): a explicação do plugin
// ({ erro: '…' }), o 401/403 da segurança do SignalK (SEM_AUTORIZACAO), o "sem ligação ao SignalK" (sem
// resposta, sem e.status) e as mensagens conhecidas da API do SignalK; senão o código (o motivo() de cada
// página diz o que é). Leva também o código, o corpo (ex.: o id do cálculo que já está a correr, num 409 da
// melhor rota) e o erro verdadeiro em e.detalhe (para o registo, nunca para o ecrã).
export async function pedir (url, opcoes = {}) {
  let r
  try {
    r = await fetch(url, {
      credentials: 'include',
      headers: opcoes.body ? { 'Content-Type': 'application/json' } : undefined,
      ...opcoes,
      body: opcoes.body ? JSON.stringify(opcoes.body) : undefined
    })
  } catch (causa) {
    const e = new Error(SEM_LIGACAO)
    e.detalhe = String(causa?.message ?? causa)
    throw e
  }
  if (!r.ok) {
    let msg = String(r.status)
    let corpo = null
    try { corpo = await r.json() } catch { /* sem corpo */ }
    if (typeof corpo?.erro === 'string' && corpo.erro.trim()) msg = corpo.erro
    else if (r.status === 401 || r.status === 403) msg = SEM_AUTORIZACAO
    else if (doServidor(corpo?.message)) msg = doServidor(corpo.message)
    const e = new Error(msg)
    e.status = r.status
    e.corpo = corpo
    e.detalhe = `HTTP ${r.status}${corpo ? ` ${JSON.stringify(corpo)}` : ''}`
    throw e
  }
  const tipo = r.headers.get('content-type') || ''
  return tipo.includes('json') ? r.json() : r.text()
}
