import { html, render, useEffect, useState, useLayoutEffect } from './vendor/preact-htm.js';
import * as L from './loja.js';
import { PALETAS } from './rotulos.js';
import { Avisos } from './ui.js';
import { Painel } from './ecra-painel.js';
import { Clientes, ClienteDetalhe, ClienteForm } from './ecra-clientes.js';
import { Imoveis, ImovelDetalhe, ImovelForm } from './ecra-imoveis.js';
import { Mais } from './ecra-mais.js';

const ABAS = [
  ['/', 'Painel', '🏠'],
  ['/clientes', 'Clientes', '👥'],
  ['/imoveis', 'Imóveis', '🏡'],
  ['/mais', 'Mais', '⚙️']
];

function lerRota() {
  const h = location.hash.replace(/^#/, '') || '/';
  const [caminho, query] = h.split('?');
  return { caminho, query: new URLSearchParams(query || '') };
}

// posição de cada lista, para voltar ao mesmo sítio depois de abrir uma ficha
const posicoes = new Map();
let rotaAnterior = lerRota().caminho;

function aplicarTema(pref) {
  const raiz = document.documentElement;
  raiz.dataset.paleta = pref.paleta;
  raiz.dataset.modo = pref.modo;
  const escuro = pref.modo === 'ESCURO' || (pref.modo === 'SISTEMA' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name=theme-color]').content = escuro ? '#141012' : '#FFFFFF';
  raiz.style.setProperty('--principal-base', PALETAS[pref.paleta].cor);
}

function App() {
  const dados = L.useDados();
  const [rota, setRota] = useState(lerRota());
  const [pref, setPref] = useState(L.lerPref());

  useEffect(() => {
    const f = () => {
      posicoes.set(rotaAnterior, window.scrollY);
      sessionStorage.setItem('navegou', '1');
      const nova = lerRota();
      rotaAnterior = nova.caminho;
      setRota(nova);
    };
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);

  useLayoutEffect(() => { window.scrollTo(0, posicoes.get(rota.caminho) ?? 0); }, [rota.caminho, !!dados]);
  useEffect(() => { aplicarTema(pref); }, [pref]);

  const mudarPref = p => { setPref(p); L.guardarPref(p); };

  if (!dados) return html`<div class="a-carregar"><div class="girar"></div></div>`;

  const { caminho, query } = rota;
  const partes = caminho.split('/').filter(Boolean);
  const id = Number(partes[partes.length - 1]) || 0;
  let ecra, mostrarAbas = true;

  if (caminho === '/clientes') ecra = html`<${Clientes} dados=${dados} />`;
  else if (caminho === '/imoveis') ecra = html`<${Imoveis} dados=${dados} />`;
  else if (caminho === '/mais') ecra = html`<${Mais} dados=${dados} pref=${pref} mudarPref=${mudarPref} />`;
  else if (partes[0] === 'cliente' && partes[1] === 'editar') { ecra = html`<${ClienteForm} key=${caminho} dados=${dados} id=${id} />`; mostrarAbas = false; }
  else if (partes[0] === 'cliente') { ecra = html`<${ClienteDetalhe} key=${caminho} dados=${dados} id=${id} />`; mostrarAbas = false; }
  else if (partes[0] === 'imovel' && partes[1] === 'editar') {
    ecra = html`<${ImovelForm} key=${caminho} dados=${dados} id=${id} proprietario=${Number(query.get('proprietario')) || 0} />`; mostrarAbas = false;
  }
  else if (partes[0] === 'imovel') { ecra = html`<${ImovelDetalhe} key=${caminho} dados=${dados} id=${id} />`; mostrarAbas = false; }
  else ecra = html`<${Painel} dados=${dados} pref=${pref} />`;

  return html`
    <main class=${mostrarAbas ? 'com-abas' : ''}>${ecra}</main>
    ${mostrarAbas && html`<nav class="abas">
      ${ABAS.map(([r, t, i]) => html`<a href=${'#' + r} class=${caminho === r || (r === '/' && caminho === '') ? 'ativa' : ''}
        onClick=${e => { if (caminho === r) { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); } }}>
        <span>${i}</span><small>${t}</small></a>`)}
    </nav>`}
    <${Avisos} />
  `;
}

render(html`<${App} />`, document.getElementById('app'));
L.iniciar();
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => aplicarTema(L.lerPref()));

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(e => console.warn('SW', e));
}
