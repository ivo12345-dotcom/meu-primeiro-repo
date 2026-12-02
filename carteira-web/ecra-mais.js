import { html, useState, useRef } from './vendor/preact-htm.js';
import { Csv, Dias } from './core.js';
import * as R from './rotulos.js';
import * as L from './loja.js';
import { aviso, entregarFicheiro } from './acoes.js';
import { Secao, Cabecalho, Confirmar } from './ui.js';

const dataFicheiro = () => new Date().toISOString().slice(0, 10);
const diaTexto = d => d == null ? '' : new Date(d * 86400000).toLocaleDateString('pt-PT', { timeZone: 'UTC' });

function csvClientes(dados) {
  const cab = ['Nome', 'Telefone', 'Telefone alternativo', 'E-mail', 'NIF', 'Morada', 'Localidade', 'Profissão', 'Tipo', 'Estado', 'Origem',
    'Procura (tipo)', 'Tipologia', 'Zonas', 'Orçamento mín.', 'Orçamento máx.', 'Financiamento', 'Próximo contacto', 'Favorito', 'Descrição', 'Criado em'];
  const linhas = [...dados.clientes].sort((a, b) => a.nome.localeCompare(b.nome, 'pt')).map(c => [
    c.nome, c.telefone, c.telefoneAlt, c.email, c.nif, c.morada, c.localidade, c.profissao, R.TIPO_CLIENTE[c.tipo], R.ESTADO_CLIENTE[c.estado],
    R.ORIGEM[c.origem], R.TIPO_IMOVEL[c.tipoImovel] ?? '', c.tipologia, c.zonas, c.orcamentoMin ?? '', c.orcamentoMax ?? '',
    R.FINANCIAMENTO[c.financiamento], diaTexto(c.proximoContacto), c.favorito ? 'Sim' : '', c.descricao, new Date(c.criadoEm).toLocaleDateString('pt-PT')
  ]);
  return Csv.documento(cab, linhas);
}

function csvImoveis(dados) {
  const nomes = new Map(dados.clientes.map(c => [c.id, c.nome]));
  const cab = ['Referência', 'Título', 'Tipo', 'Negócio', 'Estado', 'Tipologia', 'Preço', 'Área útil (m²)', 'Área terreno (m²)', 'WC', 'Ano',
    'Certificado energético', 'Localidade', 'Zona', 'Morada', 'Proprietário', 'Descrição'];
  const linhas = dados.imoveis.map(i => [i.referencia, i.titulo, R.TIPO_IMOVEL[i.tipo], R.NEGOCIO[i.negocio], R.ESTADO_IMOVEL[i.estado], i.tipologia,
    i.preco ?? '', i.areaUtil ?? '', i.areaTerreno ?? '', i.casasBanho ?? '', i.anoConstrucao ?? '', i.certificadoEnergetico,
    i.localidade, i.zona, i.morada, nomes.get(i.proprietarioId) ?? '', i.descricao]);
  return Csv.documento(cab, linhas);
}

export function Mais({ dados, pref, mudarPref }) {
  const [restaurar, setRestaurar] = useState(null);
  const ficheiro = useRef();
  const ultimaCopia = Number(localStorage.getItem('carteira-ultima-copia') || 0);
  const diasSemCopia = ultimaCopia ? Math.floor((Date.now() - ultimaCopia) / 86400000) : null;

  const guardarCopia = async () => {
    const ok = await entregarFicheiro(`carteira-${dataFicheiro()}.json`, L.exportarJson(), 'application/json');
    if (ok) { try { localStorage.setItem('carteira-ultima-copia', String(Date.now())); } catch { /* */ } aviso('Cópia pronta ✓'); }
  };
  const escolherCopia = e => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    f.text().then(t => setRestaurar(t));
  };

  return html`
    <${Cabecalho} grande titulo="Mais" />
    <div class="conteudo">
      <${Secao} titulo="Personalizar">
        <label class="campo">
          <span class="campo-rotulo">O teu nome</span>
          <div class="campo-caixa"><input value=${pref.nome} placeholder="Para o painel te cumprimentar" autocapitalize="words"
            onInput=${e => mudarPref({ ...pref, nome: e.target.value })} /></div>
        </label>
        <div class="campo-rotulo">Cor da app · ${R.PALETAS[pref.paleta].nome}</div>
        <div class="paletas">
          ${Object.entries(R.PALETAS).map(([k, p]) => html`<button aria-label=${p.nome} class=${'paleta' + (pref.paleta === k ? ' sel' : '')}
            style=${{ background: p.cor }} onClick=${() => mudarPref({ ...pref, paleta: k })}>${pref.paleta === k ? '✓' : ''}</button>`)}
        </div>
        <div class="campo-rotulo">Aspeto</div>
        <div class="segmentos">
          ${Object.entries(R.MODOS).map(([k, v]) => html`<button class=${pref.modo === k ? 'sel' : ''} onClick=${() => mudarPref({ ...pref, modo: k })}>${v}</button>`)}
        </div>
      <//>

      <${Secao} titulo="Cópia de segurança">
        <p class="suave">Os dados ficam só neste iPhone. Guarda uma cópia de vez em quando (por exemplo em <b>Ficheiros → iCloud Drive</b>)
          para não perderes a carteira se mudares de telemóvel.</p>
        ${diasSemCopia != null && diasSemCopia > 14 && html`<p class="atraso">⚠ Última cópia há ${diasSemCopia} dias.</p>`}
        ${diasSemCopia == null && dados.clientes.length > 0 && html`<p class="atraso">⚠ Ainda não fizeste nenhuma cópia.</p>`}
        <div class="linha toque" onClick=${guardarCopia}>
          <span class="linha-icone">💾</span>
          <div class="linha-texto"><div>Guardar cópia de segurança</div><small>${dados.clientes.length} clientes · ${dados.imoveis.length} imóveis</small></div>
          <span class="suave">›</span>
        </div>
        <div class="linha toque" onClick=${() => ficheiro.current.click()}>
          <span class="linha-icone">♻️</span>
          <div class="linha-texto"><div>Restaurar cópia</div><small>Também lê as cópias da versão Android</small></div>
          <span class="suave">›</span>
        </div>
        <input ref=${ficheiro} type="file" accept=".json,application/json" hidden onChange=${escolherCopia} />
      <//>

      <${Secao} titulo="Exportar para Excel">
        <div class="linha toque" onClick=${() => entregarFicheiro(`clientes-${dataFicheiro()}.csv`, csvClientes(dados), 'text/csv')}>
          <span class="linha-icone">📊</span><div class="linha-texto"><div>Clientes (CSV)</div><small>Abre no Excel, Numbers ou Google Sheets</small></div><span class="suave">›</span>
        </div>
        <div class="linha toque" onClick=${() => entregarFicheiro(`imoveis-${dataFicheiro()}.csv`, csvImoveis(dados), 'text/csv')}>
          <span class="linha-icone">📊</span><div class="linha-texto"><div>Imóveis (CSV)</div><small>Lista completa de angariações</small></div><span class="suave">›</span>
        </div>
      <//>

      <${Secao} titulo="Lembretes">
        <p class="suave">O painel mostra sempre quem tens de contactar e o ícone da app fica com um número vermelho com os contactos do dia.
          Para receberes um alerta mesmo com a app fechada, na ficha da cliente ou do cliente toca em <b>🔔 Pôr alerta no Calendário do iPhone</b>.</p>
      <//>

      <${Secao} titulo="Privacidade">
        <p class="suave">🔒 Sem contas, sem anúncios, sem servidores. Os dados das tuas clientes e dos teus clientes nunca saem do iPhone,
          a não ser que exportes uma cópia. RGPD: guarda só o necessário e apaga quem o pedir.</p>
      <//>
      <p class="rodape-info">Carteira Imobiliária · versão 1.0</p>
    </div>
    ${restaurar && html`<${Confirmar} titulo="Restaurar cópia?" botao="Restaurar"
      texto="TODOS os clientes, imóveis e históricos atuais são substituídos pelos da cópia. Se tiveres dúvidas, guarda primeiro uma cópia dos dados atuais."
      aoConfirmar=${() => {
        try { const r = L.restaurarJson(restaurar); aviso(`Restaurado: ${r.clientes} clientes, ${r.imoveis} imóveis ✓`); }
        catch (e) { aviso('Cópia inválida: ' + e.message); }
      }}
      aoFechar=${() => setRestaurar(null)} />`}
  `;
}
