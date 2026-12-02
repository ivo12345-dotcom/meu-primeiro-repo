// Peças de interface partilhadas
import { html, useEffect, useState } from './vendor/preact-htm.js';
import { Texto } from './core.js';

export const navegar = rota => { location.hash = '#' + rota; };
export const substituir = rota => { location.replace('#' + rota); };
export const voltar = () => {
  if (history.length > 1 && sessionStorage.getItem('navegou')) history.back();
  else substituir('/');
};

const PALETA_AVATAR = ['#9C4058', '#8A6A3A', '#6B4FA0', '#4A6B53', '#A0522D', '#1B4F5C', '#00897B', '#AD1457'];
function hash(s) { let h = 0; for (const ch of Texto.normalizar(s)) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h); }

export function Avatar({ nome, tamanho = 44 }) {
  return html`<div class="avatar" style=${{ width: tamanho + 'px', height: tamanho + 'px', fontSize: Math.round(tamanho * 0.38) + 'px', background: PALETA_AVATAR[hash(nome) % PALETA_AVATAR.length] }}>${Texto.iniciais(nome)}</div>`;
}

export function Etiqueta({ texto, cor, onClick }) {
  return html`<span class=${'etiqueta' + (onClick ? ' toque' : '')} style=${{ color: cor, background: `color-mix(in srgb, ${cor} 14%, transparent)` }} onClick=${onClick}>${texto}</span>`;
}

export function Secao({ titulo, acao, children }) {
  return html`<section class="cartao">
    ${titulo && html`<div class="cartao-titulo"><span>${titulo}</span>${acao}</div>`}
    ${children}
  </section>`;
}

export function Linha({ icone, rotulo, valor, onClick, extra }) {
  return html`<div class=${'linha' + (onClick ? ' toque' : '')} onClick=${onClick}>
    <span class="linha-icone">${icone}</span>
    <div class="linha-texto"><small>${rotulo}</small><div>${valor}</div></div>
    ${extra}
  </div>`;
}

export function Vazio({ icone, titulo, texto, children }) {
  return html`<div class="vazio">
    <div class="vazio-icone">${icone}</div>
    <h3>${titulo}</h3>
    <p>${texto}</p>
    ${children}
  </div>`;
}

export function Cabecalho({ titulo, subtitulo, esquerda, direita, grande }) {
  return html`<header class=${'topo' + (grande ? ' grande' : '')}>
    <div class="topo-barra">
      <div class="topo-lado">${esquerda}</div>
      ${!grande && html`<div class="topo-titulo">${titulo}</div>`}
      <div class="topo-lado direita">${direita}</div>
    </div>
    ${grande && html`<h1>${titulo}</h1>`}
    ${subtitulo && html`<div class="topo-sub">${subtitulo}</div>`}
  </header>`;
}

export function BotaoVoltar({ texto = 'Voltar' }) {
  return html`<button class="botao-texto" onClick=${voltar}>‹ ${texto}</button>`;
}

/** Folha que sobe de baixo (como no iOS). */
export function Folha({ titulo, aoFechar, children, rodape }) {
  useEffect(() => {
    document.body.classList.add('sem-scroll');
    return () => document.body.classList.remove('sem-scroll');
  }, []);
  return html`<div class="fundo-folha" onClick=${aoFechar}>
    <div class="folha" onClick=${e => e.stopPropagation()}>
      <div class="folha-pega"></div>
      ${titulo && html`<h2>${titulo}</h2>`}
      <div class="folha-corpo">${children}</div>
      ${rodape && html`<div class="folha-rodape">${rodape}</div>`}
    </div>
  </div>`;
}

export function Confirmar({ titulo, texto, botao = 'Apagar', perigo = true, aoConfirmar, aoFechar }) {
  return html`<div class="fundo-folha centro" onClick=${aoFechar}>
    <div class="alerta" onClick=${e => e.stopPropagation()}>
      <h3>${titulo}</h3>
      <p>${texto}</p>
      <div class="alerta-botoes">
        <button onClick=${aoFechar}>Cancelar</button>
        <button class=${perigo ? 'perigo' : 'forte'} onClick=${() => { aoConfirmar(); aoFechar(); }}>${botao}</button>
      </div>
    </div>
  </div>`;
}

export function Campo({ rotulo, valor, aoMudar, tipo = 'text', modo, placeholder, erro, ajuda, linhas, sufixo, maiusculas = 'sentences', autoFocus }) {
  return html`<label class=${'campo' + (erro ? ' com-erro' : '')}>
    <span class="campo-rotulo">${rotulo}</span>
    <div class="campo-caixa">
      ${linhas
        ? html`<textarea rows=${linhas} value=${valor} placeholder=${placeholder} autocapitalize=${maiusculas} onInput=${e => aoMudar(e.target.value)}></textarea>`
        : html`<input type=${tipo} inputmode=${modo} value=${valor ?? ''} placeholder=${placeholder} autocapitalize=${maiusculas}
            autocomplete="off" autoFocus=${autoFocus} onInput=${e => aoMudar(e.target.value)} />`}
      ${sufixo && html`<span class="campo-sufixo">${sufixo}</span>`}
    </div>
    ${(erro || ajuda) && html`<small class="campo-ajuda">${erro || ajuda}</small>`}
  </label>`;
}

export function Escolha({ rotulo, valor, opcoes, aoMudar, vazio }) {
  return html`<label class="campo">
    <span class="campo-rotulo">${rotulo}</span>
    <div class="campo-caixa seta">
      <select value=${valor ?? ''} onChange=${e => aoMudar(e.target.value || null)}>
        ${vazio && html`<option value="">${vazio}</option>`}
        ${Object.entries(opcoes).map(([k, v]) => html`<option value=${k}>${v}</option>`)}
      </select>
    </div>
  </label>`;
}

export function Chips({ opcoes, valor, aoMudar, multiplas }) {
  return html`<div class="chips">
    ${opcoes.map(([k, v, cor]) => {
      const sel = multiplas ? valor.includes(k) : valor === k;
      return html`<button type="button" class=${'chip' + (sel ? ' sel' : '')} style=${sel && cor ? { background: cor + '26', borderColor: cor, color: cor } : null}
        onClick=${() => aoMudar(sel ? null : k)}>${cor && html`<i style=${{ background: cor }}></i>`}${v}</button>`;
    })}
  </div>`;
}

export function Interruptor({ valor, aoMudar }) {
  return html`<button type="button" role="switch" aria-checked=${valor} class=${'interruptor' + (valor ? ' on' : '')} onClick=${() => aoMudar(!valor)}><span></span></button>`;
}

/** Mensagens rápidas no fundo do ecrã. */
export function Avisos() {
  const [msg, setMsg] = useState(null);
  useEffect(() => {
    let t;
    const f = e => { setMsg(e.detail); clearTimeout(t); t = setTimeout(() => setMsg(null), 2600); };
    window.addEventListener('aviso', f);
    return () => window.removeEventListener('aviso', f);
  }, []);
  return msg && html`<div class="aviso">${msg}</div>`;
}
