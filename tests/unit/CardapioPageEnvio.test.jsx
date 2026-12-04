import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CardapioPage from '../../src/pages/CardapioPage.jsx'
import { ErroApi } from '../../src/services/api.js'
import { atualizar, criar, inativar, listar, reativar } from '../../src/services/cardapioService.js'
import { textoCardapio } from '../../src/utils/textoCardapio.js'

vi.mock('../../src/services/cardapioService.js', () => ({
  listar: vi.fn(),
  criar: vi.fn(),
  atualizar: vi.fn(),
  inativar: vi.fn(),
  reativar: vi.fn(),
}))

const item = (id, nome, preco, ativo = true) => ({ id, nome, preco, ativo })

const MASSA = [
  item(1, 'Marmita grande', '28.00'),
  item(2, 'Suco natural', '8.50'),
  item(3, 'Água mineral', '4.00'),
  item(4, 'Prato antigo', '30.00', false),
  item(5, 'Bolo de pote', '9.00'),
]

const TITULO = 'Cardápio do Bendito Fogão'
const LEMA = 'Feito no dia, feito com amor!'
const NAO_ENCONTRADO = 'Item do cardápio não encontrado.'

const ESPERADO = [
  TITULO,
  '',
  'Água mineral: R$ 4,00',
  'Bolo de pote: R$ 9,00',
  'Marmita grande: R$ 28,00',
  'Suco natural: R$ 8,50',
  '',
  LEMA,
].join('\n')

const secao = () => screen.queryByRole('region', { name: 'Cardápio para enviar' })
const previa = () => secao().querySelector('pre').textContent
const linhasDaPrevia = () => previa().split('\n').slice(2, -2)
const link = () => screen.getByRole('link', { name: 'Abrir no WhatsApp' })

function adiado() {
  let resolver
  let rejeitar
  const promessa = new Promise((res, rej) => {
    resolver = res
    rejeitar = rej
  })
  return { promessa, resolver, rejeitar }
}

async function abrir(itens = MASSA) {
  listar.mockResolvedValue(itens)
  const usuario = userEvent.setup()
  render(<CardapioPage />)
  await screen.findByRole('list', { name: 'Itens do cardápio' })
  return usuario
}

/** Linha do item pelo nome, na exibição, ou pelo campo `Nome`, na edição. */
function linha(nome) {
  return within(screen.getByRole('list', { name: 'Itens do cardápio' }))
    .getAllByRole('listitem')
    .find(
      (li) =>
        li.querySelector('strong')?.textContent === nome ||
        li.querySelector('input')?.defaultValue === nome
    )
}

async function editar(usuario, nome, { novoNome, novoPreco } = {}) {
  await usuario.click(within(linha(nome)).getByRole('button', { name: 'Editar' }))
  const edicao = within(linha(nome))
  if (novoNome !== undefined) {
    await usuario.clear(edicao.getByLabelText('Nome'))
    await usuario.type(edicao.getByLabelText('Nome'), novoNome)
  }
  if (novoPreco !== undefined) {
    await usuario.clear(edicao.getByLabelText('Preço'))
    await usuario.type(edicao.getByLabelText('Preço'), novoPreco)
  }
  return edicao
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('CardapioPage, seção Cardápio para enviar', () => {
  it('não aparece durante a leitura e aparece com a lista lida', async () => {
    const leitura = adiado()
    listar.mockReturnValueOnce(leitura.promessa)
    render(<CardapioPage />)

    expect(screen.getByText('Carregando o cardápio...')).toBeInTheDocument()
    expect(secao()).toBeNull()

    leitura.resolver(MASSA)
    await waitFor(() => expect(secao()).not.toBeNull())
    expect(previa()).toBe(ESPERADO)
  })

  it('não aparece na falha e aparece depois de Tentar de novo com sucesso', async () => {
    listar.mockRejectedValueOnce(new ErroApi(0, {}))
    listar.mockResolvedValueOnce(MASSA)
    const usuario = userEvent.setup()
    render(<CardapioPage />)

    await screen.findByText('Não foi possível carregar o cardápio.')
    expect(secao()).toBeNull()

    await usuario.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    await waitFor(() => expect(secao()).not.toBeNull())
    expect(previa()).toBe(ESPERADO)
  })

  it('vem depois do formulário e da lista', async () => {
    await abrir()

    const formulario = screen.getByRole('form', { name: 'Novo item do cardápio' })
    const lista = screen.getByRole('list', { name: 'Itens do cardápio' })
    const ordem = (a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING
    expect(ordem(formulario, secao())).toBeTruthy()
    expect(ordem(lista, secao())).toBeTruthy()
    expect(secao()).toHaveClass('whats-cardapio')
  })

  it('inativar e reativar tiram e devolvem o item, sem nova leitura', async () => {
    const usuario = await abrir()
    inativar.mockResolvedValue(item(2, 'Suco natural', '8.50', false))
    reativar.mockResolvedValue(item(2, 'Suco natural', '8.50'))

    await usuario.click(within(linha('Suco natural')).getByRole('button', { name: 'Inativar' }))
    await waitFor(() => expect(previa()).not.toContain('Suco natural'))

    await usuario.click(within(linha('Suco natural')).getByRole('button', { name: 'Reativar' }))
    await waitFor(() => expect(previa()).toBe(ESPERADO))
    expect(listar).toHaveBeenCalledTimes(1)
  })

  it('a edição gravada mostra o preço e o nome novos na posição alfabética', async () => {
    const usuario = await abrir()
    atualizar.mockResolvedValueOnce(item(1, 'Marmita grande', '30.00'))
    atualizar.mockResolvedValueOnce(item(5, 'Torta de frango', '9.00'))

    let edicao = await editar(usuario, 'Marmita grande', { novoPreco: '30,00' })
    await usuario.click(edicao.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(previa()).toContain('Marmita grande: R$ 30,00'))

    edicao = await editar(usuario, 'Bolo de pote', { novoNome: 'Torta de frango' })
    await usuario.click(edicao.getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(linhasDaPrevia()).toEqual([
        'Água mineral: R$ 4,00',
        'Marmita grande: R$ 30,00',
        'Suco natural: R$ 8,50',
        'Torta de frango: R$ 9,00',
      ])
    )
    expect(listar).toHaveBeenCalledTimes(1)
  })

  it('o item cadastrado entra na prévia', async () => {
    const usuario = await abrir()
    criar.mockResolvedValue(item(6, 'Arroz extra', '5.00'))
    const formulario = within(screen.getByRole('form', { name: 'Novo item do cardápio' }))

    await usuario.type(formulario.getByLabelText('Nome do item'), 'Arroz extra')
    await usuario.type(formulario.getByLabelText('Preço'), '5,00')
    await usuario.click(formulario.getByRole('button', { name: 'Adicionar ao cardápio' }))

    await waitFor(() => expect(linhasDaPrevia()[1]).toBe('Arroz extra: R$ 5,00'))
    expect(linhasDaPrevia()[2]).toBe('Bolo de pote: R$ 9,00')
  })

  it('com a edição aberta e o preço digitado sem salvar, a prévia segue com o gravado', async () => {
    const usuario = await abrir()

    await editar(usuario, 'Marmita grande', { novoPreco: '99,00' })

    expect(previa()).toBe(ESPERADO)
  })

  it.each([
    ['nome repetido', new ErroApi(400, { message: '[nome] Já existe um item com esse nome.' })],
    ['falha de rede', new ErroApi(0, {})],
  ])('com a edição recusada por %s, a prévia não muda', async (_caso, erro) => {
    const usuario = await abrir()
    atualizar.mockRejectedValue(erro)

    const edicao = await editar(usuario, 'Marmita grande', {
      novoNome: 'Feijoada',
      novoPreco: '40,00',
    })
    await usuario.click(edicao.getByRole('button', { name: 'Salvar' }))

    await waitFor(() => expect(atualizar).toHaveBeenCalled())
    await waitFor(() => expect(edicao.getByRole('button', { name: 'Salvar' })).toBeEnabled())
    expect(previa()).toBe(ESPERADO)
  })

  it('com a inativação recusada, a prévia não muda', async () => {
    const usuario = await abrir()
    inativar.mockRejectedValue(new ErroApi(0, {}))

    await usuario.click(within(linha('Suco natural')).getByRole('button', { name: 'Inativar' }))

    await screen.findByText('Não foi possível alterar a situação do item.')
    expect(previa()).toBe(ESPERADO)
  })

  it('no item não encontrado, some durante a nova leitura e volta com a lista nova', async () => {
    const usuario = await abrir()
    const novaLeitura = adiado()
    listar.mockReturnValueOnce(novaLeitura.promessa)
    atualizar.mockRejectedValue(
      new ErroApi(404, { sucesso: false, mensagem: NAO_ENCONTRADO, erros: [NAO_ENCONTRADO] })
    )

    const edicao = await editar(usuario, 'Suco natural')
    await usuario.click(edicao.getByRole('button', { name: 'Salvar' }))

    await screen.findByText(NAO_ENCONTRADO)
    await waitFor(() => expect(secao()).toBeNull())

    const semSuco = MASSA.filter((linhaItem) => linhaItem.id !== 2)
    novaLeitura.resolver(semSuco)
    await waitFor(() => expect(secao()).not.toBeNull())
    expect(previa()).toBe(textoCardapio(semSuco))
  })

  it('inativar o último ativo deixa só o título e o link desativado; reativar o habilita', async () => {
    const usuario = await abrir([
      item(1, 'Marmita grande', '28.00'),
      item(4, 'Prato antigo', '30.00', false),
    ])
    inativar.mockResolvedValue(item(1, 'Marmita grande', '28.00', false))
    reativar.mockResolvedValue(item(1, 'Marmita grande', '28.00'))

    await usuario.click(within(linha('Marmita grande')).getByRole('button', { name: 'Inativar' }))
    await waitFor(() => expect(previa()).toBe(TITULO))
    expect(link()).toHaveAttribute('aria-disabled', 'true')
    expect(link()).not.toHaveAttribute('href')

    await usuario.click(within(linha('Marmita grande')).getByRole('button', { name: 'Reativar' }))
    await waitFor(() => expect(link()).toHaveAttribute('href'))
    expect(link()).not.toHaveAttribute('aria-disabled')
    expect(previa()).toBe([TITULO, '', 'Marmita grande: R$ 28,00', '', LEMA].join('\n'))
  })
})
