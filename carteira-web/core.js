// Núcleo: pesquisa, telefones, NIF, euros, CSV, agenda e cruzamento cliente <-> imóvel.
// Mesma lógica (e mesmos testes) da versão Android.

export const Texto = {
  normalizar(t) {
    return String(t ?? '').normalize('NFD').replace(/\p{Mn}+/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
  },
  corresponde(consulta, ...campos) {
    const termos = Texto.normalizar(consulta).split(' ').filter(Boolean);
    if (!termos.length) return true;
    const alvo = campos.filter(c => c != null).map(Texto.normalizar).join(' ');
    const digitos = alvo.replace(/\D/g, '');
    return termos.every(t => alvo.includes(t) || (/^\d{3,}$/.test(t) && digitos.includes(t)));
  },
  letraIndice(nome) {
    const p = Texto.normalizar(nome).charAt(0).toUpperCase();
    return p >= 'A' && p <= 'Z' && p.length === 1 ? p : '#';
  },
  iniciais(nome) {
    const ignorar = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);
    const partes = String(nome ?? '').trim().split(/\s+/).filter(p => p && !ignorar.has(p.toLowerCase()));
    if (!partes.length) return '?';
    if (partes.length === 1) return partes[0].charAt(0).toUpperCase();
    return (partes[0].charAt(0) + partes[partes.length - 1].charAt(0)).toUpperCase();
  },
  _col: new Intl.Collator('pt-PT', { sensitivity: 'base' }),
  comparar(a, b) {
    const la = Texto.letraIndice(a), lb = Texto.letraIndice(b);
    if (la === '#' && lb !== '#') return 1;
    if (la !== '#' && lb === '#') return -1;
    return Texto._col.compare(String(a).trim(), String(b).trim());
  }
};

export const Telefone = {
  limpar(t) {
    t = String(t ?? '').trim();
    const d = t.replace(/\D/g, '');
    return t.startsWith('+') ? '+' + d : d;
  },
  internacional(t, indicativo = '351') {
    t = String(t ?? '').trim();
    let d = t.replace(/\D/g, '');
    if (d.length < 6) return null;
    if (t.startsWith('+')) { /* já tem */ }
    else if (d.startsWith('00')) d = d.slice(2);
    else if (d.length === 9) d = indicativo + d;
    return d.length >= 8 && d.length <= 15 ? d : null;
  },
  formatar(t) {
    const l = Telefone.limpar(t);
    if (!l) return String(t ?? '').trim();
    let n;
    if (l.startsWith('+351') && l.length === 13) n = l.slice(4);
    else if (l.startsWith('00351') && l.length === 14) n = l.slice(5);
    else if (l.length === 9 && !l.startsWith('+')) n = l;
    else return String(t).trim();
    const g = `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`;
    return l.length === 9 ? g : '+351 ' + g;
  },
  mesmoNumero(a, b) {
    const ia = Telefone.internacional(a), ib = Telefone.internacional(b);
    return ia != null && ia === ib;
  }
};

const PREFIXOS_NIF = ['1', '2', '3', '5', '6', '8', '9', '45', '70', '71', '72', '74', '75', '77', '79', '90', '91', '98', '99'];
export const Validacao = {
  emailValido: v => /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(String(v ?? '').trim()),
  nifValido(v) {
    const nif = String(v ?? '').trim().toUpperCase().replace(/^PT/, '').replace(/\s/g, '');
    if (!/^\d{9}$/.test(nif)) return false;
    if (!PREFIXOS_NIF.some(p => nif.startsWith(p))) return false;
    let soma = 0;
    for (let i = 0; i < 8; i++) soma += Number(nif[i]) * (9 - i);
    const r = soma % 11;
    return (r < 2 ? 0 : 11 - r) === Number(nif[8]);
  }
};

export const Moeda = {
  formatar(v) {
    const neg = v < 0;
    const s = String(Math.abs(Math.trunc(v))).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return (neg ? '-' : '') + s + ' €';
  },
  compacto(v) {
    if (v >= 1_000_000) {
      const m = Math.floor(v / 100_000) / 10;
      return (Number.isInteger(m) ? String(m) : String(m).replace('.', ',')) + ' M€';
    }
    if (v >= 1000) return Math.floor(v / 1000) + ' mil €';
    return v + ' €';
  },
  ler(texto) {
    let t = String(texto ?? '').toLowerCase().replace(/€/g, '').replace(/eur/g, '').replace(/\s/g, '');
    if (!t) return null;
    let mult = 1;
    if (t.endsWith('k')) mult = 1000; else if (t.endsWith('m')) mult = 1_000_000;
    if (mult > 1) {
      t = t.slice(0, -1).replace(',', '.');
      if (!/^\d+(\.\d+)?$/.test(t)) return null;
      return Math.round(parseFloat(t) * mult);
    }
    const inteiro = t.split(',')[0].replace(/\./g, '');
    return /^\d+$/.test(inteiro) ? parseInt(inteiro, 10) : null;
  },
  intervalo(min, max) {
    if (min == null && max == null) return null;
    if (min == null) return 'até ' + Moeda.compacto(max);
    if (max == null) return 'a partir de ' + Moeda.compacto(min);
    if (min === max) return Moeda.compacto(min);
    return `${Moeda.compacto(min)} – ${Moeda.compacto(max)}`;
  }
};

export const Csv = {
  campo(v) {
    v = v == null ? '' : String(v);
    const aspas = /[;"\n\r]/.test(v) || v.startsWith(' ') || v.endsWith(' ');
    return aspas ? '"' + v.replace(/"/g, '""') + '"' : v;
  },
  linha: campos => campos.map(Csv.campo).join(';'),
  documento: (cab, linhas) => '﻿' + [cab, ...linhas].map(Csv.linha).join('\r\n') + '\r\n'
};

// Dias como "epochDay" (dias desde 1970-01-01, hora local)
export const Dias = {
  hoje() { const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); },
  paraISO: dia => new Date(dia * 86400000).toISOString().slice(0, 10),
  deISO: iso => iso ? Math.floor(Date.parse(iso + 'T00:00:00Z') / 86400000) : null,
  formatar(dia) {
    return new Date(dia * 86400000).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  }
};

export const Agenda = {
  situacao(dia, hoje) {
    if (dia == null) return 'SEM_DATA';
    if (dia < hoje) return 'EM_ATRASO';
    if (dia === hoje) return 'HOJE';
    if (dia <= hoje + 7) return 'ESTA_SEMANA';
    return 'MAIS_TARDE';
  },
  relativo(dia, hoje) {
    const d = dia - hoje;
    if (d === 0) return 'Hoje';
    if (d === 1) return 'Amanhã';
    if (d === -1) return 'Ontem';
    return d > 1 ? `Daqui a ${d} dias` : `Há ${-d} dias`;
  }
};

export const Correspondencia = {
  quartos(tip) {
    const t = String(tip ?? '').trim().toUpperCase();
    const m = /^[TV](\d+)/.exec(t);
    return m ? parseInt(m[1], 10) : null;
  },
  zonas: texto => String(texto ?? '').split(/[,;\/\n]/).map(Texto.normalizar).filter(z => z.length >= 2),
  avaliar(p, o) {
    const motivos = [], alertas = [];
    let pontos = 0, excluido = false;
    if (p.negocio && p.negocio !== o.negocio) excluido = true;

    if (!p.tipoImovel) pontos += 15;
    else if (p.tipoImovel === o.tipoImovel) { pontos += 25; motivos.push('Tipo de imóvel certo'); }
    else excluido = true;

    const { preco } = o, max = p.orcamentoMax, min = p.orcamentoMin;
    if (preco == null || (max == null && min == null)) pontos += 15;
    else if (max != null && preco > max) {
      if (preco <= max + Math.floor(max / 10)) { pontos += 10; alertas.push('Até 10% acima do orçamento'); }
      else excluido = true;
    } else if (min != null && preco < min) { pontos += 20; motivos.push('Abaixo do orçamento'); }
    else { pontos += 30; motivos.push('Dentro do orçamento'); }

    const qp = Correspondencia.quartos(p.tipologia), qo = Correspondencia.quartos(o.tipologia);
    const mais = String(p.tipologia ?? '').trim().endsWith('+');
    if (qp == null || qo == null) pontos += 10;
    else if (qo === qp || (mais && qo > qp)) { pontos += 20; motivos.push('Tipologia ' + o.tipologia); }
    else if (qo > qp) { pontos += 12; motivos.push(`Tipologia maior (${o.tipologia})`); }
    else { alertas.push('Tipologia menor do que a pedida'); pontos -= 10; }

    const pretendidas = Correspondencia.zonas(p.zonas);
    if (!pretendidas.length) pontos += 10;
    else {
      const local = Texto.normalizar((o.localidade ?? '') + ' ' + (o.zona ?? ''));
      if (pretendidas.some(z => local.includes(z))) { pontos += 25; motivos.push('Na zona pretendida'); }
      else alertas.push('Fora das zonas pretendidas');
    }
    const final = excluido ? 0 : Math.max(0, Math.min(100, pontos));
    return { pontos: final, motivos, alertas, compativel: !excluido && final >= 50 };
  }
};
