'use strict'
// O contador do gasóleo gasto (pedido do Ivo de 06/12/2026): o motor não mede o gasóleo, por isso somam-se
// os litros por hora de cada segundo (os estimados pelas rotações, lib/consumo.js, ou os medidos, se o MDI
// mandar a PGN 65266). Só conta com o motor a trabalhar e com leituras seguidas: um buraco de mais de 5 s
// (o programa parado, o portátil a dormir) não se inventa.
//
// { litros, desde (ms: quando o contador começou), ultimo (ms da última leitura, ou null) }

const MAX_DT_MS = 5000

const ok = (x) => typeof x === 'number' && Number.isFinite(x)

function novoGasto (agora) {
  return { litros: 0, desde: agora, ultimo: null }
}

// lh: litros por hora neste momento (0, null ou outra coisa: não soma)
function somar (g, { lh, agora }) {
  const dt = g.ultimo === null ? 0 : agora - g.ultimo
  const soma = ok(lh) && lh > 0 && dt > 0 && dt <= MAX_DT_MS ? lh * dt / 3600000 : 0
  return { litros: g.litros + soma, desde: g.desde, ultimo: agora }
}

// O que estava guardado no ficheiro → o contador; estragado, um novo a começar agora.
function lerGasto (x, agora) {
  if (!x || typeof x !== 'object' || Array.isArray(x) || !ok(x.litros) || x.litros < 0 || !ok(x.desde)) return novoGasto(agora)
  return { litros: x.litros, desde: x.desde, ultimo: null }
}

module.exports = { MAX_DT_MS, novoGasto, somar, lerGasto }
