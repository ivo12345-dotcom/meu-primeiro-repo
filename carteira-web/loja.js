// Dados guardados no próprio iPhone (IndexedDB), com o mesmo formato
// das cópias de segurança da versão Android.
import { useEffect, useState } from './vendor/preact-htm.js';
import { Telefone } from './core.js';

const BD = 'carteira', TABELA = 'dados', CHAVE = 'tudo';

function abrir() {
  return new Promise((ok, falha) => {
    const r = indexedDB.open(BD, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(TABELA);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => falha(r.error);
  });
}
async function lerBD() {
  const db = await abrir();
  return new Promise((ok, falha) => {
    const r = db.transaction(TABELA).objectStore(TABELA).get(CHAVE);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => falha(r.error);
  });
}
async function escreverBD(valor) {
  const db = await abrir();
  return new Promise((ok, falha) => {
    const t = db.transaction(TABELA, 'readwrite');
    t.objectStore(TABELA).put(valor, CHAVE);
    t.oncomplete = () => ok();
    t.onerror = () => falha(t.error);
  });
}

const vazio = () => ({ clientes: [], imoveis: [], interacoes: [], seq: 1 });
let dados = vazio();
let pronto = false;
const ouvintes = new Set();
const avisar = () => ouvintes.forEach(f => f());

export async function iniciar() {
  try {
    const d = await lerBD();
    if (d) dados = { ...vazio(), ...d };
  } catch (e) {
    console.error(e);
  }
  // pede ao iOS para não apagar os dados por falta de espaço
  try { await navigator.storage?.persist?.(); } catch (e) { /* ignora */ }
  pronto = true;
  avisar();
}

let gravacao = Promise.resolve();
function gravar() {
  const copia = JSON.parse(JSON.stringify(dados));
  gravacao = gravacao.then(() => escreverBD(copia)).catch(e => {
    console.error(e);
    window.dispatchEvent(new CustomEvent('aviso', { detail: 'Erro ao guardar! Faz uma cópia de segurança.' }));
  });
  avisar();
}

/** Hook: devolve os dados e volta a desenhar quando mudam. */
export function useDados() {
  const [, set] = useState(0);
  useEffect(() => {
    const f = () => set(n => n + 1);
    ouvintes.add(f);
    return () => ouvintes.delete(f);
  }, []);
  return pronto ? dados : null;
}

const agora = () => Date.now();
const novoId = () => dados.seq++;

// ---------------------------------------------------------------- clientes
export const CLIENTE_NOVO = () => ({
  id: 0, nome: '', telefone: '', telefoneAlt: '', email: '', nif: '', morada: '', localidade: '', profissao: '',
  tipo: 'COMPRADOR', estado: 'LEAD', origem: 'OUTRA',
  tipoImovel: null, tipologia: '', zonas: '', orcamentoMin: null, orcamentoMax: null, financiamento: 'NAO_INDICADO',
  descricao: '', favorito: false, proximoContacto: null, criadoEm: agora(), atualizadoEm: agora()
});

export function guardarCliente(c) {
  c = { ...c, nome: c.nome.trim(), atualizadoEm: agora() };
  if (!c.id) {
    c = { ...c, id: novoId(), criadoEm: agora() };
    dados.clientes = [...dados.clientes, c];
  } else {
    dados.clientes = dados.clientes.map(x => x.id === c.id ? c : x);
  }
  gravar();
  return c.id;
}
export function alterarCliente(id, mudancas) {
  const c = dados.clientes.find(x => x.id === id);
  if (c) guardarCliente({ ...c, ...mudancas });
}
export function apagarCliente(id) {
  dados.clientes = dados.clientes.filter(c => c.id !== id);
  dados.interacoes = dados.interacoes.filter(i => i.clienteId !== id);
  dados.imoveis = dados.imoveis.map(i => i.proprietarioId === id ? { ...i, proprietarioId: null } : i);
  gravar();
}
export function duplicadoPorTelefone(tel, ignorarId) {
  if (!tel || tel.replace(/\D/g, '').length < 9) return null;
  return dados.clientes.find(c => c.id !== ignorarId &&
    (Telefone.mesmoNumero(c.telefone, tel) || Telefone.mesmoNumero(c.telefoneAlt, tel))) ?? null;
}

// ---------------------------------------------------------------- imóveis
export const IMOVEL_NOVO = () => ({
  id: 0, referencia: '', titulo: '', tipo: 'APARTAMENTO', negocio: 'VENDA', estado: 'DISPONIVEL', tipologia: '',
  preco: null, areaUtil: null, areaTerreno: null, casasBanho: null, anoConstrucao: null, certificadoEnergetico: '',
  localidade: '', zona: '', morada: '', descricao: '', proprietarioId: null, criadoEm: agora(), atualizadoEm: agora()
});

export function guardarImovel(i) {
  i = { ...i, atualizadoEm: agora() };
  if (!i.id) {
    i = { ...i, id: novoId(), criadoEm: agora() };
    dados.imoveis = [i, ...dados.imoveis];
  } else {
    dados.imoveis = dados.imoveis.map(x => x.id === i.id ? i : x);
  }
  gravar();
  return i.id;
}
export function apagarImovel(id) {
  dados.imoveis = dados.imoveis.filter(i => i.id !== id);
  gravar();
}

// ---------------------------------------------------------------- interações
export function registarInteracao(it) {
  dados.interacoes = [{ ...it, id: novoId(), data: it.data ?? agora() }, ...dados.interacoes];
  gravar();
}
export function apagarInteracao(id) {
  dados.interacoes = dados.interacoes.filter(i => i.id !== id);
  gravar();
}

// ---------------------------------------------------------------- cópias
export function exportarJson() {
  return JSON.stringify({
    formato: 'carteira-imobiliaria', versao: 1, criadaEm: agora(),
    clientes: dados.clientes, imoveis: dados.imoveis, interacoes: dados.interacoes
  }, null, 2);
}

export function restaurarJson(texto) {
  const c = JSON.parse(texto);
  if (c.formato !== 'carteira-imobiliaria') throw new Error('Este ficheiro não é uma cópia da Carteira.');
  const base = CLIENTE_NOVO(), baseI = IMOVEL_NOVO();
  const clientes = (c.clientes ?? []).map(x => ({ ...base, ...x }));
  const imoveis = (c.imoveis ?? []).map(x => ({ ...baseI, ...x }));
  const interacoes = (c.interacoes ?? []).map(x => ({ tipo: 'NOTA', texto: '', ...x }));
  const maior = Math.max(0, ...clientes.map(x => x.id), ...imoveis.map(x => x.id), ...interacoes.map(x => x.id));
  dados = { clientes, imoveis, interacoes, seq: maior + 1 };
  gravar();
  return { clientes: clientes.length, imoveis: imoveis.length };
}

// ---------------------------------------------------------------- preferências
const PREF = 'carteira-pref';
export function lerPref() {
  try { return { nome: '', paleta: 'ROSE', modo: 'SISTEMA', ...JSON.parse(localStorage.getItem(PREF) || '{}') }; }
  catch { return { nome: '', paleta: 'ROSE', modo: 'SISTEMA' }; }
}
export function guardarPref(p) {
  try { localStorage.setItem(PREF, JSON.stringify(p)); } catch { /* modo privado */ }
}
