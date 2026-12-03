import { expect, test } from '@playwright/test'
import { abrirTelaDoDia, confirmarVenda, prepararApi, preencherVenda } from '../apoio.js'

const MENSAGEM_DIA_ENCERRADO =
  'Este dia está encerrado e não aceita lançamentos. A tela foi atualizada para o dia em andamento.'

/**
 * Registro de uma venda: a tela envia os códigos e o valor com ponto, e os
 * totais do dia são atualizados.
 */
export function testesVenda() {
  test('registra uma venda e atualiza os totais do dia', async ({ page }) => {
    const estado = await prepararApi(page)
    await abrirTelaDoDia(page)

    await preencherVenda(page, {
      valor: '1.032,50',
      canal: 'WhatsApp/Balcão',
      formaPagamento: 'Dinheiro',
      valorRecebido: '1.050,00',
      descricao: '  Marmita grande  ',
    })
    await confirmarVenda(page)

    await expect(page.getByText('Venda registrada.')).toBeVisible()
    await expect(page.getByText('1 lançamento no dia')).toBeVisible()
    await expect(page.getByText('R$ 1.032,50').first()).toBeVisible()
    expect(estado.tentativas).toEqual([
      {
        diaId: 17,
        tipo: 'VENDA',
        valor: '1032.50',
        canal: 'WHATSAPP_BALCAO',
        formaPagamento: 'DINHEIRO',
        valorRecebido: '1050.00',
        descricao: 'Marmita grande',
      },
    ])
  })
}

/**
 * Recusas: campos faltando aparecem de uma vez, valor inválido não chega à API,
 * e a aba aberta antes do fechamento passa para o dia novo mantendo o que foi
 * digitado.
 */
export function testesVendaValidacao() {
  test('mostra todos os campos que faltam de uma vez e não chama a API', async ({ page }) => {
    const estado = await prepararApi(page)
    await abrirTelaDoDia(page)

    await confirmarVenda(page)

    await expect(page.getByText('Informe um valor válido, em reais.')).toBeVisible()
    await expect(page.getByText('Escolha o canal de venda.')).toBeVisible()
    await expect(page.getByText('Escolha a forma de pagamento.')).toBeVisible()
    expect(estado.tentativas).toHaveLength(0)
  })

  test('recusa valor inválido antes de enviar e mantém o que foi digitado', async ({ page }) => {
    const estado = await prepararApi(page)
    await abrirTelaDoDia(page)

    await preencherVenda(page, { valor: '10,555' })
    await confirmarVenda(page)
    await expect(page.getByText('Use no máximo duas casas decimais.')).toBeVisible()

    await page.getByLabel('Valor da venda').fill('0')
    await confirmarVenda(page)
    await expect(page.getByText('Informe um valor maior que zero.')).toBeVisible()

    await page.getByLabel('Valor da venda').fill('100.000,00')
    await confirmarVenda(page)
    await expect(
      page.getByText('O valor da venda deve ser de no máximo R$ 99.999,99.')
    ).toBeVisible()

    await expect(page.getByRole('radio', { name: 'iFood', exact: true })).toHaveAttribute(
      'aria-checked',
      'true'
    )
    expect(estado.tentativas).toHaveLength(0)
  })

  test('aba aberta antes do fechamento recarrega o dia e mantém o formulário', async ({ page }) => {
    const estado = await prepararApi(page, {
      responderVenda: ({ tentativa, estado: atual }) => {
        if (tentativa.diaId === 17 && atual.dia.id !== 17) {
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
    estado.dia = { ...estado.dia, id: 18, horaInicio: '23:48:12' }

    await preencherVenda(page, { valor: '19,90' })
    await confirmarVenda(page)

    await expect(page.getByText(MENSAGEM_DIA_ENCERRADO)).toBeVisible()
    await expect(page.getByText('Dia em andamento desde 02/12/2026 23:48')).toBeVisible()
    await expect(page.getByLabel('Valor da venda')).toHaveValue('19,90')
    expect(estado.vendas).toHaveLength(0)

    await confirmarVenda(page)
    await expect(page.getByText('Venda registrada.')).toBeVisible()
    expect(estado.vendas.map((venda) => venda.diaId)).toEqual([18])
  })
}

/**
 * Vendas seguidas: o formulário é limpo depois de cada registro, sem recarregar a
 * página, e o toque duplo na confirmação grava uma venda só.
 */
export function testesVendaSequencia() {
  test('registra duas vendas seguidas sem recarregar a página', async ({ page }) => {
    const estado = await prepararApi(page)
    await abrirTelaDoDia(page)

    await preencherVenda(page, { valor: '20,00' })
    await confirmarVenda(page)
    await expect(page.getByText('1 lançamento no dia')).toBeVisible()
    await expect(page.getByLabel('Valor da venda')).toHaveValue('')
    await expect(page.getByLabel('Valor da venda')).toBeFocused()

    await preencherVenda(page, {
      valor: '12,50',
      canal: 'Telefone',
      formaPagamento: 'Cartão de Débito',
    })
    await confirmarVenda(page)
    await expect(page.getByText('2 lançamentos no dia')).toBeVisible()
    await expect(page.getByText('R$ 32,50').first()).toBeVisible()
    expect(estado.vendas).toHaveLength(2)
  })

  test('toque duplo na confirmação grava uma venda só', async ({ page }) => {
    let liberar
    const espera = new Promise((resolver) => {
      liberar = resolver
    })
    const estado = await prepararApi(page, {
      responderVenda: async () => {
        await espera
        return undefined
      },
    })
    await abrirTelaDoDia(page)
    await preencherVenda(page, { valor: '18,00' })

    const botao = page.getByRole('button', { name: 'Registrar venda' })
    await botao.click()
    await expect(page.getByRole('button', { name: 'Registrando...' })).toBeDisabled()
    await page.getByRole('button', { name: 'Registrando...' }).click({ force: true })
    liberar()

    await expect(page.getByText('1 lançamento no dia')).toBeVisible()
    expect(estado.tentativas).toHaveLength(1)
  })
}
