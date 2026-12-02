import { html, useMemo, useRef, useState } from './vendor/preact-htm.js';
import { Texto, Moeda } from './core.js';
import * as R from './rotulos.js';
import * as L from './loja.js';
import { Acoes, aviso, fichaImovel, tituloImovel } from './acoes.js';
import { clientesCompativeis } from './cruzamento.js';
import { Pontuacao } from './ecra-clientes.js';
import { Avatar, Etiqueta, Secao, Linha, Vazio, Cabecalho, BotaoVoltar, Confirmar, Campo, Escolha, Chips, navegar, substituir, voltar } from './ui.js';

export const filtrosImoveis = { pesquisa: '', negocio: null, estado: null };
const precoTexto = i => i.preco != null ? Moeda.compacto(i.preco) + (i.negocio === 'ARRENDAMENTO' ? '/mês' : '') : '—';

export function Imoveis({ dados }) {
  const [f, setF] = useState({ ...filtrosImoveis });
  const mudar = m => { const n = { ...f, ...m }; Object.assign(filtrosImoveis, n); setF(n); };
  const lista = useMemo(() => dados.imoveis.filter(i =>
    (!f.negocio || i.negocio === f.negocio) && (!f.estado || i.estado === f.estado) &&
    Texto.corresponde(f.pesquisa, i.referencia, i.titulo, i.localidade, i.zona, i.morada, i.tipologia, i.descricao, R.TIPO_IMOVEL[i.tipo])
  ), [dados.imoveis, f]);
  const ativos = dados.imoveis.filter(i => R.imovelAtivo(i.estado)).length;

  return html`
    <${Cabecalho} grande titulo="Imóveis" subtitulo=${`${ativos} ${ativos === 1 ? 'ativo' : 'ativos'} · ${dados.imoveis.length} no total`}
      direita=${html`<button class="botao-redondo" aria-label="Novo imóvel" onClick=${() => navegar('/imovel/editar/0')}>＋</button>`} />
    <div class="barra-fixa">
      <div class="pesquisa">
        <span>🔍</span>
        <input type="search" placeholder="Referência, zona, tipologia…" value=${f.pesquisa} onInput=${e => mudar({ pesquisa: e.target.value })} />
        ${f.pesquisa && html`<button onClick=${() => mudar({ pesquisa: '' })}>✕</button>`}
      </div>
      <div class="chips rolar">
        ${Object.entries(R.NEGOCIO).map(([k, v]) => html`<button class=${'chip' + (f.negocio === k ? ' sel' : '')} onClick=${() => mudar({ negocio: f.negocio === k ? null : k })}>${v}</button>`)}
        ${Object.entries(R.ESTADO_IMOVEL).map(([k, v]) => html`<button class=${'chip' + (f.estado === k ? ' sel' : '')}
          style=${f.estado === k ? { background: R.COR_ESTADO_IMOVEL[k] + '26', borderColor: R.COR_ESTADO_IMOVEL[k], color: R.COR_ESTADO_IMOVEL[k] } : null}
          onClick=${() => mudar({ estado: f.estado === k ? null : k })}><i style=${{ background: R.COR_ESTADO_IMOVEL[k] }}></i>${v}</button>`)}
      </div>
    </div>
    ${!dados.imoveis.length
      ? html`<${Vazio} icone="🏡" titulo="Sem imóveis em carteira" texto="Regista as tuas angariações e a app mostra logo que clientes encaixam em cada uma.">
          <button class="botao" onClick=${() => navegar('/imovel/editar/0')}>Adicionar imóvel</button><//>`
      : !lista.length
        ? html`<${Vazio} icone="🔎" titulo="Nenhum imóvel encontrado" texto="Experimenta outra pesquisa ou limpa os filtros." />`
        : html`<div class="conteudo">${lista.map(i => {
            const n = R.imovelAtivo(i.estado) ? clientesCompativeis(i, dados.clientes).length : 0;
            return html`<div class="cartao-imovel toque" key=${i.id} onClick=${() => navegar('/imovel/' + i.id)}>
              <div class="imovel-icone">${R.ICONE_IMOVEL[i.tipo]}</div>
              <div class="item-texto">
                <div class="item-nome">${i.titulo || [R.TIPO_IMOVEL[i.tipo], i.tipologia].filter(Boolean).join(' ')}</div>
                <div class="item-sub">${[i.referencia && 'Ref. ' + i.referencia, i.tipologia, i.areaUtil && i.areaUtil + ' m²', [i.zona, i.localidade].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}</div>
                <div class="item-etiquetas">
                  <${Etiqueta} texto=${R.ESTADO_IMOVEL[i.estado]} cor=${R.COR_ESTADO_IMOVEL[i.estado]} />
                  <${Etiqueta} texto=${R.NEGOCIO[i.negocio]} cor="var(--principal)" />
                  ${n > 0 && html`<small class="proximo">👥 ${n} interessado${n > 1 ? 's' : ''}</small>`}
                </div>
              </div>
              <div class="preco">${precoTexto(i)}</div>
            </div>`;
          })}</div>`}
  `;
}

export function ImovelDetalhe({ dados, id }) {
  const i = dados.imoveis.find(x => x.id === id);
  const [apagar, setApagar] = useState(false);
  if (!i) return html`<${Cabecalho} esquerda=${html`<${BotaoVoltar} />`} /><${Vazio} icone="🤷‍♀️" titulo="Imóvel não encontrado" texto="Pode ter sido apagado." />`;
  const dono = dados.clientes.find(c => c.id === i.proprietarioId);
  const compativeis = R.imovelAtivo(i.estado) ? clientesCompativeis(i, dados.clientes) : [];
  const local = [i.morada, i.zona, i.localidade].filter(Boolean).join(', ');

  return html`
    <${Cabecalho} titulo=${i.referencia || ''}
      esquerda=${html`<${BotaoVoltar} texto="Imóveis" />`}
      direita=${html`<button class="botao-texto" onClick=${() => navegar('/imovel/editar/' + id)}>Editar</button>`} />
    <div class="conteudo">
      <div class="perfil">
        <div class="imovel-icone grande">${R.ICONE_IMOVEL[i.tipo]}</div>
        <h2>${i.titulo || [R.TIPO_IMOVEL[i.tipo], i.tipologia].filter(Boolean).join(' ')}</h2>
        ${i.preco != null && html`<div class="preco grande">${Moeda.formatar(i.preco)}${i.negocio === 'ARRENDAMENTO' ? ' / mês' : ''}</div>`}
        <div class="item-etiquetas centro">
          <label class="seletor-etiqueta" style=${{ color: R.COR_ESTADO_IMOVEL[i.estado], background: R.COR_ESTADO_IMOVEL[i.estado] + '22' }}>
            ${R.ESTADO_IMOVEL[i.estado]} ▾
            <select value=${i.estado} onChange=${e => L.guardarImovel({ ...i, estado: e.target.value })}>
              ${Object.entries(R.ESTADO_IMOVEL).map(([k, v]) => html`<option value=${k}>${v}</option>`)}
            </select>
          </label>
          <${Etiqueta} texto=${R.NEGOCIO[i.negocio]} cor="var(--principal)" />
        </div>
      </div>

      <${Secao} titulo="Características">
        ${i.referencia && html`<${Linha} icone="🏷️" rotulo="Referência" valor=${i.referencia} />`}
        <${Linha} icone=${R.ICONE_IMOVEL[i.tipo]} rotulo="Tipo" valor=${[R.TIPO_IMOVEL[i.tipo], i.tipologia].filter(Boolean).join(' · ')} />
        ${(i.areaUtil || i.areaTerreno) && html`<${Linha} icone="📐" rotulo="Áreas" valor=${[i.areaUtil && i.areaUtil + ' m² úteis', i.areaTerreno && i.areaTerreno + ' m² terreno'].filter(Boolean).join(' · ')} />`}
        ${i.casasBanho != null && html`<${Linha} icone="🛁" rotulo="Casas de banho" valor=${i.casasBanho} />`}
        ${i.anoConstrucao && html`<${Linha} icone="🗓️" rotulo="Ano de construção" valor=${i.anoConstrucao} />`}
        ${i.certificadoEnergetico && html`<${Linha} icone="🌿" rotulo="Certificado energético" valor=${i.certificadoEnergetico} />`}
        ${i.preco != null && i.areaUtil > 0 && html`<${Linha} icone="💶" rotulo="Preço por m²" valor=${Moeda.formatar(Math.round(i.preco / i.areaUtil))} />`}
      <//>

      <${Secao} titulo="Localização">
        ${local ? html`<${Linha} icone="📍" rotulo="Morada" valor=${local} onClick=${() => Acoes.mapa(local)} extra=${html`<span class="suave">Mapa ›</span>`} />`
          : html`<p class="suave">Sem localização.</p>`}
      <//>

      <${Secao} titulo="Proprietário">
        ${dono
          ? html`<div class="linha toque" onClick=${() => navegar('/cliente/' + dono.id)}>
              <${Avatar} nome=${dono.nome} tamanho=${40} />
              <div class="linha-texto"><div>${dono.nome}</div><small>${dono.telefone ? '' : 'Sem telefone'}</small></div>
              ${dono.telefone && html`<button class="botao-icone" onClick=${e => { e.stopPropagation(); Acoes.ligar(dono.telefone); }}>📞</button>`}
            </div>`
          : html`<p class="suave">Sem proprietário associado. Toca em Editar para escolher um cliente.</p>`}
      <//>

      ${i.descricao && html`<${Secao} titulo="Descrição"><p class="texto-livre">${i.descricao}</p><//>`}

      <${Secao} titulo=${`Clientes interessados (${compativeis.length})`}>
        ${!R.imovelAtivo(i.estado)
          ? html`<p class="suave">Imóvel ${R.ESTADO_IMOVEL[i.estado].toLowerCase()}.</p>`
          : !compativeis.length
            ? html`<p class="suave">Nenhum cliente ativo procura algo assim (ainda).</p>`
            : compativeis.map(({ item: c, r }) => html`
              <div class="linha toque" key=${c.id} onClick=${() => navegar('/cliente/' + c.id)}>
                <${Avatar} nome=${c.nome} tamanho=${38} />
                <div class="linha-texto"><div>${c.nome}</div><small>${[R.ESTADO_CLIENTE[c.estado], Moeda.intervalo(c.orcamentoMin, c.orcamentoMax)].filter(Boolean).join(' · ')}</small></div>
                <${Pontuacao} p=${r.pontos} />
                ${c.telefone && html`<button class="botao-icone" aria-label="WhatsApp" onClick=${e => {
                  e.stopPropagation();
                  Acoes.whatsapp(c.telefone, `Olá ${c.nome.split(' ')[0]}, tenho um imóvel que lhe pode interessar: ${tituloImovel(i)}.`);
                }}>🟢</button>`}
              </div>`)}
      <//>

      <div class="acoes-fundo">
        <button class="botao-texto pequeno" onClick=${() => Acoes.partilharTexto(tituloImovel(i), fichaImovel(i))}>Partilhar ficha</button>
        <button class="botao-texto pequeno perigo" onClick=${() => setApagar(true)}>Apagar imóvel</button>
      </div>
    </div>
    ${apagar && html`<${Confirmar} titulo="Apagar imóvel?" texto="Esta ação não dá para desfazer."
      aoConfirmar=${() => { L.apagarImovel(id); aviso('Imóvel apagado.'); voltar(); }} aoFechar=${() => setApagar(false)} />`}
  `;
}

const inteiro = t => { const d = String(t ?? '').replace(/\D/g, '').slice(0, 9); return d ? parseInt(d, 10) : null; };
const txt = v => v == null ? '' : String(v);

export function ImovelForm({ dados, id, proprietario }) {
  const existente = id ? dados.imoveis.find(x => x.id === id) : null;
  const [i, setI] = useState(() => existente ? { ...existente } : { ...L.IMOVEL_NOVO(), proprietarioId: proprietario || null });
  const [num, setNum] = useState(() => ({
    preco: txt(existente?.preco), areaUtil: txt(existente?.areaUtil), areaTerreno: txt(existente?.areaTerreno),
    casasBanho: txt(existente?.casasBanho), anoConstrucao: txt(existente?.anoConstrucao)
  }));
  const [sair, setSair] = useState(false);
  const inicial = useRef(JSON.stringify({ i, num }));
  const m = mud => setI(x => ({ ...x, ...mud }));
  const n = mud => setNum(x => ({ ...x, ...mud }));
  const alterado = JSON.stringify({ i, num }) !== inicial.current;

  const guardar = () => {
    const novo = L.guardarImovel({
      ...i, preco: Moeda.ler(num.preco), areaUtil: inteiro(num.areaUtil), areaTerreno: inteiro(num.areaTerreno),
      casasBanho: inteiro(num.casasBanho), anoConstrucao: inteiro(num.anoConstrucao)
    });
    aviso(id ? 'Alterações guardadas ✓' : 'Imóvel adicionado ✓');
    if (id) voltar(); else substituir('/imovel/' + novo);
  };
  const clientesOrdenados = [...dados.clientes].sort((a, b) => Texto.comparar(a.nome, b.nome));
  const preco = Moeda.ler(num.preco);

  return html`
    <${Cabecalho} titulo=${id ? 'Editar imóvel' : 'Novo imóvel'}
      esquerda=${html`<button class="botao-texto" onClick=${() => alterado ? setSair(true) : voltar()}>Cancelar</button>`}
      direita=${html`<button class="botao-texto forte" onClick=${guardar}>Guardar</button>`} />
    <div class="conteudo formulario">
      <${Secao} titulo="Imóvel">
        <${Campo} rotulo="Título" valor=${i.titulo} aoMudar=${v => m({ titulo: v })} placeholder="Ex.: T3 renovado com vista rio" />
        <${Campo} rotulo="Referência" valor=${i.referencia} maiusculas="characters" aoMudar=${v => m({ referencia: v })} />
        <${Escolha} rotulo="Tipo" valor=${i.tipo} opcoes=${R.TIPO_IMOVEL} aoMudar=${v => m({ tipo: v })} />
        <div class="duas-colunas">
          <${Escolha} rotulo="Negócio" valor=${i.negocio} opcoes=${R.NEGOCIO} aoMudar=${v => m({ negocio: v })} />
          <${Escolha} rotulo="Estado" valor=${i.estado} opcoes=${R.ESTADO_IMOVEL} aoMudar=${v => m({ estado: v })} />
        </div>
        <div class="campo-rotulo">Tipologia</div>
        <${Chips} opcoes=${R.TIPOLOGIAS.map(t => [t, t])} valor=${i.tipologia} aoMudar=${v => m({ tipologia: v || '' })} />
      <//>
      <${Secao} titulo="Valores e áreas">
        <${Campo} rotulo=${i.negocio === 'ARRENDAMENTO' ? 'Renda mensal' : 'Preço'} modo="decimal" sufixo="€" valor=${num.preco}
          aoMudar=${v => n({ preco: v })} ajuda=${preco != null ? '= ' + Moeda.formatar(preco) : null} />
        <div class="duas-colunas">
          <${Campo} rotulo="Área útil" modo="numeric" sufixo="m²" valor=${num.areaUtil} aoMudar=${v => n({ areaUtil: v })} />
          <${Campo} rotulo="Terreno" modo="numeric" sufixo="m²" valor=${num.areaTerreno} aoMudar=${v => n({ areaTerreno: v })} />
        </div>
        <div class="duas-colunas">
          <${Campo} rotulo="Casas de banho" modo="numeric" valor=${num.casasBanho} aoMudar=${v => n({ casasBanho: v })} />
          <${Campo} rotulo="Ano construção" modo="numeric" valor=${num.anoConstrucao} aoMudar=${v => n({ anoConstrucao: v })} />
        </div>
        <div class="campo-rotulo">Certificado energético</div>
        <${Chips} opcoes=${R.CERTIFICADOS.map(t => [t, t])} valor=${i.certificadoEnergetico} aoMudar=${v => m({ certificadoEnergetico: v || '' })} />
      <//>
      <${Secao} titulo="Localização">
        <${Campo} rotulo="Localidade / concelho" maiusculas="words" valor=${i.localidade} aoMudar=${v => m({ localidade: v })} />
        <${Campo} rotulo="Zona / freguesia" maiusculas="words" valor=${i.zona} aoMudar=${v => m({ zona: v })} />
        <${Campo} rotulo="Morada" maiusculas="words" valor=${i.morada} aoMudar=${v => m({ morada: v })} />
      <//>
      <${Secao} titulo="Proprietário">
        <label class="campo">
          <span class="campo-rotulo">Cliente proprietário</span>
          <div class="campo-caixa seta">
            <select value=${i.proprietarioId ?? ''} onChange=${e => m({ proprietarioId: e.target.value ? Number(e.target.value) : null })}>
              <option value="">Nenhum</option>
              ${clientesOrdenados.map(c => html`<option value=${c.id}>${c.nome}</option>`)}
            </select>
          </div>
        </label>
      <//>
      <${Secao} titulo="Descrição">
        <${Campo} rotulo="Descrição" linhas=${5} valor=${i.descricao} aoMudar=${v => m({ descricao: v })}
          placeholder="Acabamentos, exposição solar, estacionamento, condomínio, notas da angariação…" />
      <//>
      <button class="botao largo" onClick=${guardar}>${id ? 'Guardar alterações' : 'Adicionar imóvel'}</button>
    </div>
    ${sair && html`<${Confirmar} titulo="Sair sem guardar?" texto="As alterações a este imóvel perdem-se." botao="Sair"
      aoConfirmar=${voltar} aoFechar=${() => setSair(false)} />`}
  `;
}
