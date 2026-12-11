import { PRAZO_CONFERENCIA_SESSAO_MS } from '../constants/paginaInicial.js'

/** Sessão válida: objeto com `segundosRestantes` numérico. */
function ehSessao(resultado) {
  return (
    resultado !== null &&
    typeof resultado === 'object' &&
    typeof resultado.segundosRestantes === 'number' &&
    Number.isFinite(resultado.segundosRestantes)
  )
}

/** `sistema` só com a sessão; `inicio` em qualquer outro caso. */
export function decidirTelaDeEntrada(resultado) {
  return ehSessao(resultado) ? 'sistema' : 'inicio'
}

/**
 * Corre a conferência da sessão contra o prazo e normaliza o resultado: a
 * sessão como veio, ou `null` sem sessão, com outro valor, com rejeição ou
 * passado o prazo. Nunca rejeita, e a resposta que chega depois do prazo é
 * descartada.
 */
export function conferirSessaoComPrazo(conferir, prazoMs = PRAZO_CONFERENCIA_SESSAO_MS) {
  return new Promise((resolver) => {
    let decidido = false
    const decidir = (valor) => {
      if (decidido) return
      decidido = true
      clearTimeout(relogio)
      resolver(valor)
    }
    const relogio = setTimeout(() => decidir(null), prazoMs)
    let pedido
    try {
      pedido = Promise.resolve(conferir())
    } catch {
      pedido = Promise.resolve(null)
    }
    pedido.then(
      (resultado) => decidir(ehSessao(resultado) ? resultado : null),
      () => decidir(null)
    )
  })
}
