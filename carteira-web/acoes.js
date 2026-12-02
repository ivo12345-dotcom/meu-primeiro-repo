// Ligações às apps do iPhone: Telefone, Mensagens, WhatsApp, Mail, Mapas, Contactos, Calendário.
import { Telefone, Moeda, Dias } from './core.js';
import { TIPO_CLIENTE, ESTADO_CLIENTE, TIPO_IMOVEL, NEGOCIO, ESTADO_IMOVEL } from './rotulos.js';

const ir = url => { window.location.href = url; };

export const Acoes = {
  ligar: t => ir('tel:' + Telefone.limpar(t)),
  sms: t => ir('sms:' + Telefone.limpar(t)),
  whatsapp(t, msg = '') {
    const n = Telefone.internacional(t);
    if (!n) return aviso('Número inválido para WhatsApp.');
    window.open('https://wa.me/' + n + (msg ? '?text=' + encodeURIComponent(msg) : ''), '_blank');
  },
  email: (e, assunto = '') => ir('mailto:' + e.trim() + (assunto ? '?subject=' + encodeURIComponent(assunto) : '')),
  mapa: morada => window.open('https://maps.apple.com/?q=' + encodeURIComponent(morada), '_blank'),
  async partilharTexto(titulo, texto) {
    if (navigator.share) {
      try { await navigator.share({ title: titulo, text: texto }); } catch (e) { /* cancelou */ }
    } else {
      await navigator.clipboard?.writeText(texto);
      aviso('Copiado.');
    }
  }
};

export function aviso(texto) {
  window.dispatchEvent(new CustomEvent('aviso', { detail: texto }));
}

/** Entrega um ficheiro: no iPhone abre a folha de partilha (Guardar em Ficheiros, WhatsApp, Mail…). */
export async function entregarFicheiro(nome, conteudo, tipo) {
  const ficheiro = new File([conteudo], nome, { type: tipo });
  if (navigator.canShare && navigator.canShare({ files: [ficheiro] })) {
    try {
      await navigator.share({ files: [ficheiro], title: nome });
      return true;
    } catch (e) {
      if (e.name === 'AbortError') return false;
    }
  }
  const url = URL.createObjectURL(ficheiro);
  const a = document.createElement('a');
  a.href = url; a.download = nome;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return true;
}

const esc = s => String(s ?? '').replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\n/g, '\\n');

/** Cartão de contacto (.vcf) para guardar o cliente nos Contactos do iPhone. */
export function vcard(c) {
  const partes = c.nome.trim().split(/\s+/);
  const apelido = partes.length > 1 ? partes[partes.length - 1] : '';
  const nome = partes.length > 1 ? partes.slice(0, -1).join(' ') : partes[0];
  return [
    'BEGIN:VCARD', 'VERSION:3.0',
    `N:${esc(apelido)};${esc(nome)};;;`,
    `FN:${esc(c.nome)}`,
    c.telefone && `TEL;TYPE=CELL:${Telefone.limpar(c.telefone)}`,
    c.telefoneAlt && `TEL;TYPE=VOICE:${Telefone.limpar(c.telefoneAlt)}`,
    c.email && `EMAIL:${esc(c.email)}`,
    (c.morada || c.localidade) && `ADR;TYPE=HOME:;;${esc(c.morada)};${esc(c.localidade)};;;`,
    `NOTE:${esc('Cliente (' + TIPO_CLIENTE[c.tipo] + ') — Carteira Imobiliária')}`,
    'END:VCARD'
  ].filter(Boolean).join('\r\n');
}

/** Evento de calendário (.ics) com alerta às 9h no dia do próximo contacto. */
export function eventoCalendario(c) {
  const d = Dias.paraISO(c.proximoContacto).replace(/-/g, '');
  const carimbo = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Carteira Imobiliaria//PT', 'BEGIN:VEVENT',
    `UID:carteira-${c.id}-${d}@carteira`,
    `DTSTAMP:${carimbo}`,
    `DTSTART:${d}T090000`, `DTEND:${d}T093000`,
    `SUMMARY:${esc('Contactar ' + c.nome)}`,
    `DESCRIPTION:${esc([c.telefone && 'Tel.: ' + Telefone.formatar(c.telefone), ESTADO_CLIENTE[c.estado]].filter(Boolean).join(' · '))}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Contactar cliente', 'TRIGGER:PT0M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'
  ].join('\r\n');
}

export function tituloImovel(i, comPreco = true) {
  const base = i.titulo || [TIPO_IMOVEL[i.tipo], i.tipologia].filter(Boolean).join(' ') + (i.localidade ? ' em ' + i.localidade : '');
  return base + (comPreco && i.preco != null ? ' · ' + Moeda.compacto(i.preco) : '');
}

export function fichaCliente(c) {
  return [
    c.nome,
    `${TIPO_CLIENTE[c.tipo]} · ${ESTADO_CLIENTE[c.estado]}`,
    c.telefone && 'Tel.: ' + Telefone.formatar(c.telefone),
    c.telefoneAlt && 'Tel. 2: ' + Telefone.formatar(c.telefoneAlt),
    c.email && 'E-mail: ' + c.email,
    (c.morada || c.localidade) && 'Morada: ' + [c.morada, c.localidade].filter(Boolean).join(', '),
    c.tipoImovel || c.tipologia ? 'Procura: ' + [TIPO_IMOVEL[c.tipoImovel], c.tipologia].filter(Boolean).join(' ') : '',
    c.zonas && 'Zonas: ' + c.zonas,
    Moeda.intervalo(c.orcamentoMin, c.orcamentoMax) && 'Orçamento: ' + Moeda.intervalo(c.orcamentoMin, c.orcamentoMax),
    c.descricao && '\n' + c.descricao
  ].filter(Boolean).join('\n');
}

export function fichaImovel(i) {
  const areas = [i.areaUtil && i.areaUtil + ' m² úteis', i.areaTerreno && i.areaTerreno + ' m² terreno'].filter(Boolean);
  return [
    tituloImovel(i, false),
    i.referencia && 'Ref.: ' + i.referencia,
    `${NEGOCIO[i.negocio]} · ${ESTADO_IMOVEL[i.estado]}`,
    i.preco != null && 'Preço: ' + Moeda.formatar(i.preco) + (i.negocio === 'ARRENDAMENTO' ? '/mês' : ''),
    areas.length && 'Área: ' + areas.join(' · '),
    i.casasBanho != null && 'Casas de banho: ' + i.casasBanho,
    i.anoConstrucao && 'Ano: ' + i.anoConstrucao,
    i.certificadoEnergetico && 'Certificado energético: ' + i.certificadoEnergetico,
    (i.zona || i.localidade) && 'Localização: ' + [i.zona, i.localidade].filter(Boolean).join(', '),
    i.descricao && '\n' + i.descricao
  ].filter(Boolean).join('\n');
}
