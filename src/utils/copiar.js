/**
 * Copia o texto para a área de transferência. Tenta `navigator.clipboard`
 * quando existe; se não existir, for recusado ou lançar, usa o modo
 * alternativo: uma área de texto `readonly`, fora da vista, dentro de
 * `recipiente` (a janela aberta, para o foco não sair dela; sem ele, o
 * `body`), com o texto inteiro selecionado e `execCommand('copy')`. A área é
 * removida em todo caso e o foco volta ao elemento que o tinha. Devolve
 * `true` só com a cópia confirmada e `false` em outro caso, sem lançar.
 */
export async function copiarTexto(texto, recipiente) {
  const conteudo = String(texto ?? '')
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(conteudo)
      return true
    }
  } catch {
    // Segue para o modo alternativo.
  }
  return copiarPorSelecao(conteudo, recipiente)
}

function copiarPorSelecao(conteudo, recipiente) {
  const anterior = document.activeElement
  const area = document.createElement('textarea')
  area.value = conteudo
  area.readOnly = true
  area.setAttribute('readonly', '')
  area.setAttribute('aria-hidden', 'true')
  area.tabIndex = -1
  Object.assign(area.style, {
    position: 'fixed',
    top: '0',
    left: '-9999px',
    opacity: '0',
  })
  let copiou = false
  try {
    ;(recipiente ?? document.body).appendChild(area)
    area.focus({ preventScroll: true })
    area.select()
    area.setSelectionRange(0, conteudo.length)
    copiou = Boolean(document.execCommand('copy'))
  } catch {
    copiou = false
  } finally {
    area.remove()
    if (anterior && anterior !== document.body && typeof anterior.focus === 'function') {
      anterior.focus()
    }
  }
  return copiou
}
