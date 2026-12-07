'use strict'
// O portátil que corre o sistema: está na corrente ou a bateria, e o Windows adormece-o a bateria?
// A 06/12/2026 o conversor deixou de dar, o portátil passou a bateria sem ninguém dar por isso e uma
// hora depois o Windows adormeceu-o: a gravação parou a meio da viagem. O programa não consegue
// segurar o portátil acordado a bateria nem muda definições do Windows (isso é do Ivo); só pergunta
// (o estado da bateria e os dois prazos do esquema de energia ativo) e o plugin di-lo no ecrã.

const { execFile } = require('node:child_process')

const PERGUNTA_BATERIA = "Add-Type -AssemblyName System.Windows.Forms; $p = [System.Windows.Forms.SystemInformation]::PowerStatus; '{0};{1}' -f $p.PowerLineStatus, [int][math]::Round($p.BatteryLifePercent * 100)"
const PRAZO_MS = 15000 // uma pergunta que não responde em 15 s conta como sem resposta
const ALARME_ABAIXO = 0.2 // a bateria do portátil aos 20 %: alarme

// Corre um programa do Windows e devolve o que ele escreveu, ou null (não existe, demorou, deu erro).
function correrDeVerdade (ficheiro, args) {
  return new Promise((resolve) => {
    execFile(ficheiro, args, { timeout: PRAZO_MS, windowsHide: true }, (erro, saida) => resolve(erro ? null : String(saida)))
  })
}

// A resposta de "powercfg /query SCHEME_CURRENT SUB_SLEEP <prazo>": os dois últimos números são o
// prazo na corrente e o prazo a bateria, em segundos (0 = nunca). As palavras mudam com a língua do
// Windows; os números não. → { ac, dc } ou null.
function prazos (texto) {
  if (typeof texto !== 'string') return null
  const n = [...texto.matchAll(/:\s*0x([0-9a-f]{8})\s*$/gim)].map(m => parseInt(m[1], 16))
  if (n.length < 2) return null
  return { ac: n[n.length - 2], dc: n[n.length - 1] }
}

// "Online;100" | "Offline;87" → { naCorrente, carga (0 a 1) }; outra coisa (o Windows não sabe) → null.
function bateria (texto) {
  const m = typeof texto === 'string' ? /^(Online|Offline);(\d{1,3})\s*$/.exec(texto.trim()) : null
  if (!m || Number(m[2]) > 100) return null
  return { naCorrente: m[1] === 'Online', carga: Number(m[2]) / 100 }
}

// → { naCorrente, carga, adormeceApos } ou null (fora do Windows, ou sem o estado da bateria).
// adormeceApos: ao fim de quantos segundos sem lhe mexerem o Windows adormece o portátil a bateria (o
// menor de suspender e hibernar); 0 = nunca; null = não se conseguiu ler.
async function ler ({ correr = correrDeVerdade, plataforma = process.platform } = {}) {
  if (plataforma !== 'win32') return null
  const perguntar = (prazo) => correr('powercfg.exe', ['/query', 'SCHEME_CURRENT', 'SUB_SLEEP', prazo])
  const [b, s, h] = await Promise.all([
    correr('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', PERGUNTA_BATERIA]),
    perguntar('STANDBYIDLE'),
    perguntar('HIBERNATEIDLE')
  ])
  const estado = bateria(b)
  if (!estado) return null
  const lidos = [prazos(s), prazos(h)].filter(Boolean).map(p => p.dc)
  const comPrazo = lidos.filter(x => x > 0)
  return { ...estado, adormeceApos: !lidos.length ? null : comPrazo.length ? Math.min(...comPrazo) : 0 }
}

const minutos = (s) => `${Math.max(1, Math.round(s / 60))} min`

// O que dizer no ecrã → { state, method, message, apito?, chave } ou null (nada a dizer).
// A bateria: aviso com um apito curto, e alarme aos 20 %; a chave muda de 10 em 10 % de carga, para o
// aviso se repetir (com o apito) à medida que a bateria desce, e não de 30 em 30 s.
// Na corrente, com o Windows programado para o adormecer a bateria: fica à vista, sem som.
function aviso ({ naCorrente, carga, adormeceApos } = {}) {
  const adormece = typeof adormeceApos === 'number' && adormeceApos > 0
  if (naCorrente === false) {
    const pct = Math.round(carga * 100)
    const state = carga <= ALARME_ABAIXO ? 'alarm' : 'warn'
    const resto = state === 'alarm' ? 'liga-o à corrente ou desliga-se' : adormece ? `adormece ao fim de ${minutos(adormeceApos)} sem lhe mexerem` : 'vê o conversor'
    return { state, method: ['visual', 'sound'], apito: 'curto', chave: `${state}|${Math.ceil(pct / 10)}|${adormece ? adormeceApos : 0}`, message: `Portátil a bateria (${pct} %): ${resto}` }
  }
  if (naCorrente === true && adormece) {
    return { state: 'alert', method: ['visual'], chave: `alert|${adormeceApos}`, message: `O Windows adormece o portátil ao fim de ${minutos(adormeceApos)} a bateria: põe "Nunca"` }
  }
  return null
}

module.exports = { ler, prazos, bateria, aviso }
