import { expect } from '@playwright/test'

/** Janela de fechamento do caixa aberta na tela. */
export function janelaDeFechamento(page) {
  return page.getByRole('dialog', { name: 'Fechar o caixa do dia' })
}

/** Abre a janela e informa o contado e, se vier, o troco, sem conferir. */
export async function contarCaixa(page, { contado, troco } = {}) {
  await page.getByRole('button', { name: 'Fechar o caixa do dia' }).click()
  const janela = janelaDeFechamento(page)
  await expect(janela).toBeVisible()
  if (contado !== undefined) await janela.getByLabel('Dinheiro contado na gaveta').fill(contado)
  if (troco !== undefined) {
    await janela.getByLabel('Troco que já estava na gaveta antes das vendas (opcional)').fill(troco)
  }
  return janela
}

/**
 * Fecha o caixa como o responsável faz desde a HU-008: abre a janela, informa o
 * contado e o troco, confere e confirma. Devolve a janela, para o teste esperar
 * que ela feche.
 */
export async function fecharCaixa(page, { contado = '0,00', troco } = {}) {
  const janela = await contarCaixa(page, { contado, troco })
  await janela.getByRole('button', { name: 'Conferir' }).click()
  await janela.getByRole('button', { name: 'Confirmar fechamento' }).click()
  return janela
}
