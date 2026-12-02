import { expect, test } from '@playwright/test'
import { abrirTelaDoDia, confirmarVenda, criarDia, prepararApi, preencherVenda } from '../apoio.js'

const MENSAGEM_DIA_ENCERRADO =
  'Este dia está encerrado e não aceita lançamentos. A tela foi atualizada para o dia em andamento.'

/**
 * Fechamento do caixa: o dia vai para o histórico e a tela relê o novo dia do
 * servidor, vazio e pronto para lançar.
 */
export function testesFechamento() {
  test('encerra o caixa e começa o novo dia zerado', async ({ page }) => {
    const estado = await prepararApi(page)
    await abrirTelaDoDia(page)
    await preencherVenda(page, { valor: '50,00' })
    await confirmarVenda(page)
    await expect(page.getByText('1 lançamento no dia')).toBeVisible()
    const leiturasAntes = estado.leiturasDoDia

    await page.getByRole('button', { name: 'Fechar o caixa do dia' }).click()
    const janela = page.getByRole('dialog', { name: 'Encerrar o caixa do dia' })
    await expect(janela).toBeVisible()
    await janela.getByRole('button', { name: 'Encerrar o caixa' }).click()

    await expect(page.getByText('Caixa encerrado. O novo dia já está em andamento.')).toBeVisible()
    await expect(janela).toBeHidden()
    await expect(page.getByText('0 lançamentos no dia')).toBeVisible()
    await expect(page.getByText('Dia em andamento desde 02/12/2026 às 23:48')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Fechar o caixa do dia' })).toBeDisabled()
    await expect(page.getByLabel('Valor da venda')).toBeEnabled()
    expect(estado.encerramentos).toBe(1)
    expect(estado.leiturasDoDia).toBeGreaterThan(leiturasAntes)
  })

  test('não deixa fechar um dia sem lançamentos', async ({ page }) => {
    await prepararApi(page)
    await abrirTelaDoDia(page)

    await expect(page.getByRole('button', { name: 'Fechar o caixa do dia' })).toBeDisabled()
  })
}

/**
 * Aba aberta antes do fechamento: o dia foi encerrado em outro lugar, a venda é
 * recusada, a tela passa para o dia em andamento e o que foi digitado continua.
 */
export function testesDiaEncerrado() {
  test('venda em dia encerrado em outra aba é recusada e a tela passa para o dia novo', async ({
    page,
  }) => {
    const estado = await prepararApi(page, {
      responderVenda: ({ tentativa, estado: atual }) => {
        if (tentativa.diaId !== Number(atual.dia.id)) {
          atual.tentativas.pop()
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

    // O caixa é encerrado em outra aba: o servidor já tem o dia 18 em andamento.
    estado.dia = criarDia({ id: 18, horaInicio: '23:48:12' })

    await preencherVenda(page, { valor: '27,90', descricao: 'Marmita média' })
    await confirmarVenda(page)

    await expect(page.getByText(MENSAGEM_DIA_ENCERRADO)).toBeVisible()
    await expect(page.getByText('Dia em andamento desde 02/12/2026 às 23:48')).toBeVisible()
    await expect(page.getByLabel('Valor da venda')).toHaveValue('27,90')
    await expect(page.getByLabel('Pedido ou observação (opcional)')).toHaveValue('Marmita média')
    expect(estado.vendas).toHaveLength(0)

    await confirmarVenda(page)
    await expect(page.getByText('Venda registrada.')).toBeVisible()
    expect(estado.vendas).toHaveLength(1)
    expect(estado.vendas[0].diaId).toBe(18)
  })
}

/**
 * Histórico mínimo: o dia encerrado aparece com início, encerramento, quantidade
 * de lançamentos e valores, sem nenhuma ação de escrita.
 */
export function testesHistorico() {
  test('mostra o dia encerrado no histórico, somente leitura', async ({ page }) => {
    await prepararApi(page, {
      encerrados: [
        criarDia({
          id: 16,
          dataInicio: '2026-12-01',
          horaInicio: '07:50:00',
          estado: 'ENCERRADO',
          encerradoEm: '2026-12-01T22:10:05-03:00',
          totalLancamentos: 3,
          totalEntradas: '120.00',
          totalDespesas: '20.00',
          totalSangrias: '10.00',
          resultado: '100.00',
        }),
      ],
    })
    await abrirTelaDoDia(page)
    await page.getByRole('button', { name: 'Histórico' }).click()

    const tabela = page.getByRole('table')
    await expect(tabela).toBeVisible()
    const linha = tabela.getByRole('row').nth(1)
    await expect(linha).toContainText('01/12/2026 às 07:50')
    await expect(linha).toContainText('01/12/2026 às 22:10')
    await expect(linha).toContainText('R$ 120,00')
    await expect(linha).toContainText('R$ 20,00')
    await expect(linha).toContainText('R$ 10,00')
    await expect(linha).toContainText('R$ 100,00')
    await expect(page.getByRole('main').getByRole('button')).toHaveCount(0)
  })

  test('sem dias encerrados mostra a mensagem própria', async ({ page }) => {
    await prepararApi(page)
    await abrirTelaDoDia(page)
    await page.getByRole('button', { name: 'Histórico' }).click()

    await expect(page.getByText('Nenhum dia encerrado até agora.')).toBeVisible()
  })
}
