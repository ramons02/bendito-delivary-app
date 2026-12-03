import { expect, test } from '@playwright/test'
import { abrirTelaDoDia, confirmarVenda, criarDia, prepararApi, preencherVenda } from '../apoio.js'
import { fecharCaixa } from '../apoio/fechamento.js'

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

    // Desde a HU-008 o fechamento passa pela conferência cega.
    const janela = await fecharCaixa(page, { contado: '0,00' })

    await expect(page.getByText('Caixa encerrado. O novo dia já está em andamento.')).toBeVisible()
    await expect(janela).toBeHidden()
    await expect(page.getByText('0 lançamentos no dia')).toBeVisible()
    await expect(page.getByText('Dia em andamento desde 02/12/2026 23:48')).toBeVisible()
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
    await expect(page.getByText('Dia em andamento desde 02/12/2026 23:48')).toBeVisible()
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
 * Histórico mínimo da HU-002, na tela da HU-009: o dia encerrado aparece com
 * data, hora de início, hora do fechamento, quantidade de lançamentos e
 * valores, sem as sangrias na linha e sem nenhuma ação de escrita.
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
    await expect(linha.locator('td:not(.acao)')).toHaveText([
      '01/12/2026',
      '07:50',
      '22:10',
      '3',
      'R$ 120,00',
      'R$ 20,00',
      'R$ 100,00',
      'Sem conferência',
    ])
    await expect(linha).not.toContainText('R$ 10,00')
    await expect(page.getByRole('region', { name: 'Totais de todo o histórico' })).toContainText(
      'R$ 10,00'
    )
    // O único botão da linha é Ver detalhes, que só abre a consulta (HU-010).
    await expect(tabela.getByRole('button')).toHaveText(['Ver detalhes'])
  })

  test('sem dias encerrados mostra a mensagem própria', async ({ page }) => {
    await prepararApi(page)
    await abrirTelaDoDia(page)
    await page.getByRole('button', { name: 'Histórico' }).click()

    await expect(page.getByText('O histórico ainda está vazio.')).toBeVisible()
  })
}
