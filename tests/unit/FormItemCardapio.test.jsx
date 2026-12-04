import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import FormItemCardapio from '../../src/components/FormItemCardapio.jsx'
import { ErroApi } from '../../src/services/api.js'
import { criar } from '../../src/services/cardapioService.js'

vi.mock('../../src/services/cardapioService.js', () => ({
  criar: vi.fn(),
}))

const ITENS = [{ id: 1, nome: 'Marmita grande', preco: '28.00', ativo: true }]
const GRAVADO = { id: 2, nome: 'Suco natural', preco: '8.00', ativo: true }
const FALHA_SALVAR = 'Não foi possível salvar o item. Tente de novo.'

function montar(props = {}) {
  const onCriar = vi.fn()
  render(<FormItemCardapio itens={ITENS} onCriar={onCriar} {...props} />)
  return { onCriar, usuario: userEvent.setup() }
}

const campoNome = () => screen.getByLabelText('Nome do item')
const campoPreco = () => screen.getByLabelText('Preço')
const botao = () => screen.getByRole('button', { name: 'Adicionar ao cardápio' })

async function preencher(usuario, nome, preco) {
  if (nome) await usuario.type(campoNome(), nome)
  if (preco) await usuario.type(campoPreco(), preco)
}

function adiado() {
  let resolver
  let rejeitar
  const promessa = new Promise((res, rej) => {
    resolver = res
    rejeitar = rej
  })
  return { promessa, resolver, rejeitar }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('FormItemCardapio', () => {
  it('mostra os textos do protótipo', () => {
    montar()

    expect(screen.getByRole('form', { name: 'Novo item do cardápio' })).toBeInTheDocument()
    expect(campoNome()).toBeInTheDocument()
    expect(campoPreco()).toBeInTheDocument()
    expect(botao()).toBeEnabled()
  })

  it('limita o nome a 60 caracteres e abre o teclado numérico no preço', () => {
    montar()

    expect(campoNome()).toHaveAttribute('maxLength', '60')
    expect(campoPreco()).toHaveAttribute('inputMode', 'decimal')
  })

  it('mostra todas as mensagens de uma vez sem chamar o serviço', async () => {
    const { usuario } = montar()
    await preencher(usuario, '', '0')

    await usuario.click(botao())

    expect(screen.getByText('Informe o nome do item.')).toBeInTheDocument()
    expect(screen.getByText('Informe um preço maior que zero.')).toBeInTheDocument()
    expect(campoNome()).toHaveAttribute('aria-invalid', 'true')
    expect(criar).not.toHaveBeenCalled()
  })

  it('recusa o nome repetido contra a lista exibida sem chamar o serviço', async () => {
    const { usuario } = montar()
    await preencher(usuario, '  marmita GRANDE ', '30')

    await usuario.click(botao())

    expect(screen.getByText('Já existe um item com esse nome.')).toBeInTheDocument()
    expect(criar).not.toHaveBeenCalled()
  })

  it('apaga a mensagem de um campo quando o operador digita nele', async () => {
    const { usuario } = montar()
    await usuario.click(botao())
    expect(screen.getByText('Informe o nome do item.')).toBeInTheDocument()

    await usuario.type(campoNome(), 'S')

    expect(screen.queryByText('Informe o nome do item.')).toBeNull()
    expect(screen.getByText('Informe um preço válido, em reais.')).toBeInTheDocument()

    await usuario.type(campoPreco(), '8')
    expect(screen.queryByText('Informe um preço válido, em reais.')).toBeNull()
  })

  it('desabilita o botão durante o envio e envia uma única vez no clique duplo', async () => {
    const pedido = adiado()
    criar.mockReturnValue(pedido.promessa)
    const { usuario } = montar()
    await preencher(usuario, 'Suco natural', '8,00')

    await usuario.dblClick(botao())

    expect(botao()).toBeDisabled()
    expect(criar).toHaveBeenCalledTimes(1)
    await act(async () => pedido.resolver(GRAVADO))
    expect(botao()).toBeEnabled()
  })

  it('no sucesso limpa o formulário, põe o foco no nome e entrega o item à página', async () => {
    criar.mockResolvedValue(GRAVADO)
    const { usuario, onCriar } = montar()
    await preencher(usuario, 'Suco natural', '8,00')

    await usuario.click(botao())

    expect(criar).toHaveBeenCalledWith({ nome: 'Suco natural', preco: '8,00' })
    await vi.waitFor(() => expect(onCriar).toHaveBeenCalledWith(GRAVADO))
    expect(campoNome()).toHaveValue('')
    expect(campoPreco()).toHaveValue('')
    expect(campoNome()).toHaveFocus()
  })

  it('mostra o 400 do servidor junto do campo indicado, sem o prefixo', async () => {
    criar.mockRejectedValue(
      new ErroApi(400, { message: '[nome] Já existe um item com esse nome.', status: 400 })
    )
    const { usuario, onCriar } = montar()
    await preencher(usuario, 'Feijoada', '30')

    await usuario.click(botao())

    const mensagem = await screen.findByText('Já existe um item com esse nome.')
    expect(mensagem).toHaveAttribute('id', 'item-nome-erro')
    expect(screen.queryByText(/\[nome\]/)).toBeNull()
    expect(campoNome()).toHaveValue('Feijoada')
    expect(onCriar).not.toHaveBeenCalled()
  })

  it('mostra o 400 do preço junto do campo do preço', async () => {
    criar.mockRejectedValue(
      new ErroApi(400, { message: '[preco] Use no máximo duas casas decimais.', status: 400 })
    )
    const { usuario } = montar()
    await preencher(usuario, 'Feijoada', '30')

    await usuario.click(botao())

    const mensagem = await screen.findByText('Use no máximo duas casas decimais.')
    expect(mensagem).toHaveAttribute('id', 'item-preco-erro')
  })

  it.each([
    ['rede', new ErroApi(0, { mensagem: 'Sem conexão.' })],
    ['500', new ErroApi(500, { mensagem: 'Erro interno. Tente novamente em instantes.' })],
    ['400 sem campo do formulário', new ErroApi(400, { message: '[outro] Recusa.' })],
  ])('na falha de %s avisa em alerta e mantém o que foi digitado', async (_caso, erro) => {
    criar.mockRejectedValueOnce(erro)
    const { usuario } = montar()
    await preencher(usuario, 'Suco natural', '8,00')

    await usuario.click(botao())

    expect(await screen.findByRole('alert')).toHaveTextContent(FALHA_SALVAR)
    expect(campoNome()).toHaveValue('Suco natural')
    expect(campoPreco()).toHaveValue('8,00')
    expect(botao()).toBeEnabled()
  })

  it('remove o aviso de falha no próximo envio', async () => {
    criar.mockRejectedValueOnce(new ErroApi(0, {}))
    const pedido = adiado()
    criar.mockReturnValueOnce(pedido.promessa)
    const { usuario } = montar()
    await preencher(usuario, 'Suco natural', '8,00')
    await usuario.click(botao())
    expect(await screen.findByText(FALHA_SALVAR)).toBeInTheDocument()

    await usuario.click(botao())

    expect(screen.queryByText(FALHA_SALVAR)).toBeNull()
    await act(async () => pedido.resolver(GRAVADO))
    expect(botao()).toBeEnabled()
  })
})
