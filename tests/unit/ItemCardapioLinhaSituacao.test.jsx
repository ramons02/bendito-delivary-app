import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CardapioPage from '../../src/pages/CardapioPage.jsx'
import { ErroApi } from '../../src/services/api.js'
import { inativar, listar, reativar } from '../../src/services/cardapioService.js'

vi.mock('../../src/services/cardapioService.js', () => ({
  listar: vi.fn(),
  criar: vi.fn(),
  atualizar: vi.fn(),
  inativar: vi.fn(),
  reativar: vi.fn(),
}))

const item = (id, nome, preco, ativo = true) => ({ id, nome, preco, ativo })

const ITENS = [
  item(1, 'Marmita grande', '28.00'),
  item(2, 'Refrigerante lata', '6.00'),
  item(3, 'Água mineral', '4.00', false),
]

const FALHA_SITUACAO = 'Não foi possível alterar a situação do item.'
const NAO_ENCONTRADO = 'Item do cardápio não encontrado.'

function adiado() {
  let resolver
  const promessa = new Promise((res) => {
    resolver = res
  })
  return { promessa, resolver }
}

async function abrir(itens = ITENS) {
  listar.mockResolvedValue(itens)
  const usuario = userEvent.setup()
  render(<CardapioPage />)
  await screen.findByRole('list', { name: 'Itens do cardápio' })
  return usuario
}

function linha(nome) {
  return screen
    .getAllByRole('listitem')
    .find((li) => li.querySelector('strong')?.textContent === nome)
}

function nomesDaLista() {
  return screen.getAllByRole('listitem').map((li) => li.querySelector('strong').textContent)
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('situação do item', () => {
  it('mostra Inativar no item ativo e Reativar no inativo, sem botão de excluir', async () => {
    await abrir()

    expect(within(linha('Marmita grande')).getByRole('button', { name: 'Inativar' })).toBeEnabled()
    expect(within(linha('Água mineral')).getByRole('button', { name: 'Reativar' })).toBeEnabled()
    expect(within(linha('Água mineral')).queryByRole('button', { name: 'Inativar' })).toBeNull()
    expect(screen.queryByRole('button', { name: /excluir|apagar|remover/i })).toBeNull()
  })

  it('inativa sem confirmação, troca a etiqueta e o botão, refaz a ordem e mantém o foco', async () => {
    inativar.mockResolvedValue(item(1, 'Marmita grande', '28.00', false))
    const usuario = await abrir()

    await usuario.click(within(linha('Marmita grande')).getByRole('button', { name: 'Inativar' }))

    expect(inativar).toHaveBeenCalledWith(1)
    const inativado = await vi.waitFor(() => {
      expect(within(linha('Marmita grande')).getByText('Inativo')).toBeInTheDocument()
      return linha('Marmita grande')
    })
    expect(nomesDaLista()).toEqual(['Refrigerante lata', 'Água mineral', 'Marmita grande'])
    const botao = within(inativado).getByRole('button', { name: 'Reativar' })
    expect(botao).toHaveFocus()
    expect(botao).toBeEnabled()
    expect(listar).toHaveBeenCalledTimes(1)
  })

  it('reativa o item inativo e o põe de volta entre os ativos, com o foco no botão', async () => {
    reativar.mockResolvedValue(item(3, 'Água mineral', '4.00', true))
    const usuario = await abrir()

    await usuario.click(within(linha('Água mineral')).getByRole('button', { name: 'Reativar' }))

    expect(reativar).toHaveBeenCalledWith(3)
    await vi.waitFor(() =>
      expect(nomesDaLista()).toEqual(['Água mineral', 'Marmita grande', 'Refrigerante lata'])
    )
    const reativado = linha('Água mineral')
    expect(within(reativado).queryByText('Inativo')).toBeNull()
    expect(within(reativado).getByRole('button', { name: 'Inativar' })).toHaveFocus()
  })

  it('o botão fica indisponível durante o pedido e o clique duplo envia um único pedido', async () => {
    const pedido = adiado()
    inativar.mockReturnValue(pedido.promessa)
    const usuario = await abrir()
    const botao = within(linha('Refrigerante lata')).getByRole('button', { name: 'Inativar' })

    await usuario.dblClick(botao)

    expect(botao).toBeDisabled()
    expect(inativar).toHaveBeenCalledTimes(1)
    await act(async () => pedido.resolver(item(2, 'Refrigerante lata', '6.00', false)))
    expect(
      within(linha('Refrigerante lata')).getByRole('button', { name: 'Reativar' })
    ).toBeEnabled()
  })

  it.each([
    ['rede', new ErroApi(0, {})],
    ['500', new ErroApi(500, { mensagem: 'Erro interno. Tente novamente em instantes.' })],
  ])('na falha de %s avisa e deixa o item como estava', async (_caso, erro) => {
    inativar.mockRejectedValueOnce(erro)
    const usuario = await abrir()

    await usuario.click(within(linha('Marmita grande')).getByRole('button', { name: 'Inativar' }))

    const aviso = await within(linha('Marmita grande')).findByRole('alert')
    expect(aviso).toHaveTextContent(FALHA_SITUACAO)
    expect(within(linha('Marmita grande')).queryByText('Inativo')).toBeNull()
    expect(within(linha('Marmita grande')).getByRole('button', { name: 'Inativar' })).toBeEnabled()
    expect(nomesDaLista()).toEqual(['Marmita grande', 'Refrigerante lata', 'Água mineral'])
  })

  it('o aviso de falha some na próxima tentativa', async () => {
    inativar.mockRejectedValueOnce(new ErroApi(0, {}))
    const pedido = adiado()
    inativar.mockReturnValueOnce(pedido.promessa)
    const usuario = await abrir()
    const botao = within(linha('Marmita grande')).getByRole('button', { name: 'Inativar' })
    await usuario.click(botao)
    expect(await screen.findByText(FALHA_SITUACAO)).toBeInTheDocument()

    await usuario.click(botao)

    expect(screen.queryByText(FALHA_SITUACAO)).toBeNull()
    await act(async () => pedido.resolver(item(1, 'Marmita grande', '28.00', false)))
  })

  it('no 404 avisa e lê a lista de novo', async () => {
    reativar.mockRejectedValue(
      new ErroApi(404, { sucesso: false, mensagem: NAO_ENCONTRADO, erros: [NAO_ENCONTRADO] })
    )
    listar.mockResolvedValueOnce(ITENS)
    listar.mockResolvedValueOnce(ITENS.slice(0, 2))
    const usuario = userEvent.setup()
    render(<CardapioPage />)
    await screen.findByRole('list', { name: 'Itens do cardápio' })

    await usuario.click(within(linha('Água mineral')).getByRole('button', { name: 'Reativar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(NAO_ENCONTRADO)
    await vi.waitFor(() => expect(nomesDaLista()).toEqual(['Marmita grande', 'Refrigerante lata']))
    expect(listar).toHaveBeenCalledTimes(2)
  })

  it('item devolvido na mesma situação da tela mantém a linha sem aviso', async () => {
    inativar.mockResolvedValue(item(1, 'Marmita grande', '28.00', true))
    const usuario = await abrir()

    await usuario.click(within(linha('Marmita grande')).getByRole('button', { name: 'Inativar' }))

    await vi.waitFor(() => expect(inativar).toHaveBeenCalledTimes(1))
    expect(within(linha('Marmita grande')).getByRole('button', { name: 'Inativar' })).toBeEnabled()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
