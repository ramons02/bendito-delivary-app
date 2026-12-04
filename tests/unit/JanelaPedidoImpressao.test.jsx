import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import JanelaPedido from '../../src/components/JanelaPedido.jsx'
import { buscarPedido, registrarPedido } from '../../src/services/pedidoService.js'
import { pedidoDoCupom } from './apoioPedido.js'

vi.mock('../../src/services/pedidoService.js', () => ({
  buscarPedido: vi.fn(),
  registrarPedido: vi.fn(),
}))

let impressoes

beforeEach(() => {
  vi.clearAllMocks()
  impressoes = []
  vi.spyOn(window, 'print').mockImplementation(() => {
    impressoes.push(document.body.dataset.imprimir)
  })
  vi.stubGlobal('fetch', vi.fn())
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  delete document.body.dataset.imprimir
})

describe('Imprimir na JanelaPedido', () => {
  it('chama a impressão no modo pedido uma vez por toque, sem chamar a API', async () => {
    const usuario = userEvent.setup()
    const onFechar = vi.fn()
    render(<JanelaPedido pedido={pedidoDoCupom()} onFechar={onFechar} />)

    await usuario.click(screen.getByRole('button', { name: 'Imprimir' }))
    expect(window.print).toHaveBeenCalledTimes(1)
    expect(impressoes).toEqual(['pedido'])

    window.dispatchEvent(new Event('afterprint'))
    await usuario.click(screen.getByRole('button', { name: 'Imprimir' }))
    await usuario.click(screen.getByRole('button', { name: 'Imprimir' }))

    expect(window.print).toHaveBeenCalledTimes(3)
    expect(impressoes).toEqual(['pedido', 'pedido', 'pedido'])
    expect(fetch).not.toHaveBeenCalled()
    expect(buscarPedido).not.toHaveBeenCalled()
    expect(registrarPedido).not.toHaveBeenCalled()
    expect(onFechar).not.toHaveBeenCalled()
  })

  it('depois do afterprint a janela continua aberta e a marca sai do body', async () => {
    const usuario = userEvent.setup()
    render(<JanelaPedido pedido={pedidoDoCupom()} onFechar={vi.fn()} />)

    await usuario.click(screen.getByRole('button', { name: 'Imprimir' }))
    expect(document.body.getAttribute('data-imprimir')).toBe('pedido')
    window.dispatchEvent(new Event('afterprint'))

    expect(document.body.hasAttribute('data-imprimir')).toBe(false)
    expect(screen.getByRole('dialog', { name: 'Pedido 4' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Imprimir' })).toBeInTheDocument()
  })
})
