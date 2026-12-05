'use strict'
// Quantos vão a bordo (decisão do Ivo de 05/12/2026: no ecrã, "Só eu", "Eu e mais 1", "Eu e mais 2").
//
// As regras (lib/seguranca.js, lib/decisao.js, lib/avisos.js) só distinguem "so" de "acompanhado": com
// mais 1 ou com mais 2 os limites são os mesmos, os de "acompanhado". O número de pessoas (1, 2 ou 3) vai
// no pedido, fica no resultado e no plano ativo, e é o que se diz a quem está em terra.
// Um pedido ou um plano antigo não traz o número: a solo é 1; acompanhado não se sabe quantos (null:
// nunca se assume um número) e o texto fica o de antes, "2 ou mais".

const TEXTOS = Object.freeze({ 1: 'só eu', 2: 'eu e mais 1', 3: 'eu e mais 2' })

// O número de um pedido → { pessoas } (1, 2, 3, ou null: acompanhado sem número), ou { erro }.
function lerPessoas (pessoas, tripulacao) {
  if (pessoas == null) return { pessoas: tripulacao === 'so' ? 1 : null }
  if (pessoas !== 1 && pessoas !== 2 && pessoas !== 3) return { erro: 'pessoas tem de ser 1, 2 ou 3' }
  if ((pessoas === 1) !== (tripulacao === 'so')) return { erro: 'pessoas não bate com a tripulacao ("so" é 1 pessoa; "acompanhado" são 2 ou 3)' }
  return { pessoas }
}

// O mesmo sem recusar nada (para o que já está gravado): o número se for válido, senão o que a tripulação diz sozinha.
function pessoasDe (pessoas, tripulacao) {
  const r = lerPessoas(pessoas, tripulacao)
  return r.erro ? lerPessoas(null, tripulacao).pessoas : r.pessoas
}

// O que se escreve no plano: "só eu", "eu e mais 1", "eu e mais 2"; acompanhado sem número, "2 ou mais".
// O que não for "acompanhado" conta como a solo (o lado seguro, como no resto do plugin).
function textoTripulacao ({ tripulacao, pessoas } = {}) {
  if (tripulacao !== 'acompanhado') return TEXTOS[1]
  return pessoas === 2 || pessoas === 3 ? TEXTOS[pessoas] : '2 ou mais'
}

module.exports = { lerPessoas, pessoasDe, textoTripulacao }
