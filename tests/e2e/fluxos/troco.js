import { expect, test } from '@playwright/test'
import { abrirTelaDoDia, confirmarVenda, criarDia, prepararApi, preencherVenda } from '../apoio.js'

const ROTULO_RECEBIDO = 'Valor recebido do cliente'
const MENSAGEM_DIA_ENCERRADO =
  'Este dia está encerrado e não aceita lançamentos. A tela foi atualizada para o dia em andamento.'

function resultadoDoTroco(page) {
  return page.locator('.troco').getByRole('status')
}

/**
 * Troco na hora: a calculadora aparece só em Dinheiro, mostra o troco enquanto o
 * operador digita e some ao trocar a forma, descartando o recebido.
 */
export function testesTroco() {
  test('mostra o troco na hora, só com Dinheiro escolhido', async ({ page }) => {
    const estado = await prepararApi(page)
    await abrirTelaDoDia(page)

    await page.getByLabel('Valor da venda').fill('32,50')
    await page.getByRole('radio', { name: 'PIX', exact: true }).click()
    await expect(page.getByLabel(ROTULO_RECEBIDO)).toHaveCount(0)

    await page.getByRole('radio', { name: 'Dinheiro', exact: true }).click()
    await expect(resultadoDoTroco(page)).toHaveText(
      'Informe o valor da venda e o valor recebido para ver o troco.'
    )

    await page.getByLabel(ROTULO_RECEBIDO).fill('50,00')
    await expect(resultadoDoTroco(page)).toContainText('Troco a devolver')
    await expect(resultadoDoTroco(page)).toContainText('R$ 17,50')

    await page.getByLabel(ROTULO_RECEBIDO).fill('32.50')
    await expect(resultadoDoTroco(page)).toHaveText('Sem troco para devolver.')

    await page.getByLabel('Valor da venda').fill('')
    await expect(resultadoDoTroco(page)).toHaveText(
      'Informe o valor da venda e o valor recebido para ver o troco.'
    )
    expect(estado.tentativas).toHaveLength(0)
  })

  test('trocar a forma de pagamento esconde a calculadora e descarta o recebido', async ({
    page,
  }) => {
    await prepararApi(page)
    await abrirTelaDoDia(page)

    await page.getByRole('radio', { name: 'Dinheiro', exact: true }).click()
    await page.getByLabel(ROTULO_RECEBIDO).fill('50,00')
    await page.getByRole('radio', { name: 'Cartão de Débito', exact: true }).click()
    await expect(page.getByLabel(ROTULO_RECEBIDO)).toHaveCount(0)

    await page.getByRole('radio', { name: 'Dinheiro', exact: true }).click()
    await expect(page.getByLabel(ROTULO_RECEBIDO)).toHaveValue('')
  })
}

/**
 * Atalhos: valor exato só com o valor da venda válido, e as notas preenchem o
 * recebido e recalculam o troco.
 */
export function testesTrocoAtalhos() {
  test('valor exato e notas preenchem o recebido e recalculam o troco', async ({ page }) => {
    await prepararApi(page)
    await abrirTelaDoDia(page)

    await page.getByLabel('Valor da venda').fill('32,5')
    await page.getByRole('radio', { name: 'Dinheiro', exact: true }).click()

    await page.getByRole('button', { name: 'Valor exato' }).click()
    await expect(page.getByLabel(ROTULO_RECEBIDO)).toHaveValue('32,50')
    await expect(resultadoDoTroco(page)).toHaveText('Sem troco para devolver.')

    await page.getByRole('button', { name: 'R$ 50,00' }).click()
    await expect(page.getByLabel(ROTULO_RECEBIDO)).toHaveValue('50,00')
    await expect(resultadoDoTroco(page)).toContainText('R$ 17,50')

    await page.getByRole('button', { name: 'R$ 20,00' }).click()
    await expect(resultadoDoTroco(page)).toHaveText('Faltam R$ 12,50 para cobrir a venda.')

    await page.getByLabel('Valor da venda').fill('')
    await expect(page.getByRole('button', { name: 'Valor exato' })).toHaveCount(0)
    for (const nota of ['R$ 10,00', 'R$ 20,00', 'R$ 50,00', 'R$ 100,00', 'R$ 200,00']) {
      await expect(page.getByRole('button', { name: nota })).toBeVisible()
    }
  })
}

/**
 * Recusas do recebido: insuficiente e ausente não chegam à API, e a aba aberta
 * antes do fechamento passa para o dia novo mantendo o recebido digitado.
 */
export function testesTrocoValidacao() {
  test('recebido insuficiente ou ausente não registra a venda', async ({ page }) => {
    const estado = await prepararApi(page)
    await abrirTelaDoDia(page)

    await preencherVenda(page, {
      valor: '32,50',
      formaPagamento: 'Dinheiro',
      valorRecebido: '30,00',
    })
    await confirmarVenda(page)
    await expect(page.getByText('O valor recebido é menor que o valor da venda.')).toBeVisible()

    await page.getByLabel(ROTULO_RECEBIDO).fill('')
    await confirmarVenda(page)
    await expect(page.getByText('Informe quanto o cliente entregou, em reais.')).toBeVisible()
    expect(estado.tentativas).toHaveLength(0)
  })

  test('aba aberta antes do fechamento mantém o recebido e grava no dia novo', async ({
    page,
  }) => {
    const estado = await prepararApi(page, {
      responderVenda: ({ tentativa, estado: atual }) => {
        if (tentativa.diaId !== Number(atual.dia.id)) {
          return {
            status: 422,
            contentType: 'application/json',
            body: JSON.stringify({ sucesso: false, mensagem: MENSAGEM_DIA_ENCERRADO }),
          }
        }
        return undefined
      },
    })
    await abrirTelaDoDia(page)
    estado.dia = criarDia({ id: 18, horaInicio: '23:48:12' })

    await preencherVenda(page, {
      valor: '32,50',
      formaPagamento: 'Dinheiro',
      valorRecebido: '50,00',
    })
    await confirmarVenda(page)

    await expect(page.getByText(MENSAGEM_DIA_ENCERRADO)).toBeVisible()
    await expect(page.getByText('Dia em andamento desde 02/12/2026 às 23:48')).toBeVisible()
    await expect(page.getByLabel(ROTULO_RECEBIDO)).toHaveValue('50,00')
    expect(estado.vendas).toHaveLength(0)

    await confirmarVenda(page)
    await expect(page.getByText('Venda registrada.')).toBeVisible()
    expect(estado.vendas).toHaveLength(1)
    expect(estado.vendas[0]).toMatchObject({ diaId: 18, valorRecebido: '50.00', troco: '17.50' })
  })
}

/**
 * Duas vendas em dinheiro seguidas: o formulário limpo não carrega o recebido da
 * venda anterior.
 */
export function testesTrocoSequencia() {
  test('duas vendas em dinheiro seguidas não carregam o recebido anterior', async ({ page }) => {
    const estado = await prepararApi(page)
    await abrirTelaDoDia(page)

    await preencherVenda(page, {
      valor: '32,50',
      formaPagamento: 'Dinheiro',
      valorRecebido: '50,00',
    })
    await confirmarVenda(page)
    await expect(page.getByText('1 lançamento no dia')).toBeVisible()

    await page.getByRole('radio', { name: 'Dinheiro', exact: true }).click()
    await expect(page.getByLabel(ROTULO_RECEBIDO)).toHaveValue('')
    await expect(resultadoDoTroco(page)).toHaveText(
      'Informe o valor da venda e o valor recebido para ver o troco.'
    )

    await preencherVenda(page, {
      valor: '18,00',
      canal: 'Telefone',
      formaPagamento: null,
      valorRecebido: '20,00',
    })
    await confirmarVenda(page)
    await expect(page.getByText('2 lançamentos no dia')).toBeVisible()

    expect(estado.vendas.map(({ valorRecebido, troco }) => ({ valorRecebido, troco }))).toEqual([
      { valorRecebido: '50.00', troco: '17.50' },
      { valorRecebido: '20.00', troco: '2.00' },
    ])
  })
}
