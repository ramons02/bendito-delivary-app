import { expect, test } from '@playwright/test'
import { criarDia, fechamentoSimulado, prepararApi } from '../apoio.js'
import { abrirDetalheDa, janelaCabeNaTela, semRolagemHorizontal } from '../apoio/detalhe.js'
import { baixarPeloBotao } from '../apoio/exportacao.js'
import { abrirHistoricoCarregado, diaEncerrado } from '../apoio/historico.js'
import { cancelamentoSimulado, registrarPedidoSimulado } from '../apoio/pedido.js'

// O texto de moeda é comparado com o espaço não separável normalizado.
const normalizar = (texto) => texto.replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim()

const CARDAPIO = [
  { id: 1, nome: 'Marmita grande', preco: '28.00', ativo: true },
  { id: 2, nome: 'Marmita pequena', preco: '20.00', ativo: true },
]

/** Dia encerrado sem lançamentos nem pedidos, o do cenário 1 do guia rápido do detalhe. */
const DIA_SEM_PEDIDOS = diaEncerrado({
  id: 10,
  dataInicio: '2026-11-30',
  horaInicio: '08:00:00',
  encerradoEm: '2026-11-30T21:00:00-03:00',
  totalLancamentos: 0,
  trocoInicial: '0.00',
  valorEsperado: '0.00',
  valorContado: '0.00',
  diferenca: '0.00',
  situacao: 'EXATO',
})

/** Registra o pedido na simulação, pelas regras do registro, com o horário informado. */
function registrar(estado, { cliente, itens, forma, recebido, hora }) {
  const precos = Object.fromEntries(CARDAPIO.map((item) => [item.id, Number(item.preco)]))
  const total = itens.reduce((soma, [id, quantidade]) => soma + precos[id] * quantidade, 0)
  const resposta = registrarPedidoSimulado(
    estado,
    String(estado.dia.id),
    {
      cliente,
      itens: itens.map(([itemCardapioId, quantidade]) => ({ itemCardapioId, quantidade })),
      total: total.toFixed(2),
      canal: 'IFOOD',
      formaPagamento: forma,
      valorRecebido: recebido ?? null,
    },
    () => `${estado.dia.dataInicio}T${hora}:00-03:00`
  )
  expect(resposta.status).toBe(201)
  return JSON.parse(resposta.body)
}

function cancelar(estado, pedido) {
  const resposta = cancelamentoSimulado(estado, String(estado.dia.id), String(pedido.id))
  expect(resposta.status).toBe(200)
}

/** Encerra o dia em andamento pela conferência e pelo encerramento da simulação (HU-008). */
function encerrar(estado) {
  const diaId = String(estado.dia.id)
  const conferido = fechamentoSimulado(
    estado,
    { diaId, valorContado: '20.00', trocoInicial: '0.00' },
    { encerrar: false }
  )
  expect(conferido.status).toBe(200)
  const { valorEsperado } = JSON.parse(conferido.body)
  const encerrado = fechamentoSimulado(
    estado,
    { diaId, valorContado: '20.00', trocoInicial: '0.00', valorEsperado },
    { encerrar: true }
  )
  expect(encerrado.status).toBe(200)
}

/**
 * Massa dos cenários 11 e 12 do guia rápido do detalhe: o dia 17 (02/12) com
 * os pedidos de Ana, Bruno e Carla, o de Carla cancelado; o dia 18 (03/12)
 * com um único pedido, cancelado; e o dia 10 (30/11) sem pedidos. Os pedidos
 * são registrados e cancelados e os dias encerrados pelas regras da simulação,
 * antes de a tela abrir.
 */
async function preparar(page) {
  const estado = await prepararApi(page, {
    itensCardapio: CARDAPIO,
    encerrados: [DIA_SEM_PEDIDOS],
  })
  registrar(estado, { cliente: 'Ana', itens: [[1, 2]], forma: 'PIX', hora: '12:05' })
  registrar(estado, {
    cliente: 'Bruno',
    itens: [[2, 1]],
    forma: 'DINHEIRO',
    recebido: '20.00',
    hora: '12:20',
  })
  const carla = registrar(estado, {
    cliente: 'Carla',
    itens: [[1, 1]],
    forma: 'PIX',
    hora: '12:40',
  })
  cancelar(estado, carla)
  encerrar(estado)

  estado.dia = criarDia({ id: 18, dataInicio: '2026-12-03' })
  const davi = registrar(estado, { cliente: 'Davi', itens: [[2, 1]], forma: 'PIX', hora: '12:10' })
  cancelar(estado, davi)
  encerrar(estado)
  return estado
}

function secaoItens(janela) {
  return janela.getByRole('region', { name: 'Itens vendidos' })
}

function secaoPedidos(janela) {
  return janela.getByRole('region', { name: 'Pedidos do dia' })
}

/** Linhas da tabela de itens vendidos, cabeçalho e rodapé inclusive. */
async function linhasDaTabela(janela) {
  const linhas = await secaoItens(janela)
    .locator('tr')
    .evaluateAll((trs) =>
      trs.map((tr) => [...tr.querySelectorAll('th, td')].map((celula) => celula.textContent))
    )
  return linhas.map((linha) => linha.map(normalizar))
}

/** Pedidos da seção, como `[número, cliente, linha de apoio, total, cancelado]`. */
async function pedidosDaSecao(janela) {
  const linhas = await secaoPedidos(janela)
    .getByRole('listitem')
    .evaluateAll((lis) =>
      lis.map((li) => [
        li.querySelector('.pedido-num').textContent,
        li.querySelector('.pedido-cliente').textContent,
        li.querySelector('.pedido-meta').textContent,
        li.querySelector('.pedido-total').textContent,
        li.querySelector('.etiqueta')?.textContent ?? '',
      ])
    )
  return linhas.map((linha) => linha.map(normalizar))
}

/**
 * Cenários 11 e 12 do guia rápido do detalhe do dia encerrado (spec 010,
 * História 3) e o passo 2 do cenário 12 do guia rápido dos itens vendidos: o
 * bloco `Itens vendidos` do CSV igual à seção. Em largura de celular, os
 * mesmos fluxos, com a janela na largura da tela e sem rolagem horizontal.
 */
export function testesDetalhePedidos({ celular = false } = {}) {
  test.describe('itens vendidos e pedidos no detalhe', () => {
    test('cenário 11: itens vendidos sem o cancelado e pedidos com o cancelado marcado', async ({
      page,
    }) => {
      const estado = await preparar(page)
      await abrirHistoricoCarregado(page)
      const janela = await abrirDetalheDa(page, '02/12/2026')

      expect(await linhasDaTabela(janela)).toEqual([
        ['Item', 'Quantidade', 'Valor'],
        ['Marmita grande', '2', 'R$ 56,00'],
        ['Marmita pequena', '1', 'R$ 20,00'],
        ['Total de itens', '3', 'R$ 76,00'],
      ])
      expect(await pedidosDaSecao(janela)).toEqual([
        ['Pedido 3', 'Carla', '12:40 · 1 item · PIX', 'R$ 28,00', 'Cancelado'],
        ['Pedido 2', 'Bruno', '12:20 · 1 item · Dinheiro', 'R$ 20,00', ''],
        ['Pedido 1', 'Ana', '12:05 · 2 itens · PIX', 'R$ 56,00', ''],
      ])
      await expect(secaoItens(janela).getByRole('button')).toHaveCount(0)
      await expect(secaoPedidos(janela).getByRole('button')).toHaveCount(0)

      const venda = janela
        .getByRole('region', { name: 'Movimentações do dia' })
        .getByRole('listitem')
        .filter({ hasText: 'Pedido 3, Carla' })
      await expect(venda).toContainText('Estornada')
      expect(estado.pedidosDetalhe).toContain('17')

      // Passo 2 do cenário 12 do guia rápido dos itens vendidos: o CSV traz o mesmo bloco.
      const { linhas } = await baixarPeloBotao(
        page,
        janela.getByRole('button', { name: 'Exportar CSV' })
      )
      const inicio = linhas.indexOf('Itens vendidos')
      expect(inicio).toBe(linhas.indexOf('Situação;Exato') + 2)
      expect(linhas.slice(inicio, inicio + 5)).toEqual([
        'Itens vendidos',
        'Item;Quantidade;Valor',
        '"Marmita grande";2;56,00',
        '"Marmita pequena";1;20,00',
        '',
      ])
      expect(linhas[inicio + 5]).toMatch(/^Horário;Tipo;/)

      if (celular) {
        await janelaCabeNaTela(page, janela)
        await semRolagemHorizontal(page)
      }
    })

    test('cenário 12: sem pedidos não há as seções, e com todos cancelados a relação fica vazia', async ({
      page,
    }) => {
      await preparar(page)
      await abrirHistoricoCarregado(page)

      let janela = await abrirDetalheDa(page, '30/11/2026')
      await expect(janela.getByRole('region', { name: 'Movimentações do dia' })).toBeVisible()
      await expect(secaoItens(janela)).toHaveCount(0)
      await expect(secaoPedidos(janela)).toHaveCount(0)
      await expect(janela.getByText('Ainda não há itens vendidos.')).toHaveCount(0)
      await janela.getByRole('button', { name: 'Voltar ao histórico' }).click()

      janela = await abrirDetalheDa(page, '03/12/2026')
      await expect(secaoItens(janela).getByText('Ainda não há itens vendidos.')).toBeVisible()
      await expect(secaoItens(janela).getByRole('table')).toHaveCount(0)
      expect(await pedidosDaSecao(janela)).toEqual([
        ['Pedido 1', 'Davi', '12:10 · 1 item · PIX', 'R$ 20,00', 'Cancelado'],
      ])

      const { linhas } = await baixarPeloBotao(
        page,
        janela.getByRole('button', { name: 'Exportar CSV' })
      )
      expect(linhas).not.toContain('Itens vendidos')

      if (celular) {
        await janelaCabeNaTela(page, janela)
        await semRolagemHorizontal(page)
      }
    })
  })
}
