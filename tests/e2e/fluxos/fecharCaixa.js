import { expect, test } from '@playwright/test'
import { abrirTelaDoDia, confirmarVenda, criarDia, prepararApi, preencherVenda } from '../apoio.js'
import { contarCaixa, fecharCaixa } from '../apoio/fechamento.js'
import { testesFechamentoComPedido } from './pedido.js'

const DESATUALIZADA =
  'Os lançamentos do dia mudaram depois da conferência. Confira o caixa de novo.'
const JA_ENCERRADO = 'Este dia já foi encerrado. A tela foi atualizada para o dia em andamento.'
const FALHA_CONFERIR = 'Não foi possível conferir o caixa. Tente de novo.'
const FALHA_FECHAR = 'Não foi possível fechar o caixa. Tente de novo.'

// O texto de moeda é comparado com o espaço não separável normalizado.
const normalizar = (texto) => texto.replace(/ /g, ' ').trim()

/**
 * Dia do exemplo da HU-006: venda de R$ 100,00 em dinheiro, venda de R$ 30,00
 * por PIX e saída de R$ 45,00 da gaveta. Dinheiro em gaveta de R$ 55,00.
 */
function diaDoExemplo(diaId = 17) {
  return {
    dia: criarDia({ id: diaId, totalLancamentos: 3 }),
    vendas: [
      {
        id: 4800,
        diaId,
        valor: '100.00',
        canal: 'WHATSAPP_BALCAO',
        formaPagamento: 'DINHEIRO',
        valorRecebido: '100.00',
        troco: '0.00',
      },
      { id: 4801, diaId, valor: '30.00', canal: 'IFOOD', formaPagamento: 'PIX' },
    ],
    saidas: [
      { id: 9800, diaId, valor: '45.00', categoria: 'COMPRA_INSUMOS', origemRecurso: 'GAVETA' },
    ],
  }
}

async function conferir(janela) {
  await janela.getByRole('button', { name: 'Conferir' }).click()
}

async function valorDaLinha(janela, rotulo) {
  const linha = janela.locator('.lista-def > div').filter({ hasText: rotulo })
  return normalizar(await linha.locator('dd').innerText())
}

async function esperarResultado(janela, { rotulo, valor, esperado, contado }) {
  await expect(janela.getByText(rotulo, { exact: true })).toBeVisible()
  if (valor) expect(normalizar(await janela.locator('.resultado-valor').innerText())).toBe(valor)
  else await expect(janela.locator('.resultado-valor')).toHaveCount(0)
  expect(await valorDaLinha(janela, 'Esperado em gaveta')).toBe(esperado)
  expect(await valorDaLinha(janela, 'Contado em gaveta')).toBe(contado)
}

/** Cenários 1, 2, 4 e 10 do guia rápido: conferência cega, resultado e confirmação. */
export function testesFecharCaixa() {
  test('a contagem não mostra o esperado e a sobra aparece depois do contado', async ({ page }) => {
    await prepararApi(page, diaDoExemplo())
    await abrirTelaDoDia(page)

    const janela = await contarCaixa(page)
    await expect(janela.getByLabel('Dinheiro contado na gaveta')).toBeFocused()
    await expect(janela.getByLabel('Dinheiro contado na gaveta')).toHaveAttribute(
      'inputmode',
      'decimal'
    )
    await expect(
      janela.getByLabel('Troco que já estava na gaveta antes das vendas (opcional)')
    ).toHaveAttribute('inputmode', 'decimal')
    await expect(janela.getByText('Esperado em gaveta')).toHaveCount(0)
    await expect(janela.getByText('R$ 55,00')).toHaveCount(0)

    await janela.getByLabel('Dinheiro contado na gaveta').fill('80,00')
    await janela
      .getByLabel('Troco que já estava na gaveta antes das vendas (opcional)')
      .fill('20,00')
    await conferir(janela)

    await esperarResultado(janela, {
      rotulo: 'Sobra de caixa',
      valor: 'R$ 5,00',
      esperado: 'R$ 75,00',
      contado: 'R$ 80,00',
    })
  })

  test('falta, exato, troco em branco e contado zero', async ({ page }) => {
    await prepararApi(page, diaDoExemplo())
    await abrirTelaDoDia(page)

    let janela = await contarCaixa(page, { contado: '70,00', troco: '20,00' })
    await conferir(janela)
    await esperarResultado(janela, {
      rotulo: 'Falta de caixa',
      valor: 'R$ 5,00',
      esperado: 'R$ 75,00',
      contado: 'R$ 70,00',
    })
    await janela.getByRole('button', { name: 'Cancelar' }).click()

    janela = await contarCaixa(page, { contado: '55,00' })
    await conferir(janela)
    await esperarResultado(janela, {
      rotulo: 'Caixa batendo certinho',
      esperado: 'R$ 55,00',
      contado: 'R$ 55,00',
    })
    await janela.getByRole('button', { name: 'Cancelar' }).click()

    janela = await contarCaixa(page, { contado: '0' })
    await conferir(janela)
    await esperarResultado(janela, {
      rotulo: 'Falta de caixa',
      valor: 'R$ 55,00',
      esperado: 'R$ 55,00',
      contado: 'R$ 0,00',
    })
  })

  test('confirmar grava os valores e o novo dia começa vazio com o painel do novo dia', async ({
    page,
  }) => {
    const estado = await prepararApi(page, diaDoExemplo())
    await abrirTelaDoDia(page)

    const janela = await fecharCaixa(page, { contado: '80,00', troco: '20,00' })

    await expect(page.getByText('Caixa encerrado. O novo dia já está em andamento.')).toBeVisible()
    await expect(janela).toBeHidden()
    await expect(page.getByText('0 lançamentos no dia')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Fechar o caixa do dia' })).toBeDisabled()
    await expect.poll(() => estado.pedidosResumo.at(-1)).toBe('18')
    const encerrado = estado.encerrados[0]
    expect(encerrado).toMatchObject({
      id: 17,
      trocoInicial: '20.00',
      valorEsperado: '75.00',
      valorContado: '80.00',
      diferenca: '5.00',
      situacao: 'SOBRA',
    })
  })

  test('venda em dinheiro estornada fica fora e o esperado negativo dá sobra', async ({ page }) => {
    const dados = {
      dia: criarDia({ totalLancamentos: 2 }),
      vendas: [
        {
          id: 4800,
          diaId: 17,
          valor: '45.00',
          canal: 'WHATSAPP_BALCAO',
          formaPagamento: 'DINHEIRO',
          valorRecebido: '45.00',
          troco: '0.00',
          estornadoEm: '2026-12-02T11:45:00-03:00',
        },
      ],
      saidas: [
        {
          id: 9800,
          diaId: 17,
          valor: '45.00',
          categoria: 'COMPRA_INSUMOS',
          origemRecurso: 'GAVETA',
        },
      ],
    }
    const estado = await prepararApi(page, dados)
    await abrirTelaDoDia(page)

    const janela = await contarCaixa(page, { contado: '0' })
    await conferir(janela)
    await esperarResultado(janela, {
      rotulo: 'Sobra de caixa',
      valor: 'R$ 45,00',
      esperado: '-R$ 45,00',
      contado: 'R$ 0,00',
    })
    await janela.getByRole('button', { name: 'Confirmar fechamento' }).click()
    await expect(page.getByText('Caixa encerrado. O novo dia já está em andamento.')).toBeVisible()
    expect(estado.encerrados[0]).toMatchObject({ valorEsperado: '-45.00', diferenca: '45.00' })
  })
}

/** Cenários 3, 7, 8 e 9 do guia rápido: validações, recusas e falhas. */
export function testesRecusasFechamento() {
  test('valida os valores na tela sem pedir ao servidor', async ({ page }) => {
    const estado = await prepararApi(page, diaDoExemplo())
    await abrirTelaDoDia(page)

    const janela = await contarCaixa(page)
    await conferir(janela)
    await expect(janela.getByText('Informe o valor contado na gaveta.')).toBeVisible()
    await janela.getByLabel('Dinheiro contado na gaveta').fill('10,555')
    await conferir(janela)
    await expect(janela.getByText('Use no máximo duas casas decimais.')).toBeVisible()
    await janela.getByLabel('Dinheiro contado na gaveta').fill('10')
    await janela.getByLabel('Troco que já estava na gaveta antes das vendas (opcional)').fill('-1')
    await conferir(janela)
    await expect(janela.getByText('Informe um valor válido ou deixe em branco.')).toBeVisible()
    await expect(
      janela.getByLabel('Troco que já estava na gaveta antes das vendas (opcional)')
    ).toHaveValue('-1')
    expect(estado.conferencias).toHaveLength(0)
  })

  test('venda em dinheiro em outra aba depois da conferência desatualiza e volta à contagem', async ({
    page,
  }) => {
    const estado = await prepararApi(page, diaDoExemplo())
    await abrirTelaDoDia(page)
    const janela = await contarCaixa(page, { contado: '55,00' })
    await conferir(janela)
    await expect(janela.getByText('Caixa batendo certinho')).toBeVisible()

    estado.vendas.push({ id: 4900, diaId: 17, valor: '10.00', formaPagamento: 'DINHEIRO' })
    await janela.getByRole('button', { name: 'Confirmar fechamento' }).click()

    await expect(janela.getByText(DESATUALIZADA)).toBeVisible()
    await expect(janela.getByLabel('Dinheiro contado na gaveta')).toHaveValue('55,00')
    expect(estado.encerrados).toHaveLength(0)

    await conferir(janela)
    await esperarResultado(janela, {
      rotulo: 'Falta de caixa',
      valor: 'R$ 10,00',
      esperado: 'R$ 65,00',
      contado: 'R$ 55,00',
    })
  })

  test('aba desatualizada: a janela fecha e a tela vai ao novo dia', async ({ page }) => {
    const estado = await prepararApi(page, diaDoExemplo())
    await abrirTelaDoDia(page)
    // O caixa foi fechado em outra aba.
    estado.encerrados = [{ ...estado.dia, estado: 'ENCERRADO' }]
    estado.dia = criarDia({ id: 18, horaInicio: '23:48:12' })

    const janela = await contarCaixa(page, { contado: '55,00' })
    await conferir(janela)

    await expect(page.getByText(JA_ENCERRADO)).toBeVisible()
    await expect(janela).toBeHidden()
    await expect(page.getByText('Dia em andamento desde 02/12/2026 23:48')).toBeVisible()
  })

  test('falha da recarga do dia depois da recusa oferece Tentar de novo', async ({ page }) => {
    const estado = await prepararApi(page, diaDoExemplo())
    await abrirTelaDoDia(page)
    estado.encerrados = [{ ...estado.dia, estado: 'ENCERRADO' }]
    estado.dia = criarDia({ id: 18, horaInicio: '23:48:12' })
    let falhar = true
    await page.route('**/api/v1/dias/atual', async (rota) => {
      if (falhar) {
        falhar = false
        return rota.abort()
      }
      return rota.fallback()
    })

    const janela = await contarCaixa(page, { contado: '55,00' })
    await conferir(janela)
    await expect(janela).toBeHidden()
    const tentar = page.getByRole('button', { name: 'Tentar de novo' }).first()
    await expect(tentar).toBeVisible()
    await tentar.click()
    await expect(page.getByText('Dia em andamento desde 02/12/2026 23:48')).toBeVisible()
  })

  test('abrir o fechamento fecha a confirmação de estorno aberta, sem estornar', async ({
    page,
  }) => {
    const estado = await prepararApi(page, diaDoExemplo())
    await abrirTelaDoDia(page)
    const secao = page.getByRole('region', { name: 'Movimentações do dia' })
    await secao.getByRole('button', { name: 'Estornar' }).first().click()
    await expect(secao.getByRole('button', { name: 'Confirmar estorno' })).toBeVisible()

    await contarCaixa(page)

    await expect(secao.getByRole('button', { name: 'Confirmar estorno' })).toHaveCount(0)
    expect(estado.estornos).toHaveLength(0)
  })

  test('falha de rede na conferência e na confirmação mantém a janela', async ({ page }) => {
    let derrubar = 'conferencia'
    await prepararApi(page, {
      ...diaDoExemplo(),
      responderConferencia: async ({ rota }) => {
        if (derrubar !== 'conferencia') return undefined
        derrubar = 'encerramento'
        await rota.abort()
        return 'abortada'
      },
      responderEncerramento: async ({ rota }) => {
        if (derrubar !== 'encerramento') return undefined
        derrubar = null
        await rota.abort()
        return 'abortada'
      },
    })
    await abrirTelaDoDia(page)
    const janela = await contarCaixa(page, { contado: '55,00' })
    await conferir(janela)
    await expect(janela.getByRole('alert')).toHaveText(FALHA_CONFERIR)
    await expect(janela.getByLabel('Dinheiro contado na gaveta')).toHaveValue('55,00')

    await conferir(janela)
    await janela.getByRole('button', { name: 'Confirmar fechamento' }).click()
    await expect(janela.getByRole('alert')).toHaveText(FALHA_FECHAR)
    await expect(janela.getByText('Caixa batendo certinho')).toBeVisible()

    await janela.getByRole('button', { name: 'Confirmar fechamento' }).click()
    await expect(page.getByText('Caixa encerrado. O novo dia já está em andamento.')).toBeVisible()
  })

  test('confirmação gravada com a resposta perdida leva ao novo dia na segunda tentativa', async ({
    page,
  }) => {
    let perder = true
    const estado = await prepararApi(page, {
      ...diaDoExemplo(),
      responderEncerramento: async ({ corpo, estado: atual, rota }) => {
        if (!perder) return undefined
        perder = false
        const { fechamentoSimulado } = await import('../apoio.js')
        fechamentoSimulado(atual, corpo, { encerrar: true })
        await rota.abort()
        return 'abortada'
      },
    })
    await abrirTelaDoDia(page)
    const janela = await contarCaixa(page, { contado: '55,00' })
    await conferir(janela)
    await janela.getByRole('button', { name: 'Confirmar fechamento' }).click()
    await expect(janela.getByRole('alert')).toHaveText(FALHA_FECHAR)
    expect(estado.encerrados).toHaveLength(1)

    await janela.getByRole('button', { name: 'Confirmar fechamento' }).click()
    await expect(page.getByText(JA_ENCERRADO)).toBeVisible()
    await expect(janela).toBeHidden()
    await expect(page.getByText('Dia em andamento desde 02/12/2026 23:48')).toBeVisible()
    expect(estado.encerrados).toHaveLength(1)
  })

  test('clique duplo na confirmação gera um único pedido', async ({ page }) => {
    const estado = await prepararApi(page, diaDoExemplo())
    await abrirTelaDoDia(page)
    const janela = await contarCaixa(page, { contado: '55,00' })
    await conferir(janela)
    await janela.getByRole('button', { name: 'Confirmar fechamento' }).dblclick()
    await expect(page.getByText('Caixa encerrado. O novo dia já está em andamento.')).toBeVisible()
    expect(estado.encerramentos).toBe(1)
  })
}

/** Cenário 5 do guia rápido: recontar e cancelar nunca gravam. */
export function testesRecontarFechamento() {
  test('recontar mostra a nova diferença e cancelar não grava nada', async ({ page }) => {
    const estado = await prepararApi(page, diaDoExemplo())
    await abrirTelaDoDia(page)

    let janela = await contarCaixa(page, { contado: '80,00', troco: '20,00' })
    await conferir(janela)
    await expect(janela.getByText('Sobra de caixa')).toBeVisible()
    await janela.getByRole('button', { name: 'Recontar' }).click()
    await expect(janela.getByLabel('Dinheiro contado na gaveta')).toHaveValue('80,00')
    await expect(janela.getByLabel('Dinheiro contado na gaveta')).toBeFocused()
    await janela.getByLabel('Dinheiro contado na gaveta').fill('75,00')
    await conferir(janela)
    await expect(janela.getByText('Caixa batendo certinho')).toBeVisible()

    await janela.getByRole('button', { name: 'Cancelar' }).click()
    await expect(janela).toBeHidden()
    await expect(page.getByRole('button', { name: 'Fechar o caixa do dia' })).toBeFocused()

    janela = await contarCaixa(page)
    await expect(janela.getByLabel('Dinheiro contado na gaveta')).toHaveValue('')
    await janela.getByRole('button', { name: 'Cancelar' }).click()

    expect(estado.encerramentos).toBe(0)
    expect(estado.dia.id).toBe(17)
    expect(estado.dia.estado).toBe('EM_ANDAMENTO')
    expect(estado.encerrados).toHaveLength(0)
  })
}

/** Cenário 6 do guia rápido: o dia sem lançamentos não fecha. */
export function testesSemLancamentosFechamento() {
  test('o botão fica indisponível até a primeira venda', async ({ page }) => {
    await prepararApi(page)
    await abrirTelaDoDia(page)
    const botao = page.getByRole('button', { name: 'Fechar o caixa do dia' })
    await expect(botao).toBeDisabled()
    await expect(page.getByText('Não há lançamentos para fechar.')).toBeVisible()

    await preencherVenda(page, { valor: '10,00' })
    await confirmarVenda(page)

    await expect(botao).toBeEnabled()
    await expect(page.getByText('Não há lançamentos para fechar.')).toHaveCount(0)
  })

  // Passo 4: o pedido registrado na aba Pedidos (HU-015) também libera o fechamento.
  testesFechamentoComPedido()
}
