import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import CardapioPedido from '../../src/components/CardapioPedido.jsx'
import { CARDAPIO, MARMITA, SUCO, textoDe } from './apoioPedido.js'

describe('CardapioPedido', () => {
  it('mostra um botão por item recebido, com o nome e o preço', () => {
    render(<CardapioPedido itens={[MARMITA, SUCO]} />)

    const lista = screen.getByRole('list', { name: 'Itens do cardápio' })
    const botoes = within(lista).getAllByRole('button')
    expect(botoes).toHaveLength(2)
    expect(textoDe(botoes[0])).toContain('Marmita grande')
    expect(textoDe(botoes[0])).toContain('R$ 28,00')
    expect(textoDe(botoes[1])).toContain('Suco natural')
    expect(textoDe(botoes[1])).toContain('R$ 8,00')
  })

  it('chama a escolha com o item tocado', async () => {
    const onEscolher = vi.fn()
    const usuario = userEvent.setup()
    render(<CardapioPedido itens={CARDAPIO} onEscolher={onEscolher} />)

    await usuario.click(screen.getByRole('button', { name: /^Suco natural/ }))

    expect(onEscolher).toHaveBeenCalledTimes(1)
    expect(onEscolher).toHaveBeenCalledWith(SUCO)
  })

  it('sem itens ativos mostra a mensagem do cardápio vazio', () => {
    render(<CardapioPedido itens={[]} />)

    expect(
      screen.getByText('Não há itens ativos. Cadastre itens na aba Cardápio.')
    ).toBeInTheDocument()
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('mostra o carregamento em status, sem lista', () => {
    render(<CardapioPedido situacao="carregando" itens={[]} />)

    expect(screen.getByRole('status')).toHaveTextContent('Carregando os itens do cardápio.')
    expect(screen.queryByRole('list')).toBeNull()
    expect(screen.queryByText(/Não há itens ativos/)).toBeNull()
  })

  it('mostra a falha em alerta com Tentar de novo, indisponível enquanto pede', async () => {
    const onTentarDeNovo = vi.fn()
    const usuario = userEvent.setup()
    const { rerender } = render(
      <CardapioPedido situacao="falha" itens={[]} onTentarDeNovo={onTentarDeNovo} />
    )

    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível carregar o cardápio.')
    await usuario.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(onTentarDeNovo).toHaveBeenCalledTimes(1)

    rerender(<CardapioPedido situacao="falha" pedindo itens={[]} onTentarDeNovo={onTentarDeNovo} />)
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeDisabled()
  })
})
