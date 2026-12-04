let ouvinteAtivo = null

/**
 * Abre a impressão do navegador no modo informado, `lista`, `detalhe` ou
 * `pedido` (só o cupom da janela do pedido, em 80 mm). Marca
 * o `body` com `data-imprimir`, que a folha de impressão usa para escolher o
 * que vai ao papel, chama `window.print()` e remove a marca e o próprio
 * ouvinte no `afterprint`, deixando a tela como estava. Uma impressão nova
 * descarta o ouvinte da anterior que ainda não terminou.
 */
export function imprimir(modo) {
  if (ouvinteAtivo) window.removeEventListener('afterprint', ouvinteAtivo)
  const limpar = () => {
    delete document.body.dataset.imprimir
    window.removeEventListener('afterprint', limpar)
    if (ouvinteAtivo === limpar) ouvinteAtivo = null
  }
  ouvinteAtivo = limpar
  document.body.dataset.imprimir = modo
  window.addEventListener('afterprint', limpar)
  window.print()
}
