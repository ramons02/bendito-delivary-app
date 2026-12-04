import { expect, test } from '@playwright/test'
import { criarDia, prepararApi } from '../apoio.js'
import { semRolagemHorizontal } from '../apoio/cardapio.js'
import { fecharCaixa } from '../apoio/fechamento.js'
import {
  MENSAGENS_PEDIDO,
  abrirPedidos,
  cardapioDoGuia,
  escolherItem,
  formularioPedido,
  irParaPedidos,
  linhaDoPedido,
  listaDeEscolha,
  nomesDaEscolha,
  nomesDoPedido,
  preencherPedido,
  recusaGeralDoPedido,
  registrarPedidoNaTela,
  totalDoPedido,
} from '../apoio/pedido.js'

const ITENS_VAZIO = 'Toque em um item do cardápio para adicionar.'
const SEM_ATIVOS = 'Não há itens ativos. Cadastre itens na aba Cardápio.'
const SEM_RESULTADO = 'Nenhum item combina com a busca.'
const CARREGANDO = 'Carregando os itens do cardápio.'
const FALHA_CARREGAR = 'Não foi possível carregar o cardápio.'

// O texto de moeda é comparado com o espaço não separável normalizado.
const normalizar = (texto) => texto.replace(/ /g, ' ').replace(/\s+/g, ' ').trim()

/** Linhas da lista de movimentações da aba de vendas do dia. */
function movimentacoes(page) {
  return page.getByRole('region', { name: 'Movimentações do dia' }).getByRole('listitem')
}

async function textoDaMovimentacao(page, indice) {
  return normalizar(await movimentacoes(page).nth(indice).innerText())
}

function cartao(page, rotulo) {
  return page.locator('.kpi').filter({ has: page.getByText(rotulo, { exact: true }) })
}

async function esperarTotal(page, rotulo, esperado) {
  await expect
    .poll(async () => normalizar(await cartao(page, rotulo).locator('.kpi-valor').innerText()))
    .toBe(esperado)
}

/** Volta à aba de vendas do dia e espera o painel e a listagem. */
async function irParaVendas(page) {
  await page.getByRole('button', { name: 'Vendas do dia', exact: true }).click()
  await expect(page.getByRole('form', { name: 'Registrar venda' })).toBeVisible()
  await expect(page.getByText('Carregando os totais do dia.')).toHaveCount(0)
  await expect(page.getByText('Carregando as movimentações do dia.')).toHaveCount(0)
}

/** As duas colunas ficam uma sobre a outra na largura de celular. */
async function colunasEmPilha(page) {
  const escolha = await page.getByRole('region', { name: 'Itens do cardápio' }).boundingBox()
  const pedido = await formularioPedido(page).boundingBox()
  expect(pedido.y).toBeGreaterThanOrEqual(escolha.y + escolha.height)
  expect(Math.abs(pedido.x - escolha.x)).toBeLessThan(2)
}

function avisoRegistrado(page, numero) {
  return formularioPedido(page)
    .getByRole('status')
    .filter({ hasText: `Pedido ${numero} registrado.` })
}

/** Monta e registra um pedido simples de uma marmita grande, em PIX. */
async function registrarSimples(page, cliente, numero) {
  await escolherItem(page, 'Marmita grande')
  await preencherPedido(page, { cliente })
  await registrarPedidoNaTela(page)
  await expect(avisoRegistrado(page, numero)).toBeVisible()
}

/** Cenários 1, 2 e passo 1 do cenário 16: montar o pedido. */
export function testesPedidoMontar({ celular = false } = {}) {
  const conferirLargura = async (page) => {
    if (celular) await semRolagemHorizontal(page)
  }

  test.describe('montar o pedido', () => {
    test('a aba Pedidos fica entre Vendas do dia e Cardápio', async ({ page }) => {
      await prepararApi(page, { itensCardapio: cardapioDoGuia() })
      await abrirPedidos(page)

      const abas = page.getByRole('navigation', { name: 'Seções' }).getByRole('button')
      await expect(abas).toHaveText(['Vendas do dia', 'Pedidos', 'Cardápio', 'Histórico', 'Sair'])
      await expect(page.getByRole('button', { name: 'Pedidos', exact: true })).toHaveAttribute(
        'aria-current',
        'page'
      )
      if (celular) await colunasEmPilha(page)
    })

    test('cenário 1: monta o pedido só com os itens ativos', async ({ page }) => {
      await prepararApi(page, { itensCardapio: cardapioDoGuia() })
      await abrirPedidos(page)

      expect(await nomesDaEscolha(page)).toEqual([
        'Marmita grande',
        'Marmita pequena',
        'Suco natural',
        'Refrigerante lata',
        'Feijão tropeiro',
      ])
      await expect(listaDeEscolha(page).getByText('Prato antigo')).toHaveCount(0)
      await expect(formularioPedido(page).getByText(ITENS_VAZIO)).toBeVisible()

      await escolherItem(page, 'Marmita grande', 2)
      await escolherItem(page, 'Suco natural')
      await expect(page.getByLabel('Quantidade de Marmita grande')).toHaveText('2')
      await expect(page.getByLabel('Quantidade de Suco natural')).toHaveText('1')
      await expect(linhaDoPedido(page, 'Marmita grande').locator('.linha-subtotal')).toHaveText(
        /R\$\s56,00/
      )
      await expect(linhaDoPedido(page, 'Suco natural').locator('.linha-subtotal')).toHaveText(
        /R\$\s8,00/
      )
      expect(await totalDoPedido(page)).toBe('R$ 64,00')
      await conferirLargura(page)

      await page.getByRole('button', { name: 'Aumentar Suco natural' }).click()
      expect(await totalDoPedido(page)).toBe('R$ 72,00')
      await page.getByRole('button', { name: 'Diminuir Marmita grande' }).click()
      expect(await totalDoPedido(page)).toBe('R$ 44,00')

      await page.getByRole('button', { name: 'Diminuir Suco natural' }).click()
      await page.getByRole('button', { name: 'Diminuir Suco natural' }).click()
      expect(await nomesDoPedido(page)).toEqual(['Marmita grande'])
      await page.getByRole('button', { name: 'Remover Marmita grande' }).click()
      expect(await totalDoPedido(page)).toBe('R$ 0,00')
      await expect(formularioPedido(page).getByText(ITENS_VAZIO)).toBeVisible()
      await conferirLargura(page)
    })

    test('cenário 2: sem itens ativos, item reativado e quantidade máxima', async ({ page }) => {
      const inativos = cardapioDoGuia().map((item) => ({ ...item, ativo: false }))
      const estado = await prepararApi(page, { itensCardapio: inativos })
      await abrirPedidos(page)
      await expect(page.getByText(SEM_ATIVOS)).toBeVisible()
      await expect(listaDeEscolha(page)).toHaveCount(0)
      await conferirLargura(page)

      estado.cardapio.itens.find((item) => item.nome === 'Refrigerante lata').ativo = true
      await page.getByRole('button', { name: 'Cardápio', exact: true }).click()
      await expect(page.getByRole('heading', { name: 'Itens do cardápio' })).toBeVisible()
      await irParaPedidos(page)
      expect(await nomesDaEscolha(page)).toEqual(['Refrigerante lata'])

      await escolherItem(page, 'Refrigerante lata')
      const aumentar = page.getByRole('button', { name: 'Aumentar Refrigerante lata' })
      // Leva a quantidade a 999 pela própria tela, com os cliques disparados na página.
      await aumentar.evaluate((botao) => {
        for (let vez = 1; vez < 999; vez += 1) botao.click()
      })
      await expect(page.getByLabel('Quantidade de Refrigerante lata')).toHaveText('999')
      await expect(aumentar).toBeDisabled()
      await escolherItem(page, 'Refrigerante lata')
      await expect(page.getByLabel('Quantidade de Refrigerante lata')).toHaveText('999')
      expect(await totalDoPedido(page)).toBe('R$ 5.994,00')
      await conferirLargura(page)
    })

    test('cenário 16, passo 1: falha ao carregar o cardápio e Tentar de novo', async ({ page }) => {
      let foraDoAr = true
      let liberar
      const espera = new Promise((resolver) => {
        liberar = resolver
      })
      await prepararApi(page, {
        itensCardapio: cardapioDoGuia(),
        responderCardapio: async ({ pedido, rota }) => {
          if (pedido.metodo !== 'GET' || !foraDoAr) return undefined
          await espera
          await rota.abort('failed')
          return 'abortada'
        },
      })
      await page.goto('/')
      await expect(page.getByRole('form', { name: 'Registrar venda' })).toBeVisible()
      await page.getByRole('button', { name: 'Pedidos', exact: true }).click()

      const registrar = formularioPedido(page).getByRole('button', { name: 'Registrar pedido' })
      await expect(page.getByRole('status').filter({ hasText: CARREGANDO })).toBeVisible()
      await expect(registrar).toBeDisabled()
      liberar()

      await expect(page.getByRole('alert').filter({ hasText: FALHA_CARREGAR })).toBeVisible()
      await expect(registrar).toBeDisabled()
      await conferirLargura(page)

      foraDoAr = false
      await page.getByRole('button', { name: 'Tentar de novo' }).click()
      await expect(listaDeEscolha(page)).toBeVisible()
      await expect(page.getByText(FALHA_CARREGAR)).toHaveCount(0)
      await expect(registrar).toBeEnabled()
    })
  })
}

/** Cenário 3: busca pelo nome. */
export function testesPedidoBusca({ celular = false } = {}) {
  test('cenário 3: a busca filtra sem acento e sem mexer no pedido', async ({ page }) => {
    await prepararApi(page, { itensCardapio: cardapioDoGuia() })
    await abrirPedidos(page)
    const busca = page.getByLabel('Buscar item')
    await expect(busca).toHaveAttribute('placeholder', 'Digite parte do nome')

    await busca.fill('REFRIGER')
    expect(await nomesDaEscolha(page)).toEqual(['Refrigerante lata'])
    await busca.fill('feijao')
    expect(await nomesDaEscolha(page)).toEqual(['Feijão tropeiro'])
    await busca.fill('  suco  ')
    expect(await nomesDaEscolha(page)).toEqual(['Suco natural'])

    await busca.fill('zzz')
    await expect(page.getByText(SEM_RESULTADO)).toBeVisible()
    await expect(listaDeEscolha(page)).toHaveCount(0)
    if (celular) await semRolagemHorizontal(page)

    await busca.fill('')
    await escolherItem(page, 'Marmita grande')
    await busca.fill('suco')
    expect(await nomesDaEscolha(page)).toEqual(['Suco natural'])
    expect(await nomesDoPedido(page)).toEqual(['Marmita grande'])
    expect(await totalDoPedido(page)).toBe('R$ 28,00')
  })
}

/** Cenários 4 a 8: registrar o pedido e ver a venda no caixa. */
export function testesPedidoRegistrar({ celular = false } = {}) {
  const conferirLargura = async (page) => {
    if (celular) await semRolagemHorizontal(page)
  }

  test.describe('registrar o pedido', () => {
    test('cenário 4: registra em cartão e a venda entra no caixa', async ({ page }) => {
      const estado = await prepararApi(page, { itensCardapio: cardapioDoGuia() })
      await abrirPedidos(page)
      await escolherItem(page, 'Marmita grande', 2)
      await preencherPedido(page, { forma: 'Cartão de Crédito' })
      await conferirLargura(page)

      await registrarPedidoNaTela(page)

      await expect(avisoRegistrado(page, 1)).toBeVisible()
      expect(await nomesDoPedido(page)).toEqual([])
      await expect(page.getByLabel('Nome do cliente')).toHaveValue('')
      expect(estado.tentativasPedido[0]).toEqual({
        diaId: '17',
        corpo: {
          cliente: 'Maria',
          canal: 'IFOOD',
          formaPagamento: 'CARTAO_CREDITO',
          total: '56.00',
          itens: [{ itemCardapioId: 1, quantidade: 2 }],
        },
      })
      const [pedido] = estado.pedidos
      expect(pedido).toMatchObject({
        numero: 1,
        total: '56.00',
        valorRecebido: null,
        troco: null,
        itens: [{ nome: 'Marmita grande', precoUnitario: '28.00', subtotal: '56.00' }],
      })
      expect(estado.vendas[0]).toMatchObject({
        id: pedido.lancamentoId,
        origem: 'PEDIDO',
        descricao: 'Pedido 1, Maria',
        valor: '56.00',
      })

      await irParaVendas(page)
      const linha = await textoDaMovimentacao(page, 0)
      expect(linha).toContain('Pedido 1, Maria')
      expect(linha).toContain('iFood · Cartão de Crédito')
      expect(linha).toContain('R$ 56,00')
      await esperarTotal(page, 'Total de entradas', 'R$ 56,00')
      await esperarTotal(page, 'Recebimentos digitais', 'R$ 56,00')
      await conferirLargura(page)
    })

    test('cenário 5: registra em dinheiro com troco e com valor exato', async ({ page }) => {
      const estado = await prepararApi(page, { itensCardapio: cardapioDoGuia() })
      await abrirPedidos(page)
      await escolherItem(page, 'Marmita grande', 2)
      await escolherItem(page, 'Suco natural')
      await preencherPedido(page, { cliente: 'Paulo', canal: 'WhatsApp/Balcão', forma: 'Dinheiro' })

      const recebido = page.getByLabel('Valor recebido do cliente')
      await expect(recebido).toHaveAttribute('inputmode', 'decimal')
      await recebido.fill('20')
      await expect(page.getByText('Faltam R$ 44,00 para cobrir a venda.')).toBeVisible()
      await page.getByRole('button', { name: 'R$ 100,00' }).click()
      await expect(page.locator('.troco-resultado')).toContainText('36,00')
      await conferirLargura(page)
      await registrarPedidoNaTela(page)
      await expect(avisoRegistrado(page, 1)).toBeVisible()
      expect(estado.pedidos[0]).toMatchObject({ valorRecebido: '100.00', troco: '36.00' })
      expect(estado.vendas[0]).toMatchObject({ valorRecebido: '100.00', troco: '36.00' })

      await escolherItem(page, 'Feijão tropeiro')
      await preencherPedido(page, { cliente: 'Rui', forma: 'Dinheiro' })
      await page.getByRole('button', { name: 'Valor exato' }).click()
      await registrarPedidoNaTela(page)
      await expect(avisoRegistrado(page, 2)).toBeVisible()
      expect(estado.pedidos[1]).toMatchObject({ valorRecebido: '15.00', troco: '0.00' })

      await irParaVendas(page)
      const primeiro = await textoDaMovimentacao(page, 1)
      expect(primeiro).toContain('Pedido 1, Paulo')
      expect(primeiro).toContain('Recebido R$ 100,00, troco R$ 36,00')
      await esperarTotal(page, 'Dinheiro em gaveta', 'R$ 79,00')
      await esperarTotal(page, 'Total de entradas', 'R$ 79,00')
    })

    if (!celular) {
      test('cenário 6: telefone com máscara e observação aparada', async ({ page }) => {
        const estado = await prepararApi(page, { itensCardapio: cardapioDoGuia() })
        await abrirPedidos(page)
        await escolherItem(page, 'Marmita grande')
        await preencherPedido(page, {
          telefone: '(91) 98888-7777',
          observacao: '  sem pimenta  ',
        })
        await registrarPedidoNaTela(page)
        await expect(avisoRegistrado(page, 1)).toBeVisible()

        await escolherItem(page, 'Suco natural')
        await preencherPedido(page, { cliente: 'Bia' })
        await registrarPedidoNaTela(page)
        await expect(avisoRegistrado(page, 2)).toBeVisible()

        expect(estado.pedidos[0]).toMatchObject({
          telefone: '91988887777',
          observacao: 'sem pimenta',
        })
        expect(estado.pedidos[1]).toMatchObject({ telefone: null, observacao: null })
      })

      test('cenário 7: o preço gravado não muda com o cardápio', async ({ page }) => {
        const estado = await prepararApi(page, { itensCardapio: cardapioDoGuia() })
        await abrirPedidos(page)
        await registrarSimples(page, 'Maria', 1)

        await page.getByRole('button', { name: 'Cardápio', exact: true }).click()
        const linha = page
          .getByRole('list', { name: 'Itens do cardápio' })
          .getByRole('listitem')
          .filter({ has: page.getByText('Marmita grande', { exact: true }) })
        await linha.getByRole('button', { name: 'Editar' }).click()
        const edicao = page
          .getByRole('list', { name: 'Itens do cardápio' })
          .getByRole('listitem')
          .filter({ has: page.getByRole('button', { name: 'Salvar' }) })
        await edicao.getByLabel('Nome').fill('Marmita G')
        await edicao.getByLabel('Preço').fill('30,00')
        await edicao.getByRole('button', { name: 'Salvar' }).click()
        await expect(page.getByText('Marmita G', { exact: true })).toBeVisible()

        expect(estado.pedidos[0].itens[0]).toMatchObject({
          nome: 'Marmita grande',
          precoUnitario: '28.00',
        })
        expect(estado.vendas[0].valor).toBe('28.00')

        await irParaPedidos(page)
        const botao = listaDeEscolha(page)
          .getByRole('button', { name: /^Marmita G/ })
          .first()
        await expect(botao).toContainText('Marmita G')
        await expect(botao).toContainText(/R\$\s30,00/)
      })
    }

    test('cenário 8: o pedido continua no dia depois de recarregar a página', async ({ page }) => {
      await prepararApi(page, { itensCardapio: cardapioDoGuia() })
      await abrirPedidos(page)
      await registrarSimples(page, 'Maria', 1)

      await page.reload()
      await expect(page.getByRole('form', { name: 'Registrar venda' })).toBeVisible()
      await expect(page.getByText('Carregando as movimentações do dia.')).toHaveCount(0)
      expect(await textoDaMovimentacao(page, 0)).toContain('Pedido 1, Maria')
      await conferirLargura(page)
    })
  })
}

/** Cenários 9, 11, 12 e passo 2 do cenário 16: recusas. */
export function testesPedidoRecusas({ celular = false } = {}) {
  const conferirLargura = async (page) => {
    if (celular) await semRolagemHorizontal(page)
  }

  test.describe('recusar o pedido', () => {
    test('cenário 9: recusas na tela sem enviar nada', async ({ page }) => {
      const estado = await prepararApi(page, { itensCardapio: cardapioDoGuia() })
      await abrirPedidos(page)
      const formulario = formularioPedido(page)

      await registrarPedidoNaTela(page)
      for (const mensagem of [
        'Informe o nome do cliente.',
        'Adicione ao menos um item ao pedido.',
        'Escolha o canal de venda.',
        'Escolha a forma de pagamento.',
      ]) {
        await expect(formulario.getByText(mensagem)).toBeVisible()
      }
      await conferirLargura(page)

      await escolherItem(page, 'Marmita grande')
      await preencherPedido(page, { telefone: '(91) 9888-77', forma: 'Dinheiro' })
      await registrarPedidoNaTela(page)
      await expect(
        formulario.getByText('Informe o telefone com DDD, 10 ou 11 números.')
      ).toBeVisible()
      await expect(
        formulario.getByText('Informe quanto o cliente entregou, em reais.')
      ).toBeVisible()

      await formulario.getByLabel('Telefone com DDD (opcional)').fill('')
      await formulario.getByLabel('Valor recebido do cliente').fill('20')
      await registrarPedidoNaTela(page)
      await expect(
        formulario.getByText('O valor recebido é menor que o total do pedido.')
      ).toBeVisible()

      await formulario.getByRole('radio', { name: 'PIX', exact: true }).click()
      await expect(formulario.getByLabel('Valor recebido do cliente')).toHaveCount(0)
      await formulario.getByRole('radio', { name: 'Dinheiro', exact: true }).click()
      await expect(formulario.getByLabel('Valor recebido do cliente')).toHaveValue('')

      expect(estado.tentativasPedido).toHaveLength(0)
      expect(await nomesDoPedido(page)).toEqual(['Marmita grande'])
      await expect(formulario.getByLabel('Nome do cliente')).toHaveValue('Maria')
      await conferirLargura(page)
      await irParaVendas(page)
      await expect(page.getByText('Ainda não houve lançamentos neste dia.')).toBeVisible()
    })

    test('cenário 12: dia encerrado com a tela aberta usa o dia novo', async ({ page }) => {
      const estado = await prepararApi(page, { itensCardapio: cardapioDoGuia() })
      await abrirPedidos(page)
      await escolherItem(page, 'Marmita grande')
      await preencherPedido(page)

      // Outra aba fecha o caixa: o dia 17 encerra e o 18 fica em andamento.
      estado.encerrados = [{ ...estado.dia, estado: 'ENCERRADO' }]
      estado.dia = criarDia({ id: 18 })

      await registrarPedidoNaTela(page)
      await expect(
        formularioPedido(page)
          .getByRole('alert')
          .filter({ hasText: MENSAGENS_PEDIDO.DIA_ENCERRADO })
      ).toBeVisible()
      expect(await nomesDoPedido(page)).toEqual(['Marmita grande'])
      await expect(page.getByLabel('Nome do cliente')).toHaveValue('Maria')
      await conferirLargura(page)

      await expect(
        formularioPedido(page).getByRole('button', { name: 'Registrar pedido' })
      ).toBeEnabled()
      await registrarPedidoNaTela(page)
      await expect(avisoRegistrado(page, 1)).toBeVisible()
      expect(estado.tentativasPedido.map((tentativa) => tentativa.diaId)).toEqual(['17', '18'])
      expect(estado.pedidos).toHaveLength(1)
      expect(estado.pedidos[0]).toMatchObject({ diaId: 18, numero: 1 })
    })

    if (!celular) {
      test('cenário 11: item inativado e preço alterado durante a montagem', async ({ page }) => {
        const estado = await prepararApi(page, { itensCardapio: cardapioDoGuia() })
        await abrirPedidos(page)
        const formulario = formularioPedido(page)

        await escolherItem(page, 'Marmita grande')
        await escolherItem(page, 'Suco natural')
        await preencherPedido(page)
        estado.cardapio.itens.find((item) => item.nome === 'Suco natural').ativo = false
        await registrarPedidoNaTela(page)

        await expect(formulario.getByText(MENSAGENS_PEDIDO.ITEM_INDISPONIVEL)).toBeVisible()
        await expect.poll(() => nomesDoPedido(page)).toEqual(['Marmita grande'])
        await expect(listaDeEscolha(page).getByText('Suco natural')).toHaveCount(0)
        expect(estado.pedidos).toHaveLength(0)

        await formulario.getByRole('button', { name: 'Remover Marmita grande' }).click()
        await escolherItem(page, 'Marmita pequena')
        estado.cardapio.itens.find((item) => item.nome === 'Marmita pequena').preco = '22.00'
        await registrarPedidoNaTela(page)

        await expect(
          formulario.getByRole('alert').filter({ hasText: MENSAGENS_PEDIDO.PRECO_ALTERADO })
        ).toBeVisible()
        await expect.poll(() => totalDoPedido(page)).toBe('R$ 22,00')
        await expect(formulario.getByLabel('Nome do cliente')).toHaveValue('Maria')
        expect(estado.pedidos).toHaveLength(0)
        expect(estado.vendas).toHaveLength(0)

        await registrarPedidoNaTela(page)
        await expect(avisoRegistrado(page, 1)).toBeVisible()
        expect(estado.pedidos[0].total).toBe('22.00')
      })

      test('cenário 16, passo 2: rota de pedidos fora do ar mantém o pedido', async ({ page }) => {
        let tentativas = 0
        const estado = await prepararApi(page, {
          itensCardapio: cardapioDoGuia(),
          responderPedido: async ({ rota }) => {
            tentativas += 1
            if (tentativas === 1) {
              await rota.abort('failed')
              return 'abortada'
            }
            if (tentativas === 2) {
              return recusaGeralDoPedido('Erro interno. Tente novamente em instantes.', 500)
            }
            return undefined
          },
        })
        await abrirPedidos(page)
        await escolherItem(page, 'Marmita grande')
        await preencherPedido(page)
        const formulario = formularioPedido(page)

        for (let vez = 0; vez < 2; vez += 1) {
          await registrarPedidoNaTela(page)
          await expect(
            formulario.getByRole('alert').filter({ hasText: MENSAGENS_PEDIDO.FALHA_ENVIO })
          ).toBeVisible()
          expect(await nomesDoPedido(page)).toEqual(['Marmita grande'])
          await expect(formulario.getByLabel('Nome do cliente')).toHaveValue('Maria')
          await expect(formulario.getByRole('button', { name: 'Registrar pedido' })).toBeEnabled()
        }
        expect(estado.pedidos).toHaveLength(0)

        await registrarPedidoNaTela(page)
        await expect(avisoRegistrado(page, 1)).toBeVisible()
      })
    }
  })
}

/** Cenários 13 e 14: numeração e montagem do próximo. */
export function testesPedidoNumeracao({ celular = false } = {}) {
  test.describe('numerar os pedidos', () => {
    test('cenário 13: numera 1, 2 e 3 e recomeça no dia novo', async ({ page }) => {
      const estado = await prepararApi(page, { itensCardapio: cardapioDoGuia() })
      await abrirPedidos(page)

      await registrarSimples(page, 'Ana', 1)
      await registrarSimples(page, 'Bia', 2)
      await registrarSimples(page, 'Caio', 3)
      if (celular) await semRolagemHorizontal(page)

      await irParaVendas(page)
      const janela = await fecharCaixa(page)
      await expect(janela).toHaveCount(0)
      await expect.poll(() => estado.dia.id).toBe(18)

      await irParaPedidos(page)
      await registrarSimples(page, 'Duda', 1)
      expect(estado.pedidos.map((pedido) => [pedido.diaId, pedido.numero])).toEqual([
        [17, 1],
        [17, 2],
        [17, 3],
        [18, 1],
      ])
      expect(estado.vendas.map((venda) => venda.descricao)).toEqual([
        'Pedido 1, Ana',
        'Pedido 2, Bia',
        'Pedido 3, Caio',
        'Pedido 1, Duda',
      ])
    })

    if (!celular) {
      test('cenário 14: toque duplo gera um pedido e Limpar pedido esvazia tudo', async ({
        page,
      }) => {
        let liberar
        const espera = new Promise((resolver) => {
          liberar = resolver
        })
        const estado = await prepararApi(page, {
          itensCardapio: cardapioDoGuia(),
          responderPedido: async () => {
            await espera
            return undefined
          },
        })
        await abrirPedidos(page)
        await escolherItem(page, 'Marmita grande')
        await preencherPedido(page)
        const registrar = formularioPedido(page).getByRole('button', { name: 'Registrar pedido' })

        await registrar.dblclick()
        await expect(registrar).toBeDisabled()
        liberar()
        await expect(avisoRegistrado(page, 1)).toBeVisible()
        expect(estado.tentativasPedido).toHaveLength(1)
        await expect(registrar).toBeEnabled()

        await escolherItem(page, 'Suco natural', 2)
        await page.getByLabel('Buscar item').fill('suco')
        await preencherPedido(page, { cliente: 'Ana', telefone: '91988887777', forma: 'Dinheiro' })
        await formularioPedido(page).getByRole('button', { name: 'Limpar pedido' }).click()

        expect(await nomesDoPedido(page)).toEqual([])
        await expect(page.getByLabel('Buscar item')).toHaveValue('')
        await expect(page.getByLabel('Nome do cliente')).toHaveValue('')
        await expect(page.getByLabel('Telefone com DDD (opcional)')).toHaveValue('')
        await expect(page.getByLabel('Valor recebido do cliente')).toHaveCount(0)
        expect(await totalDoPedido(page)).toBe('R$ 0,00')
        expect(estado.tentativasPedido).toHaveLength(1)
      })
    }
  })
}

/**
 * Cenários 9 e 11 do guia rápido da spec 014, executados por referência na
 * HU-015: o preço gravado no pedido não muda com o cardápio, e o item inativo
 * some só da montagem de pedidos novos. Antes da HU-017 não há lista de
 * pedidos na tela, então o pedido antigo é conferido pela venda ligada, na
 * listagem das movimentações, e pelo pedido gravado na API simulada.
 */
export function testesCardapioPedido({ celular = false } = {}) {
  test.describe('cardápio e pedidos', () => {
    test('cenário 9 da spec 014: preço novo e pedidos antigos', async ({ page }) => {
      const estado = await prepararApi(page, { itensCardapio: cardapioDoGuia() })
      await abrirPedidos(page)
      await registrarSimples(page, 'Ana', 1)

      estado.cardapio.itens.find((item) => item.nome === 'Marmita grande').preco = '30.00'
      await page.getByRole('button', { name: 'Cardápio', exact: true }).click()
      await expect(page.getByRole('heading', { name: 'Itens do cardápio' })).toBeVisible()
      await irParaPedidos(page)
      await registrarSimples(page, 'Bia', 2)

      expect(estado.pedidos.map((pedido) => pedido.total)).toEqual(['28.00', '30.00'])
      expect(estado.pedidos[0].itens[0].precoUnitario).toBe('28.00')
      expect(estado.pedidos[1].itens[0].precoUnitario).toBe('30.00')

      await irParaVendas(page)
      const antigo = await textoDaMovimentacao(page, 1)
      expect(antigo).toContain('Pedido 1, Ana')
      expect(antigo).toContain('R$ 28,00')
      const novo = await textoDaMovimentacao(page, 0)
      expect(novo).toContain('Pedido 2, Bia')
      expect(novo).toContain('R$ 30,00')
      if (celular) await semRolagemHorizontal(page)
    })

    test('cenário 11 da spec 014: item inativo some só da montagem', async ({ page }) => {
      const estado = await prepararApi(page, { itensCardapio: cardapioDoGuia() })
      await abrirPedidos(page)
      await escolherItem(page, 'Refrigerante lata')
      await preencherPedido(page, { cliente: 'Caio' })
      await registrarPedidoNaTela(page)
      await expect(avisoRegistrado(page, 1)).toBeVisible()

      await page.getByRole('button', { name: 'Cardápio', exact: true }).click()
      const linha = page
        .getByRole('list', { name: 'Itens do cardápio' })
        .getByRole('listitem')
        .filter({ has: page.getByText('Refrigerante lata', { exact: true }) })
      await linha.getByRole('button', { name: 'Inativar' }).click()
      await expect(linha.getByText('Inativo')).toBeVisible()

      await irParaPedidos(page)
      await expect(listaDeEscolha(page).getByText('Refrigerante lata')).toHaveCount(0)
      if (celular) await semRolagemHorizontal(page)

      await page.getByRole('button', { name: 'Cardápio', exact: true }).click()
      await linha.getByRole('button', { name: 'Reativar' }).click()
      await expect(linha.getByText('Inativo')).toHaveCount(0)
      await irParaPedidos(page)
      await expect(listaDeEscolha(page).getByText('Refrigerante lata')).toBeVisible()

      expect(estado.pedidos[0].itens[0]).toMatchObject({
        nome: 'Refrigerante lata',
        precoUnitario: '6.00',
      })
      await irParaVendas(page)
      expect(await textoDaMovimentacao(page, 0)).toContain('Pedido 1, Caio')
    })
  })
}

/** Passo 4 do cenário 6 do guia rápido da spec 008, executado por referência na HU-015. */
export function testesFechamentoComPedido() {
  test('o pedido registrado na aba Pedidos libera o fechamento do dia vazio', async ({ page }) => {
    await prepararApi(page, { itensCardapio: cardapioDoGuia() })
    await page.goto('/')
    await expect(page.getByRole('form', { name: 'Registrar venda' })).toBeVisible()
    const botao = page.getByRole('button', { name: 'Fechar o caixa do dia' })
    await expect(botao).toBeDisabled()
    await expect(page.getByText('Não há lançamentos para fechar.')).toBeVisible()

    await irParaPedidos(page)
    await registrarSimples(page, 'Maria', 1)
    await irParaVendas(page)

    await expect(botao).toBeEnabled()
    await expect(page.getByText('Não há lançamentos para fechar.')).toHaveCount(0)
  })
}
