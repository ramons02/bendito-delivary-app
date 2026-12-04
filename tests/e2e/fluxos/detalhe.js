import { expect, test } from '@playwright/test'
import { abrirTelaDoDia, criarDia, prepararApi } from '../apoio.js'
import { fecharCaixa } from '../apoio/fechamento.js'
import {
  abrirDetalheDa,
  diasSemLancamentos,
  janelaCabeNaTela,
  janelaDoDetalhe,
  massaDoDetalhe,
  semRolagemHorizontal,
  valoresDoDetalhe,
  valoresDoCenario1,
  verDetalhesDa,
} from '../apoio/detalhe.js'
import { abrirHistoricoCarregado, linhasDoHistorico, portao } from '../apoio/historico.js'

const CARREGANDO = 'Carregando o detalhe do dia.'
const FALHA = 'Não foi possível carregar o detalhe do dia.'

function falhaSimulada(status) {
  return {
    status,
    contentType: 'application/json',
    body: JSON.stringify({ message: 'Erro interno.', status }),
  }
}

function recusa(mensagem, status) {
  return {
    status,
    contentType: 'application/json',
    body: JSON.stringify({ sucesso: false, mensagem, dados: null, erros: [mensagem] }),
  }
}

/** Posição de rolagem vertical da página. */
function rolagemDaPagina(page) {
  return page.evaluate(() => document.scrollingElement.scrollTop)
}

/** Confere que a janela é legível e rolável na largura da tela, sem rolar a página de lado. */
async function conferirLegivel(page, janela) {
  await janelaCabeNaTela(page, janela)
  await semRolagemHorizontal(page)
  const voltar = janela.getByRole('button', { name: 'Voltar ao histórico' })
  await voltar.scrollIntoViewIfNeeded()
  await expect(voltar).toBeInViewport()
}

/**
 * Detalhe de um dia encerrado (HU-010, cenários 1 a 7 do guia rápido): os
 * valores e a etiqueta de sobra, falta, exato e sem conferência, nenhuma ação
 * de escrita, a volta ao histórico no mesmo ponto pelo botão e pela tecla Esc,
 * o carregamento, a falha, as recusas e as respostas fora de ordem.
 */
export function testesDetalheFechamento({ celular = false } = {}) {
  test('mostra os nove valores e a etiqueta do dia com sobra', async ({ page }) => {
    const estado = await prepararApi(page, massaDoDetalhe())
    await abrirHistoricoCarregado(page)

    const janela = await abrirDetalheDa(page, '01/12/2026')

    await expect(janela).toHaveAttribute('aria-modal', 'true')
    await expect(janela.getByRole('heading', { name: 'Vendas de 01/12/2026' })).toBeVisible()
    await expect(janela.getByText('Dia iniciado às 08:15 e fechado às 22:40')).toBeVisible()
    await expect(janela.getByText('Sobra de R$ 5,00')).toBeVisible()
    expect(await valoresDoDetalhe(janela)).toEqual(valoresDoCenario1())
    expect(estado.pedidosDetalhe).toContain('17')
    if (celular) await conferirLegivel(page, janela)
    else await semRolagemHorizontal(page)
  })

  test('identifica a falta e o exato', async ({ page }) => {
    await prepararApi(page, massaDoDetalhe())
    await abrirHistoricoCarregado(page)

    let janela = await abrirDetalheDa(page, '30/11/2026')
    await expect(janela.getByText('Falta de R$ 5,00')).toBeVisible()
    expect(await valoresDoDetalhe(janela)).toEqual(valoresDoCenario1({ contado: 'R$ 100,00' }))
    await janela.getByRole('button', { name: 'Voltar ao histórico' }).click()

    janela = await abrirDetalheDa(page, '29/11/2026')
    await expect(janela.getByText('Exato', { exact: true })).toBeVisible()
    expect(await valoresDoDetalhe(janela)).toEqual(
      valoresDoCenario1({ troco: 'R$ 0,00', esperado: 'R$ 55,00', contado: 'R$ 55,00' })
    )
  })

  test('o dia sem conferência mostra Não registrado e Sem conferência', async ({ page }) => {
    await prepararApi(page, massaDoDetalhe())
    await abrirHistoricoCarregado(page)

    const janela = await abrirDetalheDa(page, '27/11/2026')

    await expect(janela.getByText('Dia iniciado às 19:40 e fechado às 00:30')).toBeVisible()
    await expect(janela.getByText('Sem conferência')).toBeVisible()
    expect(await valoresDoDetalhe(janela)).toEqual(
      valoresDoCenario1({
        troco: 'Não registrado',
        esperado: 'Não registrado',
        contado: 'Não registrado',
      })
    )
    if (celular) await conferirLegivel(page, janela)
  })

  test('não oferece nenhuma ação de escrita', async ({ page }) => {
    await prepararApi(page, massaDoDetalhe())
    await abrirHistoricoCarregado(page)

    const janela = await abrirDetalheDa(page, '01/12/2026')
    await expect(janela.getByRole('heading', { name: 'Vendas de 01/12/2026' })).toBeVisible()

    await expect(janela.getByRole('button')).toHaveText([
      'Voltar ao histórico',
      'Exportar CSV',
      'Imprimir',
    ])
    for (const nome of ['Estornar', 'Cancelar', 'Reabrir', 'Reimprimir', 'WhatsApp']) {
      await expect(janela.getByRole('button', { name: nome })).toHaveCount(0)
    }
    await expect(janela.locator('form, input, select, textarea')).toHaveCount(0)
    await expect(janela).not.toContainText(/[‒-―]/)
  })

  test('volta ao histórico no mesmo ponto pelo botão e pela tecla Esc', async ({ page }) => {
    const estado = await prepararApi(page, massaDoDetalhe({ encerrados: diasSemLancamentos(30) }))
    await abrirHistoricoCarregado(page)
    await page.getByLabel('De', { exact: true }).fill('2026-10-05')
    await expect(linhasDoHistorico(page)).toHaveCount(30)
    const totais = page.getByRole('region', { name: 'Totais do período escolhido' })
    const totaisAntes = await totais.textContent()

    const origem = verDetalhesDa(page, '15/10/2026')
    await origem.scrollIntoViewIfNeeded()
    const rolagemAntes = await rolagemDaPagina(page)
    expect(rolagemAntes).toBeGreaterThan(0)
    const pedidosAntes = estado.pedidosHistorico.length

    for (const fechar of ['botao', 'esc']) {
      await origem.click()
      const janela = janelaDoDetalhe(page)
      const titulo = janela.getByRole('heading', { name: 'Vendas de 15/10/2026' })
      await expect(titulo).toBeFocused()
      for (let i = 0; i < 3; i += 1) {
        await page.keyboard.press('Tab')
        expect(await janela.evaluate((el) => el.contains(document.activeElement))).toBe(true)
      }
      await page.keyboard.press('Shift+Tab')
      expect(await janela.evaluate((el) => el.contains(document.activeElement))).toBe(true)

      if (fechar === 'botao')
        await janela.getByRole('button', { name: 'Voltar ao histórico' }).click()
      else await page.keyboard.press('Escape')

      await expect(janela).toHaveCount(0)
      await expect(origem).toBeFocused()
      await expect(page.getByLabel('De', { exact: true })).toHaveValue('2026-10-05')
      await expect(linhasDoHistorico(page)).toHaveCount(30)
      expect(await totais.textContent()).toBe(totaisAntes)
      expect(await rolagemDaPagina(page)).toBe(rolagemAntes)
      expect(estado.pedidosHistorico.length).toBe(pedidosAntes)
    }
  })

  test('mostra o carregamento sem zeros e a falha com Tentar de novo', async ({ page }) => {
    // O modo vale para todos os pedidos até o teste trocá-lo, porque o modo
    // estrito do React em desenvolvimento repete o pedido da abertura.
    let modo = 'segura'
    let segura = portao()
    await prepararApi(page, {
      ...massaDoDetalhe(),
      responderDetalhe: async ({ rota }) => {
        if (modo === 'segura') {
          await segura.aberto
          return falhaSimulada(500)
        }
        if (modo === 'rede') {
          await rota.abort('failed')
          return 'abortada'
        }
        return undefined
      },
    })
    await abrirHistoricoCarregado(page)

    const janela = await abrirDetalheDa(page, '01/12/2026')
    await expect(janela.getByRole('status')).toHaveText(CARREGANDO)
    await expect(janela).not.toContainText(/R\$|0,00/)

    segura.liberar()
    await expect(janela.getByRole('alert')).toHaveText(FALHA)
    await expect(janela.getByRole('status')).toHaveCount(0)
    await expect(janela).not.toContainText(/R\$/)
    const tentar = janela.getByRole('button', { name: 'Tentar de novo' })

    segura = portao()
    await tentar.click()
    await expect(tentar).toBeDisabled()
    segura.liberar()
    await expect(tentar).toBeEnabled()
    await expect(janela.getByRole('alert')).toHaveText(FALHA)

    modo = 'rede'
    await tentar.click()
    await expect(tentar).toBeEnabled()
    await expect(janela.getByRole('alert')).toHaveText(FALHA)

    modo = 'normal'
    await tentar.click()
    await expect(janela.getByRole('heading', { name: 'Vendas de 01/12/2026' })).toBeVisible()
    await expect(janela.getByRole('alert')).toHaveCount(0)
    expect(await valoresDoDetalhe(janela)).toEqual(valoresDoCenario1())
  })

  for (const [status, mensagem] of [
    [404, 'Dia não encontrado.'],
    [422, 'Este dia ainda não foi encerrado.'],
  ]) {
    test(`no ${status} mostra a mensagem recebida só com Voltar ao histórico`, async ({ page }) => {
      await prepararApi(page, {
        ...massaDoDetalhe(),
        responderDetalhe: async () => recusa(mensagem, status),
      })
      await abrirHistoricoCarregado(page)

      const janela = await abrirDetalheDa(page, '01/12/2026')

      await expect(janela.getByRole('alert')).toHaveText(mensagem)
      await expect(janela.getByRole('button')).toHaveText(['Voltar ao histórico'])
      await janela.getByRole('button', { name: 'Voltar ao histórico' }).click()
      await expect(janela).toHaveCount(0)
      await expect(verDetalhesDa(page, '01/12/2026')).toBeFocused()
    })
  }

  test('mostra só o dia aberto por último quando a resposta anterior chega depois', async ({
    page,
  }) => {
    const antigo = portao()
    await prepararApi(page, {
      ...massaDoDetalhe(),
      responderDetalhe: async ({ diaId }) => {
        if (diaId === '17') await antigo.aberto
        return undefined
      },
    })
    await abrirHistoricoCarregado(page)

    let janela = await abrirDetalheDa(page, '01/12/2026')
    await expect(janela.getByRole('status')).toHaveText(CARREGANDO)
    await page.keyboard.press('Escape')
    await expect(janela).toHaveCount(0)

    janela = await abrirDetalheDa(page, '30/11/2026')
    await expect(janela.getByRole('heading', { name: 'Vendas de 30/11/2026' })).toBeVisible()

    const respostaAntiga = page.waitForResponse((resposta) =>
      resposta.url().endsWith('/api/v1/dias/17/detalhe')
    )
    antigo.liberar()
    await respostaAntiga
    await expect(janela.getByRole('heading', { name: /^Vendas de/ })).toHaveText(
      'Vendas de 30/11/2026'
    )
    await expect(janela.getByText('Falta de R$ 5,00')).toBeVisible()
  })
}

/** Seção das movimentações dentro da janela do detalhe. */
function movimentacoesDoDetalhe(page) {
  return janelaDoDetalhe(page).getByRole('region', { name: 'Movimentações do dia' })
}

/**
 * Movimentações do dia encerrado no detalhe (HU-010, cenários 9 e 10 do guia
 * rápido): a venda estornada marcada com a data e a hora do estorno, fora do
 * total de entradas, o recebido e o troco da venda em dinheiro, nenhum
 * Estornar e o dia encerrado sem lançamentos.
 */
export function testesDetalheMovimentacoes({ celular = false } = {}) {
  test('mostra a venda estornada marcada, fora dos totais e sem Estornar', async ({ page }) => {
    const diaId = 17
    await prepararApi(page, {
      dia: criarDia({ id: diaId, totalLancamentos: 3 }),
      instanteDoEstorno: '2026-12-03T00:15:30-03:00',
      vendas: [
        {
          id: 4800,
          diaId,
          valor: '80.00',
          canal: 'WHATSAPP_BALCAO',
          formaPagamento: 'DINHEIRO',
          valorRecebido: '100.00',
          troco: '20.00',
          registradoEm: '2026-12-02T11:00:00-03:00',
        },
        {
          id: 4801,
          diaId,
          valor: '40.00',
          canal: 'IFOOD',
          formaPagamento: 'PIX',
          registradoEm: '2026-12-02T11:30:00-03:00',
        },
      ],
      saidas: [
        {
          id: 9800,
          diaId,
          valor: '15.00',
          categoria: 'PAGAMENTO_MOTOBOY',
          origemRecurso: 'GAVETA',
          registradoEm: '2026-12-02T12:00:00-03:00',
        },
      ],
    })
    await abrirTelaDoDia(page)

    // Estorna a venda em PIX pela tela do dia e encerra o caixa com o dinheiro exato.
    const pix = page
      .getByRole('region', { name: 'Movimentações do dia' })
      .locator('li[data-id="4801"]')
    await pix.getByRole('button', { name: 'Estornar' }).click()
    await pix.getByRole('button', { name: 'Confirmar estorno' }).click()
    await expect(pix).toContainText('Estornada em 03/12/2026 às 00:15')
    await fecharCaixa(page, { contado: '65,00' })
    await expect(page.getByText('Caixa encerrado. O novo dia já está em andamento.')).toBeVisible()

    await page.getByRole('button', { name: 'Histórico' }).click()
    await expect(page.getByText('Carregando o histórico.')).toHaveCount(0)
    const janela = await abrirDetalheDa(page, '02/12/2026')
    await expect(janela.getByText('Exato', { exact: true })).toBeVisible()

    const secao = movimentacoesDoDetalhe(page)
    const linhas = secao.getByRole('listitem')
    await expect(linhas).toHaveCount(3)
    await expect(linhas.nth(0)).toContainText('Pagamento de Motoboy · Dinheiro da gaveta')
    await expect(linhas.nth(1)).toContainText('iFood · PIX')
    await expect(linhas.nth(1)).toContainText('Estornada em 03/12/2026 às 00:15')
    await expect(linhas.nth(1).getByText('Estornada', { exact: true })).toBeVisible()
    await expect(linhas.nth(2)).toContainText('Recebido R$ 100,00, troco R$ 20,00')
    await expect(linhas.nth(0)).not.toContainText('Estornada')
    await expect(linhas.nth(2)).not.toContainText('Estornada')
    await expect(secao.getByRole('button')).toHaveCount(0)
    await expect(janela.getByRole('button', { name: 'Estornar' })).toHaveCount(0)

    const valores = Object.fromEntries(await valoresDoDetalhe(janela))
    expect(valores['Total de entradas']).toBe('R$ 80,00')
    expect(valores['Vendas em dinheiro']).toBe('R$ 80,00')
    expect(valores['Recebimentos digitais']).toBe('R$ 0,00')
    expect(valores['Esperado em gaveta']).toBe('R$ 65,00')

    if (celular) {
      await linhas.nth(2).scrollIntoViewIfNeeded()
      await expect(linhas.nth(2)).toBeInViewport()
      await janelaCabeNaTela(page, janela)
    }
    await semRolagemHorizontal(page)
  })

  test('o dia encerrado sem lançamentos mostra a mensagem e os totais zerados', async ({
    page,
  }) => {
    await prepararApi(page, {
      dia: criarDia({ id: 18 }),
      encerrados: diasSemLancamentos(1),
    })
    await abrirHistoricoCarregado(page)

    const janela = await abrirDetalheDa(page, '01/10/2026')

    const secao = movimentacoesDoDetalhe(page)
    await expect(secao.getByText('Ainda não houve lançamentos neste dia.')).toBeVisible()
    await expect(secao.getByRole('listitem')).toHaveCount(0)
    const valores = Object.fromEntries(await valoresDoDetalhe(janela))
    for (const rotulo of [
      'Vendas em dinheiro',
      'Recebimentos digitais',
      'Total de entradas',
      'Despesas',
      'Sangrias',
      'Resultado do dia',
    ]) {
      expect(valores[rotulo]).toBe('R$ 0,00')
    }
  })
}
