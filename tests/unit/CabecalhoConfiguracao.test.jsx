import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import Cabecalho from '../../src/components/Cabecalho.jsx'

function montar(aba = 'caixa') {
  const onAba = vi.fn()
  const onSair = vi.fn()
  render(<Cabecalho aba={aba} onAba={onAba} onSair={onSair} />)
  return { onAba, onSair, usuario: userEvent.setup() }
}

const navegacao = () => screen.getByRole('navigation', { name: 'Seções' })

describe('Cabecalho: botão Configuração', () => {
  it('vem depois de Histórico e antes de Administrador e Sair', () => {
    montar()
    const botoes = within(navegacao())
      .getAllByRole('button')
      .map((b) => b.textContent)
    expect(botoes).toEqual([
      'Vendas do dia',
      'Pedidos',
      'Cardápio',
      'Histórico',
      'Configuração',
      'Sair',
    ])
    const texto = navegacao().textContent
    expect(texto.indexOf('Configuração')).toBeLessThan(texto.indexOf('Administrador'))
  })

  it('fica com aria-current="page" só com a configuração aberta', () => {
    montar('configuracao')
    expect(screen.getByRole('button', { name: 'Configuração' })).toHaveAttribute(
      'aria-current',
      'page'
    )
    expect(screen.getByRole('button', { name: 'Histórico' })).not.toHaveAttribute('aria-current')
  })

  it('sem a configuração aberta, não tem aria-current', () => {
    montar('historico')
    expect(screen.getByRole('button', { name: 'Configuração' })).not.toHaveAttribute('aria-current')
  })

  it('abre a configuração', async () => {
    const { onAba, usuario } = montar()
    await usuario.click(screen.getByRole('button', { name: 'Configuração' }))
    expect(onAba).toHaveBeenCalledWith('configuracao')
  })

  it('com a configuração aberta, tocar de novo não faz nada', async () => {
    const { onAba, usuario } = montar('configuracao')
    await usuario.click(screen.getByRole('button', { name: 'Configuração' }))
    expect(onAba).not.toHaveBeenCalled()
  })

  it('as abas continuam levando às suas telas a partir da configuração', async () => {
    const { onAba, usuario } = montar('configuracao')
    await usuario.click(screen.getByRole('button', { name: 'Vendas do dia' }))
    await usuario.click(screen.getByRole('button', { name: 'Histórico' }))
    expect(onAba.mock.calls).toEqual([['caixa'], ['historico']])
  })

  it('Sair continua disponível', async () => {
    const { onSair, usuario } = montar('configuracao')
    await usuario.click(screen.getByRole('button', { name: 'Sair' }))
    expect(onSair).toHaveBeenCalledTimes(1)
  })
})
