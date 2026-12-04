import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CardapioPage from '../../src/pages/CardapioPage.jsx'
import { ErroApi } from '../../src/services/api.js'
import { criar, listar } from '../../src/services/cardapioService.js'

vi.mock('../../src/services/cardapioService.js', () => ({
  listar: vi.fn(),
  criar: vi.fn(),
}))

const item = (id, nome, preco, ativo = true) => ({ id, nome, preco, ativo })

const VAZIO = 'O cardápio está vazio. Cadastre o primeiro item.'

/** Texto da linha com o espaço não separável trocado pelo espaço comum. */
const textoDe = (elemento) => elemento.textContent.replace(/ /g, ' ')

async function listaCarregada() {
  return screen.findByRole('list', { name: 'Itens do cardápio' })
}

function nomesDaLista(lista) {
  return within(lista)
    .getAllByRole('listitem')
    .map((linha) => linha.querySelector('strong').textContent)
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('CardapioPage, leitura', () => {
  it('pede todos os itens e mostra o carregamento em status', async () => {
    listar.mockResolvedValue([item(1, 'Marmita grande', '28.00')])

    render(<CardapioPage />)

    expect(screen.getByRole('status')).toHaveTextContent('Carregando o cardápio...')
    await listaCarregada()
    // O único status que resta é o aviso de cópia da seção de envio, vazio.
    expect(screen.queryByText('Carregando o cardápio...')).toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent('')
    expect(listar).toHaveBeenCalledWith({ incluirInativos: true })
  })

  it('na falha avisa em alerta, sem lista, com o formulário disponível, e tenta de novo', async () => {
    listar.mockRejectedValueOnce(new ErroApi(0, {}))
    listar.mockResolvedValueOnce([item(1, 'Marmita grande', '28.00')])
    const usuario = userEvent.setup()

    render(<CardapioPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar o cardápio.'
    )
    expect(screen.queryByRole('list')).toBeNull()
    expect(screen.queryByText(VAZIO)).toBeNull()
    expect(screen.getByRole('button', { name: 'Adicionar ao cardápio' })).toBeEnabled()

    await usuario.click(screen.getByRole('button', { name: 'Tentar de novo' }))

    expect(nomesDaLista(await listaCarregada())).toEqual(['Marmita grande'])
    expect(screen.queryByRole('alert')).toBeNull()
    expect(listar).toHaveBeenCalledTimes(2)
  })

  it('mostra a mensagem do cardápio vazio', async () => {
    listar.mockResolvedValue([])

    render(<CardapioPage />)

    expect(await screen.findByText(VAZIO)).toBeInTheDocument()
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('com todos os itens inativos mostra a lista e não a mensagem de vazio', async () => {
    listar.mockResolvedValue([item(1, 'Refrigerante lata', '6.00', false)])

    render(<CardapioPage />)

    expect(nomesDaLista(await listaCarregada())).toEqual(['Refrigerante lata'])
    expect(screen.queryByText(VAZIO)).toBeNull()
  })

  it('ordena os ativos primeiro e o nome em ordem alfabética do português', async () => {
    listar.mockResolvedValue([
      item(1, 'Bolo', '12.00'),
      item(2, 'Zebra', '1.00', false),
      item(3, 'Água mineral', '4.00'),
      item(4, 'arroz', '5.00', false),
      item(5, 'café', '3.00'),
    ])

    render(<CardapioPage />)

    expect(nomesDaLista(await listaCarregada())).toEqual([
      'Água mineral',
      'Bolo',
      'café',
      'arroz',
      'Zebra',
    ])
  })

  it('mostra o preço em reais e a etiqueta Inativo só no item inativo', async () => {
    listar.mockResolvedValue([
      item(1, 'Marmita grande', '28.00'),
      item(2, 'Refrigerante lata', '1234.5', false),
    ])

    render(<CardapioPage />)

    const linhas = within(await listaCarregada()).getAllByRole('listitem')
    expect(textoDe(linhas[0])).toContain('R$ 28,00')
    expect(within(linhas[0]).queryByText('Inativo')).toBeNull()
    expect(textoDe(linhas[1])).toContain('R$ 1.234,50')
    expect(within(linhas[1]).getByText('Inativo')).toBeInTheDocument()
  })

  it('lê de novo a cada montagem da página', async () => {
    listar.mockResolvedValueOnce([])
    listar.mockResolvedValueOnce([item(1, 'Feijoada', '30.00')])

    const { unmount } = render(<CardapioPage />)
    await screen.findByText(VAZIO)
    unmount()
    render(<CardapioPage />)

    expect(nomesDaLista(await listaCarregada())).toEqual(['Feijoada'])
    expect(listar).toHaveBeenCalledTimes(2)
  })
})

describe('CardapioPage, cadastro', () => {
  it('põe o item cadastrado na lista, na ordem, sem nova leitura', async () => {
    listar.mockResolvedValue([item(1, 'Marmita grande', '28.00')])
    criar.mockResolvedValue(item(2, 'Arroz doce', '7.00'))
    const usuario = userEvent.setup()
    render(<CardapioPage />)
    await listaCarregada()

    await usuario.type(screen.getByLabelText('Nome do item'), 'Arroz doce')
    await usuario.type(screen.getByLabelText('Preço'), '7')
    await usuario.click(screen.getByRole('button', { name: 'Adicionar ao cardápio' }))

    await vi.waitFor(() =>
      expect(nomesDaLista(screen.getByRole('list'))).toEqual(['Arroz doce', 'Marmita grande'])
    )
    expect(listar).toHaveBeenCalledTimes(1)
  })

  it('confere o nome repetido contra a lista lida', async () => {
    listar.mockResolvedValue([item(1, 'Marmita grande', '28.00', false)])
    const usuario = userEvent.setup()
    render(<CardapioPage />)
    await listaCarregada()

    await usuario.type(screen.getByLabelText('Nome do item'), 'MARMITA grande')
    await usuario.type(screen.getByLabelText('Preço'), '7')
    await usuario.click(screen.getByRole('button', { name: 'Adicionar ao cardápio' }))

    expect(screen.getByText('Já existe um item com esse nome.')).toBeInTheDocument()
    expect(criar).not.toHaveBeenCalled()
  })

  it('cadastro feito depois da falha de leitura lê a lista de novo', async () => {
    listar.mockRejectedValueOnce(new ErroApi(500, {}))
    listar.mockResolvedValueOnce([item(1, 'Feijoada', '30.00')])
    criar.mockResolvedValue(item(1, 'Feijoada', '30.00'))
    const usuario = userEvent.setup()
    render(<CardapioPage />)
    await screen.findByText('Não foi possível carregar o cardápio.')

    await usuario.type(screen.getByLabelText('Nome do item'), 'Feijoada')
    await usuario.type(screen.getByLabelText('Preço'), '30')
    await usuario.click(screen.getByRole('button', { name: 'Adicionar ao cardápio' }))

    expect(nomesDaLista(await listaCarregada())).toEqual(['Feijoada'])
    expect(listar).toHaveBeenCalledTimes(2)
  })

  it('descarta o formulário preenchido quando a página é desmontada', async () => {
    listar.mockResolvedValue([])
    const usuario = userEvent.setup()
    const { unmount } = render(<CardapioPage />)
    await screen.findByText(VAZIO)
    await usuario.type(screen.getByLabelText('Nome do item'), 'Rascunho')
    await usuario.type(screen.getByLabelText('Preço'), '9')

    unmount()
    render(<CardapioPage />)
    await screen.findByText(VAZIO)

    expect(screen.getByLabelText('Nome do item')).toHaveValue('')
    expect(screen.getByLabelText('Preço')).toHaveValue('')
  })
})
