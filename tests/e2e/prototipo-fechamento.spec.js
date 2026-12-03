/**
 * Verificações automáticas do protótipo trazidas para o app (Constituição,
 * Art. XI, cláusula de transição; tarefa T004 da spec 001). Origem:
 * bendito-delivary-documentacao/prototipo/tests/e2e/fechamento-e-historico.spec.js,
 * só o bloco "Fechamento do caixa" (spec 008). Os títulos são os do protótipo,
 * para a rastreabilidade.
 *
 * Fora daqui, por dependerem de features ainda não construídas: "dia encerrado
 * não oferece estorno" (detalhe do histórico, spec 010) e os blocos de
 * histórico, detalhe, exportação e impressão (specs 009 a 016).
 *
 * O protótipo lê o resultado no localStorage; aqui ele é lido no estado da API
 * simulada por `prepararApi`. Onde o app difere do protótipo por decisão das
 * specs 001 a 008, a asserção segue o app e o motivo fica anotado (ADAPTADO).
 */
import { test, expect } from '@playwright/test'
import { janelaDeFechamento as modal } from './apoio/fechamento.js'
import { abrirSistema, brl, saida, valorKpi, venda } from './apoio/prototipo.js'

async function abrirFechamento(page) {
  await page.getByRole('button', { name: 'Fechar o caixa do dia' }).click()
  await expect(modal(page)).toBeVisible()
}

async function contar(page, contado, fundo) {
  await modal(page).getByLabel('Dinheiro contado na gaveta').fill(contado)
  if (fundo !== undefined) {
    await modal(page)
      .getByLabel(/Troco que já estava na gaveta/)
      .fill(fundo)
  }
  await modal(page).getByRole('button', { name: 'Conferir' }).click()
}

// Dia com 100 em dinheiro e 20 de saída da gaveta: esperado em gaveta de 80 sem troco inicial.
const diaParaFechar = () => ({
  movs: [
    venda(100, 'Dinheiro'),
    venda(50, 'PIX'),
    saida(20, 'Compra Emergencial', 'Dinheiro da gaveta'),
  ],
})

test.describe('Fechamento do caixa', () => {
  test('a conferência é cega: o esperado só aparece depois da contagem', async ({ page }) => {
    await abrirSistema(page, diaParaFechar())
    await abrirFechamento(page)
    await expect(modal(page)).toContainText('O valor esperado só aparece depois da sua contagem.')
    await expect(modal(page)).not.toContainText('Esperado em gaveta')
    await expect(modal(page)).not.toContainText(brl(80))
    await contar(page, '80')
    await expect(modal(page)).toContainText('Esperado em gaveta')
    await expect(modal(page)).toContainText('Contado em gaveta')
  })

  test('exige o valor contado e valida o troco inicial opcional', async ({ page }) => {
    await abrirSistema(page, diaParaFechar())
    await abrirFechamento(page)
    await modal(page).getByRole('button', { name: 'Conferir' }).click()
    await expect(modal(page)).toContainText('Informe o valor contado na gaveta.')
    await modal(page).getByLabel('Dinheiro contado na gaveta').fill('80')
    await modal(page)
      .getByLabel(/Troco que já estava na gaveta/)
      .fill('abc')
    await modal(page).getByRole('button', { name: 'Conferir' }).click()
    await expect(modal(page)).toContainText('Informe um valor válido ou deixe em branco.')
  })

  test('valor contado igual ao esperado bate certinho', async ({ page }) => {
    await abrirSistema(page, diaParaFechar())
    await abrirFechamento(page)
    await contar(page, '80')
    await expect(modal(page).locator('.resultado')).toHaveClass(/exato/)
    await expect(modal(page)).toContainText('Caixa batendo certinho')
    await expect(
      modal(page).locator('.lista-def div', { hasText: 'Esperado em gaveta' })
    ).toContainText(brl(80))
    await expect(
      modal(page).locator('.lista-def div', { hasText: 'Contado em gaveta' })
    ).toContainText(brl(80))
  })

  test('valor contado maior é sobra', async ({ page }) => {
    await abrirSistema(page, diaParaFechar())
    await abrirFechamento(page)
    await contar(page, '90')
    await expect(modal(page).locator('.resultado')).toHaveClass(/sobra/)
    await expect(modal(page)).toContainText('Sobra de caixa')
    await expect(modal(page).locator('.resultado-valor')).toHaveText(brl(10))
  })

  test('valor contado menor é falta', async ({ page }) => {
    await abrirSistema(page, diaParaFechar())
    await abrirFechamento(page)
    await contar(page, '72,50')
    await expect(modal(page).locator('.resultado')).toHaveClass(/falta/)
    await expect(modal(page)).toContainText('Falta de caixa')
    await expect(modal(page).locator('.resultado-valor')).toHaveText(brl(7.5))
  })

  test('o troco que já estava na gaveta soma ao esperado e não informado vale zero', async ({
    page,
  }) => {
    await abrirSistema(page, diaParaFechar())
    await abrirFechamento(page)
    await contar(page, '130', '50')
    await expect(
      modal(page).locator('.lista-def div', { hasText: 'Esperado em gaveta' })
    ).toContainText(brl(130))
    await expect(modal(page).locator('.resultado')).toHaveClass(/exato/)
    await modal(page).getByRole('button', { name: 'Recontar' }).click()
    await contar(page, '80', '')
    await expect(
      modal(page).locator('.lista-def div', { hasText: 'Esperado em gaveta' })
    ).toContainText(brl(80))
  })

  test('cancelar o fechamento mantém o dia em andamento', async ({ page }) => {
    const estado = await abrirSistema(page, diaParaFechar())
    await abrirFechamento(page)
    await contar(page, '80')
    await modal(page).getByRole('button', { name: 'Cancelar' }).click()
    await expect(modal(page)).toHaveCount(0)
    await expect(valorKpi(page, 'Total de entradas')).toHaveText(brl(150))
    // ADAPTADO: o protótipo lê o histórico no localStorage; aqui nenhum dia foi
    // encerrado na API simulada e nenhum pedido de encerramento foi feito.
    expect(estado.encerrados).toHaveLength(0)
    expect(estado.encerramentos).toBe(0)
  })

  test('confirmar leva o dia ao histórico e começa um novo dia vazio', async ({ page }) => {
    const estado = await abrirSistema(page, diaParaFechar())
    await abrirFechamento(page)
    await contar(page, '90')
    await expect(modal(page)).toContainText('Um novo dia começa vazio.')
    await modal(page).getByRole('button', { name: 'Confirmar fechamento' }).click()

    // novo dia vazio
    await expect(modal(page)).toHaveCount(0)
    await expect(page.getByText('Ainda não houve lançamentos neste dia.')).toBeVisible()
    for (const r of [
      'Dinheiro em gaveta',
      'Recebimentos digitais',
      'Total de entradas',
      'Despesas',
      'Sangrias',
      'Resultado do dia',
    ]) {
      await expect(valorKpi(page, r)).toHaveText(brl(0))
    }
    await expect(page.getByRole('button', { name: 'Fechar o caixa do dia' })).toBeDisabled()
    // ADAPTADO: a aba Pedidos ("Ainda não houve pedidos hoje.") é das specs 015
    // e 017, ainda não construídas; essa verificação fica de fora.

    // dia encerrado no histórico
    // ADAPTADO: o histórico do app ainda é o mínimo (início, encerramento,
    // lançamentos e totais); a data do fechamento é a da API simulada e a
    // coluna "Sobra de R$ 10,00" é da spec 009. A sobra é conferida no dia
    // encerrado gravado pela API simulada, no lugar do localStorage.
    await page
      .getByRole('navigation', { name: 'Seções' })
      .getByRole('button', { name: 'Histórico' })
      .click()
    const linhas = page.locator('table.tabela tbody tr')
    await expect(linhas).toHaveCount(1)
    await expect(linhas.first()).toContainText('02/12/2026')
    await expect(linhas.first()).toContainText(brl(150))
    expect(estado.encerrados[0]).toMatchObject({
      valorEsperado: '80.00',
      valorContado: '90.00',
      diferenca: '10.00',
      situacao: 'SOBRA',
    })
    expect(estado.vendas.filter((item) => item.diaId === estado.dia.id)).toHaveLength(0)
    expect(estado.saidas.filter((item) => item.diaId === estado.dia.id)).toHaveLength(0)
  })
})
