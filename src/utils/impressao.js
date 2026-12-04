let ouvinteAtivo = null

/**
 * Abre a impressão do navegador no modo informado, `lista`, `detalhe`,
 * `pedido` (só o modelo escolhido na janela do pedido, o cupom ou a comanda,
 * em 80 mm) ou `ambos` (o cupom e, na folha seguinte, a comanda). Marca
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
