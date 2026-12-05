// Um botão que só vale segurado: LIGAR e PARAR o motor (página Motor). Um toque sem querer, um dedo a passar
// ou uma gota de água no ecrã não fazem nada; segurado SEGURAR_MS, vale uma vez.
//
// O botão é um elemento com data-segurar="<nome da ação>". Enquanto o dedo lá está leva a classe CLASSE (o
// estilo.css enche-lhe uma barra durante o mesmo tempo). Larga-se ao levantar o dedo, ao sair de cima do botão
// ou se o browser cancelar o toque; começar noutro botão larga o primeiro. Se, ao fim do tempo, o botão já não
// estiver na página (foi redesenhada com o dedo lá) ou tiver deixado de valer, não acontece nada.
//
// Daqui não se toca no DOM a sério: o app.js liga-lhe os eventos do dedo, e os testes dão-lhe elementos a fingir.

export const SEGURAR_MS = 1200
export const CLASSE = 'a-segurar'

// aoCumprir(nome, dados): o botão foi segurado até ao fim (nome: o data-segurar; dados: o dataset dele).
export function novoSegurar ({ ms = SEGURAR_MS, aoCumprir }) {
  let atual = null // { el, id, prazo }

  function largar () {
    if (!atual) return
    clearTimeout(atual.prazo)
    atual.el.classList.remove(CLASSE)
    atual = null
  }

  // O dedo pousou num botão de segurar. id: o do toque (pointerId), para o levantar de outro dedo não contar.
  function comecar (el, id) {
    largar()
    if (!el || el.disabled) return false
    const este = { el, id, prazo: null }
    el.classList.add(CLASSE)
    este.prazo = setTimeout(() => {
      if (atual !== este) return
      largar()
      if (el.isConnected === false || el.disabled) return
      aoCumprir(el.dataset.segurar, el.dataset)
    }, ms)
    atual = este
    return true
  }

  // O dedo levantou-se ou o toque foi cancelado (sem id: larga seja de que dedo for).
  function acabar (id) {
    if (atual && (id === undefined || atual.id === id)) largar()
  }

  // O que está debaixo do dedo ainda é o botão que se está a segurar?
  const dentro = (alvo) => !!atual && !!alvo && (alvo === atual.el || atual.el.contains(alvo))

  return { comecar, acabar, dentro, aSegurar: () => atual !== null }
}
