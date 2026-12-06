// Resumo da viagem: acumula distância, tempos, gasóleo, vento e pressão.
// O ecrã guarda-o no localStorage; "Nova viagem" começa outro.
// O gasóleo (pedido do Ivo de 06/12/2026): com o contador do portátil (propulsion.main.fuel.used, que o plugin
// do motor soma e guarda), o gasto da viagem é a diferença dele desde o início — conta também o que se gastou
// com este ecrã fechado e dá o mesmo no telemóvel e no leme. Sem contador, soma-se aqui como até aqui.

const MAX_DT = 60 // s: buracos maiores não contam
const MIN_A_ANDAR = 0.5 * 1852 / 3600 // 0,5 nó

export function novaViagem (t0) {
  return {
    inicio: t0,
    ultimo: null,
    distancia: 0, // m
    tempoVela: 0, // s
    tempoMotor: 0, // s
    tempoSemLeitura: 0, // s a andar sem leitura do motor (não conta nem para a vela nem para o motor)
    gasoleoL: 0,
    baseUsadoL: null, // o que o contador do portátil marcava com a viagem a zero (null: sem contador)
    ventoMax: 0, // m/s
    pressaoInicial: null, // Pa
    pressaoFinal: null
  }
}

const ok = (v) => typeof v === 'number' && Number.isFinite(v)

// l: { t (ms), sog (m/s), motor (true | false | null: sem leitura, auditoria I-23), fuelRate (m³/s),
//      ventoReal (m/s), pressao (Pa) }
export function acumular (v, l) {
  const n = { ...v, ultimo: l.t }
  if (v.ultimo !== null) {
    const dt = (l.t - v.ultimo) / 1000
    if (dt > 0 && dt <= MAX_DT) {
      if (ok(l.sog)) n.distancia += l.sog * dt
      const aAndar = ok(l.sog) && l.sog > MIN_A_ANDAR
      if (l.motor === true) n.tempoMotor += dt
      else if (l.motor === false && aAndar) n.tempoVela += dt
      else if (l.motor == null && aAndar) n.tempoSemLeitura += dt
      if (!ok(l.usadoL) && l.motor === true && ok(l.fuelRate)) n.gasoleoL += l.fuelRate * dt * 1000
    }
  }
  if (ok(l.usadoL)) {
    const pelaBase = ok(v.baseUsadoL) ? l.usadoL - v.baseUsadoL : null
    // sem ponto de partida (a 1.ª leitura, ou o contador voltou), ou o contador recomeçou: acerta-se o ponto
    // de partida para a viagem continuar de onde ia, sem saltos nem andar para trás
    if (pelaBase === null || pelaBase < v.gasoleoL - 1e-6) n.baseUsadoL = l.usadoL - v.gasoleoL
    else n.gasoleoL = pelaBase
  } else {
    n.baseUsadoL = null
  }
  if (ok(l.ventoReal)) n.ventoMax = Math.max(n.ventoMax, l.ventoReal)
  if (ok(l.pressao)) {
    if (n.pressaoInicial === null) n.pressaoInicial = l.pressao
    n.pressaoFinal = l.pressao
  }
  return n
}

// A viagem guardada no browser (auditoria I-06): sem um início válido começa outra; os números em falta ou
// estragados voltam ao valor de uma viagem nova (nunca NaN no resumo).
export function lerViagem (x, agora) {
  if (!x || typeof x !== 'object' || Array.isArray(x) || !ok(x.inicio)) return novaViagem(agora)
  const v = novaViagem(x.inicio)
  for (const k of Object.keys(v)) {
    if (k === 'inicio') continue
    const nulo = k === 'ultimo' || k === 'pressaoInicial' || k === 'pressaoFinal' || k === 'baseUsadoL'
    if (ok(x[k]) || (nulo && x[k] === null)) v[k] = x[k]
  }
  return v
}
