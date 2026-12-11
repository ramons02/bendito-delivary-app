import { expect, test } from '@playwright/test'
import { confirmarVenda, criarDia, prepararApi, preencherVenda } from '../apoio.js'
import { semRolagemHorizontal } from '../apoio/cardapio.js'
import {
  abrirPedidos,
  escolherItem,
  fecharJanelaDoPedido,
  irParaPedidos,
  itensVendidosSimulados,
  preencherPedido,
  registrarPedidoNaTela,
  registrarPedidoSimulado,
} from '../apoio/pedido.js'

const CARREGANDO = 'Carregando os itens vendidos.'
const VAZIA = 'Ainda não há itens vendidos.'
const FALHA = 'Não foi possível carregar os itens vendidos.'

// O texto de moeda é comparado com o espaço não separável normalizado.
const normalizar = (texto) => texto.replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim()

/** Cardápio da preparação do guia rápido da relação. */
function cardapio() {
  return [
    { id: 1, nome: 'Marmita grande', preco: '28.00', ativo: true },
    { id: 2, nome: 'Marmita pequena', preco: '20.00', ativo: true },
    { id: 3, nome: 'Suco natural', preco: '8.00', ativo: true },
    { id: 4, nome: 'Água', preco: '4.00', ativo: true },
  ]
}

/** Seção `Itens vendidos hoje` da aba Pedidos. */
function secao(page) {
  return page.getByRole('region', { name: 'Itens vendidos hoje' })
}

/** Linhas do corpo da tabela, como `[item, quantidade, valor]`. */
function linhasDaTabela(page) {
  return secao(page)
    .locator('tbody tr')
    .evaluateAll((linhas) =>
      linhas.map((linha) => [...linha.querySelectorAll('td')].map((celula) => celula.textContent))
    )
    .then((linhas) => linhas.map((linha) => linha.map(normalizar)))
}

/** Rodapé `Total de itens`, como `[rótulo, quantidade, valor]`. */
function rodape(page) {
  return secao(page)
    .locator('tfoot th')
    .allTextContents()
    .then((celulas) => celulas.map(normalizar))
}

/** Espera a relação na tela com as linhas e o total pedidos. */
async function esperarRelacao(page, linhas, total) {
  await expect.poll(() => linhasDaTabela(page)).toEqual(linhas)
  await expect.poll(() => rodape(page)).toEqual(['Total de itens', ...total])
}

/** Espera a relação vazia na tela, sem tabela. */
async function esperarVazia(page) {
  await expect(secao(page).getByText(VAZIA)).toBeVisible()
  await expect(secao(page).getByRole('table')).toHaveCount(0)
}

/** Corpo do registro na simulação, a partir de pares `[itemCardapioId, quantidade]`. */
function corpoDoPedido(estado, { cliente, itens }) {
  const precos = Object.fromEntries(estado.cardapio.itens.map((item) => [item.id, item.preco]))
  const centavos = itens.reduce(
    (soma, [id, quantidade]) => soma + Math.round(Number(precos[id]) * 100) * quantidade,
    0
  )
  return {
    cliente,
    itens: itens.map(([itemCardapioId, quantidade]) => ({ itemCardapioId, quantidade })),
    total: (centavos / 100).toFixed(2),
    canal: 'IFOOD',
    formaPagamento: 'PIX',
  }
}

/**
 * Grava pedidos direto na simulação, pelas mesmas regras do registro, antes de
 * a tela abrir. Os horários ficam às 11h, antes dos registros feitos pela tela.
 */
function semearPedidos(estado, pedidos) {
  pedidos.forEach((pedido, indice) => {
    const minuto = String(10 + indice).padStart(2, '0')
    const resposta = registrarPedidoSimulado(
      estado,
      String(estado.dia.id),
      corpoDoPedido(estado, pedido),
      () => `2026-12-02T11:${minuto}:00-03:00`
    )
    expect(resposta.status).toBe(201)
  })
}

/** Pedidos 1 e 2 do cenário 1: Ana com 2 Marmita grande e 1 Suco natural, Bia com 1 Marmita grande. */
const ANA_E_BIA = [
  {
    cliente: 'Ana',
    itens: [
      [1, 2],
      [3, 1],
    ],
  },
  { cliente: 'Bia', itens: [[1, 1]] },
]

const RELACAO_DO_CENARIO_1 = [
  ['Marmita grande', '3', 'R$ 84,00'],
  ['Suco natural', '1', 'R$ 8,00'],
]

async function preparar(page, { pedidos = [], ...opcoes } = {}) {
  const estado = await prepararApi(page, { itensCardapio: cardapio(), ...opcoes })
  semearPedidos(estado, pedidos)
  return estado
}

/** Registra pela tela um pedido em PIX e fecha a janela do cupom. */
async function registrarPelaTela(page, numero, { cliente = 'Maria', itens }) {
  for (const [nome, vezes] of itens) await escolherItem(page, nome, vezes)
  await preencherPedido(page, { cliente })
  await registrarPedidoNaTela(page)
  await fecharJanelaDoPedido(page, numero)
}

/** Seção `Pedidos de hoje`, para o cancelamento pela lista. */
function linhaDaLista(page, numero) {
  return page
    .getByRole('region', { name: 'Pedidos de hoje' })
    .getByRole('listitem')
    .filter({
      has: page.locator('.pedido-num', { hasText: new RegExp(`^Pedido ${numero}$`) }),
    })
}

async function esperarListaDePedidos(page, quantidade) {
  await expect(page.getByText('Carregando os pedidos do dia.')).toHaveCount(0)
  await expect(
    page.getByRole('region', { name: 'Pedidos de hoje' }).getByRole('listitem')
  ).toHaveCount(quantidade)
}

async function cancelarNaTela(page, numero) {
  await linhaDaLista(page, numero).getByRole('button', { name: 'Cancelar pedido' }).click()
  await linhaDaLista(page, numero).getByRole('button', { name: 'Confirmar cancelamento' }).click()
  await expect(linhaDaLista(page, numero).getByText('Cancelado', { exact: true })).toBeVisible()
}

async function irParaVendas(page) {
  await page.getByRole('button', { name: 'Vendas do dia', exact: true }).click()
  await expect(page.getByRole('form', { name: 'Registrar venda' })).toBeVisible()
  await expect(page.getByText('Carregando as movimentações do dia.')).toHaveCount(0)
}

/** A seção de itens vendidos vem depois da lista dos pedidos do dia. */
async function secaoDepoisDaLista(page) {
  const depois = await page.evaluate(() => {
    const titulo = (texto) =>
      [...document.querySelectorAll('h2')].find((h) => h.textContent === texto)
    const lista = titulo('Pedidos de hoje').closest('section')
    const itens = titulo('Itens vendidos hoje').closest('section')
    return Boolean(lista.compareDocumentPosition(itens) & Node.DOCUMENT_POSITION_FOLLOWING)
  })
  expect(depois).toBe(true)
}

/** Resposta de falha do servidor no formato do GlobalExceptionHandler. */
function falhaDoServidor() {
  return {
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ message: 'Erro interno.', status: 500 }),
  }
}

/** Promessa liberada pelo teste. */
function portao() {
  let liberar
  const promessa = new Promise((resolver) => {
    liberar = resolver
  })
  return { promessa, liberar }
}

/**
 * Cenários 1 a 10 do guia rápido da relação de itens vendidos no computador.
 * Em largura de celular, os cenários 1, 5 e 6, sem rolagem horizontal da
 * página e com a seção depois da lista dos pedidos do dia (cenário 15).
 */
export function testesItensVendidos({ celular = false } = {}) {
  test.describe('itens vendidos hoje', () => {
    test('cenário 1: soma por item dos pedidos, sem a venda sem pedido', async ({ page }) => {
      const estado = await preparar(page)
      await abrirPedidos(page)
      await esperarVazia(page)

      await registrarPelaTela(page, 1, {
        cliente: 'Ana',
        itens: [
          ['Marmita grande', 2],
          ['Suco natural', 1],
        ],
      })
      await registrarPelaTela(page, 2, { cliente: 'Bia', itens: [['Marmita grande', 1]] })

      await irParaVendas(page)
      await preencherVenda(page, { valor: '30,00' })
      await confirmarVenda(page)
      await expect(
        page.getByRole('region', { name: 'Movimentações do dia' }).getByRole('listitem')
      ).toHaveCount(3)

      await irParaPedidos(page)
      await expect(secao(page).locator('thead th')).toHaveText(['Item', 'Quantidade', 'Valor'])
      await esperarRelacao(page, RELACAO_DO_CENARIO_1, ['4', 'R$ 92,00'])
      await expect(secao(page).getByText('R$ 30,00')).toHaveCount(0)
      const lida = JSON.parse(itensVendidosSimulados(estado, '17').body)
      expect(lida.total).toEqual({ quantidade: 4, valor: '92.00' })
      if (celular) {
        await secaoDepoisDaLista(page)
        await semRolagemHorizontal(page)
      }
    })

    if (!celular) {
      test('cenário 2: da maior quantidade para a menor e, empatados, pelo nome', async ({
        page,
      }) => {
        await preparar(page, {
          pedidos: [
            {
              cliente: 'Ana',
              itens: [
                [3, 1],
                [4, 1],
              ],
            },
            { cliente: 'Bia', itens: [[2, 2]] },
          ],
        })
        await abrirPedidos(page)

        await esperarRelacao(
          page,
          [
            ['Marmita pequena', '2', 'R$ 40,00'],
            ['Água', '1', 'R$ 4,00'],
            ['Suco natural', '1', 'R$ 8,00'],
          ],
          ['4', 'R$ 52,00']
        )
      })

      test('cenário 3: preço e nome mudados no cardápio usam o que o pedido gravou', async ({
        page,
      }) => {
        const estado = await preparar(page, {
          pedidos: [
            { cliente: 'Ana', itens: [[1, 1]] },
            { cliente: 'Bia', itens: [[3, 1]] },
          ],
        })
        const item = (id) => estado.cardapio.itens.find((daLista) => daLista.id === id)
        item(1).preco = '30.00'
        item(3).nome = 'Suco da casa'

        await abrirPedidos(page)
        await registrarPelaTela(page, 3, {
          cliente: 'Caio',
          itens: [
            ['Marmita grande', 1],
            ['Suco da casa', 1],
          ],
        })

        await esperarRelacao(
          page,
          [
            ['Marmita grande', '2', 'R$ 58,00'],
            ['Suco da casa', '1', 'R$ 8,00'],
            ['Suco natural', '1', 'R$ 8,00'],
          ],
          ['4', 'R$ 74,00']
        )

        // Inativada no cardápio, a marmita continua na relação com o nome gravado.
        item(1).ativo = false
        await irParaVendas(page)
        await irParaPedidos(page)
        await esperarRelacao(
          page,
          [
            ['Marmita grande', '2', 'R$ 58,00'],
            ['Suco da casa', '1', 'R$ 8,00'],
            ['Suco natural', '1', 'R$ 8,00'],
          ],
          ['4', 'R$ 74,00']
        )
      })

      test('cenário 4: dia só com vendas sem pedido mostra a relação vazia', async ({ page }) => {
        await preparar(page, {
          dia: criarDia({ totalLancamentos: 1, totalEntradas: '30.00', resultado: '30.00' }),
          vendas: [
            {
              id: 4700,
              diaId: 17,
              valor: '30.00',
              canal: 'WHATSAPP_BALCAO',
              formaPagamento: 'PIX',
            },
          ],
        })
        await abrirPedidos(page)

        await esperarVazia(page)
        await expect(secao(page).getByText('Total de itens')).toHaveCount(0)
      })
    }

    test('cenário 5: registrar um pedido atualiza a relação sem recarregar', async ({ page }) => {
      const estado = await preparar(page, { pedidos: ANA_E_BIA })
      await abrirPedidos(page)
      await esperarRelacao(page, RELACAO_DO_CENARIO_1, ['4', 'R$ 92,00'])
      const leituras = estado.leiturasItensVendidos.length

      await registrarPelaTela(page, 3, { cliente: 'Caio', itens: [['Suco natural', 1]] })

      await esperarRelacao(
        page,
        [
          ['Marmita grande', '3', 'R$ 84,00'],
          ['Suco natural', '2', 'R$ 16,00'],
        ],
        ['5', 'R$ 100,00']
      )
      expect(estado.leiturasItensVendidos.length).toBe(leituras + 1)
      if (celular) await semRolagemHorizontal(page)
    })

    test('cenário 6: cancelar pela lista tira os itens, e desistir não pede de novo', async ({
      page,
    }) => {
      const estado = await preparar(page, { pedidos: ANA_E_BIA })
      await abrirPedidos(page)
      await esperarListaDePedidos(page, 2)
      await esperarRelacao(page, RELACAO_DO_CENARIO_1, ['4', 'R$ 92,00'])

      await cancelarNaTela(page, 2)

      await esperarRelacao(
        page,
        [
          ['Marmita grande', '2', 'R$ 56,00'],
          ['Suco natural', '1', 'R$ 8,00'],
        ],
        ['3', 'R$ 64,00']
      )
      const lida = JSON.parse(itensVendidosSimulados(estado, '17').body)
      expect(lida.itens).toEqual([
        { nome: 'Marmita grande', quantidade: 2, valor: '56.00' },
        { nome: 'Suco natural', quantidade: 1, valor: '8.00' },
      ])

      const leituras = estado.leiturasItensVendidos.length
      await linhaDaLista(page, 1).getByRole('button', { name: 'Cancelar pedido' }).click()
      await linhaDaLista(page, 1).getByRole('button', { name: 'Voltar' }).click()
      await page.waitForTimeout(300)
      expect(estado.leiturasItensVendidos.length).toBe(leituras)
      expect(estado.cancelamentos).toHaveLength(1)
      await esperarRelacao(
        page,
        [
          ['Marmita grande', '2', 'R$ 56,00'],
          ['Suco natural', '1', 'R$ 8,00'],
        ],
        ['3', 'R$ 64,00']
      )
      if (celular) {
        await secaoDepoisDaLista(page)
        await semRolagemHorizontal(page)
      }
    })

    if (!celular) {
      test('cenário 7: o estorno pela listagem tira os itens do pedido', async ({ page }) => {
        await preparar(page, { pedidos: ANA_E_BIA })
        await abrirPedidos(page)
        await esperarRelacao(page, RELACAO_DO_CENARIO_1, ['4', 'R$ 92,00'])

        await irParaVendas(page)
        const venda = page
          .getByRole('region', { name: 'Movimentações do dia' })
          .getByRole('listitem')
          .filter({ hasText: 'Pedido 1, Ana' })
        await venda.getByRole('button', { name: 'Estornar' }).click()
        await venda.getByRole('button', { name: 'Confirmar estorno' }).click()
        await expect(venda).toContainText('Estornada em')

        await irParaPedidos(page)
        await esperarRelacao(page, [['Marmita grande', '1', 'R$ 28,00']], ['1', 'R$ 28,00'])
      })

      test('cenário 8: com todos os pedidos cancelados a relação fica vazia', async ({ page }) => {
        await preparar(page, { pedidos: [{ cliente: 'Ana', itens: [[1, 1]] }] })
        await abrirPedidos(page)
        await esperarListaDePedidos(page, 1)
        await esperarRelacao(page, [['Marmita grande', '1', 'R$ 28,00']], ['1', 'R$ 28,00'])

        await cancelarNaTela(page, 1)

        await esperarVazia(page)
      })

      test('cenário 9, passo 1: carregamento sem tabela e sem zeros', async ({ page }) => {
        const espera = portao()
        await preparar(page, {
          pedidos: ANA_E_BIA,
          responderItensVendidos: async () => {
            await espera.promessa
            return undefined
          },
        })
        await page.goto('/')
        await expect(page.getByRole('form', { name: 'Registrar venda' })).toBeVisible()
        await page.getByRole('button', { name: 'Pedidos', exact: true }).click()

        await expect(secao(page).getByRole('status')).toHaveText(CARREGANDO)
        await expect(secao(page).getByRole('table')).toHaveCount(0)
        await expect(secao(page)).not.toContainText('R$')
        await expect(secao(page).getByText(VAZIA)).toHaveCount(0)

        espera.liberar()
        await esperarRelacao(page, RELACAO_DO_CENARIO_1, ['4', 'R$ 92,00'])
        await expect(secao(page).getByText(CARREGANDO)).toHaveCount(0)
      })

      test('cenário 9, passo 2: falha, registro funcionando e Tentar de novo', async ({ page }) => {
        let foraDoAr = true
        const nova = portao()
        const estado = await preparar(page, {
          pedidos: ANA_E_BIA,
          responderItensVendidos: async () => {
            if (foraDoAr) return falhaDoServidor()
            await nova.promessa
            return undefined
          },
        })
        await abrirPedidos(page)

        await expect(secao(page).getByRole('alert')).toHaveText(FALHA)
        await expect(secao(page).getByRole('table')).toHaveCount(0)

        await registrarPelaTela(page, 3, { cliente: 'Caio', itens: [['Suco natural', 1]] })
        expect(estado.pedidos).toHaveLength(3)
        await expect(secao(page).getByRole('alert')).toHaveText(FALHA)

        foraDoAr = false
        const tentar = secao(page).getByRole('button', { name: 'Tentar de novo' })
        await tentar.click()
        await expect(tentar).toBeDisabled()
        nova.liberar()

        await esperarRelacao(
          page,
          [
            ['Marmita grande', '3', 'R$ 84,00'],
            ['Suco natural', '2', 'R$ 16,00'],
          ],
          ['5', 'R$ 100,00']
        )
        await expect(secao(page).getByRole('alert')).toHaveCount(0)
        await expect(secao(page).getByRole('button', { name: 'Tentar de novo' })).toHaveCount(0)
      })

      test('cenário 9, passo 3: a recarga que falha esconde a tabela', async ({ page }) => {
        let foraDoAr = false
        await preparar(page, {
          pedidos: ANA_E_BIA,
          responderItensVendidos: async () => (foraDoAr ? falhaDoServidor() : undefined),
        })
        await abrirPedidos(page)
        await esperarRelacao(page, RELACAO_DO_CENARIO_1, ['4', 'R$ 92,00'])
        foraDoAr = true

        await registrarPelaTela(page, 3, { cliente: 'Caio', itens: [['Suco natural', 1]] })

        await expect(secao(page).getByRole('alert')).toHaveText(FALHA)
        await expect(secao(page).getByRole('table')).toHaveCount(0)
      })

      test('cenário 9, passo 4: com a primeira resposta atrasada vale a segunda', async ({
        page,
      }) => {
        const atrasada = portao()
        let atrasarProxima = false
        const estado = await preparar(page, {
          responderItensVendidos: async () => {
            if (!atrasarProxima) return undefined
            atrasarProxima = false
            // A leitura do primeiro registro sai antes do segundo e chega por último.
            const antiga = itensVendidosSimulados(estado, '17')
            await atrasada.promessa
            return antiga
          },
        })
        await abrirPedidos(page)
        await esperarVazia(page)
        atrasarProxima = true

        await registrarPelaTela(page, 1, { cliente: 'Ana', itens: [['Marmita grande', 1]] })
        await registrarPelaTela(page, 2, { cliente: 'Bia', itens: [['Suco natural', 1]] })
        await esperarRelacao(
          page,
          [
            ['Marmita grande', '1', 'R$ 28,00'],
            ['Suco natural', '1', 'R$ 8,00'],
          ],
          ['2', 'R$ 36,00']
        )

        atrasada.liberar()
        await page.waitForTimeout(300)
        await esperarRelacao(
          page,
          [
            ['Marmita grande', '1', 'R$ 28,00'],
            ['Suco natural', '1', 'R$ 8,00'],
          ],
          ['2', 'R$ 36,00']
        )
      })

      test('cenário 10: caixa fechado em outra aba leva a seção ao dia novo', async ({ page }) => {
        const estado = await preparar(page, { pedidos: ANA_E_BIA })
        await abrirPedidos(page)
        await esperarRelacao(page, RELACAO_DO_CENARIO_1, ['4', 'R$ 92,00'])

        // Outra aba do navegador fecha o caixa no servidor.
        estado.encerrados = [
          { ...estado.dia, estado: 'ENCERRADO', encerradoEm: '2026-12-02T13:00:00-03:00' },
          ...estado.encerrados,
        ]
        estado.dia = criarDia({ id: 18, horaInicio: '13:00:00' })

        await escolherItem(page, 'Suco natural')
        await preencherPedido(page, { cliente: 'Caio' })
        await registrarPedidoNaTela(page)

        await expect(
          page.getByText('Este dia está encerrado e não aceita lançamentos.', { exact: false })
        ).toBeVisible()
        await esperarVazia(page)
        expect(estado.leiturasItensVendidos.at(-1).diaId).toBe('18')
      })
    }
  })
}
