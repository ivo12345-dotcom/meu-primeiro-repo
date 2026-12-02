// Textos das opções (os códigos são os mesmos da versão Android, para as cópias serem compatíveis)
export const TIPO_CLIENTE = { COMPRADOR: 'Comprador', VENDEDOR: 'Vendedor', ARRENDATARIO: 'Arrendatário', SENHORIO: 'Senhorio', INVESTIDOR: 'Investidor' };
export const procura = t => t === 'COMPRADOR' || t === 'ARRENDATARIO' || t === 'INVESTIDOR';
export const proprietario = t => t === 'VENDEDOR' || t === 'SENHORIO';

export const ESTADO_CLIENTE = { LEAD: 'Novo contacto', CONTACTADO: 'Contactado', VISITAS: 'Em visitas', NEGOCIACAO: 'Em negociação', FECHADO: 'Negócio fechado', PERDIDO: 'Perdido' };
export const COR_ESTADO = { LEAD: '#1E88E5', CONTACTADO: '#8E24AA', VISITAS: '#FB8C00', NEGOCIACAO: '#C99400', FECHADO: '#2E7D32', PERDIDO: '#78909C' };
export const ativo = e => e !== 'FECHADO' && e !== 'PERDIDO';

export const ORIGEM = { INDICACAO: 'Indicação / referência', PORTAL: 'Portal imobiliário', REDES_SOCIAIS: 'Redes sociais', SITE: 'Site / e-mail', PLACA: 'Placa / montra', TELEFONE: 'Chamada direta', ANTIGO_CLIENTE: 'Antigo cliente', OUTRA: 'Outra' };

export const TIPO_IMOVEL = { APARTAMENTO: 'Apartamento', MORADIA: 'Moradia', TERRENO: 'Terreno', LOJA: 'Loja', ESCRITORIO: 'Escritório', ARMAZEM: 'Armazém', QUINTA: 'Quinta / herdade', GARAGEM: 'Garagem', PREDIO: 'Prédio', OUTRO: 'Outro' };
export const ICONE_IMOVEL = { APARTAMENTO: '🏢', MORADIA: '🏡', TERRENO: '🌄', LOJA: '🏪', ESCRITORIO: '💼', ARMAZEM: '🏭', QUINTA: '🌳', GARAGEM: '🚗', PREDIO: '🏙️', OUTRO: '🏠' };

export const NEGOCIO = { VENDA: 'Venda', ARRENDAMENTO: 'Arrendamento' };
export const ESTADO_IMOVEL = { DISPONIVEL: 'Disponível', RESERVADO: 'Reservado', VENDIDO: 'Vendido', ARRENDADO: 'Arrendado', RETIRADO: 'Retirado' };
export const COR_ESTADO_IMOVEL = { DISPONIVEL: '#2E7D32', RESERVADO: '#FB8C00', VENDIDO: '#1E88E5', ARRENDADO: '#8E24AA', RETIRADO: '#78909C' };
export const imovelAtivo = e => e === 'DISPONIVEL' || e === 'RESERVADO';

export const FINANCIAMENTO = { NAO_INDICADO: 'Não indicado', PRE_APROVADO: 'Crédito pré-aprovado', A_TRATAR: 'Crédito em análise', PRECISA: 'Vai precisar de crédito', PRONTO_PAGAMENTO: 'Pronto pagamento' };

export const TIPO_INTERACAO = { CHAMADA: 'Chamada', MENSAGEM: 'Mensagem', EMAIL: 'E-mail', VISITA: 'Visita', REUNIAO: 'Reunião', PROPOSTA: 'Proposta', NOTA: 'Nota' };
export const ICONE_INTERACAO = { CHAMADA: '📞', MENSAGEM: '💬', EMAIL: '✉️', VISITA: '🏠', REUNIAO: '👥', PROPOSTA: '🤝', NOTA: '📝' };

export const TIPOLOGIAS = ['T0', 'T1', 'T2', 'T3', 'T4', 'T5', 'T6+'];
export const CERTIFICADOS = ['A+', 'A', 'B', 'B-', 'C', 'D', 'E', 'F', 'Isento'];

export const PALETAS = {
  ROSE: { nome: 'Rosé', cor: '#9C4058' },
  LAVANDA: { nome: 'Lavanda', cor: '#6B4FA0' },
  SALVIA: { nome: 'Verde sálvia', cor: '#4A6B53' },
  PETROLEO: { nome: 'Azul petróleo', cor: '#1B4F5C' },
  TERRACOTA: { nome: 'Terracota', cor: '#A0522D' }
};
export const MODOS = { SISTEMA: 'Automático', CLARO: 'Claro', ESCURO: 'Escuro' };
