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
const GAVETA_NEGATIVA = 'Atenção: o dinheiro em gaveta ficou negativo. Confira os lançamentos.'
const RESULTADO_NEGATIVO = 'Atenção: o resultado do dia está negativo.'
const FALHA = 'Não foi possível atualizar os totais.'

// O texto de moeda é comparado com o espaço não separável normalizado.
const normalizar = (texto) => texto.replace(/ /g, ' ').trim()

function cartao(page, rotulo) {
  return page.locator('.kpi').filter({ has: page.getByText(rotulo, { exact: true }) })
}

async function valorDo(page, rotulo) {
  return normalizar(await cartao(page, rotulo).locator('.kpi-valor').innerText())
}

async function esperarValor(page, rotulo, esperado) {
  await expect.poll(() => valorDo(page, rotulo)).toBe(esperado)
}

function venda(diaId, id, valor, formaPagamento, extra = {}) {
  return {
    id,
    diaId,
    tipo: 'VENDA',
    valor,
    canal: 'IFOOD',
    formaPagamento,
    valorRecebido: null,
    troco: null,
    ...extra,
  }
}

function saida(diaId, id, valor, categoria, origemRecurso) {
  return { id, diaId, tipo: 'SAIDA', valor, categoria, origemRecurso }
}

/**
 * Dia do exemplo do modelo de dados: vendas de R$ 100,00 em dinheiro (com o
 * cliente entregando R$ 150,00), R$ 50,00 em PIX, R$ 30,00 em crédito, R$ 20,00
 * em débito, R$ 10,00 em voucher e R$ 40,00 pago online; saídas de R$ 30,00 de
 * motoboy pela gaveta, R$ 20,00 de insumos por Conta/PIX e R$ 15,00 de sangria.
 */
function lancamentosDoExemplo(diaId = 17) {
  return {
    vendas: [
      venda(diaId, 4800, '100.00', 'DINHEIRO', { valorRecebido: '150.00', troco: '50.00' }),
      venda(diaId, 4801, '50.00', 'PIX'),
      venda(diaId, 4802, '30.00', 'CARTAO_CREDITO'),
      venda(diaId, 4803, '20.00', 'CARTAO_DEBITO'),
      venda(diaId, 4804, '10.00', 'VOUCHER_VR'),
      venda(diaId, 4805, '40.00', 'PAGO_ONLINE_APP'),
    ],
    saidas: [
      saida(diaId, 9800, '30.00', 'PAGAMENTO_MOTOBOY', 'GAVETA'),
      saida(diaId, 9801, '20.00', 'COMPRA_INSUMOS', 'CONTA_PIX'),
      saida(diaId, 9802, '15.00', 'SANGRIA', 'GAVETA'),
    ],
  }
}

/**
 * Painel com os seis totais calculados pelo servidor: a sangria sai da gaveta
 * mas fica fora das despesas e do resultado, e o valor recebido e o troco não
 * entram em nenhum total.
 */
export function testesPainel() {
  test('mostra os seis totais do dia do exemplo', async ({ page }) => {
    await prepararApi(page, {
      dia: criarDia({ totalLancamentos: 9 }),
      ...lancamentosDoExemplo(),
    })
    await abrirTelaDoDia(page)

    await esperarValor(page, 'Dinheiro em gaveta', 'R$ 55,00')
    await esperarValor(page, 'Recebimentos digitais', 'R$ 150,00')
    await esperarValor(page, 'Total de entradas', 'R$ 250,00')
    await esperarValor(page, 'Despesas', 'R$ 50,00')
    await esperarValor(page, 'Sangrias', 'R$ 15,00')
    await esperarValor(page, 'Resultado do dia', 'R$ 200,00')
    await expect(cartao(page, 'Dinheiro em gaveta')).toContainText(
      'Vendas em dinheiro R$ 100,00 menos saídas da gaveta, com sangrias, R$ 45,00'
    )
    await expect(page.getByText('Dia em andamento desde 02/12/2026 08:15')).toBeVisible()
    await expect(page.getByText(GAVETA_NEGATIVA)).toHaveCount(0)
    await expect(page.getByText(RESULTADO_NEGATIVO)).toHaveCount(0)
  })

  test('a venda em dinheiro conta o valor da venda, sem o recebido e o troco', async ({ page }) => {
    await prepararApi(page)
    await abrirTelaDoDia(page)

    await preencherVenda(page, {
      valor: '32,50',
      canal: 'WhatsApp/Balcão',
      formaPagamento: 'Dinheiro',
      valorRecebido: '50,00',
    })
    await confirmarVenda(page)

    await esperarValor(page, 'Dinheiro em gaveta', 'R$ 32,50')
    await esperarValor(page, 'Total de entradas', 'R$ 32,50')
    await esperarValor(page, 'Resultado do dia', 'R$ 32,50')
    await expect(page.locator('.grade-kpi')).not.toContainText('R$ 50,00')
    await expect(page.locator('.grade-kpi')).not.toContainText('R$ 17,50')
  })

  test('a sangria reduz a gaveta e fica fora das despesas e do resultado', async ({ page }) => {
    await prepararApi(page, {
      vendas: [venda(17, 4800, '100.00', 'DINHEIRO', { valorRecebido: '100.00', troco: '0.00' })],
    })
    await abrirTelaDoDia(page)
    await esperarValor(page, 'Dinheiro em gaveta', 'R$ 100,00')

    await abrirNovaSaida(page)
    await preencherSaida(page, { valor: '40,00', categoria: 'Sangria', origem: null })
    await confirmarSaida(page)

    await esperarValor(page, 'Dinheiro em gaveta', 'R$ 60,00')
    await esperarValor(page, 'Sangrias', 'R$ 40,00')
    await esperarValor(page, 'Despesas', 'R$ 0,00')
    await esperarValor(page, 'Resultado do dia', 'R$ 100,00')
  })

  test('dia iniciado em data anterior mostra os totais junto do aviso', async ({ page }) => {
    await prepararApi(page, {
      dia: criarDia({
        dataInicio: '2026-12-01',
        horaInicio: '18:02:00',
        iniciadoEmDataAnterior: true,
        totalLancamentos: 9,
      }),
      ...lancamentosDoExemplo(),
    })
    await abrirTelaDoDia(page)

    await expect(
      page.getByText(
        'Este dia começou em 01/12/2026 e ainda não foi fechado. Feche o caixa do dia para começar um novo.'
      )
    ).toBeVisible()
    await expect(page.getByText('Dia em andamento desde 01/12/2026 18:02')).toBeVisible()
    await esperarValor(page, 'Dinheiro em gaveta', 'R$ 55,00')
    await esperarValor(page, 'Resultado do dia', 'R$ 200,00')
  })
}

/**
 * Atualização do painel: depois de cada venda ou saída o resumo é pedido de
 * novo, sem recarregar a página; a aba aberta antes do fechamento passa para o
 * dia novo e mostra o resumo dele; voltar à aba de vendas pede o resumo de novo.
 */
export function testesPainelAtualizacao() {
  test('venda e saída mudam o painel sem recarregar a página', async ({ page }) => {
    const estado = await prepararApi(page)
    await abrirTelaDoDia(page)
    await esperarValor(page, 'Total de entradas', 'R$ 0,00')
    await page.evaluate(() => {
      window.marcaDaPagina = 'mesma'
    })
    const pedidosNaAbertura = estado.pedidosResumo.length

    await preencherVenda(page, { valor: '80,00', formaPagamento: 'PIX' })
    await confirmarVenda(page)
    await esperarValor(page, 'Recebimentos digitais', 'R$ 80,00')
    await esperarValor(page, 'Total de entradas', 'R$ 80,00')
    const pedidosDepoisDaVenda = estado.pedidosResumo.length
    expect(pedidosDepoisDaVenda).toBeGreaterThan(pedidosNaAbertura)

    await abrirNovaSaida(page)
    await preencherSaida(page, {
      valor: '25,00',
      categoria: 'Compra de Insumos',
      origem: 'Conta/PIX',
    })
    await confirmarSaida(page)
    await esperarValor(page, 'Despesas', 'R$ 25,00')
    await esperarValor(page, 'Resultado do dia', 'R$ 55,00')

    expect(await page.evaluate(() => window.marcaDaPagina)).toBe('mesma')
    expect(estado.pedidosResumo.length).toBeGreaterThan(pedidosDepoisDaVenda)
    expect(new Set(estado.pedidosResumo)).toEqual(new Set(['17']))
  })

  test('voltar à aba de vendas do dia pede o resumo de novo', async ({ page }) => {
    const estado = await prepararApi(page)
    await abrirTelaDoDia(page)
    await esperarValor(page, 'Total de entradas', 'R$ 0,00')
    const pedidosAntes = estado.pedidosResumo.length

    await page.getByRole('button', { name: 'Histórico' }).click()
    await expect(page.getByText('Nenhum dia encerrado até agora.')).toBeVisible()
    expect(estado.pedidosResumo).toHaveLength(pedidosAntes)
    await page.getByRole('button', { name: 'Vendas do dia' }).click()

    await esperarValor(page, 'Total de entradas', 'R$ 0,00')
    expect(estado.pedidosResumo.length).toBeGreaterThan(pedidosAntes)
  })

  test('aba aberta antes do fechamento passa para o dia novo com o resumo dele', async ({
    page,
  }) => {
    const estado = await prepararApi(page, {
      ...lancamentosDoExemplo(),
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
    await esperarValor(page, 'Total de entradas', 'R$ 250,00')

    // O caixa é encerrado em outra aba: o servidor já tem o dia 18 em andamento.
    estado.encerrados = [{ ...estado.dia, estado: 'ENCERRADO' }]
    estado.dia = criarDia({ id: 18, horaInicio: '23:48:12' })

    await preencherVenda(page, { valor: '19,90' })
    await confirmarVenda(page)

    await expect(page.getByText(MENSAGEM_DIA_ENCERRADO)).toBeVisible()
    await expect(page.getByText('Dia em andamento desde 02/12/2026 23:48')).toBeVisible()
    await esperarValor(page, 'Total de entradas', 'R$ 0,00')
    await esperarValor(page, 'Dinheiro em gaveta', 'R$ 0,00')
    expect(estado.pedidosResumo.at(-1)).toBe('18')
  })

  test('o estorno recalcula o painel sem recarregar a página', async ({ page }) => {
    const estado = await prepararApi(page, lancamentosDoExemplo())
    await abrirTelaDoDia(page)
    await esperarValor(page, 'Dinheiro em gaveta', 'R$ 55,00')
    await page.evaluate(() => {
      window.marcaDaPagina = 'mesma'
    })

    // Estorno da venda de R$ 100,00 em dinheiro: sai da gaveta e das entradas.
    const vendaEmDinheiro = page.locator('li[data-id="4800"]')
    await vendaEmDinheiro.getByRole('button', { name: 'Estornar' }).click()
    await vendaEmDinheiro.getByRole('button', { name: 'Confirmar estorno' }).click()
    await esperarValor(page, 'Dinheiro em gaveta', '-R$ 45,00')
    await esperarValor(page, 'Total de entradas', 'R$ 150,00')
    await esperarValor(page, 'Resultado do dia', 'R$ 100,00')

    // Estorno da saída de R$ 30,00 da gaveta: o dinheiro em gaveta volta a incluí-la.
    const saidaDaGaveta = page.locator('li[data-id="9800"]')
    await saidaDaGaveta.getByRole('button', { name: 'Estornar' }).click()
    await saidaDaGaveta.getByRole('button', { name: 'Confirmar estorno' }).click()
    await esperarValor(page, 'Dinheiro em gaveta', '-R$ 15,00')
    await esperarValor(page, 'Despesas', 'R$ 20,00')
    await esperarValor(page, 'Resultado do dia', 'R$ 130,00')

    expect(await page.evaluate(() => window.marcaDaPagina)).toBe('mesma')
    expect(estado.estornos).toHaveLength(2)
  })

  test('falha ao atualizar mantém os últimos valores e tentar de novo busca outra vez', async ({
    page,
  }) => {
    let falhar = false
    await prepararApi(page, {
      responderResumo: () =>
        falhar
          ? {
              status: 500,
              contentType: 'application/json',
              body: JSON.stringify({ message: 'Erro interno.', status: 500 }),
            }
          : undefined,
    })
    await abrirTelaDoDia(page)
    await esperarValor(page, 'Total de entradas', 'R$ 0,00')

    falhar = true
    await preencherVenda(page, { valor: '12,00' })
    await confirmarVenda(page)

    await expect(page.getByRole('alert').filter({ hasText: FALHA })).toBeVisible()
    await esperarValor(page, 'Total de entradas', 'R$ 0,00')

    falhar = false
    await page.getByRole('button', { name: 'Tentar de novo' }).click()
    await esperarValor(page, 'Total de entradas', 'R$ 12,00')
    await expect(page.getByText(FALHA)).toHaveCount(0)
  })
}

/**
 * Destaques de valor negativo: o dinheiro em gaveta e o resultado negativos
 * aparecem com texto de atenção, e o lançamento continua liberado.
 */
export function testesPainelAtencao() {
  test('mostra os dois destaques e continua aceitando lançamento', async ({ page }) => {
    const estado = await prepararApi(page, {
      dia: criarDia({ totalLancamentos: 1 }),
      saidas: [saida(17, 9800, '80.00', 'PAGAMENTO_MOTOBOY', 'GAVETA')],
    })
    await abrirTelaDoDia(page)

    await esperarValor(page, 'Dinheiro em gaveta', '-R$ 80,00')
    await esperarValor(page, 'Resultado do dia', '-R$ 80,00')
    await expect(cartao(page, 'Dinheiro em gaveta')).toContainText(GAVETA_NEGATIVA)
    await expect(cartao(page, 'Resultado do dia')).toContainText(RESULTADO_NEGATIVO)

    await preencherVenda(page, {
      valor: '100,00',
      canal: 'WhatsApp/Balcão',
      formaPagamento: 'Dinheiro',
      valorRecebido: '100,00',
    })
    await confirmarVenda(page)

    await expect(page.getByText('Venda registrada.')).toBeVisible()
    await esperarValor(page, 'Dinheiro em gaveta', 'R$ 20,00')
    await esperarValor(page, 'Resultado do dia', 'R$ 20,00')
    await expect(page.getByText(GAVETA_NEGATIVA)).toHaveCount(0)
    await expect(page.getByText(RESULTADO_NEGATIVO)).toHaveCount(0)
    expect(estado.vendas).toHaveLength(1)
  })

  test('com o saldo negativo a saída também continua liberada', async ({ page }) => {
    const estado = await prepararApi(page, {
      dia: criarDia({ totalLancamentos: 1 }),
      saidas: [saida(17, 9800, '80.00', 'PAGAMENTO_MOTOBOY', 'GAVETA')],
    })
    await abrirTelaDoDia(page)
    await expect(page.getByText(GAVETA_NEGATIVA)).toBeVisible()

    await abrirNovaSaida(page)
    await preencherSaida(page, { valor: '10,00', categoria: 'Sangria', origem: null })
    await confirmarSaida(page)

    await expect(page.getByText('Saída registrada.')).toBeVisible()
    await esperarValor(page, 'Dinheiro em gaveta', '-R$ 90,00')
    await esperarValor(page, 'Resultado do dia', '-R$ 80,00')
    expect(estado.saidas).toHaveLength(2)
  })
}

/**
 * Detalhe dos recebimentos digitais: só as formas com venda, na ordem fixa e com
 * o nome mostrado; sem nenhuma, a frase de nada recebido.
 */
export function testesPainelFormas() {
  test('lista só as formas com venda, na ordem e com o nome mostrado', async ({ page }) => {
    await prepararApi(page, {
      dia: criarDia({ totalLancamentos: 3 }),
      vendas: [
        venda(17, 4800, '10.00', 'VOUCHER_VR'),
        venda(17, 4801, '50.00', 'PIX'),
        venda(17, 4802, '25.00', 'DINHEIRO', { valorRecebido: '30.00', troco: '5.00' }),
      ],
    })
    await abrirTelaDoDia(page)

    const lista = page.getByRole('list', { name: 'Recebimentos por forma de pagamento' })
    await expect(lista.getByRole('listitem')).toHaveCount(2)
    await expect(lista.getByRole('listitem').nth(0)).toContainText('PIX')
    await expect(lista.getByRole('listitem').nth(0)).toContainText('R$ 50,00')
    await expect(lista.getByRole('listitem').nth(1)).toContainText('Voucher/VR')
    await expect(lista.getByRole('listitem').nth(1)).toContainText('R$ 10,00')
    await expect(lista).not.toContainText('Cartão de Crédito')
    await expect(lista).not.toContainText('Dinheiro')
    await esperarValor(page, 'Recebimentos digitais', 'R$ 60,00')
  })

  test('sem venda digital mostra Nada recebido ainda e passa a listar a forma vendida', async ({
    page,
  }) => {
    await prepararApi(page)
    await abrirTelaDoDia(page)

    const lista = page.getByRole('list', { name: 'Recebimentos por forma de pagamento' })
    await expect(lista).toHaveText('Nada recebido ainda')

    await preencherVenda(page, { valor: '42,00', formaPagamento: 'Cartão de Crédito' })
    await confirmarVenda(page)

    await expect(lista.getByRole('listitem')).toHaveCount(1)
    await expect(lista).toContainText('Cartão de Crédito')
    await expect(lista).toContainText('R$ 42,00')
    await expect(lista).not.toContainText('Nada recebido ainda')
  })
}
