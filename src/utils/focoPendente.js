import { useCallback, useEffect, useState } from 'react'

/**
 * Foco pedido para depois da próxima pintura da tela. Assim o botão do envio
 * já volta disponível antes de o foco mudar de lugar. `focar` recebe o id de
 * um elemento ou um seletor CSS iniciado por `[`.
 */
export function useFocoPendente() {
  const [alvo, setAlvo] = useState(null)

  useEffect(() => {
    if (!alvo) return
    const elemento = alvo.startsWith('[')
      ? document.querySelector(alvo)
      : document.getElementById(alvo)
    elemento?.focus()
    setAlvo(null)
  }, [alvo])

  return useCallback((novo) => setAlvo(novo), [])
}

/** Id do primeiro campo recusado, na ordem de `ids`. */
export function primeiroRecusado(erros, ids) {
  const campo = Object.keys(ids).find((chave) => erros[chave])
  return campo ? ids[campo] : null
}
