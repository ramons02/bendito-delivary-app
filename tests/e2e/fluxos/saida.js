import { expect, test } from '@playwright/test'
import {
  abrirNovaSaida,
  abrirTelaDoDia,
  confirmarSaida,
  confirmarVenda,
  criarDia,
  prepararApi,
  preencherSaida,
  preencherVenda,
} from '../apoio.js'

const MENSAGEM_DIA_ENCERRADO =
  'Este dia está encerrado e não aceita lançamentos. A tela foi atualizada para o dia em andamento.'

function cartao(page, rotulo) {
  return page.locator('.kpi').filter({ has: page.getByText(rotulo, { exact: true }) })
}

/**
 * Registro de saída: a tela envia os códigos de categoria e de origem, e o painel
 * mostra a despesa e o resultado atualizados.
 */
export function testesSaida() {
  test('registra uma saída por Conta/PIX e atualiza despesas e resultado', async ({ page }) => {
    const estado = await prepararApi(page)
    await abrirTelaDoDia(page)
    await preencherVenda(page, { valor: '100,00' })
    await confirmarVenda(page)
    await expect(page.getByText('1 lançamento no dia')).toBeVisible()

    await abrirNovaSaida(page)
    await preencherSaida(page, {
      valor: '60,00',
      categoria: 'Pagamento de Motoboy',
      origem: 'Conta/PIX',
      descricao: '  Diária  ',
    })
    await confirmarSaida(page)

    await expect(page.getByText('Saída registrada.')).toBeVisible()
    await expect(page.getByText('2 lançamentos no dia')).toBeVisible()
    await expect(cartao(page, 'Despesas')).toContainText('R$ 60,00')
    await expect(cartao(page, 'Resultado do dia')).toContainText('R$ 40,00')
    await expect(cartao(page, 'Sangrias')).toContainText('R$ 0,00')
    expect(estado.tentativasSaida).toEqual([
      {
        diaId: 17,
        tipo: 'SAIDA',
        valor: '60.00',
        categoria: 'PAGAMENTO_MOTOBOY',
        origemRecurso: 'CONTA_PIX',
        descricao: 'Diária',
      },
    ])
  })

  test('registra uma compra de insumos paga com o dinheiro da gaveta', async ({ page }) => {
    const estado = await prepararApi(page)
    await abrirTelaDoDia(page)
    await abrirNovaSaida(page)

    await preencherSaida(page, {
      valor: '35,90',
      categoria: 'Compra de Insumos',
      origem: 'Dinheiro da gaveta',
    })
    await confirmarSaida(page)

    await expect(page.getByText('Saída registrada.')).toBeVisible()
    await expect(cartao(page, 'Despesas')).toContainText('R$ 35,90')
    expect(estado.saidas[0]).toMatchObject({ categoria: 'COMPRA_INSUMOS', origemRecurso: 'GAVETA' })
  })
}

/**
 * Sangria: a origem fica fixada no dinheiro da gaveta, a sangria não entra nas
 * despesas nem no resultado e aparece no total de sangrias.
 */
export function testesSaidaSangria() {
  test('a sangria fixa a origem na gaveta e fica fora das despesas', async ({ page }) => {
    const estado = await prepararApi(page)
    await abrirTelaDoDia(page)
    await preencherVenda(page, {
      valor: '200,00',
      formaPagamento: 'Dinheiro',
      valorRecebido: '200,00',
    })
    await confirmarVenda(page)
    await expect(page.getByText('1 lançamento no dia')).toBeVisible()

    await abrirNovaSaida(page)
    await preencherSaida(page, { valor: '100,00', categoria: 'Sangria', origem: null })

    await expect(page.getByText('Sangria sempre sai do dinheiro da gaveta.')).toBeVisible()
    await expect(
      page.getByRole('radio', { name: 'Dinheiro da gaveta', exact: true })
    ).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByRole('radio', { name: 'Conta/PIX', exact: true })).toBeDisabled()

    await confirmarSaida(page)

    await expect(page.getByText('Saída registrada.')).toBeVisible()
    await expect(cartao(page, 'Sangrias')).toContainText('R$ 100,00')
    await expect(cartao(page, 'Despesas')).toContainText('R$ 0,00')
    await expect(cartao(page, 'Resultado do dia')).toContainText('R$ 200,00')
    expect(estado.tentativasSaida[0]).toMatchObject({
      categoria: 'SANGRIA',
      origemRecurso: 'GAVETA',
    })
  })

  test('ao trocar de Sangria para outra categoria a origem continua na gaveta e pode mudar', async ({
    page,
  }) => {
    await prepararApi(page)
    await abrirTelaDoDia(page)
    await abrirNovaSaida(page)

    await page.getByRole('radio', { name: 'Sangria', exact: true }).click()
    await page.getByRole('radio', { name: 'Outras Despesas', exact: true }).click()

    await expect(page.getByText('Sangria sempre sai do dinheiro da gaveta.')).toBeHidden()
    await expect(
      page.getByRole('radio', { name: 'Dinheiro da gaveta', exact: true })
    ).toHaveAttribute('aria-checked', 'true')
    const pix = page.getByRole('radio', { name: 'Conta/PIX', exact: true })
    await expect(pix).toBeEnabled()
    await pix.click()
    await expect(pix).toHaveAttribute('aria-checked', 'true')
  })
}

/**
 * Recusas: campos faltando aparecem de uma vez, valor inválido não chega à API, e
 * a aba aberta antes do fechamento passa para o dia novo mantendo o formulário.
 */
export function testesSaidaValidacao() {
  test('mostra todos os campos que faltam de uma vez e não chama a API', async ({ page }) => {
    const estado = await prepararApi(page)
    await abrirTelaDoDia(page)
    await abrirNovaSaida(page)

    await confirmarSaida(page)

    await expect(page.getByText('Informe um valor válido, em reais.')).toBeVisible()
    await expect(page.getByText('Escolha a categoria da saída.')).toBeVisible()
    await expect(page.getByText('Escolha de onde saiu o dinheiro.')).toBeVisible()
    expect(estado.tentativasSaida).toHaveLength(0)
  })

  test('recusa valor inválido antes de enviar e mantém o que foi digitado', async ({ page }) => {
    const estado = await prepararApi(page)
    await abrirTelaDoDia(page)
    await abrirNovaSaida(page)

    await preencherSaida(page, { valor: '10,555' })
    await confirmarSaida(page)
    await expect(page.getByText('Use no máximo duas casas decimais.')).toBeVisible()

    await page.getByLabel('Valor da saída').fill('100.000,00')
    await confirmarSaida(page)
    await expect(
      page.getByText('O valor da saída deve ser de no máximo R$ 99.999,99.')
    ).toBeVisible()

    await expect(
      page.getByRole('radio', { name: 'Pagamento de Motoboy', exact: true })
    ).toHaveAttribute('aria-checked', 'true')
    expect(estado.tentativasSaida).toHaveLength(0)
  })

  test('aba aberta antes do fechamento recarrega o dia e mantém o formulário', async ({ page }) => {
    const estado = await prepararApi(page, {
      responderSaida: ({ tentativa, estado: atual }) => {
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
    await abrirNovaSaida(page)
    estado.dia = criarDia({ id: 18, horaInicio: '23:48:12' })

    await preencherSaida(page, { valor: '45,00', descricao: 'Gás' })
    await confirmarSaida(page)

    await expect(page.getByText(MENSAGEM_DIA_ENCERRADO)).toBeVisible()
    await expect(page.getByText('Dia em andamento desde 02/12/2026 23:48')).toBeVisible()
    await expect(page.getByLabel('Valor da saída')).toHaveValue('45,00')
    await expect(page.getByLabel('Descrição (opcional)')).toHaveValue('Gás')
    expect(estado.saidas).toHaveLength(0)

    await confirmarSaida(page)
    await expect(page.getByText('Saída registrada.')).toBeVisible()
    expect(estado.saidas.map((saida) => saida.diaId)).toEqual([18])
  })
}

/**
 * Saídas seguidas: o formulário volta limpo, inclusive a origem, com o foco no
 * valor, e o toque duplo na confirmação grava uma saída só.
 */
export function testesSaidaSequencia() {
  test('registra duas saídas seguidas sem recarregar a página', async ({ page }) => {
    const estado = await prepararApi(page)
    await abrirTelaDoDia(page)
    await abrirNovaSaida(page)

    await preencherSaida(page, { valor: '20,00' })
    await confirmarSaida(page)
    await expect(page.getByText('1 lançamento no dia')).toBeVisible()
    await expect(page.getByLabel('Valor da saída')).toHaveValue('')
    await expect(page.getByLabel('Valor da saída')).toBeFocused()
    await expect(page.getByRole('radio', { name: 'Conta/PIX', exact: true })).toHaveAttribute(
      'aria-checked',
      'false'
    )

    await preencherSaida(page, {
      valor: '12,50',
      categoria: 'Compra Emergencial',
      origem: 'Dinheiro da gaveta',
    })
    await confirmarSaida(page)
    await expect(page.getByText('2 lançamentos no dia')).toBeVisible()
    await expect(cartao(page, 'Despesas')).toContainText('R$ 32,50')
    expect(estado.saidas).toHaveLength(2)
  })

  test('toque duplo na confirmação grava uma saída só', async ({ page }) => {
    let liberar
    const espera = new Promise((resolver) => {
      liberar = resolver
    })
    const estado = await prepararApi(page, {
      responderSaida: async () => {
        await espera
        return undefined
      },
    })
    await abrirTelaDoDia(page)
    await abrirNovaSaida(page)
    await preencherSaida(page, { valor: '18,00' })

    await page.getByRole('button', { name: 'Registrar saída' }).click()
    await expect(page.getByRole('button', { name: 'Registrando...' })).toBeDisabled()
    await page.getByRole('button', { name: 'Registrando...' }).click({ force: true })
    liberar()

    await expect(page.getByText('1 lançamento no dia')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Registrar saída' })).toBeEnabled()
    expect(estado.tentativasSaida).toHaveLength(1)
  })
}
