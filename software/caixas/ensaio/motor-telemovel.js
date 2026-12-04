'use strict'
// O botão do motor no telemóvel. PROVISÓRIO (04/12/2026, primeiro ensaio no barco): uma página com as
// rotações e dois botões de segurar (LIGAR e PARAR), servida pelo portátil na rede do barco.
//
// A ordem vai do portátil para a caixa 2 PELO CABO USB DELA (o mesmo caminho do ensaio/estalar.js): pelo
// rádio ainda não vai. As rotações vêm do ecrã do barco (o SignalK do software/bordo, porta 3000), por
// isso o ecrã tem de estar a correr.
//
//   node ensaio/motor-telemovel.js [COMn da caixa 2] [--seco] [--porta 3080]
//
// Sem a porta, procura a caixa 2 sozinho (a da caixa 1 está ocupada pelo ecrã do barco).
// --seco usa a ordem "rele-seco": a caixa faz as contas todas sem dar corrente aos relés.
//
// Regras:
//   - LIGAR só com dados frescos do motor e ele parado; o relé larga logo que o motor pega, ou ao fim de 8 s;
//   - PARAR vale sempre, mesmo sem dados; larga 1 s depois de as rotações chegarem a zero, ou ao fim de 6 s;
//   - uma ordem de cada vez; PARAR passa à frente de um LIGAR a meio; em qualquer erro manda-se largar;
//   - cada ordem leva o seu tempo máximo: a caixa abre o relé sozinha no fim, mesmo que o portátil morra.
const http = require('node:http')
const path = require('node:path')
const { abrir, espera } = require('./placa')
const { pedirSerialport } = require('../../signalk-arlequin-caixas/lib/fonte')

const argumentos = process.argv.slice(2)
const SECO = argumentos.includes('--seco')
const iPorta = argumentos.indexOf('--porta')
const PORTA_HTTP = iPorta >= 0 ? Number(argumentos[iPorta + 1]) : 3080
const portaDada = argumentos.find((a) => /^COM\d+$/i.test(a)) || null
const SIGNALK = 'http://127.0.0.1:3000/signalk/v1/api/vessels/self/propulsion/main'
const ORDEM = SECO ? 'rele-seco' : 'rele'
const MAX_LIGAR_MS = 8000
const MAX_PARAR_MS = 6000
const PARAR_SEM_DADOS_MS = 4000
const FRESCO_MS = 3000 // dados do motor mais velhos do que isto não contam
const RPM_PEGOU = 400 // acima disto o motor já trabalha sozinho (o motor de arranque roda-o a menos)
const RPM_PARADO = 50

const dois = (n) => String(n).padStart(2, '0')
function hora () {
  const d = new Date()
  return `${dois(d.getHours())}:${dois(d.getMinutes())}:${dois(d.getSeconds())}`
}
const diz = (texto) => console.log(`${hora()}  ${texto}`)

// O motor, como o ecrã do barco o vê agora: { fresco, rpm, agua, tensao }.
async function motor () {
  try {
    const r = await fetch(SIGNALK, { signal: AbortSignal.timeout(800) })
    if (!r.ok) return { fresco: false }
    const j = await r.json()
    const rot = j.revolutions
    if (!rot || typeof rot.value !== 'number') return { fresco: false }
    const idade = Date.now() - Date.parse(rot.timestamp)
    const numero = (o) => (o && typeof o.value === 'number' ? o.value : null)
    const agua = numero(j.temperature)
    const tensao = numero(j.alternatorVoltage)
    const segundos = numero(j.runTime)
    return {
      fresco: idade > -2000 && idade < FRESCO_MS,
      rpm: Math.round(rot.value * 60),
      agua: agua === null ? null : Math.round(agua - 273.15),
      tensao: tensao === null ? null : Math.round(tensao * 10) / 10,
      horas: segundos === null ? null : Math.round(segundos / 360) / 10
    }
  } catch {
    return { fresco: false }
  }
}

// A caixa 2: a porta aberta, ou null. Procura-se de 2 em 2 segundos enquanto não houver.
let caixa = null
let aProcurar = false
async function procuraCaixa () {
  if (caixa || aProcurar) return
  aProcurar = true
  try {
    const { SerialPort } = pedirSerialport([path.join(__dirname, '..', '..', 'dev')])
    const portas = portaDada
      ? [portaDada]
      : (await SerialPort.list()).filter((p) => /silicon|cp210/i.test(`${p.manufacturer} ${p.friendlyName}`)).map((p) => p.path)
    for (const nome of portas) {
      let p
      try {
        p = await abrir(nome)
      } catch {
        continue // ocupada (é a da caixa 1, que o ecrã do barco tem aberta) ou desapareceu
      }
      try {
        const r = await p.manda('reles') // só a caixa 2 sabe responder a isto
        if (/fechado=\d/.test(r)) {
          await p.manda('largar')
          caixa = p
          p.aoFechar((motivo) => {
            if (caixa === p) caixa = null
            diz(`a caixa 2 perdeu-se: ${motivo}`)
          })
          diz(`caixa 2 em ${nome}${SECO ? ' (A SECO)' : ''}`)
          return
        }
      } catch {}
      await p.fechar()
    }
  } catch (erro) {
    diz(`a procurar a caixa 2: ${erro.message}`)
  } finally {
    aProcurar = false
  }
}

let ordem = null // 'ligar', 'parar' ou null
let cancelar = false
let ultima = '' // o que deu a última ordem
let ultimaHora = 0

function resultado (texto) {
  ultima = texto
  ultimaHora = Date.now()
  diz(texto)
}

async function largar () {
  if (!caixa) return
  try {
    await caixa.manda('largar')
  } catch {}
}

// Devolve null se a ordem foi aceite, ou o motivo da recusa.
async function ligar () {
  if (!caixa) return 'a caixa do motor não está ligada ao portátil'
  if (ordem) return 'há uma ordem a decorrer'
  const m = await motor()
  if (!m.fresco) return 'sem dados do motor (painel desligado?)'
  if (m.rpm > RPM_PARADO) return 'o motor já está a trabalhar'
  ordem = 'ligar'
  cancelar = false
  diz('LIGAR pedido')
  ;(async () => {
    const t0 = Date.now()
    let pegou = false
    try {
      const r = await caixa.manda(ORDEM, 1, MAX_LIGAR_MS)
      if (r !== 'ok') throw new Error(`a caixa recusou: ${r}`)
      let seguidas = 0
      while (Date.now() - t0 < MAX_LIGAR_MS && !cancelar) {
        await espera(80)
        const x = await motor()
        seguidas = x.fresco && x.rpm >= RPM_PEGOU ? seguidas + 1 : 0
        if (seguidas >= 2) {
          pegou = true
          break
        }
      }
      await largar()
      const s = ((Date.now() - t0) / 1000).toFixed(1).replace('.', ',')
      resultado(cancelar ? 'Arranque interrompido' : pegou ? `Pegou em ${s} s` : `Não pegou em ${s} s`)
    } catch (erro) {
      await largar()
      resultado(`Erro: ${erro.message}`)
    } finally {
      ordem = null
    }
  })()
  return null
}

async function parar () {
  if (!caixa) return 'a caixa do motor não está ligada ao portátil'
  if (ordem === 'parar') return 'já está a parar'
  if (ordem === 'ligar') {
    cancelar = true
    while (ordem) await espera(20)
  }
  ordem = 'parar'
  diz('PARAR pedido')
  ;(async () => {
    const t0 = Date.now()
    try {
      const antes = await motor()
      const limite = antes.fresco ? MAX_PARAR_MS : PARAR_SEM_DADOS_MS
      const r = await caixa.manda(ORDEM, 2, limite)
      if (r !== 'ok') throw new Error(`a caixa recusou: ${r}`)
      let paradas = 0
      while (Date.now() - t0 < limite) {
        await espera(100)
        if (!antes.fresco) continue
        const x = await motor()
        paradas = x.fresco && x.rpm < RPM_PARADO ? paradas + 1 : 0
        if (paradas >= 10) break
      }
      await largar()
      const x = await motor()
      resultado(!x.fresco ? 'Ordem de parar dada' : x.rpm < RPM_PARADO ? 'Parado' : 'Não parou: usa o STOP do painel')
    } catch (erro) {
      await largar()
      resultado(`Erro: ${erro.message}`)
    } finally {
      ordem = null
    }
  })()
  return null
}

const PAGINA = `<!doctype html>
<html lang="pt"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, user-scalable=no">
<title>Arlequin · Motor</title>
<style>
:root{color-scheme:dark}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{height:100%}
body{margin:0;background:#0b1622;color:#e8eef5;font:16px system-ui,"Segoe UI",Roboto,sans-serif;display:flex;flex-direction:column;gap:14px;padding:20px 18px;user-select:none;-webkit-user-select:none}
h1{font-size:14px;letter-spacing:.16em;text-transform:uppercase;color:#8fa3b8;margin:0;font-weight:600}
.rpm{font-size:96px;font-weight:700;line-height:1;font-variant-numeric:tabular-nums}
.rpm small{font-size:18px;color:#8fa3b8;font-weight:500;margin-left:10px}
.linha{display:flex;gap:12px}
.cx{flex:1;min-width:0;background:#13233a;border-radius:14px;padding:12px 10px}
.cx b{display:block;font-size:22px;white-space:nowrap;font-variant-numeric:tabular-nums}
.cx span{color:#8fa3b8;font-size:13px}
#estado{font-size:22px;font-weight:600;min-height:30px}
#ultima{color:#8fa3b8;font-size:15px;min-height:20px;margin-top:-8px}
button{position:relative;overflow:hidden;border:0;border-radius:18px;flex:1;min-height:110px;font:700 30px system-ui,"Segoe UI",Roboto,sans-serif;color:#fff;letter-spacing:.08em;touch-action:none;-webkit-touch-callout:none}
#ligar{background:#1c8a4d}
#parar{background:#c93b3b}
button:disabled{background:#223247;color:#62768b}
button i{position:absolute;left:0;top:0;bottom:0;width:0;background:rgba(255,255,255,.3)}
button span{position:relative}
.nota{color:#8fa3b8;font-size:13px;text-align:center}
a.nota{color:#9cc4ff;font-size:15px;padding:6px}
#seco{background:#7a5b00;padding:6px 10px;border-radius:8px;font-size:13px;text-align:center}
</style></head><body>
<h1>Arlequin · Motor</h1>
<div id="seco" hidden>ENSAIO A SECO: os relés não levam corrente</div>
<div class="rpm"><span id="rpm">–</span><small>rpm</small></div>
<div class="linha"><div class="cx"><b id="agua">–</b><span>líquido de refrigeração</span></div><div class="cx"><b id="tensao">–</b><span>bateria</span></div><div class="cx"><b id="horas">–</b><span>horas</span></div></div>
<div id="estado">a ligar…</div>
<div id="ultima"></div>
<button id="ligar" disabled><i></i><span>LIGAR</span></button>
<button id="parar" disabled><i></i><span>PARAR</span></button>
<div class="nota">Carregar e segurar</div>
<a id="ecra" class="nota" href="#">Abrir o ecrã completo do barco</a>
<script>
const $ = (id) => document.getElementById(id)
$('ecra').href = location.protocol + '//' + location.hostname + ':3000/arlequin-ecra/'
const SEGURA = 1200
let est = {}
async function estado () {
  try {
    const r = await fetch('/estado', { cache: 'no-store' })
    est = await r.json()
  } catch (e) {
    est = { falha: true }
  }
  pinta()
}
function pinta () {
  $('seco').hidden = !est.seco
  $('rpm').textContent = est.fresco ? est.rpm : '–'
  $('agua').textContent = est.fresco && est.agua != null ? est.agua + ' °C' : '–'
  $('tensao').textContent = est.fresco && est.tensao != null ? String(est.tensao.toFixed(1)).replace('.', ',') + ' V' : '–'
  $('horas').textContent = est.horas != null ? String(est.horas.toFixed(1)).replace('.', ',') : '–'
  let t
  if (est.falha) t = 'Sem ligação ao portátil'
  else if (!est.caixa) t = 'Caixa do motor por ligar ao portátil'
  else if (est.ordem === 'ligar') t = 'A dar ao arranque…'
  else if (est.ordem === 'parar') t = 'A parar…'
  else if (!est.fresco) t = 'Sem dados do motor (painel desligado?)'
  else t = est.rpm > 50 ? 'Motor a trabalhar' : 'Motor parado'
  $('estado').textContent = t
  $('ultima').textContent = est.ultima && est.haQuanto < 20000 ? est.ultima : ''
  const pronto = !est.falha && est.caixa
  $('ligar').disabled = !(pronto && !est.ordem && est.fresco && est.rpm <= 50)
  $('parar').disabled = !(pronto && est.ordem !== 'parar')
}
function segura (botao, caminho) {
  const barra = botao.querySelector('i')
  let inicio = 0
  let quadro = 0
  const larga = () => {
    cancelAnimationFrame(quadro)
    inicio = 0
    barra.style.width = '0'
  }
  const passo = () => {
    if (!inicio) return
    if (botao.disabled) return larga()
    const f = Math.min(1, (performance.now() - inicio) / SEGURA)
    barra.style.width = (f * 100) + '%'
    if (f >= 1) {
      larga()
      if (navigator.vibrate) navigator.vibrate(80)
      fetch(caminho, { method: 'POST' }).then(estado, estado)
      return
    }
    quadro = requestAnimationFrame(passo)
  }
  botao.addEventListener('pointerdown', (e) => {
    if (botao.disabled) return
    e.preventDefault()
    try { botao.setPointerCapture(e.pointerId) } catch (x) {}
    inicio = performance.now()
    passo()
  })
  for (const nome of ['pointerup', 'pointercancel', 'pointerleave']) botao.addEventListener(nome, larga)
  botao.addEventListener('contextmenu', (e) => e.preventDefault())
}
segura($('ligar'), '/ligar')
segura($('parar'), '/parar')
setInterval(estado, 400)
estado()
</script>
</body></html>
`

const servidor = http.createServer(async (pedido, resposta) => {
  const envia = (codigo, corpo, tipo = 'application/json; charset=utf-8') => {
    resposta.writeHead(codigo, { 'content-type': tipo, 'cache-control': 'no-store' })
    resposta.end(corpo)
  }
  try {
    const caminho = String(pedido.url).split('?')[0]
    if (pedido.method === 'GET' && caminho === '/') return envia(200, PAGINA, 'text/html; charset=utf-8')
    if (pedido.method === 'GET' && caminho === '/estado') {
      const m = await motor()
      return envia(200, JSON.stringify({ ...m, caixa: !!caixa, ordem, ultima, haQuanto: Date.now() - ultimaHora, seco: SECO }))
    }
    if (pedido.method === 'POST' && (caminho === '/ligar' || caminho === '/parar')) {
      const motivo = caminho === '/ligar' ? await ligar() : await parar()
      if (motivo) resultado(`${caminho === '/ligar' ? 'LIGAR' : 'PARAR'} recusado: ${motivo}`)
      return envia(motivo ? 409 : 200, JSON.stringify({ ok: !motivo, motivo }))
    }
    envia(404, '{}')
  } catch (erro) {
    envia(500, JSON.stringify({ ok: false, motivo: erro.message }))
  }
})

async function fim () {
  await largar()
  if (caixa) await caixa.fechar()
  process.exit(0)
}
process.on('SIGINT', fim)
process.on('SIGTERM', fim)

servidor.listen(PORTA_HTTP, '0.0.0.0', () => {
  diz(`botão do motor em http://localhost:${PORTA_HTTP}${SECO ? ' (A SECO: os relés não levam corrente)' : ' (A SÉRIO)'}`)
  procuraCaixa()
  setInterval(procuraCaixa, 2000)
})
