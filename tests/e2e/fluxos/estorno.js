import { expect, test } from '@playwright/test'
import { abrirTelaDoDia, criarDia, prepararApi } from '../apoio.js'

const MENSAGEM_DIA_ENCERRADO =
  'Este dia está encerrado e não aceita lançamentos. A tela foi atualizada para o dia em andamento.'
const JA_ESTORNADA = 'Esta movimentação já foi estornada.'
const FALHA_ESTORNO = 'Não foi possível estornar a movimentação.'

// O texto de moeda é comparado com o espaço não separável normalizado.
const normalizar = (texto) => texto.replace(/ /g, ' ').trim()

async function valorDo(page, rotulo) {
  const cartao = page.locator('.kpi').filter({ has: page.getByText(rotulo, { exact: true }) })
  return normalizar(await cartao.locator('.kpi-valor').innerText())
}

async function esperarValor(page, rotulo, esperado) {
  await expect.poll(() => valorDo(page, rotulo)).toBe(esperado)
}

function secao(page) {
  return page.getByRole('region', { name: 'Movimentações do dia' })
}

function linha(page, id) {
  return secao(page).locator(`li[data-id="${id}"]`)
}

/** Venda de R$ 50,00 em dinheiro, venda de R$ 40,00 em PIX e saída de R$ 30,00 da gaveta. */
function lancamentos(diaId = 17) {
  return {
    dia: criarDia({ id: diaId, totalLancamentos: 3 }),
    vendas: [
      {
        id: 4800,
        diaId,
        valor: '50.00',
        canal: 'WHATSAPP_BALCAO',
        formaPagamento: 'DINHEIRO',
        valorRecebido: '50.00',
        troco: '0.00',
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
        valor: '30.00',
        categoria: 'PAGAMENTO_MOTOBOY',
        origemRecurso: 'GAVETA',
        registradoEm: '2026-12-02T12:00:00-03:00',
      },
    ],
  }
}

async function estornarLinha(page, id) {
  await linha(page, id).getByRole('button', { name: 'Estornar' }).click()
  await linha(page, id).getByRole('button', { name: 'Confirmar estorno' }).click()
}

/**
 * Estorno de uma movimentação lançada por engano: confirmação na própria
 * linha, marcação com a data e a hora do estorno, painel recalculado sem
 * recarregar a página e recusas tratadas na tela.
 */
export function testesEstorno() {
  test('estorna uma venda e uma saída da gaveta e o painel é recalculado', async ({ page }) => {
    const estado = await prepararApi(page, lancamentos())
    await abrirTelaDoDia(page)
    await esperarValor(page, 'Dinheiro em gaveta', 'R$ 20,00')
    await page.evaluate(() => {
      window.marcaDaPagina = 'mesma'
    })

    await estornarLinha(page, 4801)
    await expect(linha(page, 4801)).toContainText('Estornada em 02/12/2026 às 12:41')
    await expect(linha(page, 4801)).toBeFocused()
    await expect(linha(page, 4801).getByRole('button', { name: 'Estornar' })).toHaveCount(0)
    await esperarValor(page, 'Total de entradas', 'R$ 50,00')

    await estornarLinha(page, 9800)
    await expect(linha(page, 9800)).toContainText('Estornada')
    await esperarValor(page, 'Dinheiro em gaveta', 'R$ 50,00')
    await esperarValor(page, 'Despesas', 'R$ 0,00')

    await expect(secao(page).getByRole('listitem')).toHaveCount(3)
    expect(await page.evaluate(() => window.marcaDaPagina)).toBe('mesma')
    expect(estado.estornos).toEqual([
      { diaId: '17', lancamentoId: '4801' },
      { diaId: '17', lancamentoId: '9800' },
    ])
  })

  test('desistir na confirmação não envia nada nem muda nada', async ({ page }) => {
    const estado = await prepararApi(page, lancamentos())
    await abrirTelaDoDia(page)

    await linha(page, 4800).getByRole('button', { name: 'Estornar' }).click()
    const cancelar = linha(page, 4800).getByRole('button', { name: 'Cancelar' })
    await expect(cancelar).toBeFocused()
    await cancelar.click()

    await expect(linha(page, 4800).getByRole('button', { name: 'Estornar' })).toBeFocused()
    await expect(linha(page, 4800)).not.toContainText('Estornada')
    expect(estado.estornos).toHaveLength(0)
  })

  test('a movimentação já estornada não oferece Estornar', async ({ page }) => {
    const dados = lancamentos()
    dados.vendas[1].estornadoEm = '2026-12-02T11:45:00-03:00'
    await prepararApi(page, dados)
    await abrirTelaDoDia(page)

    await expect(linha(page, 4801)).toContainText('Estornada em 02/12/2026 às 11:45')
    await expect(linha(page, 4801).getByRole('button', { name: 'Estornar' })).toHaveCount(0)
    await expect(secao(page).getByRole('button', { name: 'Estornar' })).toHaveCount(2)
  })

  test('o segundo estorno, feito por outra aba, é recusado e a linha fica marcada', async ({
    page,
  }) => {
    const estado = await prepararApi(page, lancamentos())
    await abrirTelaDoDia(page)

    // A outra aba já estornou a venda em PIX.
    estado.vendas[1].estornadoEm = '2026-12-02T12:40:00-03:00'
    await estornarLinha(page, 4801)

    await expect(secao(page).getByRole('alert')).toHaveText(JA_ESTORNADA)
    await expect(linha(page, 4801)).toContainText('Estornada em 02/12/2026 às 12:40')
    await expect(secao(page).getByRole('button', { name: 'Confirmar estorno' })).toHaveCount(0)
    await esperarValor(page, 'Total de entradas', 'R$ 50,00')
  })

  test('o estorno por uma aba aberta antes do fechamento é recusado e a tela passa ao dia novo', async ({
    page,
  }) => {
    const estado = await prepararApi(page, lancamentos())
    await abrirTelaDoDia(page)
    const leiturasAntes = estado.leiturasDoDia

    // O caixa é encerrado em outra aba: o servidor já tem o dia 18 em andamento.
    estado.encerrados = [{ ...estado.dia, estado: 'ENCERRADO' }]
    estado.dia = criarDia({ id: 18, horaInicio: '23:48:12' })

    await estornarLinha(page, 4801)

    await expect(page.getByText(MENSAGEM_DIA_ENCERRADO)).toBeVisible()
    await expect(page.getByText('Dia em andamento desde 02/12/2026 23:48')).toBeVisible()
    await expect(secao(page).getByText('Ainda não houve lançamentos neste dia.')).toBeVisible()
    expect(estado.leiturasDoDia - leiturasAntes).toBe(1)
    expect(estado.vendas[1].estornadoEm).toBeUndefined()
  })

  test('na falha de rede avisa, mantém a confirmação e permite tentar de novo', async ({
    page,
  }) => {
    let derrubar = true
    const estado = await prepararApi(page, {
      ...lancamentos(),
      responderEstorno: async ({ rota }) => {
        if (derrubar) {
          await rota.abort('internetdisconnected')
          return 'abortada'
        }
        return undefined
      },
    })
    await abrirTelaDoDia(page)

    await estornarLinha(page, 4801)
    await expect(secao(page).getByRole('alert')).toHaveText(FALHA_ESTORNO)
    const confirmar = linha(page, 4801).getByRole('button', { name: 'Confirmar estorno' })
    await expect(confirmar).toBeEnabled()
    await expect(linha(page, 4801)).not.toContainText('Estornada')

    derrubar = false
    await confirmar.click()
    await expect(linha(page, 4801)).toContainText('Estornada')
    await expect(secao(page).getByRole('alert')).toHaveCount(0)
    expect(estado.estornos).toHaveLength(2)
  })
}
