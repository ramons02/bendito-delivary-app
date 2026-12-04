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
import { lerDownload, linhasDoCsv } from '../apoio/exportacao.js'
import { fecharCaixa } from '../apoio/fechamento.js'
import { diaEncerrado, linhasDoHistorico } from '../apoio/historico.js'

const HOJE = '2026-12-02'
const ONTEM = '2026-12-01'
const RESULTADO_NEGATIVO = 'Atenção: o resultado do dia está negativo.'
const NOTA_SANGRIAS = 'Retirada de dinheiro, não entra no resultado'
const ROTULOS = ['Dias', 'Entradas', 'Despesas', 'Sangrias', 'Resultado']

/**
 * Dias encerrados antes do percurso: um que começou e fechou hoje, um de ontem
 * e um dentro dos últimos sete dias. O de hoje entra no período do cartão, os
 * outros dois mostram que o filtro deixa de fora o que não é de hoje.
 */
function encerradosAntes() {
  return [
    diaEncerrado({
      id: 16,
      dataInicio: HOJE,
      horaInicio: '06:00:00',
      encerradoEm: `${HOJE}T08:00:00-03:00`,
      totalLancamentos: 2,
      totalEntradas: '100.00',
      totalDespesas: '50.00',
      totalSangrias: '0.00',
      resultado: '50.00',
      trocoInicial: '0.00',
      valorEsperado: '100.00',
      valorContado: '100.00',
      diferenca: '0.00',
      situacao: 'EXATO',
    }),
    diaEncerrado({
      id: 15,
      dataInicio: ONTEM,
      horaInicio: '08:00:00',
      encerradoEm: `${ONTEM}T22:00:00-03:00`,
      totalLancamentos: 3,
      totalEntradas: '300.00',
      totalDespesas: '20.00',
      totalSangrias: '10.00',
      resultado: '280.00',
    }),
    diaEncerrado({
      id: 14,
      dataInicio: '2026-11-28',
      horaInicio: '08:00:00',
      encerradoEm: '2026-11-28T21:00:00-03:00',
      totalLancamentos: 1,
      totalEntradas: '40.00',
      totalDespesas: '0.00',
      totalSangrias: '0.00',
      resultado: '40.00',
    }),
  ]
}

// O texto de moeda é comparado com o espaço não separável normalizado.
const normalizar = (texto) => texto.replace(/ /g, ' ').trim()

/** Texto de moeda da tela ou do CSV em centavos, para comparar por valor. */
function centavosDe(texto) {
  const limpo = normalizar(texto).replace('R$', '').replace(/\s/g, '').replace(/\./g, '')
  return Math.round(Number(limpo.replace(',', '.')) * 100)
}

function kpi(page, rotulo) {
  return page.locator('.kpi').filter({ has: page.getByText(rotulo, { exact: true }) })
}

async function esperarKpi(page, rotulo, esperado) {
  await expect
    .poll(async () => normalizar(await kpi(page, rotulo).locator('.kpi-valor').innerText()))
    .toBe(esperado)
}

function regiaoHistorico(page) {
  return page.getByRole('region', { name: 'Histórico de dias encerrados' })
}

async function esperarHistorico(page) {
  await expect(page.getByText('Carregando o histórico.')).toHaveCount(0)
}

/** Atalho dos últimos sete dias e a data de hoje copiada de Até para De. */
async function filtrarHoje(page) {
  await page
    .getByRole('group', { name: 'Atalhos de período' })
    .getByRole('button', { name: 'Últimos 7 dias' })
    .click()
  const ate = page.getByLabel('Até', { exact: true })
  await expect(ate).toHaveValue(HOJE)
  await page.getByLabel('De', { exact: true }).fill(await ate.inputValue())
  await esperarHistorico(page)
}

/** Lê o cartão de totais: valor em centavos e classes de cor de cada rótulo. */
async function lerCartao(page) {
  const cartao = page.getByRole('region', { name: 'Totais do período escolhido' })
  await expect(cartao).toBeVisible()
  const blocos = await cartao.locator('dl > div').evaluateAll((lista) =>
    lista.map((bloco) => {
      const valor = bloco.querySelector('dd')
      return {
        rotulo: bloco.querySelector('dt').textContent,
        texto: valor.textContent,
        cores: ['positivo', 'negativo'].filter((classe) => valor.classList.contains(classe)),
      }
    })
  )
  expect(blocos.map((bloco) => bloco.rotulo)).toEqual(ROTULOS)
  return Object.fromEntries(
    blocos.map((bloco) => [
      bloco.rotulo,
      {
        valor: bloco.rotulo === 'Dias' ? Number(bloco.texto) * 100 : centavosDe(bloco.texto),
        cores: bloco.cores,
      },
    ])
  )
}

function conferirCores(cartao) {
  expect(cartao.Dias.cores).toEqual([])
  expect(cartao.Entradas.cores).toEqual(['positivo'])
  expect(cartao.Despesas.cores).toEqual(['negativo'])
  expect(cartao.Sangrias.cores).toEqual([])
  expect(cartao.Resultado.cores).toEqual([cartao.Resultado.valor < 0 ? 'negativo' : 'positivo'])
}

async function semRolagemHorizontal(page) {
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  )
  expect(sobra).toBeLessThanOrEqual(0)
}

/**
 * Percurso de aceite do resultado e dos totais por período (cenários 6 e 7 do
 * guia rápido): resultado do dia com a sangria fora, estorno fora do total,
 * resultado negativo com o aviso, encerramento, cartão do período com a soma do
 * dia encerrado e as cores pelo sinal, linha de total do CSV igual ao cartão e
 * filtro de ontem sem o dia de hoje.
 */
export function testesResultadoTotais({ celular = false } = {}) {
  test('do painel ao CSV, o resultado e os totais do período batem', async ({ page }) => {
    const estado = await prepararApi(page, {
      dia: criarDia({ id: 17, dataInicio: HOJE }),
      encerrados: encerradosAntes(),
      hoje: HOJE,
    })

    // Passo 2: totais do período antes do dia, com o atalho e o ajuste de De.
    await abrirTelaDoDia(page)
    await page.getByRole('button', { name: 'Histórico' }).click()
    await esperarHistorico(page)
    await filtrarHoje(page)
    const antes = await lerCartao(page)
    conferirCores(antes)
    if (celular) await semRolagemHorizontal(page)

    // Passo 3: venda em dinheiro e motoboy pela gaveta.
    await page.getByRole('button', { name: 'Vendas do dia', exact: true }).click()
    await expect(page.getByText('Carregando os totais do dia.')).toHaveCount(0)
    await preencherVenda(page, {
      valor: '100,00',
      canal: 'WhatsApp/Balcão',
      formaPagamento: 'Dinheiro',
      valorRecebido: '100,00',
    })
    await confirmarVenda(page)
    await esperarKpi(page, 'Total de entradas', 'R$ 100,00')
    await abrirNovaSaida(page)
    await preencherSaida(page, {
      valor: '30,00',
      categoria: 'Pagamento de Motoboy',
      origem: 'Dinheiro da gaveta',
    })
    await confirmarSaida(page)
    await esperarKpi(page, 'Despesas', 'R$ 30,00')
    await esperarKpi(page, 'Resultado do dia', 'R$ 70,00')

    // Passo 4: a sangria não muda o resultado.
    await preencherSaida(page, { valor: '20,00', categoria: 'Sangria', origem: null })
    await confirmarSaida(page)
    await esperarKpi(page, 'Sangrias', 'R$ 20,00')
    await esperarKpi(page, 'Resultado do dia', 'R$ 70,00')
    await esperarKpi(page, 'Despesas', 'R$ 30,00')
    await expect(kpi(page, 'Sangrias')).toContainText(NOTA_SANGRIAS)

    // Passo 5: a venda estornada sai do resultado.
    await page.getByRole('tab', { name: 'Nova venda' }).click()
    await preencherVenda(page, { valor: '40,00', canal: 'iFood', formaPagamento: 'PIX' })
    await confirmarVenda(page)
    await esperarKpi(page, 'Resultado do dia', 'R$ 110,00')
    const vendaPix = estado.vendas.find((venda) => venda.formaPagamento === 'PIX')
    const linha = page
      .getByRole('region', { name: 'Movimentações do dia' })
      .locator(`li[data-id="${vendaPix.id}"]`)
    await linha.getByRole('button', { name: 'Estornar' }).click()
    await linha.getByRole('button', { name: 'Confirmar estorno' }).click()
    await esperarKpi(page, 'Resultado do dia', 'R$ 70,00')

    // Passo 6: despesa por Conta/PIX leva o resultado ao negativo, com o aviso.
    await abrirNovaSaida(page)
    await preencherSaida(page, {
      valor: '150,00',
      categoria: 'Compra de Insumos',
      origem: 'Conta/PIX',
    })
    await confirmarSaida(page)
    await esperarKpi(page, 'Resultado do dia', '-R$ 80,00')
    await expect(kpi(page, 'Resultado do dia')).toContainText(RESULTADO_NEGATIVO)
    await expect(kpi(page, 'Resultado do dia').locator('.kpi-valor')).toHaveClass(/negativo/)
    if (celular) await semRolagemHorizontal(page)

    // Passo 7: encerra com o contado igual ao esperado e confere a soma no cartão.
    const janela = await fecharCaixa(page, { contado: '50,00' })
    await expect(janela).toBeHidden()
    expect(estado.encerrados[0]).toMatchObject({ id: 17, situacao: 'EXATO' })

    await page.getByRole('button', { name: 'Histórico' }).click()
    await esperarHistorico(page)
    await filtrarHoje(page)
    const depois = await lerCartao(page)
    expect(depois.Dias.valor - antes.Dias.valor).toBe(100)
    expect(depois.Entradas.valor - antes.Entradas.valor).toBe(10000)
    expect(depois.Despesas.valor - antes.Despesas.valor).toBe(18000)
    expect(depois.Sangrias.valor - antes.Sangrias.valor).toBe(2000)
    expect(depois.Resultado.valor - antes.Resultado.valor).toBe(-8000)
    expect(depois.Resultado.valor).toBeLessThan(0)
    conferirCores(depois)
    await expect(linhasDoHistorico(page)).toHaveCount(2)
    if (celular) await semRolagemHorizontal(page)

    // Passo 8: a linha de total do CSV traz os mesmos valores do cartão.
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      regiaoHistorico(page).getByRole('button', { name: 'Exportar CSV' }).click(),
    ])
    const linhas = linhasDoCsv(await lerDownload(download)).filter(Boolean)
    const total = linhas.at(-1).split(';')
    expect(total[0]).toMatch(/^Total do período \(/)
    expect(total.slice(4, 8).map(centavosDe)).toEqual([
      depois.Entradas.valor,
      depois.Despesas.valor,
      depois.Sangrias.valor,
      depois.Resultado.valor,
    ])
    expect(estado.pedidosExportacao.at(-1)).toEqual({
      rota: 'lista',
      filtro: { dataInicial: HOJE, dataFinal: HOJE },
    })

    // Passo 9: com só a data de ontem, nenhuma linha é de hoje.
    await page.getByLabel('De', { exact: true }).fill(ONTEM)
    await page.getByLabel('Até', { exact: true }).fill(ONTEM)
    await esperarHistorico(page)
    const datas = linhasDoHistorico(page).locator('td:first-child')
    await expect(datas).toHaveText(['01/12/2026'])
    await expect(linhasDoHistorico(page).filter({ hasText: '02/12/2026' })).toHaveCount(0)
    if (celular) await semRolagemHorizontal(page)
  })
}
