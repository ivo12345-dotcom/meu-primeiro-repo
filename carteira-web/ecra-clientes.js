import { html, useMemo, useRef, useState, useEffect } from './vendor/preact-htm.js';
import { Texto, Telefone, Moeda, Agenda, Dias, Validacao } from './core.js';
import * as R from './rotulos.js';
import * as L from './loja.js';
import { Acoes, aviso, entregarFicheiro, vcard, eventoCalendario, fichaCliente, tituloImovel } from './acoes.js';
import { imoveisCompativeis, temPerfil } from './cruzamento.js';
import { Avatar, Etiqueta, Secao, Linha, Vazio, Cabecalho, BotaoVoltar, Folha, Confirmar, Campo, Escolha, Chips, Interruptor, navegar, substituir, voltar } from './ui.js';

// filtros guardados entre ecrãs
export const filtrosClientes = { pesquisa: '', estado: null, tipo: null, favoritos: false };

export function Pontuacao({ p }) {
  const cor = p >= 85 ? '#2E7D32' : p >= 65 ? '#C99400' : '#FB8C00';
  return html`<${Etiqueta} texto=${p + '%'} cor=${cor} />`;
}

// ============================================================== lista A-Z
export function Clientes({ dados }) {
  const [f, setF] = useState({ ...filtrosClientes });
  const mudar = m => { const n = { ...f, ...m }; Object.assign(filtrosClientes, n); setF(n); };
  const hoje = Dias.hoje();

  const lista = useMemo(() => dados.clientes
    .filter(c => (!f.estado || c.estado === f.estado) && (!f.tipo || c.tipo === f.tipo) && (!f.favoritos || c.favorito) &&
      Texto.corresponde(f.pesquisa, c.nome, c.telefone, c.telefoneAlt, c.email, c.localidade, c.zonas, c.descricao, c.nif, c.profissao, c.tipologia))
    .sort((a, b) => Texto.comparar(a.nome, b.nome)), [dados.clientes, f]);

  const grupos = useMemo(() => {
    const g = new Map();
    lista.forEach(c => { const l = Texto.letraIndice(c.nome); if (!g.has(l)) g.set(l, []); g.get(l).push(c); });
    return [...g.entries()];
  }, [lista]);

  const irLetra = l => {
    const el = document.getElementById('letra-' + l);
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 150, behavior: 'smooth' });
  };
  const filtrosAtivos = f.estado || f.tipo || f.favoritos;

  return html`
    <${Cabecalho} grande titulo="Clientes"
      subtitulo=${lista.length !== dados.clientes.length ? `${lista.length} de ${dados.clientes.length}` : `${dados.clientes.length} na carteira`}
      direita=${html`<button class="botao-redondo" aria-label="Novo cliente" onClick=${() => navegar('/cliente/editar/0')}>＋</button>`} />
    <div class="barra-fixa">
      <div class="pesquisa">
        <span>🔍</span>
        <input type="search" placeholder="Nome, telefone, zona, notas…" value=${f.pesquisa} onInput=${e => mudar({ pesquisa: e.target.value })} />
        ${f.pesquisa && html`<button onClick=${() => mudar({ pesquisa: '' })}>✕</button>`}
      </div>
      <div class="chips rolar">
        <button class=${'chip' + (f.favoritos ? ' sel' : '')} onClick=${() => mudar({ favoritos: !f.favoritos })}>⭐ Favoritos</button>
        ${Object.entries(R.ESTADO_CLIENTE).map(([k, v]) => html`
          <button class=${'chip' + (f.estado === k ? ' sel' : '')} style=${f.estado === k ? { background: R.COR_ESTADO[k] + '26', borderColor: R.COR_ESTADO[k], color: R.COR_ESTADO[k] } : null}
            onClick=${() => mudar({ estado: f.estado === k ? null : k })}><i style=${{ background: R.COR_ESTADO[k] }}></i>${v}</button>`)}
      </div>
      <div class="chips rolar">
        ${Object.entries(R.TIPO_CLIENTE).map(([k, v]) => html`
          <button class=${'chip' + (f.tipo === k ? ' sel' : '')} onClick=${() => mudar({ tipo: f.tipo === k ? null : k })}>${v}</button>`)}
        ${filtrosAtivos && html`<button class="botao-texto pequeno" onClick=${() => mudar({ estado: null, tipo: null, favoritos: false })}>Limpar filtros</button>`}
      </div>
    </div>

    ${!dados.clientes.length
      ? html`<${Vazio} icone="👥" titulo="Ainda sem clientes" texto="Toca no ＋ para adicionar o primeiro.">
          <button class="botao" onClick=${() => navegar('/cliente/editar/0')}>Adicionar cliente</button><//>`
      : !lista.length
        ? html`<${Vazio} icone="🔎" titulo="Nenhum cliente encontrado" texto="Experimenta outra pesquisa ou limpa os filtros." />`
        : html`<div class="lista-az">
            ${grupos.map(([letra, itens]) => html`
              <div class="grupo-letra" id=${'letra-' + letra}>${letra}</div>
              <div class="grupo">
                ${itens.map(c => html`<${LinhaCliente} key=${c.id} c=${c} hoje=${hoje} />`)}
              </div>`)}
          </div>
          ${grupos.length > 3 && html`<nav class="indice">${grupos.map(([l]) => html`<button onClick=${() => irLetra(l)}>${l}</button>`)}</nav>`}`}
  `;
}

export function LinhaCliente({ c, hoje, semLigar }) {
  const detalhe = [R.TIPO_CLIENTE[c.tipo]];
  if (R.procura(c.tipo)) {
    const p = [R.TIPO_IMOVEL[c.tipoImovel], c.tipologia, Moeda.intervalo(c.orcamentoMin, c.orcamentoMax)].filter(Boolean).join(' ');
    if (p) detalhe.push(p);
  }
  if (c.localidade) detalhe.push(c.localidade);
  const sit = Agenda.situacao(c.proximoContacto, hoje);
  return html`<div class="item-cliente toque" onClick=${() => navegar('/cliente/' + c.id)}>
    <${Avatar} nome=${c.nome} />
    <div class="item-texto">
      <div class="item-nome">${c.nome}${c.favorito && html` <span class="estrela">★</span>`}</div>
      <div class="item-sub">${detalhe.join(' · ')}</div>
      <div class="item-etiquetas">
        <${Etiqueta} texto=${R.ESTADO_CLIENTE[c.estado]} cor=${R.COR_ESTADO[c.estado]} />
        ${c.proximoContacto != null && R.ativo(c.estado) && sit !== 'MAIS_TARDE' &&
          html`<small class=${sit === 'EM_ATRASO' ? 'atraso' : 'proximo'}>📅 ${Agenda.relativo(c.proximoContacto, hoje)}</small>`}
      </div>
    </div>
    ${!semLigar && c.telefone && html`<button class="botao-icone" aria-label="Ligar" onClick=${e => { e.stopPropagation(); Acoes.ligar(c.telefone); }}>📞</button>`}
  </div>`;
}

// ============================================================== ficha
export function ClienteDetalhe({ dados, id }) {
  const c = dados.clientes.find(x => x.id === id);
  const [folha, setFolha] = useState(null); // 'contacto' | 'data' | 'apagar' | 'estado' | interacao
  const [menu, setMenu] = useState(false);
  if (!c) return html`<${Cabecalho} esquerda=${html`<${BotaoVoltar} />`} /><${Vazio} icone="🤷‍♀️" titulo="Cliente não encontrado" texto="Pode ter sido apagado." />`;

  const hoje = Dias.hoje();
  const interacoes = dados.interacoes.filter(i => i.clienteId === id).sort((a, b) => b.data - a.data);
  const compativeis = imoveisCompativeis(c, dados.imoveis);
  const proprios = dados.imoveis.filter(i => i.proprietarioId === id);
  const morada = [c.morada, c.localidade].filter(Boolean).join(', ');
  const marcar = dia => L.alterarCliente(id, { proximoContacto: dia });
  const nifOk = c.nif && Validacao.nifValido(c.nif);

  return html`
    <${Cabecalho} titulo=""
      esquerda=${html`<${BotaoVoltar} texto="Clientes" />`}
      direita=${html`
        <button class="botao-icone" aria-label="Favorito" onClick=${() => L.alterarCliente(id, { favorito: !c.favorito })}>${c.favorito ? html`<span class="estrela">★</span>` : '☆'}</button>
        <button class="botao-texto" onClick=${() => navegar('/cliente/editar/' + id)}>Editar</button>`} />

    <div class="conteudo">
      <div class="perfil">
        <${Avatar} nome=${c.nome} tamanho=${88} />
        <h2>${c.nome}</h2>
        <p>${[R.TIPO_CLIENTE[c.tipo], c.profissao, c.localidade].filter(Boolean).join(' · ')}</p>
        <label class="seletor-etiqueta" style=${{ color: R.COR_ESTADO[c.estado], background: R.COR_ESTADO[c.estado] + '22' }}>
          ${R.ESTADO_CLIENTE[c.estado]} ▾
          <select value=${c.estado} onChange=${e => L.alterarCliente(id, { estado: e.target.value })}>
            ${Object.entries(R.ESTADO_CLIENTE).map(([k, v]) => html`<option value=${k}>${v}</option>`)}
          </select>
        </label>
      </div>

      <div class="acoes-rapidas">
        <${AcaoRapida} icone="📞" texto="Ligar" ativo=${!!c.telefone} onClick=${() => Acoes.ligar(c.telefone)} />
        <${AcaoRapida} icone="💬" texto="SMS" ativo=${!!c.telefone} onClick=${() => Acoes.sms(c.telefone)} />
        <${AcaoRapida} icone="🟢" texto="WhatsApp" ativo=${!!c.telefone} onClick=${() => Acoes.whatsapp(c.telefone, `Olá ${c.nome.split(' ')[0]}, `)} />
        <${AcaoRapida} icone="✉️" texto="E-mail" ativo=${!!c.email} onClick=${() => Acoes.email(c.email)} />
        <${AcaoRapida} icone="📍" texto="Mapa" ativo=${!!morada} onClick=${() => Acoes.mapa(morada)} />
      </div>

      <${Secao} titulo="Próximo contacto">
        ${c.proximoContacto == null
          ? html`<p class="suave">Sem data marcada.</p>
              <div class="chips rolar">
                <button class="chip" onClick=${() => marcar(hoje + 1)}>Amanhã</button>
                <button class="chip" onClick=${() => marcar(hoje + 3)}>3 dias</button>
                <button class="chip" onClick=${() => marcar(hoje + 7)}>1 semana</button>
                <button class="chip" onClick=${() => marcar(hoje + 30)}>1 mês</button>
                <label class="chip">📅 Outra data<input class="data-oculta" type="date" onChange=${e => e.target.value && marcar(Dias.deISO(e.target.value))} /></label>
              </div>`
          : html`<div class="proximo-contacto">
              <div class=${Agenda.situacao(c.proximoContacto, hoje) === 'EM_ATRASO' ? 'atraso' : 'proximo'}>
                <strong>${Agenda.relativo(c.proximoContacto, hoje)}</strong>
                <small>${Dias.formatar(c.proximoContacto)}</small>
              </div>
              <label class="botao-texto">Mudar<input class="data-oculta" type="date" value=${Dias.paraISO(c.proximoContacto)} onChange=${e => e.target.value && marcar(Dias.deISO(e.target.value))} /></label>
              <button class="botao pequeno" onClick=${() => { marcar(null); aviso('Feito ✓'); }}>✓ Feito</button>
            </div>
            <button class="botao-texto pequeno" onClick=${() => entregarFicheiro(`contactar-${c.nome.replace(/\s+/g, '-')}.ics`, eventoCalendario(c), 'text/calendar')}>
              🔔 Pôr alerta no Calendário do iPhone</button>`}
      <//>

      <${Secao} titulo="Contactos">
        ${c.telefone && html`<${Linha} icone="📱" rotulo="Telemóvel" valor=${Telefone.formatar(c.telefone)} onClick=${() => Acoes.ligar(c.telefone)} />`}
        ${c.telefoneAlt && html`<${Linha} icone="☎️" rotulo="Outro telefone" valor=${Telefone.formatar(c.telefoneAlt)} onClick=${() => Acoes.ligar(c.telefoneAlt)} />`}
        ${c.email && html`<${Linha} icone="✉️" rotulo="E-mail" valor=${c.email} onClick=${() => Acoes.email(c.email)} />`}
        ${morada && html`<${Linha} icone="📍" rotulo="Morada" valor=${morada} onClick=${() => Acoes.mapa(morada)} />`}
        ${c.nif && html`<${Linha} icone="🪪" rotulo="NIF" valor=${c.nif} extra=${html`<span class=${nifOk ? 'ok' : 'atraso'}>${nifOk ? '✓ válido' : '⚠ inválido'}</span>`} />`}
        ${c.profissao && html`<${Linha} icone="💼" rotulo="Profissão" valor=${c.profissao} />`}
        <${Linha} icone="🧭" rotulo="Como chegou" valor=${R.ORIGEM[c.origem]} />
        ${(c.telefone || c.email) && html`<button class="botao-texto pequeno" onClick=${() => entregarFicheiro(`${c.nome.replace(/\s+/g, '-')}.vcf`, vcard(c), 'text/vcard')}>
          👤 Guardar nos Contactos do iPhone</button>`}
      <//>

      ${R.procura(c.tipo) && html`
        <${Secao} titulo="O que procura">
          <${Linha} icone=${R.ICONE_IMOVEL[c.tipoImovel] || '🏠'} rotulo="Imóvel" valor=${[R.TIPO_IMOVEL[c.tipoImovel] || 'Qualquer tipo', c.tipologia].filter(Boolean).join(' · ')} />
          ${c.zonas && html`<${Linha} icone="🗺️" rotulo="Zonas" valor=${c.zonas} />`}
          ${Moeda.intervalo(c.orcamentoMin, c.orcamentoMax) && html`<${Linha} icone="💶" rotulo="Orçamento" valor=${Moeda.intervalo(c.orcamentoMin, c.orcamentoMax)} />`}
          ${c.financiamento !== 'NAO_INDICADO' && html`<${Linha} icone="🏦" rotulo="Financiamento" valor=${R.FINANCIAMENTO[c.financiamento]} />`}
        <//>
        <${Secao} titulo=${`Imóveis compatíveis (${compativeis.length})`}>
          ${!compativeis.length
            ? html`<p class="suave">${!temPerfil(c) ? 'Preenche o que procura (tipo, tipologia, zonas ou orçamento) para ver sugestões.' : dados.imoveis.length ? 'Nenhum imóvel ativo encaixa neste perfil.' : 'Ainda não tens imóveis em carteira.'}</p>`
            : compativeis.slice(0, 8).map(({ item: i, r }) => html`
              <div class="linha toque" onClick=${() => navegar('/imovel/' + i.id)}>
                <span class="linha-icone">${R.ICONE_IMOVEL[i.tipo]}</span>
                <div class="linha-texto"><div>${tituloImovel(i)}</div>
                  <small>${[...r.motivos, ...r.alertas.map(a => '⚠ ' + a)].join(' · ')}</small></div>
                <${Pontuacao} p=${r.pontos} />
              </div>`)}
        <//>`}

      ${(R.proprietario(c.tipo) || proprios.length > 0) && html`
        <${Secao} titulo=${`Imóveis deste cliente (${proprios.length})`}
          acao=${html`<button class="botao-texto pequeno" onClick=${() => navegar('/imovel/editar/0?proprietario=' + id)}>＋ Angariar</button>`}>
          ${!proprios.length && html`<p class="suave">Nenhum imóvel associado.</p>`}
          ${proprios.map(i => html`<${Linha} icone=${R.ICONE_IMOVEL[i.tipo]} rotulo=${R.ESTADO_IMOVEL[i.estado]} valor=${tituloImovel(i)} onClick=${() => navegar('/imovel/' + i.id)} />`)}
        <//>`}

      ${c.descricao && html`<${Secao} titulo="Descrição e notas"><p class="texto-livre">${c.descricao}</p><//>`}

      <div class="titulo-lista">Histórico (${interacoes.length})</div>
      ${!interacoes.length && html`<p class="suave margem">Depois de cada chamada, visita ou reunião, toca em "Registar contacto".</p>`}
      <div class="cronologia">
        ${interacoes.map(i => html`
          <div class="evento toque" key=${i.id} onClick=${() => setFolha({ apagarInteracao: i })}>
            <span class="evento-icone">${R.ICONE_INTERACAO[i.tipo]}</span>
            <div class="evento-texto">
              <div><strong>${R.TIPO_INTERACAO[i.tipo]}</strong><small>${new Date(i.data).toLocaleString('pt-PT', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</small></div>
              ${i.texto && html`<p>${i.texto}</p>`}
            </div>
          </div>`)}
      </div>

      <div class="acoes-fundo">
        <button class="botao-texto pequeno" onClick=${() => Acoes.partilharTexto(c.nome, fichaCliente(c))}>Partilhar ficha</button>
        <button class="botao-texto pequeno perigo" onClick=${() => setFolha('apagar')}>Apagar cliente</button>
      </div>
      <p class="rodape-info">Cliente desde ${new Date(c.criadoEm).toLocaleDateString('pt-PT')} · atualizado ${new Date(c.atualizadoEm).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' })}</p>
    </div>

    <button class="botao-flutuante" onClick=${() => setFolha('contacto')}>＋ Registar contacto</button>

    ${folha === 'contacto' && html`<${FolhaInteracao} c=${c} aoFechar=${() => setFolha(null)} />`}
    ${folha === 'apagar' && html`<${Confirmar} titulo=${'Apagar ' + c.nome + '?'}
      texto="Apaga o cliente e todo o histórico. Os imóveis dele ficam, mas sem proprietário. Não dá para desfazer."
      aoConfirmar=${() => { L.apagarCliente(id); aviso('Cliente apagado.'); voltar(); }} aoFechar=${() => setFolha(null)} />`}
    ${folha?.apagarInteracao && html`<${Confirmar} titulo="Apagar este registo?"
      texto=${R.TIPO_INTERACAO[folha.apagarInteracao.tipo] + ' de ' + new Date(folha.apagarInteracao.data).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' })}
      aoConfirmar=${() => L.apagarInteracao(folha.apagarInteracao.id)} aoFechar=${() => setFolha(null)} />`}
  `;
}

function AcaoRapida({ icone, texto, ativo, onClick }) {
  return html`<button class="acao-rapida" disabled=${!ativo} onClick=${onClick}><span>${icone}</span><small>${texto}</small></button>`;
}

function FolhaInteracao({ c, aoFechar }) {
  const hoje = Dias.hoje();
  const [tipo, setTipo] = useState('CHAMADA');
  const [texto, setTexto] = useState('');
  const [proximo, setProximo] = useState(c.proximoContacto);
  const rapidos = [[hoje + 1, 'Amanhã'], [hoje + 7, '1 semana'], [hoje + 30, '1 mês']];
  const outra = proximo != null && !rapidos.some(([d]) => d === proximo);
  const guardar = () => {
    L.registarInteracao({ clienteId: c.id, tipo, texto: texto.trim() });
    if (proximo !== c.proximoContacto) L.alterarCliente(c.id, { proximoContacto: proximo });
    aviso('Registado ✓');
    aoFechar();
  };
  return html`<${Folha} titulo="Registar contacto" aoFechar=${aoFechar}
      rodape=${html`<button class="botao-texto" onClick=${aoFechar}>Cancelar</button><button class="botao" onClick=${guardar}>Guardar</button>`}>
    <div class="chips rolar">
      ${Object.entries(R.TIPO_INTERACAO).map(([k, v]) => html`<button class=${'chip' + (tipo === k ? ' sel' : '')} onClick=${() => setTipo(k)}>${R.ICONE_INTERACAO[k]} ${v}</button>`)}
    </div>
    <${Campo} rotulo="O que se passou?" linhas=${4} valor=${texto} aoMudar=${setTexto} placeholder="Ex.: Gostou do T2 em Oeiras, quer ver mais duas opções." />
    <div class="campo-rotulo">Próximo contacto</div>
    <div class="chips rolar">
      <button class=${'chip' + (proximo == null ? ' sel' : '')} onClick=${() => setProximo(null)}>Nenhum</button>
      ${rapidos.map(([d, t]) => html`<button class=${'chip' + (proximo === d ? ' sel' : '')} onClick=${() => setProximo(d)}>${t}</button>`)}
      <label class=${'chip' + (outra ? ' sel' : '')}>📅 ${outra ? Dias.formatar(proximo) : 'Outra…'}
        <input class="data-oculta" type="date" onChange=${e => e.target.value && setProximo(Dias.deISO(e.target.value))} /></label>
    </div>
  <//>`;
}

// ============================================================== formulário
export function ClienteForm({ dados, id }) {
  const existente = id ? dados.clientes.find(x => x.id === id) : null;
  const [c, setC] = useState(() => existente ? { ...existente } : L.CLIENTE_NOVO());
  const [orcMin, setOrcMin] = useState(existente?.orcamentoMin != null ? String(existente.orcamentoMin) : '');
  const [orcMax, setOrcMax] = useState(existente?.orcamentoMax != null ? String(existente.orcamentoMax) : '');
  const [tentou, setTentou] = useState(false);
  const [sair, setSair] = useState(false);
  const inicial = useRef(JSON.stringify({ c, orcMin, orcMax }));
  const m = mud => setC(x => ({ ...x, ...mud }));

  const alterado = JSON.stringify({ c, orcMin, orcMax }) !== inicial.current;
  const dup = L.duplicadoPorTelefone(c.telefone, c.id);
  const vMin = Moeda.ler(orcMin), vMax = Moeda.ler(orcMax);
  const erroOrc = vMin != null && vMax != null && vMin > vMax ? 'O mínimo é maior do que o máximo' : null;

  const guardar = () => {
    setTentou(true);
    if (!c.nome.trim()) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    const novo = L.guardarCliente({ ...c, orcamentoMin: vMin, orcamentoMax: vMax });
    aviso(id ? 'Alterações guardadas ✓' : 'Cliente adicionado ✓');
    if (id) voltar(); else substituir('/cliente/' + novo);
  };
  const fechar = () => alterado ? setSair(true) : voltar();

  return html`
    <${Cabecalho} titulo=${id ? 'Editar cliente' : 'Novo cliente'}
      esquerda=${html`<button class="botao-texto" onClick=${fechar}>Cancelar</button>`}
      direita=${html`<button class="botao-texto forte" onClick=${guardar}>Guardar</button>`} />
    <div class="conteudo formulario">
      <${Secao} titulo="Identificação">
        <${Campo} rotulo="Nome completo *" valor=${c.nome} aoMudar=${v => m({ nome: v })} maiusculas="words" autoFocus=${!id}
          erro=${tentou && !c.nome.trim() ? 'Escreve o nome' : null} />
        <${Escolha} rotulo="Tipo de cliente" valor=${c.tipo} opcoes=${R.TIPO_CLIENTE} aoMudar=${v => m({ tipo: v })} />
        <${Escolha} rotulo="Estado" valor=${c.estado} opcoes=${R.ESTADO_CLIENTE} aoMudar=${v => m({ estado: v })} />
        <${Escolha} rotulo="Como chegou até ti" valor=${c.origem} opcoes=${R.ORIGEM} aoMudar=${v => m({ origem: v })} />
      <//>

      <${Secao} titulo="Contactos">
        <${Campo} rotulo="Telemóvel" tipo="tel" valor=${c.telefone} aoMudar=${v => m({ telefone: v })}
          ajuda=${dup ? '⚠ Já existe uma ficha com este número: ' + dup.nome : null} />
        <${Campo} rotulo="Outro telefone" tipo="tel" valor=${c.telefoneAlt} aoMudar=${v => m({ telefoneAlt: v })} />
        <${Campo} rotulo="E-mail" tipo="email" maiusculas="none" valor=${c.email} aoMudar=${v => m({ email: v.trim() })}
          erro=${c.email && !Validacao.emailValido(c.email) ? 'O e-mail parece estar incompleto' : null} />
        <${Campo} rotulo="Morada" valor=${c.morada} maiusculas="words" aoMudar=${v => m({ morada: v })} />
        <${Campo} rotulo="Localidade" valor=${c.localidade} maiusculas="words" aoMudar=${v => m({ localidade: v })} />
        <${Campo} rotulo="NIF" modo="numeric" valor=${c.nif} aoMudar=${v => m({ nif: v })}
          erro=${c.nif && !Validacao.nifValido(c.nif) ? 'NIF inválido — confirma os dígitos' : null} />
        <${Campo} rotulo="Profissão" valor=${c.profissao} aoMudar=${v => m({ profissao: v })} />
      <//>

      ${R.procura(c.tipo) && html`
        <${Secao} titulo="O que procura">
          <${Escolha} rotulo="Tipo de imóvel" valor=${c.tipoImovel} opcoes=${R.TIPO_IMOVEL} vazio="Qualquer" aoMudar=${v => m({ tipoImovel: v })} />
          <div class="campo-rotulo">Tipologia</div>
          <${Chips} opcoes=${R.TIPOLOGIAS.map(t => [t, t])} valor=${c.tipologia} aoMudar=${v => m({ tipologia: v || '' })} />
          <${Campo} rotulo="Zonas pretendidas" valor=${c.zonas} maiusculas="words" aoMudar=${v => m({ zonas: v })} ajuda="Separa por vírgulas: Oeiras, Cascais, Carcavelos" />
          <div class="duas-colunas">
            <${Campo} rotulo="Orçamento mín." modo="decimal" sufixo="€" valor=${orcMin} aoMudar=${setOrcMin} />
            <${Campo} rotulo="Orçamento máx." modo="decimal" sufixo="€" valor=${orcMax} aoMudar=${setOrcMax} />
          </div>
          ${(erroOrc || Moeda.intervalo(vMin, vMax)) && html`<small class=${erroOrc ? 'atraso' : 'suave'}>${erroOrc || '= ' + Moeda.intervalo(vMin, vMax)}</small>`}
          <${Escolha} rotulo="Financiamento" valor=${c.financiamento} opcoes=${R.FINANCIAMENTO} aoMudar=${v => m({ financiamento: v })} />
        <//>`}

      <${Secao} titulo="Descrição e notas">
        <${Campo} rotulo="Descrição" linhas=${5} valor=${c.descricao} aoMudar=${v => m({ descricao: v })}
          placeholder="Família, prazos, o que gostou e não gostou, disponibilidade para visitas…" />
      <//>

      <${Secao} titulo="Seguimento">
        <label class="campo">
          <span class="campo-rotulo">Próximo contacto</span>
          <div class="campo-caixa">
            <input type="date" value=${c.proximoContacto != null ? Dias.paraISO(c.proximoContacto) : ''} onChange=${e => m({ proximoContacto: Dias.deISO(e.target.value) })} />
            ${c.proximoContacto != null && html`<button type="button" class="campo-sufixo" onClick=${() => m({ proximoContacto: null })}>✕</button>`}
          </div>
        </label>
        <div class="linha"><span class="linha-icone estrela">★</span><div class="linha-texto"><div>Cliente favorito</div></div>
          <${Interruptor} valor=${c.favorito} aoMudar=${v => m({ favorito: v })} /></div>
      <//>

      <button class="botao largo" onClick=${guardar}>${id ? 'Guardar alterações' : 'Adicionar cliente'}</button>
    </div>
    ${sair && html`<${Confirmar} titulo="Sair sem guardar?" texto="As alterações a esta ficha perdem-se." botao="Sair"
      aoConfirmar=${voltar} aoFechar=${() => setSair(false)} />`}
  `;
}
