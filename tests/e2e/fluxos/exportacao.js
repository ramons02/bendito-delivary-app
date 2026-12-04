import { expect, test } from '@playwright/test'
import { prepararApi } from '../apoio.js'
import {
  CABECALHO_LISTA,
  LINHA_10_03,
  LINHA_11_03,
  LINHA_12_03,
  LINHA_27_02,
  baixarPeloBotao,
  contarDownloads,
  falhaDoServidor,
  massaDaExportacao,
} from '../apoio/exportacao.js'
import { abrirHistoricoCarregado, linhasDoHistorico, portao } from '../apoio/historico.js'

const FALHA = 'Não foi possível exportar o CSV.'

function botaoExportar(page) {
  return page
    .getByRole('region', { name: 'Histórico de dias encerrados' })
    .getByRole('button', { name: 'Exportar CSV' })
}

async function filtrar(page, dataInicial, dataFinal) {
  await page.getByLabel('De', { exact: true }).fill(dataInicial)
  await page.getByLabel('Até', { exact: true }).fill(dataFinal)
  await expect(page.getByText('Carregando o histórico.')).toHaveCount(0)
}

/**
 * Exportação da lista no histórico (HU-011, cenários 3 e 6 do guia rápido):
 * download com o nome do contrato e o conteúdo do período filtrado, por datas
 * ou por atalho, todo o histórico sem filtro, botão indisponível no período
 * vazio, trava do clique duplo e falha do servidor e da rede com o aviso e o
 * botão disponível de novo.
 */
export function testesExportacaoLista() {
  test('baixa o CSV do período filtrado com a linha de total', async ({ page }) => {
    const estado = await prepararApi(page, massaDaExportacao())
    await abrirHistoricoCarregado(page)
    await filtrar(page, '2026-03-10', '2026-03-11')
    await expect(linhasDoHistorico(page)).toHaveCount(2)

    const { nome, linhas } = await baixarPeloBotao(page, botaoExportar(page))

    expect(nome).toBe('caixas-bendito-fogao.csv')
    expect(linhas).toEqual([
      CABECALHO_LISTA,
      LINHA_11_03,
      LINHA_10_03,
      'Total do período (2 dias);;;;470,00;96,00;30,00;374,00;;;;',
    ])
    expect(estado.pedidosExportacao).toEqual([
      { rota: 'lista', filtro: { dataInicial: '2026-03-10', dataFinal: '2026-03-11' } },
    ])
    await expect(page.getByRole('alert')).toHaveCount(0)
    await expect(botaoExportar(page)).toBeEnabled()
  })

  test('um único dia sai com o total no singular', async ({ page }) => {
    await prepararApi(page, massaDaExportacao())
    await abrirHistoricoCarregado(page)
    await filtrar(page, '2026-03-12', '2026-03-12')
    await expect(linhasDoHistorico(page)).toHaveCount(1)

    const { linhas } = await baixarPeloBotao(page, botaoExportar(page))

    expect(linhas).toEqual([
      CABECALHO_LISTA,
      LINHA_12_03,
      'Total do período (1 dia);;;;100,00;0,00;0,00;100,00;;;;',
    ])
  })

  test('baixa o período escolhido pelo atalho', async ({ page }) => {
    const estado = await prepararApi(page, massaDaExportacao())
    await abrirHistoricoCarregado(page)
    await page
      .getByRole('group', { name: 'Atalhos de período' })
      .getByRole('button', { name: 'Este mês' })
      .click()
    await expect(page.getByText('Carregando o histórico.')).toHaveCount(0)
    await expect(linhasDoHistorico(page)).toHaveCount(3)

    const { linhas } = await baixarPeloBotao(page, botaoExportar(page))

    expect(linhas).toEqual([
      CABECALHO_LISTA,
      LINHA_12_03,
      LINHA_11_03,
      LINHA_10_03,
      'Total do período (3 dias);;;;570,00;96,00;30,00;474,00;;;;',
    ])
    expect(estado.pedidosExportacao.at(-1).filtro).toEqual({
      dataInicial: '2026-03-01',
      dataFinal: '2026-03-31',
    })
  })

  test('sem filtro baixa todo o histórico, sem parâmetros de data', async ({ page }) => {
    const estado = await prepararApi(page, massaDaExportacao())
    await abrirHistoricoCarregado(page)
    await expect(linhasDoHistorico(page)).toHaveCount(4)

    const { linhas } = await baixarPeloBotao(page, botaoExportar(page))

    expect(linhas).toEqual([
      CABECALHO_LISTA,
      LINHA_12_03,
      LINHA_11_03,
      LINHA_10_03,
      LINHA_27_02,
      'Total do período (4 dias);;;;610,00;96,00;30,00;514,00;;;;',
    ])
    expect(estado.pedidosExportacao).toEqual([
      { rota: 'lista', filtro: { dataInicial: null, dataFinal: null } },
    ])
    // Valor recebido e troco da venda em dinheiro nunca aparecem no arquivo.
    expect(linhas.join('\n')).not.toMatch(/200,00|300,00|44,00/)
  })

  test('fica indisponível no período sem dias encerrados', async ({ page }) => {
    const estado = await prepararApi(page, massaDaExportacao())
    await abrirHistoricoCarregado(page)
    await filtrar(page, '2027-01-01', '2027-01-31')
    await expect(page.getByText('Não há dias encerrados no período escolhido.')).toBeVisible()

    await expect(botaoExportar(page)).toBeDisabled()
    await botaoExportar(page).click({ force: true })
    expect(estado.pedidosExportacao).toEqual([])
  })

  test('faz um único pedido no toque duplo e fica indisponível até o fim', async ({ page }) => {
    const segurar = portao()
    const estado = await prepararApi(page, {
      ...massaDaExportacao(),
      responderExportacao: async () => {
        await segurar.aberto
        return undefined
      },
    })
    await abrirHistoricoCarregado(page)
    const downloads = contarDownloads(page)

    await botaoExportar(page).dblclick()
    await expect(botaoExportar(page)).toBeDisabled()
    await expect(botaoExportar(page)).toHaveAttribute('aria-busy', 'true')

    const download = page.waitForEvent('download')
    segurar.liberar()
    await download
    await expect(botaoExportar(page)).toBeEnabled()
    expect(estado.pedidosExportacao).toHaveLength(1)
    expect(downloads.total).toBe(1)
  })

  for (const [nome, responder] of [
    ['do servidor', async () => falhaDoServidor(500)],
    [
      'de rede',
      async ({ rota }) => {
        await rota.abort('failed')
        return 'abortada'
      },
    ],
  ]) {
    test(`na falha ${nome} avisa, não baixa nada e deixa tentar de novo`, async ({ page }) => {
      let falhar = true
      const estado = await prepararApi(page, {
        ...massaDaExportacao(),
        responderExportacao: async (contexto) => (falhar ? responder(contexto) : undefined),
      })
      await abrirHistoricoCarregado(page)
      const downloads = contarDownloads(page)

      await botaoExportar(page).click()

      await expect(page.getByRole('alert')).toHaveText(FALHA)
      await expect(botaoExportar(page)).toBeEnabled()
      await expect(linhasDoHistorico(page)).toHaveCount(4)
      expect(downloads.total).toBe(0)

      falhar = false
      const { nome: arquivo } = await baixarPeloBotao(page, botaoExportar(page))

      expect(arquivo).toBe('caixas-bendito-fogao.csv')
      await expect(page.getByRole('alert')).toHaveCount(0)
      expect(estado.pedidosExportacao).toHaveLength(2)
    })
  }
}
