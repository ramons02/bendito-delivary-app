import { expect, test } from '@playwright/test'
import { criarDia, prepararApi } from '../apoio.js'
import { semRolagemHorizontal } from '../apoio/cardapio.js'
import {
  MENSAGENS_PEDIDO,
  abrirPedidos,
  cancelamentoSimulado,
  cardapioDoGuia,
  escolherItem,
  fecharJanelaDoPedido,
  irParaPedidos,
  janelaDoPedido,
  listaPedidosSimulada,
  nomesDoPedido,
  preencherPedido,
  registrarPedidoNaTela,
  registrarPedidoSimulado,
} from '../apoio/pedido.js'
import { impressoes, registrarImpressoes, terminarImpressao } from './cupom.js'

const CARREGANDO = 'Carregando os pedidos do dia.'
const VAZIA = 'Ainda não houve pedidos hoje.'
const FALHA_LISTA = 'Não foi possível atualizar os pedidos.'
const FALHA_CANCELAMENTO = 'Não foi possível cancelar o pedido.'

// O texto de moeda é comparado com o espaço não separável normalizado.
const normalizar = (texto) => texto.replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim()

/** Seção `Pedidos de hoje` da aba Pedidos. */
function secao(page) {
  return page.getByRole('region', { name: 'Pedidos de hoje' })
}

/** Linhas da lista, na ordem da tela. */
function linhas(page) {
  return secao(page).getByRole('list', { name: 'Pedidos de hoje' }).getByRole('listitem')
}

/** Linha da lista pelo número do pedido. */
function linha(page, numero) {
  return linhas(page).filter({
    has: page.locator('.pedido-num', { hasText: new RegExp(`^Pedido ${numero}$`) }),
  })
}

function botao(page, numero, nome) {
  return linha(page, numero).getByRole('button', { name: nome, exact: true })
}

async function numerosDaLista(page) {
  return (await linhas(page).locator('.pedido-num').allTextContents()).map(normalizar)
}

/** Nomes dos botões de uma linha, na ordem da tela. */
async function botoesDa(page, numero) {
  return (await linha(page, numero).getByRole('button').allTextContents()).map(normalizar)
}

/** Corpo do registro na simulação, a partir de pares `[itemCardapioId, quantidade]`. */
function corpoDoPedido({ cliente, itens, forma, recebido }) {
  const precos = Object.fromEntries(cardapioDoGuia().map((item) => [item.id, Number(item.preco)]))
  const total = itens.reduce((soma, [id, quantidade]) => soma + precos[id] * quantidade, 0)
  return {
    cliente,
    itens: itens.map(([itemCardapioId, quantidade]) => ({ itemCardapioId, quantidade })),
    total: total.toFixed(2),
    canal: 'IFOOD',
    formaPagamento: forma,
    valorRecebido: recebido ?? null,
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
      corpoDoPedido(pedido),
      () => `2026-12-02T11:${minuto}:00-03:00`
    )
    expect(resposta.status).toBe(201)
  })
}

/** Os três pedidos do cenário 1 do guia rápido: Ana, Bruno e Carla. */
const PEDIDOS_DO_GUIA = [
  { cliente: 'Ana', itens: [[1, 2]], forma: 'PIX' },
  { cliente: 'Bruno', itens: [[2, 1]], forma: 'DINHEIRO', recebido: '20.00' },
  {
    cliente: 'Carla',
    itens: [
      [1, 1],
      [3, 1],
    ],
    forma: 'CARTAO_DEBITO',
  },
]

/** Prepara a simulação com o cardápio do guia e, se pedido, os pedidos já gravados. */
async function preparar(page, { pedidos = [], ...opcoes } = {}) {
  const estado = await prepararApi(page, { itensCardapio: cardapioDoGuia(), ...opcoes })
  semearPedidos(estado, pedidos)
  return estado
}

/** Espera a lista do dia na tela, com a quantidade de linhas pedida. */
async function esperarLista(page, quantidade) {
  await expect(secao(page).getByText(CARREGANDO)).toHaveCount(0)
  await expect(linhas(page)).toHaveCount(quantidade)
}

/** Registra pela tela um pedido do cenário 1 e fecha a janela do cupom. */
async function registrarPelaTela(page, numero, { cliente, itens, forma, recebido }) {
  for (const [nome, vezes] of itens) await escolherItem(page, nome, vezes)
  await preencherPedido(page, { cliente, forma })
  if (recebido) await page.getByRole('button', { name: recebido }).click()
  await registrarPedidoNaTela(page)
  await fecharJanelaDoPedido(page, numero)
}

async function cancelarNaTela(page, numero) {
  await botao(page, numero, 'Cancelar pedido').click()
  await botao(page, numero, 'Confirmar cancelamento').click()
}

async function valorDoPainel(page, rotulo) {
  const cartao = page.locator('.kpi').filter({ has: page.getByText(rotulo, { exact: true }) })
  return normalizar(await cartao.locator('.kpi-valor').innerText())
}

async function esperarPainel(page, rotulo, esperado) {
  await expect.poll(() => valorDoPainel(page, rotulo)).toBe(esperado)
}

async function irParaVendas(page) {
  await page.getByRole('button', { name: 'Vendas do dia', exact: true }).click()
  await expect(page.getByText('Carregando as movimentações do dia.')).toHaveCount(0)
}

function movimentacao(page, descricao) {
  return page
    .getByRole('region', { name: 'Movimentações do dia' })
    .getByRole('listitem')
    .filter({ hasText: descricao })
}

/** Confere que os botões da seção têm alvo de toque de pelo menos 44 px de altura. */
async function alvosGrandes(page) {
  const alturas = await secao(page)
    .getByRole('button')
    .evaluateAll((botoes) => botoes.map((elemento) => elemento.getBoundingClientRect().height))
  expect(alturas.length).toBeGreaterThan(0)
  for (const altura of alturas) expect(altura).toBeGreaterThanOrEqual(44)
}

/** Fecha o dia em andamento na simulação, como outra aba do navegador faria. */
function fecharCaixaNoServidor(estado) {
  estado.encerrados = [
    { ...estado.dia, estado: 'ENCERRADO', encerradoEm: '2026-12-02T13:00:00-03:00' },
    ...estado.encerrados,
  ]
  estado.dia = criarDia({ id: 18, dataInicio: '2026-12-02', horaInicio: '13:00:00' })
}

/**
 * Cenários 1 e 2 do guia rápido da lista e, no computador, os passos 1, 2 e 4
 * do cenário 12. Em largura de celular, os cenários 1 e 2 sem rolagem
 * horizontal (cenário 15).
 */
export function testesListaPedidos({ celular = false } = {}) {
  test.describe('pedidos de hoje', () => {
    test('cenário 1: os pedidos do dia, do mais recente para o mais antigo', async ({ page }) => {
      await preparar(page)
      await abrirPedidos(page)
      await esperarLista(page, 0)

      await registrarPelaTela(page, 1, {
        cliente: 'Ana',
        itens: [['Marmita grande', 2]],
        forma: 'PIX',
      })
      await registrarPelaTela(page, 2, {
        cliente: 'Bruno',
        itens: [['Marmita pequena', 1]],
        forma: 'Dinheiro',
        recebido: 'Valor exato',
      })
      await registrarPelaTela(page, 3, {
        cliente: 'Carla',
        itens: [
          ['Marmita grande', 1],
          ['Suco natural', 1],
        ],
        forma: 'Cartão de Débito',
      })

      await esperarLista(page, 3)
      expect(await numerosDaLista(page)).toEqual(['Pedido 3', 'Pedido 2', 'Pedido 1'])
      const esperado = [
        [3, 'Carla', '12:02 · 2 itens · Cartão de Débito', 'R$ 36,00'],
        [2, 'Bruno', '12:01 · 1 item · Dinheiro', 'R$ 20,00'],
        [1, 'Ana', '12:00 · 2 itens · PIX', 'R$ 56,00'],
      ]
      for (const [numero, cliente, meta, total] of esperado) {
        const daLinha = linha(page, numero)
        await expect(daLinha.locator('.pedido-cliente')).toHaveText(cliente)
        expect(normalizar(await daLinha.locator('.pedido-meta').innerText())).toBe(meta)
        expect(normalizar(await daLinha.locator('.pedido-total').innerText())).toBe(total)
        expect(await botoesDa(page, numero)).toEqual(['Reimprimir', 'WhatsApp', 'Cancelar pedido'])
      }
      await expect(secao(page).getByText('Cancelado', { exact: true })).toHaveCount(0)
      await expect(secao(page).getByRole('button', { name: 'WhatsApp' })).toHaveCount(3)
      if (celular) {
        await semRolagemHorizontal(page)
        await alvosGrandes(page)
      }
    })

    test('cenário 2: lista vazia, atualização ao registrar e ao voltar à aba', async ({ page }) => {
      let liberar
      const espera = new Promise((resolver) => {
        liberar = resolver
      })
      const estado = await preparar(page, {
        responderListaPedidos: async () => {
          if (estado.listasPedidos.length === 1) await espera
          return undefined
        },
      })
      await page.goto('/')
      await expect(page.getByRole('form', { name: 'Registrar venda' })).toBeVisible()
      await page.getByRole('button', { name: 'Pedidos', exact: true }).click()

      await expect(secao(page).getByRole('status')).toHaveText(CARREGANDO)
      await expect(secao(page).getByText(VAZIA)).toHaveCount(0)
      liberar()
      await expect(secao(page).getByText(VAZIA)).toBeVisible()

      await registrarPelaTela(page, 1, {
        cliente: 'Ana',
        itens: [['Marmita grande', 1]],
        forma: 'PIX',
      })
      await esperarLista(page, 1)
      expect(await numerosDaLista(page)).toEqual(['Pedido 1'])
      await expect(secao(page).getByText(VAZIA)).toHaveCount(0)
      expect(estado.listasPedidos).toHaveLength(2)

      await page.getByRole('button', { name: 'Vendas do dia', exact: true }).click()
      await expect(page.getByRole('form', { name: 'Registrar venda' })).toBeVisible()
      await irParaPedidos(page)
      await esperarLista(page, 1)
      expect(estado.listasPedidos).toHaveLength(3)

      // Sem pedidos periódicos: nada novo enquanto a aba fica parada.
      await page.waitForTimeout(1500)
      expect(estado.listasPedidos).toHaveLength(3)
      if (celular) await semRolagemHorizontal(page)
    })

    if (!celular) {
      test('cenário 12, passo 1: falha da primeira lista e Tentar de novo', async ({ page }) => {
        let foraDoAr = true
        let liberarFalha
        const falha = new Promise((resolver) => {
          liberarFalha = resolver
        })
        let liberarNova
        const nova = new Promise((resolver) => {
          liberarNova = resolver
        })
        await preparar(page, {
          pedidos: PEDIDOS_DO_GUIA,
          responderListaPedidos: async ({ rota }) => {
            if (foraDoAr) {
              await falha
              await rota.abort('failed')
              return 'abortada'
            }
            await nova
            return undefined
          },
        })
        await page.goto('/')
        await expect(page.getByRole('form', { name: 'Registrar venda' })).toBeVisible()
        await page.getByRole('button', { name: 'Pedidos', exact: true }).click()

        await expect(secao(page).getByRole('status')).toHaveText(CARREGANDO)
        liberarFalha()
        await expect(secao(page).getByRole('alert')).toHaveText(FALHA_LISTA)
        await expect(secao(page).getByText(CARREGANDO)).toHaveCount(0)
        await expect(secao(page).getByText(VAZIA)).toHaveCount(0)
        await expect(linhas(page)).toHaveCount(0)

        foraDoAr = false
        const tentar = secao(page).getByRole('button', { name: 'Tentar de novo' })
        await tentar.click()
        await expect(tentar).toBeDisabled()
        liberarNova()
        await esperarLista(page, 3)
        await expect(secao(page).getByText(FALHA_LISTA)).toHaveCount(0)
      })

      test('cenário 12, passo 2: falha da lista ao registrar mantém as linhas', async ({
        page,
      }) => {
        const estado = await preparar(page, {
          pedidos: PEDIDOS_DO_GUIA.slice(0, 1),
          responderListaPedidos: async () =>
            estado.listasPedidos.length > 1
              ? {
                  status: 500,
                  contentType: 'application/json',
                  body: JSON.stringify({ sucesso: false, mensagem: 'Erro interno.' }),
                }
              : undefined,
        })
        await abrirPedidos(page)
        await esperarLista(page, 1)

        await registrarPelaTela(page, 2, {
          cliente: 'Bruno',
          itens: [['Marmita pequena', 1]],
          forma: 'PIX',
        })

        await expect(secao(page).getByRole('alert')).toHaveText(FALHA_LISTA)
        await expect(linhas(page)).toHaveCount(1)
        expect(await numerosDaLista(page)).toEqual(['Pedido 1'])
        await expect(secao(page).getByText(VAZIA)).toHaveCount(0)
      })

      test('cenário 12, passo 4: só a lista mais recente vale', async ({ page }) => {
        let liberar
        const espera = new Promise((resolver) => {
          liberar = resolver
        })
        const estado = await preparar(page, {
          responderListaPedidos: async () => {
            if (estado.listasPedidos.length !== 1) return undefined
            // A primeira lista sai antes do registro e chega por último, ainda vazia.
            const antiga = listaPedidosSimulada(estado, '17')
            await espera
            return antiga
          },
        })
        await abrirPedidos(page)
        await expect(secao(page).getByRole('status')).toHaveText(CARREGANDO)

        await registrarPelaTela(page, 1, {
          cliente: 'Ana',
          itens: [['Marmita grande', 1]],
          forma: 'PIX',
        })
        await esperarLista(page, 1)
        liberar()
        await expect.poll(() => estado.listasPedidos.length).toBe(2)
        await page.waitForTimeout(300)
        await expect(linhas(page)).toHaveCount(1)
        await expect(secao(page).getByText(VAZIA)).toHaveCount(0)
      })
    }
  })
}

/**
 * Cenários 3 a 8 e passo 3 do cenário 12 do guia rápido da lista no
 * computador, com o estorno pela listagem (História 3) e, por referência, o
 * passo 5 do cenário 10 do guia rápido da spec 006 (o painel volta ao valor
 * anterior depois do cancelamento). Em largura de celular, os cenários 3, 4,
 * 7 e 8, sem rolagem horizontal.
 */
export function testesCancelarPedido({ celular = false } = {}) {
  test.describe('cancelar pedido', () => {
    test('cenário 3: cancelar estorna a venda, tira dos totais e não reaproveita o número', async ({
      page,
    }) => {
      const estado = await preparar(page, { pedidos: PEDIDOS_DO_GUIA })
      await page.goto('/')
      await expect(page.getByRole('form', { name: 'Registrar venda' })).toBeVisible()
      await esperarPainel(page, 'Total de entradas', 'R$ 112,00')
      await esperarPainel(page, 'Dinheiro em gaveta', 'R$ 20,00')
      await irParaPedidos(page)
      await esperarLista(page, 3)

      await botao(page, 2, 'Cancelar pedido').click()
      await expect(botao(page, 2, 'Confirmar cancelamento')).toBeVisible()
      await expect(botao(page, 2, 'Voltar')).toBeFocused()
      await botao(page, 2, 'Confirmar cancelamento').click()

      await expect(linha(page, 2).getByText('Cancelado', { exact: true })).toBeVisible()
      expect(await botoesDa(page, 2)).toEqual(['Reimprimir'])
      expect(await numerosDaLista(page)).toEqual(['Pedido 3', 'Pedido 2', 'Pedido 1'])
      await expect(botao(page, 2, 'Reimprimir')).toBeFocused()
      expect(estado.cancelamentos).toHaveLength(1)
      expect(estado.cancelamentos[0].corpo).toBeNull()
      if (celular) await semRolagemHorizontal(page)

      // Passo 5 do cenário 10 do guia rápido da spec 006: o painel volta ao valor anterior.
      await irParaVendas(page)
      await esperarPainel(page, 'Total de entradas', 'R$ 92,00')
      await esperarPainel(page, 'Dinheiro em gaveta', 'R$ 0,00')
      const venda = movimentacao(page, 'Pedido 2, Bruno')
      await expect(venda).toContainText(/Estornada em \d{2}\/\d{2}\/\d{4} às \d{2}:\d{2}/)
      await expect(venda.getByRole('button', { name: 'Estornar' })).toHaveCount(0)

      await irParaPedidos(page)
      await esperarLista(page, 3)
      await escolherItem(page, 'Suco natural')
      await preencherPedido(page, { cliente: 'Davi' })
      await registrarPedidoNaTela(page)
      await expect(janelaDoPedido(page, 4)).toBeVisible()
    })

    test('cenário 4: Voltar e uma confirmação por vez, sem enviar nada', async ({ page }) => {
      const estado = await preparar(page, { pedidos: PEDIDOS_DO_GUIA })
      await abrirPedidos(page)
      await esperarLista(page, 3)

      await botao(page, 3, 'Cancelar pedido').click()
      await botao(page, 3, 'Voltar').click()
      await expect(secao(page).getByRole('button', { name: 'Confirmar cancelamento' })).toHaveCount(
        0
      )
      await expect(botao(page, 3, 'Cancelar pedido')).toBeFocused()

      await botao(page, 3, 'Cancelar pedido').click()
      await botao(page, 1, 'Cancelar pedido').click()
      await expect(secao(page).getByRole('button', { name: 'Confirmar cancelamento' })).toHaveCount(
        1
      )
      await expect(botao(page, 1, 'Confirmar cancelamento')).toBeVisible()
      await expect(botao(page, 3, 'Cancelar pedido')).toBeVisible()

      await page.getByRole('button', { name: 'Vendas do dia', exact: true }).click()
      await irParaPedidos(page)
      await esperarLista(page, 3)
      await expect(secao(page).getByRole('button', { name: 'Confirmar cancelamento' })).toHaveCount(
        0
      )

      expect(estado.cancelamentos).toHaveLength(0)
      expect(estado.vendas.some((venda) => venda.estornadoEm)).toBe(false)
      if (celular) await semRolagemHorizontal(page)
    })

    if (!celular) {
      test('cenário 5: o toque duplo envia um único cancelamento', async ({ page }) => {
        let liberar
        const espera = new Promise((resolver) => {
          liberar = resolver
        })
        const estado = await preparar(page, {
          pedidos: PEDIDOS_DO_GUIA,
          responderCancelamento: async () => {
            await espera
            return undefined
          },
        })
        await abrirPedidos(page)
        await esperarLista(page, 3)

        await botao(page, 2, 'Cancelar pedido').click()
        const confirmar = botao(page, 2, 'Confirmar cancelamento')
        await confirmar.dblclick()
        await expect(confirmar).toBeDisabled()
        liberar()

        await expect(linha(page, 2).getByText('Cancelado', { exact: true })).toBeVisible()
        expect(estado.cancelamentos).toHaveLength(1)
      })

      test('cenário 6: pedido já cancelado em outra aba', async ({ page }) => {
        const estado = await preparar(page, { pedidos: PEDIDOS_DO_GUIA })
        await abrirPedidos(page)
        await esperarLista(page, 3)

        await cancelarNaTela(page, 2)
        await expect(linha(page, 2).getByText('Cancelado', { exact: true })).toBeVisible()
        expect(await botoesDa(page, 2)).toEqual(['Reimprimir'])

        await botao(page, 3, 'Cancelar pedido').click()
        // Outra aba cancela o pedido 3 antes da confirmação desta.
        const terceiro = estado.pedidos.find((pedido) => pedido.numero === 3)
        expect(cancelamentoSimulado(estado, '17', String(terceiro.id)).status).toBe(200)
        const venda = estado.vendas.find((item) => item.id === terceiro.lancamentoId)
        const estornadoEm = venda.estornadoEm
        await botao(page, 3, 'Confirmar cancelamento').click()

        await expect(secao(page).getByRole('alert')).toHaveText(
          MENSAGENS_PEDIDO.PEDIDO_JA_CANCELADO
        )
        await expect(
          secao(page).getByRole('button', { name: 'Confirmar cancelamento' })
        ).toHaveCount(0)
        await expect(linha(page, 3).getByText('Cancelado', { exact: true })).toBeVisible()
        expect(await botoesDa(page, 3)).toEqual(['Reimprimir'])
        expect(venda.estornadoEm).toBe(estornadoEm)
      })
    }

    test('cenário 7: o estorno pela listagem cancela o pedido', async ({ page }) => {
      const estado = await preparar(page, {
        pedidos: [{ cliente: 'Duda', itens: [[2, 1]], forma: 'PIX' }],
      })
      await page.goto('/')
      await expect(page.getByRole('form', { name: 'Registrar venda' })).toBeVisible()
      await expect(page.getByText('Carregando as movimentações do dia.')).toHaveCount(0)

      const venda = movimentacao(page, 'Pedido 1, Duda')
      await venda.getByRole('button', { name: 'Estornar' }).click()
      await venda.getByRole('button', { name: 'Confirmar estorno' }).click()
      await expect(venda).toContainText('Estornada em')

      await irParaPedidos(page)
      await esperarLista(page, 1)
      await expect(linha(page, 1).getByText('Cancelado', { exact: true })).toBeVisible()
      expect(await botoesDa(page, 1)).toEqual(['Reimprimir'])
      expect(estado.cancelamentos).toHaveLength(0)
      if (celular) await semRolagemHorizontal(page)
    })

    test('cenário 8: dia encerrado com a tela aberta', async ({ page }) => {
      const estado = await preparar(page, { pedidos: PEDIDOS_DO_GUIA.slice(0, 2) })
      await abrirPedidos(page)
      await esperarLista(page, 2)
      await escolherItem(page, 'Marmita grande')

      fecharCaixaNoServidor(estado)
      await cancelarNaTela(page, 1)

      await expect(secao(page).getByRole('alert')).toHaveText(MENSAGENS_PEDIDO.DIA_ENCERRADO)
      await expect(secao(page).getByText(VAZIA)).toBeVisible()
      await expect(linhas(page)).toHaveCount(0)
      await expect(secao(page).getByRole('button', { name: 'Confirmar cancelamento' })).toHaveCount(
        0
      )
      expect(await nomesDoPedido(page)).toEqual(['Marmita grande'])
      expect(estado.listasPedidos.at(-1).diaId).toBe('18')
      expect(estado.vendas.some((venda) => venda.estornadoEm)).toBe(false)
      if (celular) await semRolagemHorizontal(page)
    })

    test('cenário 8, passo 4: lista do dia encerrado sem Cancelar pedido e sem trocar de dia', async ({
      page,
    }) => {
      const estado = await preparar(page, {
        pedidos: PEDIDOS_DO_GUIA,
        responderListaPedidos: async ({ estado: daSimulacao }) => {
          const resposta = listaPedidosSimulada(daSimulacao, '17')
          const corpo = JSON.parse(resposta.body)
          return { ...resposta, body: JSON.stringify({ ...corpo, estado: 'ENCERRADO' }) }
        },
      })
      await abrirPedidos(page)
      await esperarLista(page, 3)
      const leituras = estado.leiturasDoDia

      await expect(secao(page).getByRole('button', { name: 'Cancelar pedido' })).toHaveCount(0)
      await expect(secao(page).getByRole('button', { name: 'Reimprimir' })).toHaveCount(3)
      await page.waitForTimeout(300)
      expect(estado.leiturasDoDia).toBe(leituras)
      if (celular) await semRolagemHorizontal(page)
    })

    if (!celular) {
      test('cenário 12, passo 3: falha do cancelamento mantém a confirmação aberta', async ({
        page,
      }) => {
        const estado = await preparar(page, {
          pedidos: PEDIDOS_DO_GUIA,
          responderCancelamento: async ({ rota }) => {
            await rota.abort('failed')
            return 'abortada'
          },
        })
        await abrirPedidos(page)
        await esperarLista(page, 3)

        await cancelarNaTela(page, 2)

        await expect(secao(page).getByRole('alert')).toHaveText(FALHA_CANCELAMENTO)
        await expect(botao(page, 2, 'Confirmar cancelamento')).toBeEnabled()
        await expect(linha(page, 2).getByText('Cancelado', { exact: true })).toHaveCount(0)
        expect(estado.vendas.some((venda) => venda.estornadoEm)).toBe(false)

        await botao(page, 1, 'Cancelar pedido').click()
        await expect(secao(page).getByText(FALHA_CANCELAMENTO)).toHaveCount(0)
      })
    }
  })
}

/**
 * Testes de reimpressão pela lista da spec 016 (T033 e T034 dela), executados
 * aqui por referência: o cenário 9 e o passo 3 do cenário 10 do guia rápido da
 * spec 016, que são o cenário 13 do guia rápido da lista.
 */
export function testesReimprimirPedido({ celular = false } = {}) {
  test.describe('reimprimir pela lista', () => {
    test('cenário 9: Reimprimir abre o mesmo cupom, imprime e devolve o foco', async ({ page }) => {
      await registrarImpressoes(page)
      let liberar
      const espera = new Promise((resolver) => {
        liberar = resolver
      })
      const estado = await preparar(page, {
        pedidos: PEDIDOS_DO_GUIA,
        responderLeituraPedido: async () => {
          await espera
          return undefined
        },
      })
      await abrirPedidos(page)
      await esperarLista(page, 3)

      await botao(page, 2, 'Reimprimir').click()
      const janela = janelaDoPedido(page, 2)
      await expect(janela.getByRole('status')).toHaveText('Carregando o pedido.')
      liberar()
      const imprimir = janela.getByRole('button', { name: 'Imprimir', exact: true })
      await expect(imprimir).toBeFocused()
      const cupom = normalizar(await janela.locator('.cupom').innerText())
      for (const trecho of ['Pedido 2', 'Cliente: Bruno', '1 x Marmita pequena', 'R$ 20,00']) {
        expect(cupom).toContain(trecho)
      }
      expect(cupom).not.toContain('Pedido cancelado')
      // No modo de desenvolvimento o React repete o efeito da leitura ao montar a janela.
      expect(estado.leiturasPedido.length).toBeGreaterThan(0)
      if (celular) await semRolagemHorizontal(page)

      await imprimir.click()
      expect(await impressoes(page)).toEqual(['pedido'])
      await terminarImpressao(page)
      await janela.getByRole('button', { name: 'Fechar' }).click()
      await expect(janela).toHaveCount(0)
      await expect(botao(page, 2, 'Reimprimir')).toBeFocused()

      await cancelarNaTela(page, 3)
      await expect(linha(page, 3).getByText('Cancelado', { exact: true })).toBeVisible()
      await botao(page, 3, 'Reimprimir').click()
      const cancelada = janelaDoPedido(page, 3)
      await expect(cancelada.getByText('Pedido cancelado')).toBeVisible()
      await cancelada.getByRole('button', { name: 'Imprimir', exact: true }).click()
      expect(await impressoes(page)).toEqual(['pedido', 'pedido'])
      await terminarImpressao(page)
      await page.keyboard.press('Escape')
      await expect(cancelada).toHaveCount(0)
      await expect(botao(page, 3, 'Reimprimir')).toBeFocused()
    })

    test('cenário 10, passo 3: falha da leitura com Tentar de novo', async ({ page }) => {
      let falhar = true
      await preparar(page, {
        pedidos: PEDIDOS_DO_GUIA,
        responderLeituraPedido: async ({ rota }) => {
          if (!falhar) return undefined
          await rota.abort('failed')
          return 'abortada'
        },
      })
      await abrirPedidos(page)
      await esperarLista(page, 3)

      await botao(page, 1, 'Reimprimir').click()
      const janela = janelaDoPedido(page, 1)
      await expect(janela.getByRole('alert')).toHaveText('Não foi possível carregar o pedido.')
      if (celular) await semRolagemHorizontal(page)

      falhar = false
      await janela.getByRole('button', { name: 'Tentar de novo' }).click()
      await expect(janela.locator('.cupom')).toContainText('Cliente: Ana')
      await expect(janela.getByRole('alert')).toHaveCount(0)
      await janela.getByRole('button', { name: 'Fechar' }).click()
      await expect(botao(page, 1, 'Reimprimir')).toBeFocused()
    })
  })
}
