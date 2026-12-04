import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CardapioPage from '../../src/pages/CardapioPage.jsx'
import { ErroApi } from '../../src/services/api.js'
import { atualizar, listar } from '../../src/services/cardapioService.js'

vi.mock('../../src/services/cardapioService.js', () => ({
  listar: vi.fn(),
  criar: vi.fn(),
  atualizar: vi.fn(),
}))

const item = (id, nome, preco, ativo = true) => ({ id, nome, preco, ativo })

const ITENS = [
  item(1, 'Marmita grande', '28.00'),
  item(2, 'Suco natural', '8.00'),
  item(3, 'Refrigerante lata', '6.00', false),
]

const FALHA_SALVAR = 'Não foi possível salvar o item. Tente de novo.'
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

/** Linha do item pelo texto do nome, na exibição, ou pelo campo `Nome`, na edição. */
function linha(nome) {
  return screen
    .getAllByRole('listitem')
    .find(
      (li) =>
        li.querySelector('strong')?.textContent === nome ||
        li.querySelector('input')?.defaultValue === nome
    )
}

function nomesDaLista() {
  return screen
    .getAllByRole('listitem')
    .map((li) => li.querySelector('strong')?.textContent ?? li.querySelector('input').value)
}

async function editar(usuario, nome) {
  await usuario.click(within(linha(nome)).getByRole('button', { name: 'Editar' }))
  return linha(nome)
}

async function trocar(usuario, campo, texto) {
  await usuario.clear(campo)
  if (texto) await usuario.type(campo, texto)
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('edição no próprio item', () => {
  it('Editar abre Nome e Preço preenchidos, com Cancelar e Salvar', async () => {
    const usuario = await abrir()

    const edicao = within(await editar(usuario, 'Marmita grande'))

    expect(edicao.getByLabelText('Nome')).toHaveValue('Marmita grande')
    expect(edicao.getByLabelText('Preço')).toHaveValue('28,00')
    expect(edicao.getByLabelText('Nome')).toHaveAttribute('maxLength', '60')
    expect(edicao.getByRole('button', { name: 'Cancelar' })).toBeInTheDocument()
    expect(edicao.getByRole('button', { name: 'Salvar' })).toBeEnabled()
    expect(edicao.getByLabelText('Nome')).toHaveFocus()
  })

  it('Cancelar restaura o item sem gravar e devolve o foco a Editar', async () => {
    const usuario = await abrir()
    const edicao = within(await editar(usuario, 'Suco natural'))
    await trocar(usuario, edicao.getByLabelText('Nome'), 'Suco de cupuaçu')

    await usuario.click(edicao.getByRole('button', { name: 'Cancelar' }))

    const restaurada = linha('Suco natural')
    expect(restaurada).toHaveTextContent('R$ 8,00')
    expect(screen.queryByLabelText('Nome')).toBeNull()
    expect(within(restaurada).getByRole('button', { name: 'Editar' })).toHaveFocus()
    expect(atualizar).not.toHaveBeenCalled()
  })

  it('abrir outra edição descarta a primeira sem gravar', async () => {
    const usuario = await abrir()
    const primeira = within(await editar(usuario, 'Suco natural'))
    await trocar(usuario, primeira.getByLabelText('Nome'), 'Rascunho')

    await editar(usuario, 'Marmita grande')

    expect(screen.getAllByLabelText('Nome')).toHaveLength(1)
    expect(screen.getByLabelText('Nome')).toHaveValue('Marmita grande')
    expect(linha('Suco natural')).toHaveTextContent('R$ 8,00')
    expect(screen.queryByDisplayValue('Rascunho')).toBeNull()
    expect(atualizar).not.toHaveBeenCalled()
  })

  it('mostra as mensagens de uma vez e as apaga ao digitar', async () => {
    const usuario = await abrir()
    const edicao = within(await editar(usuario, 'Suco natural'))
    await trocar(usuario, edicao.getByLabelText('Nome'), 'MARMITA GRANDE')
    await trocar(usuario, edicao.getByLabelText('Preço'), '0')

    await usuario.click(edicao.getByRole('button', { name: 'Salvar' }))

    expect(edicao.getByText('Já existe um item com esse nome.')).toBeInTheDocument()
    expect(edicao.getByText('Informe um preço maior que zero.')).toBeInTheDocument()
    expect(atualizar).not.toHaveBeenCalled()

    await usuario.type(edicao.getByLabelText('Nome'), 'x')
    expect(edicao.queryByText('Já existe um item com esse nome.')).toBeNull()
    await usuario.type(edicao.getByLabelText('Preço'), '5')
    expect(edicao.queryByText('Informe um preço maior que zero.')).toBeNull()
  })

  it('não conta o próprio item como nome repetido', async () => {
    atualizar.mockResolvedValue(item(1, 'MARMITA GRANDE', '28.00'))
    const usuario = await abrir()
    const edicao = within(await editar(usuario, 'Marmita grande'))
    await trocar(usuario, edicao.getByLabelText('Nome'), 'MARMITA GRANDE')

    await usuario.click(edicao.getByRole('button', { name: 'Salvar' }))

    expect(atualizar).toHaveBeenCalledWith(1, { nome: 'MARMITA GRANDE', preco: '28,00' })
  })

  it('Salvar fica indisponível durante o envio e envia uma única vez', async () => {
    const pedido = adiado()
    atualizar.mockReturnValue(pedido.promessa)
    const usuario = await abrir()
    const edicao = within(await editar(usuario, 'Suco natural'))
    const salvar = edicao.getByRole('button', { name: 'Salvar' })

    await usuario.dblClick(salvar)

    expect(salvar).toBeDisabled()
    expect(atualizar).toHaveBeenCalledTimes(1)
    await act(async () => pedido.resolver(item(2, 'Suco natural', '8.00')))
  })

  it('no sucesso fecha a edição, atualiza a linha na ordem e devolve o foco a Editar', async () => {
    atualizar.mockResolvedValue(item(2, 'Arroz doce', '9.50'))
    const usuario = await abrir()
    const edicao = within(await editar(usuario, 'Suco natural'))
    await trocar(usuario, edicao.getByLabelText('Nome'), 'Arroz doce')
    await trocar(usuario, edicao.getByLabelText('Preço'), '9,50')

    await usuario.click(edicao.getByRole('button', { name: 'Salvar' }))

    expect(atualizar).toHaveBeenCalledWith(2, { nome: 'Arroz doce', preco: '9,50' })
    const salva = await vi.waitFor(() => {
      const encontrada = linha('Arroz doce')
      expect(encontrada).toBeDefined()
      return encontrada
    })
    expect(screen.queryByLabelText('Nome')).toBeNull()
    expect(salva).toHaveTextContent('R$ 9,50')
    expect(nomesDaLista()).toEqual(['Arroz doce', 'Marmita grande', 'Refrigerante lata'])
    // O foco volta num efeito depois da pintura: a linha pode chegar antes dele.
    await vi.waitFor(() =>
      expect(within(salva).getByRole('button', { name: 'Editar' })).toHaveFocus()
    )
    expect(listar).toHaveBeenCalledTimes(1)
  })

  it('o item inativo continua inativo depois de salvo', async () => {
    atualizar.mockResolvedValue(item(3, 'Refrigerante 350 ml', '7.00', false))
    const usuario = await abrir()
    const edicao = within(await editar(usuario, 'Refrigerante lata'))
    await trocar(usuario, edicao.getByLabelText('Nome'), 'Refrigerante 350 ml')

    await usuario.click(edicao.getByRole('button', { name: 'Salvar' }))

    const salva = await vi.waitFor(() => {
      const encontrada = linha('Refrigerante 350 ml')
      expect(encontrada).toBeDefined()
      return encontrada
    })
    expect(within(salva).getByText('Inativo')).toBeInTheDocument()
  })

  it('mostra o 400 do servidor junto do campo indicado', async () => {
    atualizar.mockRejectedValue(
      new ErroApi(400, { message: '[nome] Já existe um item com esse nome.', status: 400 })
    )
    const usuario = await abrir()
    const edicao = within(await editar(usuario, 'Suco natural'))
    await trocar(usuario, edicao.getByLabelText('Nome'), 'Feijoada')

    await usuario.click(edicao.getByRole('button', { name: 'Salvar' }))

    const mensagem = await edicao.findByText('Já existe um item com esse nome.')
    expect(mensagem).toHaveAttribute('id', 'ed-nome-2-erro')
    expect(edicao.getByLabelText('Nome')).toHaveValue('Feijoada')
  })

  it('no 404 avisa, fecha a edição e lê a lista de novo', async () => {
    atualizar.mockRejectedValue(
      new ErroApi(404, { sucesso: false, mensagem: NAO_ENCONTRADO, erros: [NAO_ENCONTRADO] })
    )
    listar.mockResolvedValueOnce(ITENS)
    listar.mockResolvedValueOnce([ITENS[0], ITENS[2]])
    const usuario = userEvent.setup()
    render(<CardapioPage />)
    await screen.findByRole('list', { name: 'Itens do cardápio' })
    const edicao = within(await editar(usuario, 'Suco natural'))

    await usuario.click(edicao.getByRole('button', { name: 'Salvar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(NAO_ENCONTRADO)
    await vi.waitFor(() => expect(nomesDaLista()).toEqual(['Marmita grande', 'Refrigerante lata']))
    expect(screen.queryByLabelText('Nome')).toBeNull()
    expect(listar).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['rede', new ErroApi(0, {})],
    ['500', new ErroApi(500, { mensagem: 'Erro interno. Tente novamente em instantes.' })],
  ])('na falha de %s avisa e mantém a edição aberta', async (_caso, erro) => {
    atualizar.mockRejectedValue(erro)
    const usuario = await abrir()
    const edicao = within(await editar(usuario, 'Suco natural'))
    await trocar(usuario, edicao.getByLabelText('Preço'), '9,50')

    await usuario.click(edicao.getByRole('button', { name: 'Salvar' }))

    expect(await edicao.findByRole('alert')).toHaveTextContent(FALHA_SALVAR)
    expect(edicao.getByLabelText('Nome')).toHaveValue('Suco natural')
    expect(edicao.getByLabelText('Preço')).toHaveValue('9,50')
    expect(edicao.getByRole('button', { name: 'Salvar' })).toBeEnabled()
  })
})
