import { expect, test } from '@playwright/test'
import { prepararApi } from '../apoio.js'
import {
  CABECALHO_LISTA,
  DETALHE_11_03,
  LINHA_10_03,
  LINHA_11_03,
  LINHA_12_03,
  LINHA_27_02,
  baixarPeloBotao,
  contarDownloads,
  falhaDoServidor,
  massaDaExportacao,
} from '../apoio/exportacao.js'
import { abrirDetalheDa, valoresDoDetalhe } from '../apoio/detalhe.js'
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

/**
 * Exportação do detalhe (HU-011, cenários 7, 10 e 11 do guia rápido): download
 * com `caixa-dd-mm-aaaa.csv`, o resumo igual ao da tela, a movimentação
 * estornada com a data e a hora do estorno, o dia sem conferência e a falha
 * com o aviso dentro da janela e o botão disponível de novo.
 */
export function testesExportacaoDetalhe() {
  test('baixa o CSV do dia com o resumo e o estorno identificado', async ({ page }) => {
    const estado = await prepararApi(page, massaDaExportacao())
    await abrirHistoricoCarregado(page)
    const janela = await abrirDetalheDa(page, '11/03/2026')
    await expect(janela.getByRole('heading', { name: 'Vendas de 11/03/2026' })).toBeVisible()

    const { nome, linhas } = await baixarPeloBotao(
      page,
      janela.getByRole('button', { name: 'Exportar CSV' })
    )

    expect(nome).toBe('caixa-11-03-2026.csv')
    expect(linhas).toEqual(DETALHE_11_03)
    expect(estado.pedidosExportacao).toEqual([{ rota: 'detalhe', diaId: '22' }])
    await expect(janela.getByRole('alert')).toHaveCount(0)
    await expect(janela).toBeVisible()
  })

  test('os valores do resumo do arquivo conferem com a janela', async ({ page }) => {
    await prepararApi(page, massaDaExportacao())
    await abrirHistoricoCarregado(page)
    const janela = await abrirDetalheDa(page, '11/03/2026')
    await expect(janela.getByRole('heading', { name: 'Vendas de 11/03/2026' })).toBeVisible()

    const { linhas } = await baixarPeloBotao(
      page,
      janela.getByRole('button', { name: 'Exportar CSV' })
    )
    const tela = Object.fromEntries(await valoresDoDetalhe(janela))
    const arquivo = Object.fromEntries(linhas.slice(1, 13).map((linha) => linha.split(';')))
    const emReais = (texto) => `R$ ${texto}`

    expect(emReais(arquivo['Troco que estava na gaveta'])).toBe(tela['Troco que estava na gaveta'])
    expect(emReais(arquivo['Entradas'])).toBe(tela['Total de entradas'])
    expect(emReais(arquivo['Despesas'])).toBe(tela['Despesas'])
    expect(emReais(arquivo['Sangrias'])).toBe(tela['Sangrias'])
    expect(emReais(arquivo['Resultado do dia'])).toBe(tela['Resultado do dia'])
    expect(emReais(arquivo['Esperado em gaveta'])).toBe(tela['Esperado em gaveta'])
    expect(emReais(arquivo['Contado em gaveta'])).toBe(tela['Contado em gaveta'])
    await expect(janela.getByText('Estornada em 11/03/2026 às 14:25')).toBeVisible()
  })

  test('o dia sem conferência sai com os valores do fechamento vazios', async ({ page }) => {
    await prepararApi(page, massaDaExportacao())
    await abrirHistoricoCarregado(page)
    const janela = await abrirDetalheDa(page, '12/03/2026')
    await expect(janela.getByRole('heading', { name: 'Vendas de 12/03/2026' })).toBeVisible()

    const { nome, linhas } = await baixarPeloBotao(
      page,
      janela.getByRole('button', { name: 'Exportar CSV' })
    )

    expect(nome).toBe('caixa-12-03-2026.csv')
    expect(linhas.slice(4, 13)).toEqual([
      'Troco que estava na gaveta;',
      'Entradas;100,00',
      'Despesas;0,00',
      'Sangrias;0,00',
      'Resultado do dia;100,00',
      'Esperado em gaveta;',
      'Contado em gaveta;',
      'Diferença;',
      'Situação;Sem conferência',
    ])
    // Sem pedidos, o cabeçalho das movimentações vem logo depois da linha vazia.
    expect(linhas[13]).toBe('')
    expect(linhas[14].startsWith('Horário;Tipo;')).toBe(true)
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
    test(`na falha ${nome} avisa na janela, não baixa nada e deixa tentar de novo`, async ({
      page,
    }) => {
      let falhar = true
      const estado = await prepararApi(page, {
        ...massaDaExportacao(),
        responderExportacao: async (contexto) => (falhar ? responder(contexto) : undefined),
      })
      await abrirHistoricoCarregado(page)
      const janela = await abrirDetalheDa(page, '11/03/2026')
      await expect(janela.getByRole('heading', { name: 'Vendas de 11/03/2026' })).toBeVisible()
      const botao = janela.getByRole('button', { name: 'Exportar CSV' })
      const downloads = contarDownloads(page)
      const leiturasDoDetalhe = estado.pedidosDetalhe.length

      await botao.click()

      await expect(janela.getByRole('alert')).toHaveText(FALHA)
      await expect(botao).toBeEnabled()
      await expect(janela.getByRole('heading', { name: 'Vendas de 11/03/2026' })).toBeVisible()
      expect(downloads.total).toBe(0)
      expect(estado.pedidosDetalhe).toHaveLength(leiturasDoDetalhe)

      falhar = false
      const { nome: arquivo } = await baixarPeloBotao(page, botao)

      expect(arquivo).toBe('caixa-11-03-2026.csv')
      await expect(janela.getByRole('alert')).toHaveCount(0)
      expect(estado.pedidosExportacao).toHaveLength(2)
    })
  }
}

/** Troca `window.print` por um registro do modo marcado no body a cada chamada. */
async function registrarImpressoes(page) {
  await page.addInitScript(() => {
    window.__impressoes = []
    window.print = () => {
      window.__impressoes.push(document.body.dataset.imprimir ?? null)
    }
  })
}

const impressoes = (page) => page.evaluate(() => window.__impressoes)

/** Fim da impressão, como o navegador avisa ao fechar a janela de impressão. */
async function terminarImpressao(page) {
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  await page.emulateMedia({ media: 'screen' })
}

async function fundoDoBody(page) {
  return page.evaluate(() => {
    const estilo = getComputedStyle(document.body)
    return { cor: estilo.backgroundColor, imagem: estilo.backgroundImage }
  })
}

/**
 * Impressão (HU-011, cenários 13 a 15 do guia rápido): o modo da lista no
 * histórico e o do detalhe na janela, o papel em fundo branco sem cabeçalho,
 * abas, filtros, atalhos, botões e coluna de ações, a estornada identificada
 * por texto, `Imprimir` indisponível no período vazio e a tela como estava
 * depois do `afterprint`.
 */
export function testesImpressao() {
  test('imprime a lista com os totais e a tabela, sem navegação nem botões', async ({ page }) => {
    await registrarImpressoes(page)
    await prepararApi(page, massaDaExportacao())
    await abrirHistoricoCarregado(page)
    await filtrar(page, '2026-03-10', '2026-03-11')
    const historico = page.getByRole('region', { name: 'Histórico de dias encerrados' })

    await historico.getByRole('button', { name: 'Imprimir' }).click()

    expect(await impressoes(page)).toEqual(['lista'])
    await page.emulateMedia({ media: 'print' })
    expect(await fundoDoBody(page)).toEqual({ cor: 'rgb(255, 255, 255)', imagem: 'none' })
    await expect(page.locator('header.cabecalho')).toBeHidden()
    await expect(page.getByRole('navigation', { name: 'Seções' })).toBeHidden()
    await expect(page.getByRole('group', { name: 'Filtro por período' })).toBeHidden()
    await expect(page.getByRole('group', { name: 'Atalhos de período' })).toBeHidden()
    await expect(page.getByRole('button')).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Totais do período escolhido' })).toBeVisible()
    await expect(page.getByRole('table')).toBeVisible()
    await expect(linhasDoHistorico(page)).toHaveCount(2)
    for (const celula of await page.locator('table .acao').all()) {
      await expect(celula).toBeHidden()
    }

    await terminarImpressao(page)
    await expect(page.locator('body')).not.toHaveAttribute('data-imprimir')
    await expect(page.locator('header.cabecalho')).toBeVisible()
    await expect(page.getByRole('group', { name: 'Filtro por período' })).toBeVisible()
    await expect(historico.getByRole('button', { name: 'Imprimir' })).toBeEnabled()
    await expect(page.getByRole('table').getByRole('button', { name: 'Ver detalhes' })).toHaveCount(
      2
    )
    await expect(page.getByLabel('De', { exact: true })).toHaveValue('2026-03-10')
  })

  test('imprime só o detalhe, com a estornada identificada por texto', async ({ page }) => {
    await registrarImpressoes(page)
    await prepararApi(page, massaDaExportacao())
    await abrirHistoricoCarregado(page)
    const janela = await abrirDetalheDa(page, '11/03/2026')
    await expect(janela.getByRole('heading', { name: 'Vendas de 11/03/2026' })).toBeVisible()

    await janela.getByRole('button', { name: 'Imprimir' }).click()

    expect(await impressoes(page)).toEqual(['detalhe'])
    await page.emulateMedia({ media: 'print' })
    expect(await fundoDoBody(page)).toEqual({ cor: 'rgb(255, 255, 255)', imagem: 'none' })
    await expect(page.locator('header.cabecalho')).toBeHidden()
    await expect(page.getByRole('region', { name: /^Totais/ })).toBeHidden()
    await expect(page.locator('table.tabela')).toBeHidden()
    await expect(page.locator('.historico-topo')).toBeHidden()
    await expect(page.locator('button:visible')).toHaveCount(0)
    await expect(janela).toBeVisible()
    await expect(janela.getByRole('heading', { name: 'Vendas de 11/03/2026' })).toBeVisible()
    await expect(janela.locator('.etiqueta.estorno', { hasText: 'Estornada' })).toBeVisible()
    await expect(janela.getByText('Estornada em 11/03/2026 às 14:25')).toBeVisible()

    await terminarImpressao(page)
    await expect(page.locator('body')).not.toHaveAttribute('data-imprimir')
    await expect(janela.getByRole('button', { name: 'Imprimir' })).toBeVisible()
    await expect(janela.getByRole('button', { name: 'Voltar ao histórico' })).toBeVisible()
  })

  test('Imprimir fica indisponível no período sem dias encerrados', async ({ page }) => {
    await registrarImpressoes(page)
    await prepararApi(page, massaDaExportacao())
    await abrirHistoricoCarregado(page)
    await filtrar(page, '2027-01-01', '2027-01-31')
    await expect(page.getByText('Não há dias encerrados no período escolhido.')).toBeVisible()

    const botao = page.getByRole('button', { name: 'Imprimir' })
    await expect(botao).toBeDisabled()
    await botao.click({ force: true })
    expect(await impressoes(page)).toEqual([])
  })
}
