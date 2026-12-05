// A carta da página Carta (pedido do Ivo de 05/12/2026): enquanto o ecrã não tem as cartas oficiais, a
// nossa costa, os perigos que conhecemos, os portos e as marcas, o mais parecido possível com a carta —
// e por cima a rota do plano ativo, os alvos do AIS e o barco. Norte para cima, o barco no centro.
//
// NÃO É UMA CARTA OFICIAL: a costa é a do OpenStreetMap, os baixios e separadores são aproximados e não
// há sondas. A página escreve-o por cima da carta.
//
// Os dados vêm do plugin da rota (GET /plugins/signalk-arlequin-rota/carta, lib/carta.js de lá) para uma
// janela maior do que o ecrã: enquanto o barco anda dentro dela, a carta guardada só se desloca.
//
// Tudo em pontos do ecrã (px), sem viewBox: o zoom é "pontos por milha", a origem é o centro da caixa
// (um <svg> interior em x=50% y=50%), e o que fica nas bordas (rótulos da grelha, escala, norte) prende-se
// a elas com <svg> interiores em percentagem. Assim não é preciso medir a caixa: num ecrã maior vê-se
// mais mar à mesma escala, como num plotter.
// As cores são tokens do estilo.css (--carta-…): de dia as da carta de papel, de noite escuras.

export const ZOOMS = Object.freeze([2, 5, 10, 20, 50, 100, 200, 500, 1000]) // pontos do ecrã por milha
export const ZOOM_PADRAO = 50
// sem posição do GPS: a entrada do porto de recreio de Oeiras (onde o barco está)
export const CASA = Object.freeze({ lat: 38.6755, lon: -9.3185, nome: 'Oeiras' })
export const ECRA_PADRAO = Object.freeze({ largura: 1024, altura: 600 })
const MIN_ENTRE_PEDIDOS_MS = 5000
const REFRESCAR_MS = 60000 // a rota do plano ativo pode ter mudado
const SPAN_MAX = 11.8 // o plugin recusa janelas com mais de 12° de lado
const VETOR_S = 360 // a linha do rumo no fundo: onde se está daqui a 6 minutos
const PARADO = 0.25 // m/s (0,5 nós): abaixo disto o rumo no fundo não diz nada

const ok = (x) => typeof x === 'number' && Number.isFinite(x)
const f1 = (x) => String(Math.round(x * 10) / 10 + 0)
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const graus = (rad) => f1(((rad * 180 / Math.PI) % 360 + 360) % 360)
const virgula = (x, casas) => x.toFixed(casas).replace('.', ',')

export function zoomValido (z) {
  const n = typeof z === 'string' && z.trim() !== '' ? Number(z) : z
  return ZOOMS.includes(n) ? n : ZOOM_PADRAO
}
export function mudarZoom (z, d) {
  const i = ZOOMS.indexOf(zoomValido(z))
  return ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, i + (d > 0 ? 1 : -1)))]
}

const ecraDe = (e) => ({ largura: ok(e?.largura) && e.largura > 0 ? e.largura : ECRA_PADRAO.largura, altura: ok(e?.altura) && e.altura > 0 ? e.altura : ECRA_PADRAO.altura })
const cosDe = (lat) => Math.max(0.05, Math.cos(lat * Math.PI / 180))
// metade do que se vê, em graus (o ecrã inteiro, que é mais do que a caixa da carta)
function meiaVista (centro, zoom, ecra) {
  const e = ecraDe(ecra)
  return { lat: e.altura / 2 / zoom / 60, lon: e.largura / 2 / zoom / 60 / cosDe(centro.lat) }
}

// A janela a pedir ao plugin: o dobro do ecrã para cada lado do centro (enquanto o barco andar um ecrã
// inteiro não é preciso pedir outra), e as milhas que se veem (o plugin afina por elas o pormenor da costa).
export function pedido ({ centro, zoom, ecra }) {
  const e = ecraDe(ecra)
  const m = meiaVista(centro, zoom, e)
  const dLat = Math.min(2 * m.lat, SPAN_MAX / 2)
  const dLon = Math.min(2 * m.lon, SPAN_MAX / 2)
  const r5 = (x) => Math.round(x * 1e5) / 1e5
  return {
    latMin: r5(Math.max(-90, centro.lat - dLat)),
    latMax: r5(Math.min(90, centro.lat + dLat)),
    lonMin: r5(Math.max(-180, centro.lon - dLon)),
    lonMax: r5(Math.min(180, centro.lon + dLon)),
    vista: Math.round(Math.max(e.largura, e.altura) / zoom * 100) / 100
  }
}

export function endereco (p) {
  const n = (x) => String(Math.round(x * 1e5) / 1e5)
  return `/plugins/signalk-arlequin-rota/carta?latMin=${n(p.latMin)}&latMax=${n(p.latMax)}&lonMin=${n(p.lonMin)}&lonMax=${n(p.lonMax)}&vista=${n(p.vista)}`
}

// É preciso pedir a carta outra vez? Sem ela; com outro zoom; de minuto a minuto; ou quando o que se vê
// chega à borda da janela guardada (só se o centro mudou desde o pedido: ao longe a janela é a maior que
// o plugin dá e pedir outra vez dava a mesma). Nunca duas vezes em 5 s por o barco andar.
export function precisaPedir ({ dados, centro, zoom, ecra, agora }) {
  const j = dados?.janela
  if (!j || ![j.latMin, j.latMax, j.lonMin, j.lonMax].every(ok)) return true
  if (dados.zoom !== zoom) return true
  const idade = agora - (ok(dados.em) ? dados.em : 0)
  if (idade < MIN_ENTRE_PEDIDOS_MS) return false
  if (idade > REFRESCAR_MS) return true
  const m = meiaVista(centro, zoom, ecra)
  const fora = centro.lat + m.lat > j.latMax || centro.lat - m.lat < j.latMin || centro.lon + m.lon > j.lonMax || centro.lon - m.lon < j.lonMin
  if (!fora) return false
  const c0 = dados.centro
  return !ok(c0?.lat) || !ok(c0?.lon) || Math.abs(centro.lat - c0.lat) > m.lat / 4 || Math.abs(centro.lon - c0.lon) > m.lon / 4
}

// O passo da grelha, em minutos de grau: o menor redondo com 90 px ou mais entre linhas.
const PASSOS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 30, 60, 120]
export function passoGrelha (zoom) {
  for (const p of PASSOS) if (p * zoom >= 90) return p
  return PASSOS.at(-1)
}

// 38°40′N, 009°19,5′W (como na margem da carta); com o passo abaixo de 1′, uma casa nos minutos.
export function grau (valor, eixo, passo = 1) {
  const casas = passo < 1 ? 1 : 0
  const letra = eixo === 'lat' ? (valor < 0 ? 'S' : 'N') : (valor < 0 ? 'W' : 'E')
  const f = 10 ** casas
  // em minutos inteiros (ou décimos), para 9,999999° não dar 9°60′
  const total = Math.round(Math.abs(valor) * 60 * f)
  const g = Math.floor(total / (60 * f))
  const m = (total - g * 60 * f) / f
  const mm = virgula(m, casas).padStart(casas ? 4 : 2, '0')
  return `${String(g).padStart(eixo === 'lat' ? 2 : 3, '0')}°${mm}′${letra}`
}

// A escala: o maior número redondo de milhas que cabe em 140 px.
const ESCALAS = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100]
export function escala (zoom) {
  let mn = ESCALAS[0]
  for (const e of ESCALAS) if (e * zoom <= 140) mn = e
  return { mn, px: Math.round(mn * zoom * 10) / 10, texto: `${String(mn).replace('.', ',')} MN` }
}

// A projeção: px em relação ao ponto de referência (norte para cima), com a longitude encolhida pelo
// cosseno da latitude dele.
function projecao (ref, zoom) {
  const k = cosDe(ref.lat)
  return (lat, lon) => [(lon - ref.lon) * 60 * k * zoom, -(lat - ref.lat) * 60 * zoom]
}
const par = (p) => Array.isArray(p) && ok(p[0]) && ok(p[1])
const pontos = (xy, lista) => (Array.isArray(lista) ? lista : []).filter(par).map(([lat, lon]) => xy(lat, lon).map(f1).join(',')).join(' ')
const rotulo = (classe, x, y, texto, extra = '') => `<text class="c-rot ${classe}" x="${f1(x)}" y="${f1(y)}"${extra}>${esc(texto)}</text>`
// o meio de um polígono (a média dos vértices: chega para pôr o nome)
function meio (xy, lista) {
  const ps = (Array.isArray(lista) ? lista : []).filter(par).map(([lat, lon]) => xy(lat, lon))
  if (!ps.length) return null
  const xs = ps.map(p => p[0]); const ys = ps.map(p => p[1])
  return { x: ps.reduce((n, p) => n + p[0], 0) / ps.length, y: ps.reduce((n, p) => n + p[1], 0) / ps.length, largura: Math.max(...xs) - Math.min(...xs), altura: Math.max(...ys) - Math.min(...ys) }
}
// "Cachopo do Norte (barra do Tejo)" → "Cachopo do Norte"
const nomeCurto = (nome) => String(nome ?? '').replace(/\s*\([^)]*\)\s*$/, '').trim()

// As marcas (faróis, luzes, boias, pedras, destroços, obstruções), com o símbolo da carta mais simples
// que se reconhece e, por baixo, a sigla da luz ("Fl(3) 15s 22m 14M") e o nome.
function marca (m, x, y, zoom) {
  const t = ['farol', 'luz', 'boia', 'baliza', 'pedra', 'destroco', 'obstrucao'].includes(m.t) ? m.t : 'obstrucao'
  let simbolo
  if (t === 'farol' || t === 'luz') {
    // a estrela (ou o ponto) e a "lágrima" magenta da luz
    const r = t === 'farol' ? 4 : 2.5
    simbolo = `<path class="luz" d="M2 -2 L14 -12 A7 7 0 0 1 9 2 Z"/><circle r="${r}"/>`
  } else if (t === 'boia' || t === 'baliza') {
    simbolo = `<path class="${esc(m.cor || 'sem-cor')}" d="M-4 4 L0 -7 L4 4 Z"/><circle class="pe" r="1.2" cy="4"/>`
  } else if (t === 'pedra') {
    simbolo = '<path d="M-5 0 H5 M0 -5 V5"/>'
  } else if (t === 'destroco') {
    simbolo = '<path d="M-7 0 H7 M-4 -4 V4 M0 -5 V5 M4 -4 V4"/>'
  } else {
    simbolo = '<circle class="pontilhado" r="6"/>'
  }
  const out = [`<g class="c-marca ${t}" transform="translate(${f1(x)} ${f1(y)})">${simbolo}</g>`]
  // os nomes e as siglas só quando há espaço: os faróis de costa sempre, o resto ao perto
  const perto = (m.imp ?? 2) === 0 ? zoom >= 5 : (m.imp ?? 2) === 1 ? zoom >= 50 : zoom >= 200
  if (perto) {
    let dy = 16
    if (typeof m.nome === 'string' && m.nome.trim()) { out.push(rotulo('marca', x + 8, y + dy, m.nome.trim())); dy += 12 }
    if (typeof m.sigla === 'string' && m.sigla.trim()) out.push(rotulo('sigla', x + 8, y + dy, m.sigla.trim()))
  }
  return out.join('')
}

// A camada que não muda enquanto a carta guardada for a mesma (terra, zonas, molhes, grelha, portos,
// marcas), em px em relação ao centro do pedido. Guarda-se por resposta: a cada segundo só se desloca.
const fixas = new WeakMap()
function camadaFixa (dados, ref, zoom) {
  const guardada = fixas.get(dados)
  if (guardada && guardada.zoom === zoom && guardada.lat === ref.lat && guardada.lon === ref.lon) return guardada.svg
  const xy = projecao(ref, zoom)
  const p = []
  // a terra: um path com um anel por M…Z (evenodd para os buracos)
  const d = (Array.isArray(dados.terra) ? dados.terra : []).map(anel => {
    const pts = (Array.isArray(anel) ? anel : []).filter(par).map(([lat, lon]) => xy(lat, lon).map(f1).join(' '))
    return pts.length >= 3 ? `M${pts.join('L')}Z` : ''
  }).filter(Boolean).join('')
  if (d) p.push(`<path class="c-terra" d="${d}" fill-rule="evenodd"/>`)
  // a grelha, na janela guardada
  const j = dados.janela
  if (j && [j.latMin, j.latMax, j.lonMin, j.lonMax].every(ok)) {
    const passo = passoGrelha(zoom) / 60
    const [x0, y0] = xy(j.latMax, j.lonMin)
    const [x1, y1] = xy(j.latMin, j.lonMax)
    for (let i = Math.ceil(j.latMin / passo - 1e-9); i * passo <= j.latMax + 1e-9; i++) { const y = xy(i * passo, ref.lon)[1]; p.push(`<line class="c-grelha" x1="${f1(x0)}" y1="${f1(y)}" x2="${f1(x1)}" y2="${f1(y)}"/>`) }
    for (let i = Math.ceil(j.lonMin / passo - 1e-9); i * passo <= j.lonMax + 1e-9; i++) { const x = xy(ref.lat, i * passo)[0]; p.push(`<line class="c-grelha" x1="${f1(x)}" y1="${f1(y0)}" x2="${f1(x)}" y2="${f1(y1)}"/>`) }
  }
  // as zonas: os baixios com a tinta azul e a linha de perigo pontilhada; os separadores e o resto a magenta
  const nomes = []
  for (const z of Array.isArray(dados.zonas) ? dados.zonas : []) {
    const pts = pontos(xy, z?.pontos)
    if (!pts) continue
    const tipo = ['baixio', 'separador', 'ilhas'].includes(z.tipo) ? z.tipo : 'outra'
    p.push(`<polygon class="c-zona ${tipo}" points="${pts}"/>`)
    const c = meio(xy, z.pontos)
    const nome = nomeCurto(z.nome)
    // o nome só quando a zona tem tamanho para ele
    if (c && nome && Math.max(c.largura, c.altura) >= 40) {
      const classe = tipo === 'separador' ? 'magenta' : 'agua'
      nomes.push(rotulo(classe, c.x, c.y, nome, ' text-anchor="middle"'))
      // PA (posição aproximada): os contornos são nossos, por confirmar na carta
      nomes.push(rotulo(`${classe} pa`, c.x, c.y + 13, 'PA', ' text-anchor="middle"'))
    }
  }
  for (const l of Array.isArray(dados.molhes) ? dados.molhes : []) {
    const pts = pontos(xy, l)
    if (pts.includes(' ')) p.push(`<polyline class="c-molhe" points="${pts}"/>`)
  }
  p.push(...nomes)
  for (const m of Array.isArray(dados.marcas) ? dados.marcas : []) {
    if (!m || !ok(m.lat) || !ok(m.lon)) continue
    const [x, y] = xy(m.lat, m.lon)
    p.push(marca(m, x, y, zoom))
  }
  for (const porto of Array.isArray(dados.portos) ? dados.portos : []) {
    if (!porto || !ok(porto.lat) || !ok(porto.lon) || typeof porto.nome !== 'string') continue
    const [x, y] = xy(porto.lat, porto.lon)
    p.push(`<circle class="c-porto" cx="${f1(x)}" cy="${f1(y)}" r="4"/>${rotulo('porto', x + 8, y - 6, porto.nome)}`)
  }
  const svg = p.join('')
  fixas.set(dados, { zoom, lat: ref.lat, lon: ref.lon, svg })
  return svg
}

// Um alvo do AIS: um triângulo virado para o rumo dele (parado ou sem rumo, um losango); a vermelho os
// de perigo, a âmbar os de atenção. O nome só em perigo/atenção ou ao perto.
function alvo (a, x, y, zoom) {
  const classe = ['perigo', 'atencao', 'seguro', 'afasta'].includes(a.classe) ? a.classe : 'desconhecido'
  const anda = ok(a.cog) && ok(a.sog) && a.sog >= PARADO
  const out = []
  if (anda) {
    const d = a.sog * VETOR_S / 1852 * zoom
    out.push(`<line class="c-ais-vetor ${classe}" x1="${f1(x)}" y1="${f1(y)}" x2="${f1(x + d * Math.sin(a.cog))}" y2="${f1(y - d * Math.cos(a.cog))}"/>`)
    out.push(`<g class="c-ais ${classe}" transform="translate(${f1(x)} ${f1(y)}) rotate(${graus(a.cog)})"><path d="M0 -10 L6 7 L-6 7 Z"/></g>`)
  } else {
    out.push(`<g class="c-ais ${classe} parado" transform="translate(${f1(x)} ${f1(y)})"><path d="M0 -6 L6 0 L0 6 L-6 0 Z"/></g>`)
  }
  const nome = typeof a.name === 'string' ? a.name.trim() : ''
  if (nome && (classe === 'perigo' || classe === 'atencao' || zoom >= 100)) out.push(rotulo(`ais ${classe}`, x + 10, y + 4, nome))
  return out.join('')
}

// { dados (a resposta do plugin, com zoom e centro do pedido), centro { lat, lon } (o que fica no meio:
//   o barco), zoom, ecra { largura, altura }, barco { lat, lon, proa, cog (rad), sog (m/s) } | null,
//   alvos (os do AIS, lib/ais.js) } → '<svg class="carta-svg" …>'
export function desenharCarta ({ dados = null, centro = CASA, zoom = ZOOM_PADRAO, ecra = ECRA_PADRAO, barco = null, alvos = [] } = {}) {
  const z = zoomValido(zoom)
  const c = ok(centro?.lat) && ok(centro?.lon) ? centro : CASA
  const e = ecraDe(ecra)
  const d = dados && typeof dados === 'object' ? dados : null
  // a referência da projeção: o centro do pedido (a camada fixa fica feita em relação a ele)
  const ref = d && ok(d.centro?.lat) && ok(d.centro?.lon) && d.zoom === z ? d.centro : c
  const xy0 = projecao(ref, z)
  const [cx, cy] = xy0(c.lat, c.lon)
  // tudo o que se desenha: em relação ao centro da caixa
  const xy = (lat, lon) => { const [x, y] = xy0(lat, lon); return [x - cx, y - cy] }
  const p = ['<rect class="c-mar" width="100%" height="100%"/>', '<svg x="50%" y="50%" overflow="visible">']
  if (d) p.push(`<g class="c-fixa" transform="translate(${f1(-cx)} ${f1(-cy)})">${camadaFixa(d, ref, z)}</g>`)
  // a rota do plano ativo e o destino
  const rota = (Array.isArray(d?.rota?.pontos) ? d.rota.pontos : []).filter(par)
  if (rota.length >= 2) {
    p.push(`<polyline class="c-rota" points="${pontos(xy, rota)}"/>`)
    const [x, y] = xy(rota.at(-1)[0], rota.at(-1)[1])
    p.push(`<rect class="c-destino" x="${f1(x - 6)}" y="${f1(y - 6)}" width="12" height="12"/>`)
    if (typeof d.rota.destino === 'string' && d.rota.destino.trim()) p.push(rotulo('destino', x + 10, y + 16, d.rota.destino.trim()))
  }
  // o AIS: os de perigo por cima
  const lista = (Array.isArray(alvos) ? alvos : []).filter(a => ok(a?.position?.latitude) && ok(a?.position?.longitude))
  for (const a of [...lista].reverse()) {
    const [x, y] = xy(a.position.latitude, a.position.longitude)
    // só os que cabem num ecrã grande à volta do centro
    if (Math.abs(x) > 3000 || Math.abs(y) > 3000) continue
    p.push(alvo(a, x, y, z))
  }
  // o barco
  if (barco && ok(barco.lat) && ok(barco.lon)) {
    const [x, y] = xy(barco.lat, barco.lon)
    const anda = ok(barco.cog) && ok(barco.sog) && barco.sog >= PARADO
    if (anda) {
      const comp = barco.sog * VETOR_S / 1852 * z
      p.push(`<line class="c-vetor" x1="${f1(x)}" y1="${f1(y)}" x2="${f1(x + comp * Math.sin(barco.cog))}" y2="${f1(y - comp * Math.cos(barco.cog))}"/>`)
    }
    const rumo = ok(barco.proa) ? barco.proa : anda ? barco.cog : null
    if (rumo == null) p.push(`<circle class="c-barco sem-proa" cx="${f1(x)}" cy="${f1(y)}" r="7"/>`)
    else p.push(`<g class="c-barco" transform="translate(${f1(x)} ${f1(y)}) rotate(${graus(rumo)})"><line class="c-proa" x1="0" y1="-16" x2="0" y2="-60"/><path d="M0 -16 C7 -6 7 6 5 14 L-5 14 C-7 6 -7 -6 0 -16 Z"/></g>`)
  }
  p.push('</svg>')
  // os rótulos da grelha, presos à borda esquerda (latitudes) e à de baixo (longitudes)
  const passoMin = passoGrelha(z)
  const passo = passoMin / 60
  const m = { lat: e.altura / 2 / z / 60, lon: e.largura / 2 / z / 60 / cosDe(ref.lat) }
  const lats = []
  for (let i = Math.ceil((c.lat - m.lat) / passo); i * passo <= c.lat + m.lat && lats.length < 60; i++) lats.push(`<text class="c-grau" x="5" y="${f1(xy(i * passo, c.lon)[1] - 3)}">${grau(i * passo, 'lat', passoMin)}</text>`)
  p.push(`<svg x="0" y="50%" overflow="visible">${lats.join('')}</svg>`)
  const lons = []
  for (let i = Math.ceil((c.lon - m.lon) / passo); i * passo <= c.lon + m.lon && lons.length < 60; i++) lons.push(`<text class="c-grau" x="${f1(xy(c.lat, i * passo)[0] + 3)}" y="-5">${grau(i * passo, 'lon', passoMin)}</text>`)
  p.push(`<svg x="50%" y="100%" overflow="visible">${lons.join('')}</svg>`)
  // a escala, num canto tapado em baixo à esquerda (os rótulos da grelha que lá caem ficam por baixo), e o
  // norte, em baixo à direita
  const s = escala(z)
  p.push(`<svg x="0" y="100%" overflow="visible"><rect class="c-escala-fundo" x="0" y="-54" width="${f1(s.px + 32)}" height="54"/><path class="c-escala-linha" d="M16 -30 H${f1(16 + s.px)} M16 -35 V-25 M${f1(16 + s.px)} -35 V-25"/><text class="c-escala" x="${f1(16 + s.px / 2)}" y="-37" text-anchor="middle">${s.texto}</text></svg>`)
  p.push('<svg x="100%" y="100%" overflow="visible"><g class="c-norte" transform="translate(-24 -56)"><path d="M0 -18 L6 4 L0 0 L-6 4 Z"/><text x="0" y="18" text-anchor="middle">N</text></g></svg>')
  return `<svg class="carta-svg" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Carta: a costa, os perigos conhecidos, os portos, a rota, o AIS e o barco">${p.join('')}</svg>`
}
