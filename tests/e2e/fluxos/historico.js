import { expect, test } from '@playwright/test'
import { confirmarVenda, criarDia, prepararApi, preencherVenda } from '../apoio.js'
import { fecharCaixa } from '../apoio/fechamento.js'
import {
  MASSA_PADRAO,
  abrirHistorico,
  abrirHistoricoCarregado,
  celulasDaLinha,
  conferirTotais,
  diaEncerrado,
  linhasDoHistorico,
  portao,
} from '../apoio/historico.js'

const FALHA = 'Não foi possível carregar o histórico.'
const CARREGANDO = 'Carregando o histórico.'
const TOTAIS_TUDO = 'Totais de todo o histórico'

const TOTAIS_DA_MASSA = [
  ['Dias', '4'],
  ['Entradas', 'R$ 1.552,50'],
  ['Despesas', 'R$ 335,50'],
  ['Sangrias', 'R$ 50,00'],
  ['Resultado', 'R$ 1.217,00'],
]

const TOTAIS_ZERADOS = [
  ['Dias', '0'],
  ['Entradas', 'R$ 0,00'],
  ['Despesas', 'R$ 0,00'],
  ['Sangrias', 'R$ 0,00'],
  ['Resultado', 'R$ 0,00'],
]

const ACOES_DE_ESCRITA =
  /lançar|registrar|alterar|editar|estornar|cancelar|reabrir|excluir|fechar|confirmar/i

function falhaSimulada(status) {
  return {
    status,
    contentType: 'application/json',
    body: JSON.stringify({ message: 'Erro interno.', status }),
  }
}

/** A página não rola na horizontal, mesmo com a tabela larga. */
async function semRolagemHorizontal(page) {
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  )
  expect(sobra).toBeLessThanOrEqual(0)
}

/**
 * Lista do histórico de dias encerrados (HU-009, cenários 1 a 6 e 13 do guia
 * rápido): ordem, colunas, diferença, totais de todo o histórico, dia em
 * andamento fora, dia recém-encerrado no topo, carregamento, falha e somente
 * leitura.
 */
export function testesHistoricoLista() {
  test('histórico vazio mostra a mensagem e os totais zerados', async ({ page }) => {
    await prepararApi(page)
    await abrirHistoricoCarregado(page)

    await expect(page.getByText('O histórico ainda está vazio.')).toBeVisible()
    await expect(page.getByRole('table')).toHaveCount(0)
    await conferirTotais(page, TOTAIS_TUDO, TOTAIS_ZERADOS)
    await semRolagemHorizontal(page)
  })

  test('lista do mais recente para o mais antigo com as colunas da HU-009', async ({ page }) => {
    const estado = await prepararApi(page, {
      dia: criarDia({ id: 18 }),
      encerrados: MASSA_PADRAO,
    })
    await abrirHistoricoCarregado(page)

    const tabela = page.getByRole('table')
    await expect(tabela.getByRole('columnheader')).toHaveText([
      'Data',
      'Início',
      'Fechamento',
      'Lançamentos',
      'Entradas',
      'Despesas',
      'Resultado do dia',
      'Diferença do caixa',
    ])
    const linhas = linhasDoHistorico(page)
    await expect(linhas).toHaveCount(4)
    await expect(linhas.locator('td:first-child')).toHaveText([
      '30/11/2026',
      '29/11/2026',
      '28/11/2026',
      '20/11/2026',
    ])
    expect(await celulasDaLinha(linhas.nth(0))).toEqual([
      '30/11/2026',
      '08:15',
      '23:48',
      '12',
      'R$ 842,50',
      'R$ 120,00',
      'R$ 722,50',
      'Sobra de R$ 5,00',
    ])
    const diaDepoisDaMeiaNoite = await celulasDaLinha(linhas.nth(2))
    expect(diaDepoisDaMeiaNoite.slice(0, 3)).toEqual(['28/11/2026', '19:40', '00:30'])
    expect(diaDepoisDaMeiaNoite[6]).toBe('-R$ 50,00')
    expect(estado.pedidosHistorico).toContainEqual({ dataInicial: null, dataFinal: null })
    await semRolagemHorizontal(page)
  })

  test('identifica sobra, falta, exato e sem conferência', async ({ page }) => {
    await prepararApi(page, { dia: criarDia({ id: 18 }), encerrados: MASSA_PADRAO })
    await abrirHistoricoCarregado(page)

    await expect(linhasDoHistorico(page).locator('td:nth-child(8)')).toHaveText([
      'Sobra de R$ 5,00',
      'Falta de R$ 3,00',
      'Sem conferência',
      'Exato',
    ])
  })

  test('mostra os totais de todo o histórico, com o dia sem conferência', async ({ page }) => {
    await prepararApi(page, { dia: criarDia({ id: 18 }), encerrados: MASSA_PADRAO })
    await abrirHistoricoCarregado(page)

    await conferirTotais(page, TOTAIS_TUDO, TOTAIS_DA_MASSA)
  })

  test('mostra o resultado negativo do período com o sinal', async ({ page }) => {
    await prepararApi(page, {
      dia: criarDia({ id: 18 }),
      encerrados: [MASSA_PADRAO[1]],
    })
    await abrirHistoricoCarregado(page)

    await conferirTotais(page, TOTAIS_TUDO, [
      ['Dias', '1'],
      ['Entradas', 'R$ 70,00'],
      ['Despesas', 'R$ 120,00'],
      ['Sangrias', 'R$ 0,00'],
      ['Resultado', '-R$ 50,00'],
    ])
  })

  test('o dia em andamento fica fora e o recém-encerrado aparece no topo ao voltar à aba', async ({
    page,
  }) => {
    const estado = await prepararApi(page, {
      dia: criarDia({ id: 18 }),
      encerrados: MASSA_PADRAO,
    })
    await abrirHistorico(page)
    await expect(linhasDoHistorico(page)).toHaveCount(4)
    await page.getByRole('button', { name: 'Vendas do dia' }).click()

    await preencherVenda(page, { valor: '50,00' })
    await confirmarVenda(page)
    await expect(page.getByText('1 lançamento no dia')).toBeVisible()

    await page.getByRole('button', { name: 'Histórico' }).click()
    await expect(linhasDoHistorico(page)).toHaveCount(4)
    await expect(page.getByRole('table')).not.toContainText('02/12/2026')
    await conferirTotais(page, TOTAIS_TUDO, TOTAIS_DA_MASSA)

    await page.getByRole('button', { name: 'Vendas do dia' }).click()
    await fecharCaixa(page, { contado: '0,00' })
    await expect(page.getByText('Caixa encerrado. O novo dia já está em andamento.')).toBeVisible()
    const pedidosAntes = estado.pedidosHistorico.length

    await page.getByRole('button', { name: 'Histórico' }).click()

    await expect(linhasDoHistorico(page)).toHaveCount(5)
    expect(await celulasDaLinha(linhasDoHistorico(page).first())).toEqual([
      '02/12/2026',
      '08:15',
      '23:48',
      '1',
      'R$ 50,00',
      'R$ 0,00',
      'R$ 50,00',
      'Exato',
    ])
    await conferirTotais(page, TOTAIS_TUDO, [
      ['Dias', '5'],
      ['Entradas', 'R$ 1.602,50'],
      ['Despesas', 'R$ 335,50'],
      ['Sangrias', 'R$ 50,00'],
      ['Resultado', 'R$ 1.267,00'],
    ])
    expect(estado.pedidosHistorico.length).toBeGreaterThan(pedidosAntes)
  })

  test('mostra o carregamento sem zeros nem lista enquanto a resposta não chega', async ({
    page,
  }) => {
    const espera = portao()
    await prepararApi(page, {
      dia: criarDia({ id: 18 }),
      encerrados: MASSA_PADRAO,
      responderHistorico: async () => {
        await espera.aberto
        return undefined
      },
    })
    await abrirHistorico(page)

    const historico = page.getByRole('region', { name: 'Histórico de dias encerrados' })
    await expect(historico.getByRole('status')).toHaveText(CARREGANDO)
    await expect(historico.getByText(/R\$/)).toHaveCount(0)
    await expect(page.getByRole('table')).toHaveCount(0)

    espera.liberar()
    await expect(linhasDoHistorico(page)).toHaveCount(4)
    await expect(page.getByText(CARREGANDO)).toHaveCount(0)
  })

  test('na falha avisa sem lista nem totais, sem mover o foco, e tenta de novo', async ({
    page,
  }) => {
    // O modo vale para todos os pedidos até o teste trocá-lo, porque o modo
    // estrito do React em desenvolvimento repete o pedido da abertura.
    let modo = '500'
    const segura = portao()
    await prepararApi(page, {
      dia: criarDia({ id: 18 }),
      encerrados: MASSA_PADRAO,
      responderHistorico: async ({ rota }) => {
        if (modo === '500') return falhaSimulada(500)
        if (modo === '400') return falhaSimulada(400)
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
    await abrirHistorico(page)
    const abaHistorico = page.getByRole('button', { name: 'Histórico' })

    await expect(page.getByRole('alert')).toHaveText(FALHA)
    await expect(abaHistorico).toBeFocused()
    await expect(page.getByRole('table')).toHaveCount(0)
    await expect(page.getByRole('region', { name: /^Totais/ })).toHaveCount(0)
    const tentar = page.getByRole('button', { name: 'Tentar de novo' })

    // A nova tentativa segura a resposta: o botão fica desabilitado até ela voltar.
    modo = 'segura'
    await tentar.click()
    await expect(tentar).toBeDisabled()
    segura.liberar()
    await expect(tentar).toBeEnabled()
    await expect(page.getByRole('alert')).toHaveText(FALHA)

    // Falha de rede.
    modo = 'rede'
    await tentar.click()
    await expect(tentar).toBeEnabled()
    await expect(page.getByRole('alert')).toHaveText(FALHA)
    await expect(page.getByRole('table')).toHaveCount(0)

    // Recusa 400 também é falha de carregamento.
    modo = '400'
    await tentar.click()
    await expect(tentar).toBeEnabled()
    await expect(page.getByRole('alert')).toHaveText(FALHA)

    modo = 'normal'
    await tentar.click()
    await expect(linhasDoHistorico(page)).toHaveCount(4)
    await expect(page.getByRole('alert')).toHaveCount(0)
    await conferirTotais(page, TOTAIS_TUDO, TOTAIS_DA_MASSA)
  })

  test('não oferece ação de lançar, alterar, estornar, cancelar ou reabrir', async ({ page }) => {
    await prepararApi(page, { dia: criarDia({ id: 18 }), encerrados: MASSA_PADRAO })
    await abrirHistoricoCarregado(page)
    await expect(linhasDoHistorico(page)).toHaveCount(4)

    const historico = page.getByRole('region', { name: 'Histórico de dias encerrados' })
    await expect(historico.getByRole('button', { name: ACOES_DE_ESCRITA })).toHaveCount(0)
    // O único botão das linhas é Ver detalhes, que só abre a consulta (HU-010).
    await expect(page.getByRole('table').getByRole('button')).toHaveText(
      Array(4).fill('Ver detalhes')
    )
    // Os únicos campos são as datas do filtro, que não alteram nenhum dia.
    await expect(historico.locator('input:not([type="date"]), textarea, select')).toHaveCount(0)
    await expect(historico).not.toContainText(/[‒–—―]/)
  })
}

/**
 * Muitos dias em largura de celular (cenário 14): a lista traz todos, os totais
 * saem exatos, a tabela rola dentro do cartão e a página não rola na
 * horizontal.
 */
export function testesHistoricoMuitosDias() {
  test('com 400 dias a lista traz todos, os totais saem exatos e a tabela rola no cartão', async ({
    page,
  }) => {
    const encerrados = Array.from({ length: 400 }, (_, i) => {
      const data = new Date(Date.UTC(2025, 10, 1 + i)).toISOString().slice(0, 10)
      return diaEncerrado({
        id: 1000 + i,
        dataInicio: data,
        horaInicio: '08:00:00',
        encerradoEm: `${data}T22:00:00-03:00`,
        totalLancamentos: 1,
        totalEntradas: '99999.99',
        totalDespesas: '0.00',
        totalSangrias: '0.00',
        resultado: '99999.99',
        diferenca: '0.00',
        situacao: 'EXATO',
      })
    })
    await prepararApi(page, { dia: criarDia({ id: 2000 }), encerrados })
    await abrirHistoricoCarregado(page)

    await expect(linhasDoHistorico(page)).toHaveCount(400)
    await conferirTotais(page, TOTAIS_TUDO, [
      ['Dias', '400'],
      ['Entradas', 'R$ 39.999.996,00'],
      ['Despesas', 'R$ 0,00'],
      ['Sangrias', 'R$ 0,00'],
      ['Resultado', 'R$ 39.999.996,00'],
    ])
    const rolagem = page.locator('.tabela-rolagem')
    const larguras = await rolagem.evaluate((el) => ({
      conteudo: el.scrollWidth,
      visivel: el.clientWidth,
    }))
    expect(larguras.conteudo).toBeGreaterThan(larguras.visivel)
    await semRolagemHorizontal(page)
  })
}

const TOTAIS_PERIODO = 'Totais do período escolhido'

/** Datas preenchidas do último pedido do histórico, como chegaram ao servidor. */
function ultimoPedido(estado) {
  const filtro = estado.pedidosHistorico[estado.pedidosHistorico.length - 1]
  return Object.fromEntries(Object.entries(filtro).filter(([, valor]) => valor !== null))
}

async function preencherPeriodo(page, { de, ate } = {}) {
  if (de !== undefined) await page.getByLabel('De', { exact: true }).fill(de)
  if (ate !== undefined) await page.getByLabel('Até', { exact: true }).fill(ate)
}

async function datasDasLinhas(page) {
  return linhasDoHistorico(page).locator('td:first-child')
}

/** Cada elemento cabe na largura da janela. */
async function cabeNaTela(page, locator) {
  const largura = page.viewportSize().width
  const caixa = await locator.boundingBox()
  expect(caixa.x).toBeGreaterThanOrEqual(0)
  expect(caixa.x + caixa.width).toBeLessThanOrEqual(largura)
}

/**
 * Filtro por período (HU-009, cenários 7 a 10 e 12 do guia rápido): as duas
 * datas, uma data só, limpar o filtro, período sem dias, datas invertidas,
 * filtro pela data de início, respostas fora de ordem e troca de aba.
 */
export function testesHistoricoFiltro({ celular = false } = {}) {
  test('filtra pelas duas datas com os totais do período escolhido', async ({ page }) => {
    const estado = await prepararApi(page, {
      dia: criarDia({ id: 18 }),
      encerrados: MASSA_PADRAO,
    })
    await abrirHistoricoCarregado(page)

    await preencherPeriodo(page, { de: '2026-11-29', ate: '2026-11-30' })

    await expect(await datasDasLinhas(page)).toHaveText(['30/11/2026', '29/11/2026'])
    expect(ultimoPedido(estado)).toEqual({ dataInicial: '2026-11-29', dataFinal: '2026-11-30' })
    await conferirTotais(page, TOTAIS_PERIODO, [
      ['Dias', '2'],
      ['Entradas', 'R$ 1.452,50'],
      ['Despesas', 'R$ 215,50'],
      ['Sangrias', 'R$ 50,00'],
      ['Resultado', 'R$ 1.237,00'],
    ])
    if (celular) {
      await cabeNaTela(page, page.getByLabel('De', { exact: true }))
      await cabeNaTela(page, page.getByLabel('Até', { exact: true }))
      await cabeNaTela(page, page.getByRole('button', { name: 'Limpar filtro' }))
    }
    await semRolagemHorizontal(page)
  })

  test('uma data só deixa o período aberto e Limpar filtro volta a todo o histórico', async ({
    page,
  }) => {
    const estado = await prepararApi(page, {
      dia: criarDia({ id: 18 }),
      encerrados: MASSA_PADRAO,
    })
    await abrirHistoricoCarregado(page)
    await expect(page.getByRole('button', { name: 'Limpar filtro' })).toHaveCount(0)

    await preencherPeriodo(page, { de: '2026-11-29' })
    await expect(await datasDasLinhas(page)).toHaveText(['30/11/2026', '29/11/2026'])
    expect(ultimoPedido(estado)).toEqual({ dataInicial: '2026-11-29' })

    await page.getByRole('button', { name: 'Limpar filtro' }).click()
    await expect(page.getByLabel('De', { exact: true })).toHaveValue('')
    await expect(page.getByLabel('Até', { exact: true })).toHaveValue('')
    await expect(page.getByRole('button', { name: 'Limpar filtro' })).toHaveCount(0)
    await expect(linhasDoHistorico(page)).toHaveCount(4)
    await conferirTotais(page, TOTAIS_TUDO, TOTAIS_DA_MASSA)
    expect(ultimoPedido(estado)).toEqual({})

    await preencherPeriodo(page, { ate: '2026-11-28' })
    await expect(await datasDasLinhas(page)).toHaveText(['28/11/2026', '20/11/2026'])
    expect(ultimoPedido(estado)).toEqual({ dataFinal: '2026-11-28' })
  })

  test('período sem dias e datas invertidas mostram a mensagem e os totais zerados', async ({
    page,
  }) => {
    await prepararApi(page, { dia: criarDia({ id: 18 }), encerrados: MASSA_PADRAO })
    await abrirHistoricoCarregado(page)

    await preencherPeriodo(page, { de: '2026-10-01', ate: '2026-10-31' })
    await expect(page.getByText('Não há dias encerrados no período escolhido.')).toBeVisible()
    await conferirTotais(page, TOTAIS_PERIODO, TOTAIS_ZERADOS)

    await preencherPeriodo(page, { de: '2026-11-30', ate: '2026-11-20' })
    await expect(page.getByText('Não há dias encerrados no período escolhido.')).toBeVisible()
    await expect(page.getByRole('table')).toHaveCount(0)
    await conferirTotais(page, TOTAIS_PERIODO, TOTAIS_ZERADOS)
  })

  test('filtra pela data de início, não pela do encerramento', async ({ page }) => {
    await prepararApi(page, { dia: criarDia({ id: 18 }), encerrados: MASSA_PADRAO })
    await abrirHistoricoCarregado(page)

    await preencherPeriodo(page, { de: '2026-11-29', ate: '2026-11-29' })
    await expect(await datasDasLinhas(page)).toHaveText(['29/11/2026'])

    await preencherPeriodo(page, { de: '2026-11-28', ate: '2026-11-28' })
    await expect(await datasDasLinhas(page)).toHaveText(['28/11/2026'])
    expect((await celulasDaLinha(linhasDoHistorico(page).first())).slice(1, 3)).toEqual([
      '19:40',
      '00:30',
    ])
  })

  test('aplica só a resposta do filtro mais recente', async ({ page }) => {
    const antigo = portao()
    await prepararApi(page, {
      dia: criarDia({ id: 18 }),
      encerrados: MASSA_PADRAO,
      responderHistorico: async ({ filtro }) => {
        if (filtro.dataInicial === '2026-11-20') await antigo.aberto
        return undefined
      },
    })
    await abrirHistoricoCarregado(page)

    await preencherPeriodo(page, { de: '2026-11-20' })
    await expect(page.getByText(CARREGANDO)).toBeVisible()
    await preencherPeriodo(page, { de: '2026-11-30' })
    await expect(await datasDasLinhas(page)).toHaveText(['30/11/2026'])

    // Espera a resposta antiga voltar antes de conferir que ela não foi aplicada.
    const respostaAntiga = page.waitForResponse((resposta) =>
      resposta.url().includes('dataInicial=2026-11-20')
    )
    antigo.liberar()
    await respostaAntiga
    await expect(await datasDasLinhas(page)).toHaveText(['30/11/2026'])
    await expect(page.getByLabel('De', { exact: true })).toHaveValue('2026-11-30')
  })

  test('ao trocar de aba o filtro é descartado e a lista volta sem filtro', async ({ page }) => {
    const estado = await prepararApi(page, {
      dia: criarDia({ id: 18 }),
      encerrados: MASSA_PADRAO,
    })
    await abrirHistoricoCarregado(page)
    await preencherPeriodo(page, { de: '2026-11-29', ate: '2026-11-30' })
    await expect(linhasDoHistorico(page)).toHaveCount(2)

    await page.getByRole('button', { name: 'Vendas do dia' }).click()
    await expect(page.getByRole('form', { name: 'Registrar venda' })).toBeVisible()
    const pedidosAntes = estado.pedidosHistorico.length
    await page.getByRole('button', { name: 'Histórico' }).click()

    await expect(page.getByLabel('De', { exact: true })).toHaveValue('')
    await expect(page.getByLabel('Até', { exact: true })).toHaveValue('')
    await expect(linhasDoHistorico(page)).toHaveCount(4)
    await conferirTotais(page, TOTAIS_TUDO, TOTAIS_DA_MASSA)
    expect(estado.pedidosHistorico.length).toBeGreaterThan(pedidosAntes)
    expect(ultimoPedido(estado)).toEqual({})
  })
}

/** Atalho de período pelo nome. */
function atalho(page, nome) {
  return page.getByRole('group', { name: 'Atalhos de período' }).getByRole('button', { name: nome })
}

async function conferirDatas(page, de, ate) {
  await expect(page.getByLabel('De', { exact: true })).toHaveValue(de)
  await expect(page.getByLabel('Até', { exact: true })).toHaveValue(ate)
}

/**
 * Atalhos de período (HU-009, cenários 16 e 17 do guia rápido), com o
 * navegador em outra data e em outro fuso, para provar que as datas partem do
 * `hoje` do servidor.
 */
export function testesHistoricoAtalhos({ celular = false } = {}) {
  test.describe('com o dispositivo em outra data e fuso', () => {
    test.use({ timezoneId: 'Pacific/Kiritimati' })

    test.beforeEach(async ({ page }) => {
      await page.clock.setFixedTime(new Date('2030-07-15T10:00:00Z'))
    })

    test('cada atalho preenche as datas a partir do hoje do servidor', async ({ page }) => {
      const estado = await prepararApi(page, {
        dia: criarDia({ id: 18 }),
        encerrados: MASSA_PADRAO,
        hoje: '2026-12-01',
      })
      await abrirHistoricoCarregado(page)

      await atalho(page, 'Últimos 7 dias').click()
      await conferirDatas(page, '2026-11-25', '2026-12-01')
      await expect(await datasDasLinhas(page)).toHaveText([
        '30/11/2026',
        '29/11/2026',
        '28/11/2026',
      ])
      expect(ultimoPedido(estado)).toEqual({ dataInicial: '2026-11-25', dataFinal: '2026-12-01' })
      await conferirTotais(page, TOTAIS_PERIODO, [
        ['Dias', '3'],
        ['Entradas', 'R$ 1.522,50'],
        ['Despesas', 'R$ 335,50'],
        ['Sangrias', 'R$ 50,00'],
        ['Resultado', 'R$ 1.187,00'],
      ])

      await atalho(page, 'Este mês').click()
      await conferirDatas(page, '2026-12-01', '2026-12-31')
      await expect(page.getByText('Não há dias encerrados no período escolhido.')).toBeVisible()
      await conferirTotais(page, TOTAIS_PERIODO, TOTAIS_ZERADOS)

      await atalho(page, 'Tudo').click()
      await conferirDatas(page, '', '')
      await expect(linhasDoHistorico(page)).toHaveCount(4)
      await conferirTotais(page, TOTAIS_TUDO, TOTAIS_DA_MASSA)
      expect(ultimoPedido(estado)).toEqual({})

      if (celular) {
        for (const nome of ['Últimos 7 dias', 'Este mês', 'Tudo']) {
          await cabeNaTela(page, atalho(page, nome))
        }
      }
      await semRolagemHorizontal(page)
    })

    test('encontra o dia 16 em até três ações a partir da aba de histórico', async ({ page }) => {
      await prepararApi(page, { dia: criarDia({ id: 18 }), encerrados: MASSA_PADRAO })
      await abrirHistoricoCarregado(page)

      await atalho(page, 'Últimos 7 dias').click()

      const linha = linhasDoHistorico(page).filter({ hasText: '29/11/2026' })
      await expect(linha).toBeVisible()
      await expect(linha).toContainText('Falta de R$ 3,00')
    })

    for (const [hoje, nome, de, ate] of [
      ['2026-03-03', 'Últimos 7 dias', '2026-02-25', '2026-03-03'],
      ['2024-02-10', 'Este mês', '2024-02-01', '2024-02-29'],
      ['2027-01-04', 'Últimos 7 dias', '2026-12-29', '2027-01-04'],
    ]) {
      test(`com hoje ${hoje}, ${nome} vai de ${de} a ${ate}`, async ({ page }) => {
        const estado = await prepararApi(page, {
          dia: criarDia({ id: 18 }),
          encerrados: MASSA_PADRAO,
          hoje,
        })
        await abrirHistoricoCarregado(page)

        await atalho(page, nome).click()

        await conferirDatas(page, de, ate)
        await expect(page.getByText(CARREGANDO)).toHaveCount(0)
        expect(ultimoPedido(estado)).toEqual({ dataInicial: de, dataFinal: ate })
      })
    }
  })

  test('antes da primeira resposta só Tudo fica habilitado', async ({ page }) => {
    const primeira = portao()
    await prepararApi(page, {
      dia: criarDia({ id: 18 }),
      encerrados: MASSA_PADRAO,
      responderHistorico: async () => {
        await primeira.aberto
        return undefined
      },
    })
    await abrirHistorico(page)

    await expect(page.getByText(CARREGANDO)).toBeVisible()
    await expect(atalho(page, 'Últimos 7 dias')).toBeDisabled()
    await expect(atalho(page, 'Este mês')).toBeDisabled()
    await expect(atalho(page, 'Tudo')).toBeEnabled()

    primeira.liberar()
    await expect(linhasDoHistorico(page)).toHaveCount(4)
    await expect(atalho(page, 'Últimos 7 dias')).toBeEnabled()
    await expect(atalho(page, 'Este mês')).toBeEnabled()
  })

  test('quando a primeira resposta falha só Tudo fica habilitado', async ({ page }) => {
    await prepararApi(page, {
      dia: criarDia({ id: 18 }),
      encerrados: MASSA_PADRAO,
      responderHistorico: async () => falhaSimulada(500),
    })
    await abrirHistorico(page)

    await expect(page.getByRole('alert')).toHaveText(FALHA)
    await expect(atalho(page, 'Últimos 7 dias')).toBeDisabled()
    await expect(atalho(page, 'Este mês')).toBeDisabled()
    await expect(atalho(page, 'Tudo')).toBeEnabled()
  })
}

/**
 * Ver detalhes a partir do histórico (HU-009, cenário 18 do guia rápido, com a
 * HU-010): filtrar um período, rolar a lista e abrir o dia 16, que aparece por
 * cima do histórico, com o filtro, as datas, a lista e a rolagem iguais por
 * baixo.
 */
export function testesHistoricoDetalhe() {
  test('abre o detalhe do dia 16 por cima do histórico sem mexer no que está por baixo', async ({
    page,
  }) => {
    const encerrados = [
      ...MASSA_PADRAO,
      ...Array.from({ length: 20 }, (_, i) => {
        const data = `2026-11-${String(i + 1).padStart(2, '0')}`
        return diaEncerrado({
          id: 200 + i,
          dataInicio: data,
          horaInicio: '08:00:00',
          encerradoEm: `${data}T20:00:00-03:00`,
          totalLancamentos: 0,
          diferenca: '0.00',
          situacao: 'EXATO',
          trocoInicial: '0.00',
          valorEsperado: '0.00',
          valorContado: '0.00',
        })
      }),
    ]
    const estado = await prepararApi(page, { dia: criarDia({ id: 18 }), encerrados })
    await abrirHistoricoCarregado(page)
    await preencherPeriodo(page, { de: '2026-11-03', ate: '2026-11-30' })
    await expect(linhasDoHistorico(page)).toHaveCount(22)
    const totais = page.getByRole('region', { name: TOTAIS_PERIODO })
    const totaisAntes = await totais.textContent()
    const datasAntes = await (await datasDasLinhas(page)).allTextContents()

    await page.evaluate(() => window.scrollTo(0, document.scrollingElement.scrollHeight))
    const linha = linhasDoHistorico(page).filter({
      has: page.getByRole('cell', { name: '29/11/2026', exact: true }),
    })
    const botao = linha.getByRole('button', { name: 'Ver detalhes' })
    await botao.scrollIntoViewIfNeeded()
    const rolagem = await page.evaluate(() => document.scrollingElement.scrollTop)
    const pedidos = estado.pedidosHistorico.length

    await botao.click()

    const janela = page.getByRole('dialog', { name: 'Detalhe do caixa' })
    await expect(janela.getByRole('heading', { name: 'Vendas de 29/11/2026' })).toBeVisible()
    expect(estado.pedidosDetalhe).toContain('16')
    await expect(page.getByLabel('De', { exact: true })).toHaveValue('2026-11-03')
    await expect(page.getByLabel('Até', { exact: true })).toHaveValue('2026-11-30')
    expect(await (await datasDasLinhas(page)).allTextContents()).toEqual(datasAntes)
    expect(await totais.textContent()).toBe(totaisAntes)
    expect(await page.evaluate(() => document.scrollingElement.scrollTop)).toBe(rolagem)
    expect(estado.pedidosHistorico.length).toBe(pedidos)
    await semRolagemHorizontal(page)
  })
}
