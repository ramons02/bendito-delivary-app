import { expect, test } from '@playwright/test'
import { prepararApi } from '../apoio.js'
import {
  MENSAGENS,
  abrirCardapio,
  abrirEdicao,
  cadastrar,
  criarItem,
  falhaDoServidor,
  formularioNovo,
  itemNaoEncontrado,
  linhaDoItem,
  linhaEmEdicao,
  listaDoCardapio,
  nomesDaLista,
  pedidosDoCardapio,
  semRolagemHorizontal,
} from '../apoio/cardapio.js'
import { portao } from '../apoio/historico.js'

const VAZIO = 'O cardápio está vazio. Cadastre o primeiro item.'
const CARREGANDO = 'Carregando o cardápio...'
const FALHA_CARREGAR = 'Não foi possível carregar o cardápio.'
const FALHA_SALVAR = 'Não foi possível salvar o item. Tente de novo.'
const FALHA_SITUACAO = 'Não foi possível alterar a situação do item.'

/** Texto visível de um elemento, com o espaço não separável trocado pelo comum. */
async function textoDe(local) {
  return (await local.textContent()).replace(/ /g, ' ')
}

function ehLeitura(pedido) {
  return pedido.metodo === 'GET' && pedido.caminho === '/api/v1/itens-cardapio'
}

/**
 * Cadastro e lista do cardápio (HU-014, cenários 1 a 6 do guia rápido), com a
 * API simulada no lugar da API real. Em largura de celular, cada teste também
 * confere que a página não rola na horizontal.
 */
export function testesCardapioCadastro({ celular = false } = {}) {
  const conferirLargura = async (page) => {
    if (celular) await semRolagemHorizontal(page)
  }

  test.describe('cadastro do cardápio', () => {
    test('a aba Cardápio fica entre Pedidos e Histórico', async ({ page }) => {
      await prepararApi(page)
      await abrirCardapio(page)

      const abas = page.getByRole('navigation', { name: 'Seções' }).getByRole('button')
      await expect(abas).toHaveText([
        'Vendas do dia',
        'Pedidos',
        'Cardápio',
        'Histórico',
        'Configuração',
        'Sair',
      ])
      await expect(page.getByRole('button', { name: 'Cardápio', exact: true })).toHaveAttribute(
        'aria-current',
        'page'
      )
    })

    test('cenário 1: cadastra o item e o vê na lista', async ({ page }) => {
      const estado = await prepararApi(page)
      await abrirCardapio(page)
      await expect(page.getByText(VAZIO)).toBeVisible()
      await conferirLargura(page)

      await cadastrar(page, 'Marmita grande', '28,00')

      const linha = linhaDoItem(page, 'Marmita grande')
      await expect(linha).toBeVisible()
      expect(await textoDe(linha)).toContain('R$ 28,00')
      await expect(linha.getByText('Inativo')).toHaveCount(0)
      const formulario = formularioNovo(page)
      await expect(formulario.getByLabel('Nome do item')).toHaveValue('')
      await expect(formulario.getByLabel('Preço')).toHaveValue('')
      await expect(formulario.getByLabel('Nome do item')).toBeFocused()
      await expect(page.getByText(VAZIO)).toHaveCount(0)

      const [envio] = pedidosDoCardapio(estado, 'POST')
      expect(envio.corpo).toEqual({ nome: 'Marmita grande', preco: '28.00' })
      expect(estado.cardapio.itens).toEqual([
        { id: 1, nome: 'Marmita grande', preco: '28.00', ativo: true },
      ])
      await conferirLargura(page)
    })

    test('cenário 2: mostra as recusas de campo de uma vez sem pedir ao servidor', async ({
      page,
    }) => {
      const estado = await prepararApi(page)
      await abrirCardapio(page)
      const formulario = formularioNovo(page)

      await formulario.getByLabel('Preço').fill('0')
      await formulario.getByRole('button', { name: 'Adicionar ao cardápio' }).click()

      await expect(formulario.getByText(MENSAGENS.NOME_OBRIGATORIO)).toBeVisible()
      await expect(formulario.getByText(MENSAGENS.PRECO_MAIOR_QUE_ZERO)).toBeVisible()
      expect(pedidosDoCardapio(estado, 'POST')).toHaveLength(0)
      await conferirLargura(page)

      await formulario.getByLabel('Nome do item').fill('S')
      await expect(formulario.getByText(MENSAGENS.NOME_OBRIGATORIO)).toHaveCount(0)
      await expect(formulario.getByText(MENSAGENS.PRECO_MAIOR_QUE_ZERO)).toBeVisible()

      await formulario.getByLabel('Preço').fill('10,555')
      await formulario.getByRole('button', { name: 'Adicionar ao cardápio' }).click()
      await expect(formulario.getByText(MENSAGENS.PRECO_CASAS_DECIMAIS)).toBeVisible()

      await formulario.getByLabel('Preço').fill('100000')
      await formulario.getByRole('button', { name: 'Adicionar ao cardápio' }).click()
      await expect(formulario.getByText(MENSAGENS.PRECO_ACIMA_DO_LIMITE)).toBeVisible()
      expect(pedidosDoCardapio(estado, 'POST')).toHaveLength(0)
      expect(estado.cardapio.itens).toHaveLength(0)
    })

    test('o nome aceita no máximo 60 caracteres na digitação', async ({ page }) => {
      await prepararApi(page)
      await abrirCardapio(page)
      const nome = formularioNovo(page).getByLabel('Nome do item')

      await nome.pressSequentially('a'.repeat(65))

      await expect(nome).toHaveValue('a'.repeat(60))
    })

    test('cenário 3: recusa o nome repetido e aceita nomes com e sem acento', async ({ page }) => {
      const estado = await prepararApi(page, { itensCardapio: [criarItem()] })
      await abrirCardapio(page)
      const formulario = formularioNovo(page)

      await cadastrar(page, '  marmita GRANDE ', '30')

      await expect(formulario.getByText(MENSAGENS.NOME_REPETIDO)).toBeVisible()
      expect(pedidosDoCardapio(estado, 'POST')).toHaveLength(0)

      await cadastrar(page, 'Água mineral', '4')
      await expect(linhaDoItem(page, 'Água mineral')).toBeVisible()
      await cadastrar(page, 'Agua mineral', '4')
      await expect(linhaDoItem(page, 'Agua mineral')).toBeVisible()
      expect(estado.cardapio.itens.map((item) => item.nome)).toEqual([
        'Marmita grande',
        'Água mineral',
        'Agua mineral',
      ])
      await conferirLargura(page)
    })

    test('cenário 4: ordena os ativos primeiro e em ordem alfabética do português', async ({
      page,
    }) => {
      await prepararApi(page, {
        itensCardapio: [
          criarItem({ id: 1, nome: 'Bolo', preco: '12.00' }),
          criarItem({ id: 2, nome: 'Refrigerante lata', preco: '6.00', ativo: false }),
          criarItem({ id: 3, nome: 'Água mineral', preco: '4.00' }),
          criarItem({ id: 4, nome: 'Açaí', preco: '15.00', ativo: false }),
        ],
      })
      await abrirCardapio(page)

      expect(await nomesDaLista(page)).toEqual([
        'Água mineral',
        'Bolo',
        'Açaí',
        'Refrigerante lata',
      ])
      await expect(linhaDoItem(page, 'Açaí').getByText('Inativo')).toBeVisible()
      await expect(linhaDoItem(page, 'Bolo').getByText('Inativo')).toHaveCount(0)
      await conferirLargura(page)
    })

    test('cenário 4: mostra o carregamento enquanto a leitura não chega', async ({ page }) => {
      const espera = portao()
      await prepararApi(page, {
        itensCardapio: [criarItem()],
        responderCardapio: async ({ pedido }) => {
          if (ehLeitura(pedido)) await espera.aberto
          return undefined
        },
      })
      await page.goto('/')
      await page.getByRole('button', { name: 'Cardápio', exact: true }).click()

      await expect(page.getByRole('status').filter({ hasText: CARREGANDO })).toBeVisible()
      espera.liberar()
      await expect(linhaDoItem(page, 'Marmita grande')).toBeVisible()
      await expect(page.getByText(CARREGANDO)).toHaveCount(0)
    })

    test('cenário 4: na falha avisa, mantém o formulário e tenta de novo', async ({ page }) => {
      let falhar = true
      await prepararApi(page, {
        itensCardapio: [criarItem()],
        responderCardapio: ({ pedido }) =>
          falhar && ehLeitura(pedido) ? falhaDoServidor() : undefined,
      })
      await page.goto('/')
      await page.getByRole('button', { name: 'Cardápio', exact: true }).click()

      await expect(page.getByRole('alert').filter({ hasText: FALHA_CARREGAR })).toBeVisible()
      await expect(listaDoCardapio(page)).toHaveCount(0)
      await expect(page.getByText(VAZIO)).toHaveCount(0)
      await expect(
        formularioNovo(page).getByRole('button', { name: 'Adicionar ao cardápio' })
      ).toBeEnabled()
      await conferirLargura(page)

      falhar = false
      await page.getByRole('button', { name: 'Tentar de novo' }).click()

      await expect(linhaDoItem(page, 'Marmita grande')).toBeVisible()
      await expect(page.getByText(FALHA_CARREGAR)).toHaveCount(0)
    })

    test('cenário 4: com todos os itens inativos mostra a lista e não o vazio', async ({
      page,
    }) => {
      await prepararApi(page, {
        itensCardapio: [criarItem({ nome: 'Refrigerante lata', ativo: false })],
      })
      await abrirCardapio(page)

      await expect(linhaDoItem(page, 'Refrigerante lata')).toBeVisible()
      await expect(page.getByText(VAZIO)).toHaveCount(0)
    })

    test('cenário 4: lê a lista de novo ao voltar para a aba e descarta o formulário', async ({
      page,
    }) => {
      const estado = await prepararApi(page)
      await abrirCardapio(page)
      await expect(page.getByText(VAZIO)).toBeVisible()
      const formulario = formularioNovo(page)
      await formulario.getByLabel('Nome do item').fill('Rascunho')
      await formulario.getByLabel('Preço').fill('9')
      const leiturasAntes = pedidosDoCardapio(estado).filter(ehLeitura).length

      // Item cadastrado por outra tela enquanto esta está aberta.
      estado.cardapio.itens.push(criarItem({ id: 50, nome: 'Feijoada', preco: '30.00' }))
      await page.getByRole('button', { name: 'Vendas do dia' }).click()
      await expect(page.getByRole('form', { name: 'Registrar venda' })).toBeVisible()
      await page.getByRole('button', { name: 'Cardápio', exact: true }).click()

      await expect(linhaDoItem(page, 'Feijoada')).toBeVisible()
      expect(pedidosDoCardapio(estado).filter(ehLeitura).length).toBeGreaterThan(leiturasAntes)
      await expect(formulario.getByLabel('Nome do item')).toHaveValue('')
      await expect(formulario.getByLabel('Preço')).toHaveValue('')
    })

    test('cenário 5: os itens continuam depois de recarregar a página', async ({ page }) => {
      await prepararApi(page)
      await abrirCardapio(page)
      await cadastrar(page, 'Marmita grande', '28,00')
      await expect(linhaDoItem(page, 'Marmita grande')).toBeVisible()
      await cadastrar(page, 'Suco natural', '8')
      await expect(linhaDoItem(page, 'Suco natural')).toBeVisible()

      await page.reload()
      await expect(page.getByRole('form', { name: 'Registrar venda' })).toBeVisible()
      await page.getByRole('button', { name: 'Cardápio', exact: true }).click()

      await expect(listaDoCardapio(page)).toBeVisible()
      expect(await nomesDaLista(page)).toEqual(['Marmita grande', 'Suco natural'])
      expect(await textoDe(linhaDoItem(page, 'Suco natural'))).toContain('R$ 8,00')
    })

    test('cenário 5: a tela não oferece exclusão', async ({ page }) => {
      await prepararApi(page, { itensCardapio: [criarItem()] })
      await abrirCardapio(page)

      await expect(page.getByRole('button', { name: /excluir|apagar|remover/i })).toHaveCount(0)
    })

    test('cenário 6: o toque duplo envia um único pedido com o botão indisponível', async ({
      page,
    }) => {
      const espera = portao()
      const estado = await prepararApi(page, {
        responderCardapio: async ({ pedido }) => {
          if (pedido.metodo === 'POST') await espera.aberto
          return undefined
        },
      })
      await abrirCardapio(page)
      const formulario = formularioNovo(page)
      const botao = formulario.getByRole('button', { name: 'Adicionar ao cardápio' })
      await formulario.getByLabel('Nome do item').fill('Marmita grande')
      await formulario.getByLabel('Preço').fill('28')

      await botao.dblclick()

      await expect(botao).toBeDisabled()
      espera.liberar()
      await expect(linhaDoItem(page, 'Marmita grande')).toBeVisible()
      await expect(botao).toBeEnabled()
      expect(pedidosDoCardapio(estado, 'POST')).toHaveLength(1)
      expect(estado.cardapio.itens).toHaveLength(1)
    })

    test('cenário 6: a falha de rede e o 500 avisam e mantêm o que foi digitado', async ({
      page,
    }) => {
      let falha = 'rede'
      await prepararApi(page, {
        responderCardapio: async ({ pedido, rota }) => {
          if (pedido.metodo !== 'POST') return undefined
          if (falha === 'rede') {
            await rota.abort('failed')
            return 'abortada'
          }
          return falhaDoServidor()
        },
      })
      await abrirCardapio(page)
      const formulario = formularioNovo(page)
      const botao = formulario.getByRole('button', { name: 'Adicionar ao cardápio' })

      await cadastrar(page, 'Marmita grande', '28,00')
      await expect(formulario.getByRole('alert').filter({ hasText: FALHA_SALVAR })).toBeVisible()
      await expect(formulario.getByLabel('Nome do item')).toHaveValue('Marmita grande')
      await expect(formulario.getByLabel('Preço')).toHaveValue('28,00')
      await expect(botao).toBeEnabled()
      await conferirLargura(page)

      falha = '500'
      await botao.click()
      await expect(formulario.getByRole('alert').filter({ hasText: FALHA_SALVAR })).toBeVisible()
      await expect(formulario.getByLabel('Nome do item')).toHaveValue('Marmita grande')
      await expect(page.getByText(VAZIO)).toBeVisible()
    })

    test('cenário 6: o nome repetido recusado pelo servidor aparece junto do campo', async ({
      page,
    }) => {
      const estado = await prepararApi(page)
      await abrirCardapio(page)
      await expect(page.getByText(VAZIO)).toBeVisible()

      // Outra tela cadastra o mesmo nome depois da leitura desta.
      estado.cardapio.itens.push(criarItem({ id: 9, nome: 'Feijoada', preco: '30.00' }))
      await cadastrar(page, 'Feijoada', '30')

      const formulario = formularioNovo(page)
      await expect(formulario.getByText(MENSAGENS.NOME_REPETIDO)).toBeVisible()
      await expect(formulario.getByLabel('Nome do item')).toHaveAttribute('aria-invalid', 'true')
      await expect(formulario.getByLabel('Nome do item')).toHaveValue('Feijoada')
      await expect(page.getByText(/\[nome\]/)).toHaveCount(0)
    })
  })
}

const ITENS_EDICAO = [
  criarItem({ id: 1, nome: 'marmita grande', preco: '28.00' }),
  criarItem({ id: 2, nome: 'Suco natural', preco: '8.00' }),
  criarItem({ id: 3, nome: 'Refrigerante lata', preco: '6.00', ativo: false }),
]

/**
 * Edição do nome e do preço no próprio item (HU-014, cenários 7 e 8 do guia
 * rápido), com a API simulada no lugar da API real.
 */
export function testesCardapioEdicao({ celular = false } = {}) {
  const conferirLargura = async (page) => {
    if (celular) await semRolagemHorizontal(page)
  }

  test.describe('edição do cardápio', () => {
    test('cenário 7: Cancelar desiste e Salvar grava nome e preço', async ({ page }) => {
      const estado = await prepararApi(page, { itensCardapio: ITENS_EDICAO })
      await abrirCardapio(page)

      let edicao = await abrirEdicao(page, 'Suco natural')
      await expect(edicao.getByLabel('Preço')).toHaveValue('8,00')
      await edicao.getByLabel('Nome').fill('Suco de cupuaçu')
      await edicao.getByLabel('Preço').fill('9,50')
      await conferirLargura(page)
      await edicao.getByRole('button', { name: 'Cancelar' }).click()

      await expect(linhaEmEdicao(page)).toHaveCount(0)
      expect(await textoDe(linhaDoItem(page, 'Suco natural'))).toContain('R$ 8,00')
      expect(pedidosDoCardapio(estado, 'PUT')).toHaveLength(0)

      edicao = await abrirEdicao(page, 'Suco natural')
      await edicao.getByLabel('Nome').fill('Suco de cupuaçu')
      await edicao.getByLabel('Preço').fill('9,50')
      await edicao.getByRole('button', { name: 'Salvar' }).click()

      const salva = linhaDoItem(page, 'Suco de cupuaçu')
      await expect(salva).toBeVisible()
      expect(await textoDe(salva)).toContain('R$ 9,50')
      await expect(linhaEmEdicao(page)).toHaveCount(0)
      await expect(salva.getByRole('button', { name: 'Editar' })).toBeFocused()
      const [envio] = pedidosDoCardapio(estado, 'PUT')
      expect(envio.caminho).toBe('/api/v1/itens-cardapio/2')
      expect(envio.corpo).toEqual({ nome: 'Suco de cupuaçu', preco: '9.50' })
      await conferirLargura(page)
    })

    test('cenário 7: abrir outra edição descarta a primeira', async ({ page }) => {
      await prepararApi(page, { itensCardapio: ITENS_EDICAO })
      await abrirCardapio(page)

      const primeira = await abrirEdicao(page, 'Suco natural')
      await primeira.getByLabel('Nome').fill('Rascunho')
      await linhaDoItem(page, 'marmita grande').getByRole('button', { name: 'Editar' }).click()

      await expect(linhaEmEdicao(page)).toHaveCount(1)
      await expect(linhaEmEdicao(page).getByLabel('Nome')).toHaveValue('marmita grande')
      expect(await textoDe(linhaDoItem(page, 'Suco natural'))).toContain('R$ 8,00')
      await expect(page.getByText('Rascunho')).toHaveCount(0)
    })

    test('cenário 7: o item inativo continua inativo com os valores novos', async ({ page }) => {
      const estado = await prepararApi(page, { itensCardapio: ITENS_EDICAO })
      await abrirCardapio(page)

      const edicao = await abrirEdicao(page, 'Refrigerante lata')
      await edicao.getByLabel('Preço').fill('7')
      await edicao.getByRole('button', { name: 'Salvar' }).click()

      const salva = linhaDoItem(page, 'Refrigerante lata')
      await expect(linhaEmEdicao(page)).toHaveCount(0)
      expect(await textoDe(salva)).toContain('R$ 7,00')
      await expect(salva.getByText('Inativo')).toBeVisible()
      expect(estado.cardapio.itens.find((item) => item.id === 3)).toMatchObject({
        preco: '7.00',
        ativo: false,
      })
    })

    test('cenário 7: renomear só trocando maiúsculas do próprio nome é aceito', async ({
      page,
    }) => {
      const estado = await prepararApi(page, { itensCardapio: ITENS_EDICAO })
      await abrirCardapio(page)

      const edicao = await abrirEdicao(page, 'marmita grande')
      await edicao.getByLabel('Nome').fill('Marmita grande')
      await edicao.getByRole('button', { name: 'Salvar' }).click()

      await expect(linhaDoItem(page, 'Marmita grande')).toBeVisible()
      await expect(linhaEmEdicao(page)).toHaveCount(0)
      const [envio] = pedidosDoCardapio(estado, 'PUT')
      expect(envio.corpo).toEqual({ nome: 'Marmita grande', preco: '28.00' })
      expect(envio.corpo).not.toHaveProperty('ativo')
    })

    test('cenário 8: mostra as recusas de campo junto dos campos sem pedir ao servidor', async ({
      page,
    }) => {
      const estado = await prepararApi(page, { itensCardapio: ITENS_EDICAO })
      await abrirCardapio(page)

      const edicao = await abrirEdicao(page, 'Suco natural')
      await edicao.getByLabel('Nome').fill('MARMITA GRANDE')
      await edicao.getByLabel('Preço').fill('0')
      await edicao.getByRole('button', { name: 'Salvar' }).click()

      await expect(edicao.getByText(MENSAGENS.NOME_REPETIDO)).toBeVisible()
      await expect(edicao.getByText(MENSAGENS.PRECO_MAIOR_QUE_ZERO)).toBeVisible()
      expect(pedidosDoCardapio(estado, 'PUT')).toHaveLength(0)
      await conferirLargura(page)

      await edicao.getByLabel('Nome').fill('Suco')
      await expect(edicao.getByText(MENSAGENS.NOME_REPETIDO)).toHaveCount(0)
      await expect(edicao.getByText(MENSAGENS.PRECO_MAIOR_QUE_ZERO)).toBeVisible()
    })

    test('cenário 8: o nome repetido recusado pelo servidor aparece junto do campo', async ({
      page,
    }) => {
      const estado = await prepararApi(page, { itensCardapio: ITENS_EDICAO })
      await abrirCardapio(page)

      // Outra tela cadastra o nome depois da leitura desta.
      estado.cardapio.itens.push(criarItem({ id: 9, nome: 'Feijoada', preco: '30.00' }))
      const edicao = await abrirEdicao(page, 'Suco natural')
      await edicao.getByLabel('Nome').fill('Feijoada')
      await edicao.getByRole('button', { name: 'Salvar' }).click()

      await expect(edicao.getByText(MENSAGENS.NOME_REPETIDO)).toBeVisible()
      await expect(edicao.getByLabel('Nome')).toHaveAttribute('aria-invalid', 'true')
      await expect(edicao.getByLabel('Nome')).toHaveValue('Feijoada')
      expect(estado.cardapio.itens.find((item) => item.id === 2).nome).toBe('Suco natural')
    })

    test('cenário 8: no 404 avisa, fecha a edição e lê a lista de novo', async ({ page }) => {
      const estado = await prepararApi(page, {
        itensCardapio: ITENS_EDICAO,
        responderCardapio: ({ pedido }) => (pedido.metodo === 'PUT' ? itemNaoEncontrado() : null),
      })
      await abrirCardapio(page)
      const leiturasAntes = pedidosDoCardapio(estado).filter(ehLeitura).length

      const edicao = await abrirEdicao(page, 'Suco natural')
      await edicao.getByLabel('Preço').fill('9,50')
      await edicao.getByRole('button', { name: 'Salvar' }).click()

      await expect(
        page.getByRole('alert').filter({ hasText: MENSAGENS.ITEM_NAO_ENCONTRADO })
      ).toBeVisible()
      await expect(linhaEmEdicao(page)).toHaveCount(0)
      await expect(linhaDoItem(page, 'Suco natural')).toBeVisible()
      expect(pedidosDoCardapio(estado).filter(ehLeitura).length).toBeGreaterThan(leiturasAntes)
      await conferirLargura(page)
    })

    test('cenário 8: na falha de rede avisa e mantém a edição aberta', async ({ page }) => {
      await prepararApi(page, {
        itensCardapio: ITENS_EDICAO,
        responderCardapio: async ({ pedido, rota }) => {
          if (pedido.metodo !== 'PUT') return undefined
          await rota.abort('failed')
          return 'abortada'
        },
      })
      await abrirCardapio(page)

      const edicao = await abrirEdicao(page, 'Suco natural')
      await edicao.getByLabel('Nome').fill('Suco de cupuaçu')
      await edicao.getByLabel('Preço').fill('9,50')
      await edicao.getByRole('button', { name: 'Salvar' }).click()

      await expect(edicao.getByRole('alert').filter({ hasText: FALHA_SALVAR })).toBeVisible()
      await expect(edicao.getByLabel('Nome')).toHaveValue('Suco de cupuaçu')
      await expect(edicao.getByLabel('Preço')).toHaveValue('9,50')
      await expect(edicao.getByRole('button', { name: 'Salvar' })).toBeEnabled()
    })

    test('cenário 8: o 500 avisa e mantém a edição aberta', async ({ page }) => {
      await prepararApi(page, {
        itensCardapio: ITENS_EDICAO,
        responderCardapio: ({ pedido }) => (pedido.metodo === 'PUT' ? falhaDoServidor() : null),
      })
      await abrirCardapio(page)

      const edicao = await abrirEdicao(page, 'Suco natural')
      await edicao.getByLabel('Preço').fill('9,50')
      await edicao.getByRole('button', { name: 'Salvar' }).click()

      await expect(edicao.getByRole('alert').filter({ hasText: FALHA_SALVAR })).toBeVisible()
      await expect(edicao.getByLabel('Preço')).toHaveValue('9,50')
    })

    test('cenário 7: o toque duplo em Salvar envia um único pedido', async ({ page }) => {
      const espera = portao()
      const estado = await prepararApi(page, {
        itensCardapio: ITENS_EDICAO,
        responderCardapio: async ({ pedido }) => {
          if (pedido.metodo === 'PUT') await espera.aberto
          return undefined
        },
      })
      await abrirCardapio(page)

      const edicao = await abrirEdicao(page, 'Suco natural')
      await edicao.getByLabel('Preço').fill('9')
      const salvar = edicao.getByRole('button', { name: 'Salvar' })
      await salvar.dblclick()

      await expect(salvar).toBeDisabled()
      espera.liberar()
      await expect(linhaEmEdicao(page)).toHaveCount(0)
      expect(pedidosDoCardapio(estado, 'PUT')).toHaveLength(1)
    })
  })
}

const ITENS_SITUACAO = [
  criarItem({ id: 1, nome: 'Marmita grande', preco: '28.00' }),
  criarItem({ id: 2, nome: 'Refrigerante lata', preco: '6.00' }),
  criarItem({ id: 3, nome: 'Suco natural', preco: '8.00' }),
]

function ehSituacao(pedido) {
  return pedido.metodo === 'PATCH'
}

/**
 * Inativar e reativar itens (HU-014, cenários 10 e 12 do guia rápido), com a
 * API simulada no lugar da API real.
 */
export function testesCardapioSituacao({ celular = false } = {}) {
  const conferirLargura = async (page) => {
    if (celular) await semRolagemHorizontal(page)
  }

  test.describe('situação dos itens do cardápio', () => {
    test('cenário 10: inativa e reativa o item sem confirmação', async ({ page }) => {
      const estado = await prepararApi(page, { itensCardapio: ITENS_SITUACAO })
      await abrirCardapio(page)

      await linhaDoItem(page, 'Refrigerante lata').getByRole('button', { name: 'Inativar' }).click()

      const inativo = linhaDoItem(page, 'Refrigerante lata')
      await expect(inativo.getByText('Inativo')).toBeVisible()
      const reativar = inativo.getByRole('button', { name: 'Reativar' })
      await expect(reativar).toBeVisible()
      await expect(reativar).toBeFocused()
      expect(await nomesDaLista(page)).toEqual([
        'Marmita grande',
        'Suco natural',
        'Refrigerante lata',
      ])
      expect(estado.cardapio.itens.find((item) => item.id === 2)).toEqual({
        id: 2,
        nome: 'Refrigerante lata',
        preco: '6.00',
        ativo: false,
      })
      const ativos = await page.evaluate(async () => (await fetch('/api/v1/itens-cardapio')).json())
      expect(ativos.map((item) => item.nome)).toEqual(['Marmita grande', 'Suco natural'])
      await conferirLargura(page)

      await reativar.click()

      const ativo = linhaDoItem(page, 'Refrigerante lata')
      await expect(ativo.getByText('Inativo')).toHaveCount(0)
      await expect(ativo.getByRole('button', { name: 'Inativar' })).toBeFocused()
      expect(await nomesDaLista(page)).toEqual([
        'Marmita grande',
        'Refrigerante lata',
        'Suco natural',
      ])
      const envios = pedidosDoCardapio(estado).filter(ehSituacao)
      expect(envios.map((pedido) => pedido.caminho)).toEqual([
        '/api/v1/itens-cardapio/2/inativar',
        '/api/v1/itens-cardapio/2/reativar',
      ])
      expect(envios.every((pedido) => pedido.corpo === undefined)).toBe(true)
      expect(estado.cardapio.itens.find((item) => item.id === 2)).toMatchObject({
        nome: 'Refrigerante lata',
        preco: '6.00',
        ativo: true,
      })
    })

    test('cenário 10: o nome do item inativo continua reservado', async ({ page }) => {
      await prepararApi(page, {
        itensCardapio: [criarItem({ nome: 'Refrigerante lata', preco: '6.00', ativo: false })],
      })
      await abrirCardapio(page)

      await cadastrar(page, 'refrigerante LATA', '6')

      await expect(formularioNovo(page).getByText(MENSAGENS.NOME_REPETIDO)).toBeVisible()
    })

    test('cenário 10: a tela não tem botão de excluir', async ({ page }) => {
      await prepararApi(page, {
        itensCardapio: [...ITENS_SITUACAO, criarItem({ id: 4, nome: 'Bolo', ativo: false })],
      })
      await abrirCardapio(page)

      await expect(page.getByRole('button', { name: /excluir|apagar|remover/i })).toHaveCount(0)
      await expect(listaDoCardapio(page).getByRole('button', { name: 'Inativar' })).toHaveCount(3)
      await expect(listaDoCardapio(page).getByRole('button', { name: 'Reativar' })).toHaveCount(1)
    })

    test('cenário 12: com o pedido atrasado o botão fica indisponível e o toque duplo envia um só', async ({
      page,
    }) => {
      const espera = portao()
      const estado = await prepararApi(page, {
        itensCardapio: ITENS_SITUACAO,
        responderCardapio: async ({ pedido }) => {
          if (ehSituacao(pedido)) await espera.aberto
          return undefined
        },
      })
      await abrirCardapio(page)
      const botao = linhaDoItem(page, 'Refrigerante lata').getByRole('button', { name: 'Inativar' })

      await botao.dblclick()

      await expect(botao).toBeDisabled()
      espera.liberar()
      await expect(linhaDoItem(page, 'Refrigerante lata').getByText('Inativo')).toBeVisible()
      expect(pedidosDoCardapio(estado).filter(ehSituacao)).toHaveLength(1)
    })

    test('cenário 12: a falha de rede e o 500 avisam e deixam o item como estava', async ({
      page,
    }) => {
      let falha = 'rede'
      const estado = await prepararApi(page, {
        itensCardapio: ITENS_SITUACAO,
        responderCardapio: async ({ pedido, rota }) => {
          if (!ehSituacao(pedido)) return undefined
          if (falha === 'rede') {
            await rota.abort('failed')
            return 'abortada'
          }
          return falhaDoServidor()
        },
      })
      await abrirCardapio(page)
      const linha = linhaDoItem(page, 'Refrigerante lata')

      await linha.getByRole('button', { name: 'Inativar' }).click()
      await expect(linha.getByRole('alert').filter({ hasText: FALHA_SITUACAO })).toBeVisible()
      await expect(linha.getByText('Inativo')).toHaveCount(0)
      await expect(linha.getByRole('button', { name: 'Inativar' })).toBeEnabled()
      await conferirLargura(page)

      falha = '500'
      await linha.getByRole('button', { name: 'Inativar' }).click()
      await expect(linha.getByRole('alert').filter({ hasText: FALHA_SITUACAO })).toBeVisible()
      await expect(linha.getByText('Inativo')).toHaveCount(0)
      expect(await nomesDaLista(page)).toEqual([
        'Marmita grande',
        'Refrigerante lata',
        'Suco natural',
      ])
      expect(estado.cardapio.itens.every((item) => item.ativo)).toBe(true)
    })

    test('cenário 12: no 404 avisa e lê a lista de novo', async ({ page }) => {
      const estado = await prepararApi(page, {
        itensCardapio: ITENS_SITUACAO,
        responderCardapio: ({ pedido }) => (ehSituacao(pedido) ? itemNaoEncontrado() : null),
      })
      await abrirCardapio(page)
      const leiturasAntes = pedidosDoCardapio(estado).filter(ehLeitura).length

      await linhaDoItem(page, 'Suco natural').getByRole('button', { name: 'Inativar' }).click()

      await expect(
        page.getByRole('alert').filter({ hasText: MENSAGENS.ITEM_NAO_ENCONTRADO })
      ).toBeVisible()
      await expect(linhaDoItem(page, 'Suco natural')).toBeVisible()
      expect(pedidosDoCardapio(estado).filter(ehLeitura).length).toBeGreaterThan(leiturasAntes)
    })
  })
}
