'use strict'
// Estado das velas: só o Ivo sabe (nenhum sensor vê rizos nem a genoa
// enrolada), por isso escolhe-se no ecrã. Se o vento mudar muito sem mudança
// nas velas, passada 1 h, lembra "as velas continuam assim?".
//
// A genoa marca-se em rizos, como a grande (06/12/2026: a genoa do Arlequin tem 3 bolinhas que marcam
// os rizos; antes eram percentagens, 100/70/50/0). A percentagem fica só como valor NOMINAL de genoa
// aberta (GENOA_PCT), para a coluna genoaPct da tabela e os modelos da AI, que a usam como variável.
// Borboleta: a grande num bordo e a genoa no outro, com o vento pela popa. Só com as duas velas em
// cima; desliga-se sozinha quando uma se recolhe e quando o vento aparente passa para a frente dos
// 110° 2 min seguidos (borboletaComVento).

const GRANDE = [0, 1, 2, 3, -1] // inteira, 1, 2 ou 3 rizos (a grande do Arlequin tem 3: Ivo, 22/10/2026), arriada
const GENOA = [0, 1, 2, 3, -1] // toda, 1, 2 ou 3 rizos (as 3 bolinhas: Ivo, 06/12/2026), enrolada
// % nominal de genoa aberta com cada rizo (não é medida: é a escala que a AI recebe). Os valores de
// 0, 1 e 2 rizos e o da enrolada são os dos botões de antes, para as linhas antigas da tabela baterem
// certo; o mesmo mapa está em arlequin-ia/arlequin_ia/dados.py e no plano de velas da rota (cenarios.js).
const GENOA_PCT = Object.freeze({ 0: 100, 1: 70, 2: 50, 3: 30, '-1': 0 })
const HORA = 3600000
const BASE_MINIMA = 2 * 1852 / 3600 // 2 nós: numa calmaria a percentagem sobre zero não diz nada
const GRAU = Math.PI / 180
const VENTO_A_FRENTE = 110 * GRAU // o vento aparente à frente disto não deixa ir em borboleta
const BORBOLETA_SAI_MS = 2 * 60 * 1000 // … tanto tempo seguido

const pctNominal = (rizos) => GENOA_PCT[rizos]

// Uma percentagem de genoa (pedidos e ficheiros de antes) → rizos; undefined se não é um número.
function rizosDaPct (pct) {
  if (!Number.isFinite(pct)) return undefined
  if (pct <= 0) return -1
  if (pct >= 85) return 0
  if (pct >= 60) return 1
  if (pct >= 40) return 2
  return 3
}

function novoEstadoVelas () {
  return { grandeRizos: 0, genoaRizos: 0, borboleta: false, mudouEm: null, twsNaMudanca: null, lembradoEm: null }
}

// O que se leu do velas.json → um estado inteiro. Um ficheiro de antes (com genoaPct) passa a rizos;
// um valor que não é dos que valem volta à omissão; a borboleta só fica com as duas velas em cima.
function lido (x) {
  const e = { ...novoEstadoVelas(), ...(x && typeof x === 'object' ? x : {}) }
  if (x?.genoaRizos === undefined && x?.genoaPct !== undefined) e.genoaRizos = rizosDaPct(Number(x.genoaPct)) ?? 0
  delete e.genoaPct
  if (!GRANDE.includes(e.grandeRizos)) e.grandeRizos = 0
  if (!GENOA.includes(e.genoaRizos)) e.genoaRizos = 0
  e.borboleta = e.borboleta === true && e.grandeRizos !== -1 && e.genoaRizos !== -1
  return e
}

// pedido: { grandeRizos?, genoaRizos?, borboleta?, genoaPct? } — genoaPct é o pedido de antes (uma
// página antiga ainda aberta): vale convertido em rizos, e só se não vierem os rizos.
function mudar (e, { grandeRizos, genoaRizos, borboleta, genoaPct }, agora, tws) {
  if (grandeRizos !== undefined && !GRANDE.includes(grandeRizos)) throw new Error('Grande: 0, 1, 2, 3 rizos ou -1 (arriada)')
  if (genoaRizos === undefined && genoaPct !== undefined) {
    if (!(genoaPct >= 0 && genoaPct <= 100)) throw new Error('Genoa: percentagem de 0 a 100 (ou os rizos: 0, 1, 2, 3 ou -1)')
    genoaRizos = rizosDaPct(genoaPct)
  }
  if (genoaRizos !== undefined && !GENOA.includes(genoaRizos)) throw new Error('Genoa: 0 (toda), 1, 2, 3 rizos ou -1 (enrolada)')
  if (borboleta !== undefined && typeof borboleta !== 'boolean') throw new Error('Borboleta: true ou false')
  const novo = {
    ...e,
    ...(grandeRizos !== undefined ? { grandeRizos } : {}),
    ...(genoaRizos !== undefined ? { genoaRizos } : {}),
    ...(borboleta !== undefined ? { borboleta } : {})
  }
  const recolhida = novo.grandeRizos === -1 || novo.genoaRizos === -1
  if (borboleta === true && recolhida) throw new Error('Borboleta: só com a grande e a genoa em cima')
  if (recolhida) novo.borboleta = false
  return { ...novo, mudouEm: agora, twsNaMudanca: Number.isFinite(tws) ? tws : null, lembradoEm: null }
}

// A borboleta e o vento aparente (rad; negativo ou acima de π = por bombordo; sem leitura: null,
// undefined ou NaN). m: { borboleta, aFrenteDesde } → o mesmo, um segundo depois. Com o vento à frente
// dos 110° BORBOLETA_SAI_MS seguidos a borboleta sai; sem leitura não mexe e a contagem recomeça.
function borboletaComVento ({ borboleta, aFrenteDesde }, awa, agora) {
  if (!borboleta) return { borboleta: false, aFrenteDesde: null }
  if (!Number.isFinite(awa)) return { borboleta: true, aFrenteDesde: null }
  // o ângulo à proa, de 0 (aproado) a π (pela popa), venha o vento de que bordo vier
  const volta = Math.abs(awa) % (2 * Math.PI)
  const angulo = volta > Math.PI ? 2 * Math.PI - volta : volta
  if (!(angulo < VENTO_A_FRENTE)) return { borboleta: true, aFrenteDesde: null }
  const desde = aFrenteDesde ?? agora
  if (agora - desde >= BORBOLETA_SAI_MS) return { borboleta: false, aFrenteDesde: null }
  return { borboleta: true, aFrenteDesde: desde }
}

function precisaLembrete (e, agora, tws) {
  if (!Number.isFinite(tws) || !Number.isFinite(e.twsNaMudanca)) return false
  const desde = Math.max(e.mudouEm ?? 0, e.lembradoEm ?? 0)
  if (agora - desde < HORA) return false
  const base = Math.max(e.twsNaMudanca, BASE_MINIMA)
  return Math.abs(tws - base) / base > 0.4
}

module.exports = { GRANDE, GENOA, GENOA_PCT, VENTO_A_FRENTE, BORBOLETA_SAI_MS, pctNominal, rizosDaPct, novoEstadoVelas, lido, mudar, borboletaComVento, precisaLembrete }
