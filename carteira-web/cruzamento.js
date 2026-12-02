import { Correspondencia } from './core.js';
import { procura, ativo, imovelAtivo } from './rotulos.js';

const procuraDe = c => ({
  negocio: c.tipo === 'COMPRADOR' ? 'VENDA' : c.tipo === 'ARRENDATARIO' ? 'ARRENDAMENTO' : null,
  tipoImovel: c.tipoImovel, tipologia: c.tipologia,
  orcamentoMin: c.orcamentoMin, orcamentoMax: c.orcamentoMax, zonas: c.zonas
});
// Só cruza clientes que disseram o que procuram (senão todos apareciam como "interessados")
export const temPerfil = c => !!(c.tipoImovel || c.tipologia || c.zonas?.trim() || c.orcamentoMin != null || c.orcamentoMax != null);

const ofertaDe = i => ({ negocio: i.negocio, tipoImovel: i.tipo, tipologia: i.tipologia, preco: i.preco, localidade: i.localidade, zona: i.zona });

export function imoveisCompativeis(c, imoveis) {
  if (!procura(c.tipo) || !temPerfil(c)) return [];
  const p = procuraDe(c);
  return imoveis.filter(i => imovelAtivo(i.estado) && i.proprietarioId !== c.id)
    .map(i => ({ item: i, r: Correspondencia.avaliar(p, ofertaDe(i)) }))
    .filter(x => x.r.compativel)
    .sort((a, b) => b.r.pontos - a.r.pontos);
}

export function clientesCompativeis(i, clientes) {
  const o = ofertaDe(i);
  return clientes.filter(c => procura(c.tipo) && temPerfil(c) && ativo(c.estado) && c.id !== i.proprietarioId)
    .map(c => ({ item: c, r: Correspondencia.avaliar(procuraDe(c), o) }))
    .filter(x => x.r.compativel)
    .sort((a, b) => b.r.pontos - a.r.pontos);
}
