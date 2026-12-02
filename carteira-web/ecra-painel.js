import { html } from './vendor/preact-htm.js';
import { Agenda, Dias } from './core.js';
import * as R from './rotulos.js';
import { Acoes } from './acoes.js';
import { filtrosClientes } from './ecra-clientes.js';
import { Avatar, Secao, Vazio, Cabecalho, navegar } from './ui.js';

const ehIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const instalada = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function saudacao() {
  const h = new Date().getHours();
  return h >= 5 && h < 13 ? 'Bom dia' : h >= 13 && h < 20 ? 'Boa tarde' : 'Boa noite';
}

function ComoInstalar() {
  if (instalada) return null;
  return html`<div class="cartao instalar">
    <strong>📲 Instala no ecrã principal</strong>
    ${ehIOS
      ? html`<ol>
          <li>Toca em <b>Partilhar</b> <span class="icone-partilhar">⬆︎</span> na barra do Safari</li>
          <li>Escolhe <b>Adicionar ao ecrã principal</b></li>
          <li>Toca em <b>Adicionar</b>. A app fica com ícone próprio e funciona sem internet.</li>
        </ol>`
      : html`<p>No menu do browser escolhe "Instalar app" ou "Adicionar ao ecrã principal".</p>`}
  </div>`;
}

export function Painel({ dados, pref }) {
  const hoje = Dias.hoje();
  const nome = (pref.nome || '').trim().split(' ')[0];
  const titulo = nome ? `${saudacao()}, ${nome}` : saudacao();
  const dataHoje = new Date().toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' });
  const filtrar = estado => { Object.assign(filtrosClientes, { estado, tipo: null, favoritos: false, pesquisa: '' }); navegar('/clientes'); };

  if (!dados.clientes.length) {
    return html`
      <${Cabecalho} grande titulo=${titulo} subtitulo=${dataHoje} />
      <div class="conteudo">
        <${ComoInstalar} />
        <${Vazio} icone="✨" titulo="Bem-vinda à tua carteira"
          texto="Adiciona o teu primeiro cliente: contactos, o que procura, orçamento e notas, tudo arrumadinho num só sítio.">
          <button class="botao" onClick=${() => navegar('/cliente/editar/0')}>Adicionar cliente</button>
        <//>
      </div>`;
  }

  const c = dados.clientes;
  const ativos = c.filter(x => R.ativo(x.estado)).length;
  const negociacao = c.filter(x => x.estado === 'NEGOCIACAO').length;
  const imoveisAtivos = dados.imoveis.filter(i => R.imovelAtivo(i.estado)).length;
  const pendentes = c.filter(x => R.ativo(x.estado) && x.proximoContacto != null && x.proximoContacto <= hoje + 7)
    .sort((a, b) => a.proximoContacto - b.proximoContacto);
  const atrasados = pendentes.filter(x => x.proximoContacto < hoje).length;
  const deHoje = pendentes.filter(x => x.proximoContacto <= hoje).length;
  const maximo = Math.max(1, ...Object.keys(R.ESTADO_CLIENTE).map(e => c.filter(x => x.estado === e).length));
  const nomes = new Map(c.map(x => [x.id, x.nome]));
  const recentes = [...dados.interacoes].sort((a, b) => b.data - a.data).slice(0, 8);

  try { navigator.setAppBadge?.(deHoje || 0); if (!deHoje) navigator.clearAppBadge?.(); } catch (e) { /* sem suporte */ }

  return html`
    <${Cabecalho} grande titulo=${titulo} subtitulo=${dataHoje}
      direita=${html`<button class="botao-redondo" aria-label="Novo cliente" onClick=${() => navegar('/cliente/editar/0')}>＋</button>`} />
    <div class="conteudo">
      <${ComoInstalar} />
      <div class="indicadores">
        <${Indicador} icone="👥" valor=${ativos} titulo="Clientes ativos" legenda=${'de ' + c.length} onClick=${() => filtrar(null)} />
        <${Indicador} icone="🔥" valor=${negociacao} titulo="Em negociação" legenda="negócios quentes" onClick=${() => filtrar('NEGOCIACAO')} />
        <${Indicador} icone="🏡" valor=${imoveisAtivos} titulo="Imóveis ativos" legenda="em carteira" onClick=${() => navegar('/imoveis')} />
        <${Indicador} icone=${atrasados ? '⏰' : '✅'} valor=${atrasados} titulo="Em atraso" legenda="contactos por fazer" alerta=${atrasados > 0} />
      </div>

      <${Secao} titulo="Agenda · próximos 7 dias">
        ${!pendentes.length
          ? html`<p class="suave">Nada agendado. Marca o próximo contacto na ficha de cada cliente.</p>`
          : pendentes.slice(0, 12).map(x => {
            const sit = Agenda.situacao(x.proximoContacto, hoje);
            return html`<div class="linha toque" key=${x.id} onClick=${() => navegar('/cliente/' + x.id)}>
              <${Avatar} nome=${x.nome} tamanho=${38} />
              <div class="linha-texto"><div>${x.nome}</div>
                <small class=${sit === 'EM_ATRASO' ? 'atraso' : sit === 'HOJE' ? 'proximo' : ''}>${Agenda.relativo(x.proximoContacto, hoje)} · ${R.ESTADO_CLIENTE[x.estado]}</small></div>
              ${x.telefone && html`<button class="botao-icone" aria-label="Ligar" onClick=${e => { e.stopPropagation(); Acoes.ligar(x.telefone); }}>📞</button>`}
            </div>`;
          })}
        ${pendentes.length > 12 && html`<small class="suave">+ ${pendentes.length - 12} clientes</small>`}
      <//>

      <${Secao} titulo="Funil de clientes">
        ${Object.entries(R.ESTADO_CLIENTE).map(([e, rotulo]) => {
          const n = c.filter(x => x.estado === e).length;
          return html`<div class="funil toque" onClick=${() => filtrar(e)}>
            <span>${rotulo}</span>
            <div class="funil-barra"><div style=${{ width: n ? Math.max(4, n / maximo * 100) + '%' : 0, background: R.COR_ESTADO[e] }}></div></div>
            <strong>${n}</strong>
          </div>`;
        })}
      <//>

      ${recentes.length > 0 && html`<${Secao} titulo="Atividade recente">
        ${recentes.map(i => html`<div class="linha toque" key=${i.id} onClick=${() => navegar('/cliente/' + i.clienteId)}>
          <span class="linha-icone">${R.ICONE_INTERACAO[i.tipo]}</span>
          <div class="linha-texto"><div>${R.TIPO_INTERACAO[i.tipo]} · ${nomes.get(i.clienteId) ?? '?'}</div>${i.texto && html`<small class="uma-linha">${i.texto}</small>`}</div>
          <small class="suave">${new Date(i.data).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' })}</small>
        </div>`)}
      <//>`}
    </div>
  `;
}

function Indicador({ icone, valor, titulo, legenda, onClick, alerta }) {
  return html`<div class=${'indicador' + (onClick ? ' toque' : '') + (alerta ? ' alerta' : '')} onClick=${onClick}>
    <span class="indicador-icone">${icone}</span>
    <strong>${valor}</strong>
    <span>${titulo}</span>
    <small>${legenda}</small>
  </div>`;
}
