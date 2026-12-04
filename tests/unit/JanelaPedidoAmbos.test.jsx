import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import JanelaPedido from '../../src/components/JanelaPedido.jsx'
import { buscarPedido } from '../../src/services/pedidoService.js'
import { imprimir } from '../../src/utils/impressao.js'
import { adiado, pedidoDoCupom } from './apoioPedido.js'

vi.mock('../../src/services/pedidoService.js', () => ({ buscarPedido: vi.fn() }))
vi.mock('../../src/utils/impressao.js', () => ({ imprimir: vi.fn() }))

const AMBOS = 'Imprimir cupom e comanda'
const botao = (nome) => screen.queryByRole('button', { name: nome })
const area = () => screen.getByRole('tabpanel')

/** Classes dos modelos desenhados na área, na ordem. */
const modelosNaArea = () =>
  [...area().children].map((elemento) => (elemento.matches('.comanda') ? 'comanda' : 'cupom'))

let vistosNaImpressao

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('fetch', vi.fn())
  vistosNaImpressao = []
  imprimir.mockImplementation((modo) => {
    vistosNaImpressao.push({ modo, modelos: modelosNaArea() })
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

function fimDaImpressao() {
  act(() => {
    window.dispatchEvent(new Event('afterprint'))
  })
}

describe('Imprimir cupom e comanda na JanelaPedido', () => {
  it('fica entre Fechar e Imprimir, só no estado pronto', async () => {
    const leitura = adiado()
    buscarPedido.mockReturnValue(leitura.promessa)
    render(<JanelaPedido diaId={17} pedidoId={312} numero={4} onFechar={vi.fn()} />)

    expect(botao(AMBOS)).toBeNull()

    await act(async () => leitura.resolver(pedidoDoCupom()))

    expect(
      within(screen.getByRole('dialog'))
        .getAllByRole('button')
        .map((elemento) => elemento.textContent)
    ).toEqual(['Copiar mensagem', 'Copiar comanda em texto', 'Fechar', AMBOS, 'Imprimir'])
  })

  it.each([
    ['Cupom', 'cupom'],
    ['Comanda da cozinha', 'comanda'],
  ])(
    'com %s escolhido, imprime o cupom e depois a comanda e volta ao modelo no afterprint',
    async (aba, modelo) => {
      const usuario = userEvent.setup()
      const onFechar = vi.fn()
      render(<JanelaPedido pedido={pedidoDoCupom()} onFechar={onFechar} />)
      await usuario.click(screen.getByRole('tab', { name: aba }))

      await usuario.click(botao(AMBOS))

      expect(imprimir).toHaveBeenCalledTimes(1)
      expect(vistosNaImpressao).toEqual([{ modo: 'ambos', modelos: ['cupom', 'comanda'] }])
      expect(botao(AMBOS)).toHaveFocus()

      fimDaImpressao()

      await waitFor(() => expect(modelosNaArea()).toEqual([modelo]))
      expect(screen.getByRole('dialog', { name: 'Pedido 4' })).toBeInTheDocument()
      expect(screen.getByRole('tab', { name: aba })).toHaveAttribute('aria-selected', 'true')
      expect(botao(AMBOS)).toHaveFocus()
      expect(onFechar).not.toHaveBeenCalled()

      await usuario.click(botao(AMBOS))
      expect(imprimir).toHaveBeenCalledTimes(2)
      expect(vistosNaImpressao[1]).toEqual({ modo: 'ambos', modelos: ['cupom', 'comanda'] })
      fimDaImpressao()
      await waitFor(() => expect(modelosNaArea()).toEqual([modelo]))
    }
  )

  it('não chama a API', async () => {
    const usuario = userEvent.setup()
    render(<JanelaPedido pedido={pedidoDoCupom()} onFechar={vi.fn()} />)

    for (let vez = 0; vez < 3; vez += 1) {
      await usuario.click(botao(AMBOS))
      fimDaImpressao()
    }

    expect(imprimir).toHaveBeenCalledTimes(3)
    expect(buscarPedido).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('fechada no meio da impressão, o afterprint não tem efeito', async () => {
    const usuario = userEvent.setup()
    const erros = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { unmount } = render(<JanelaPedido pedido={pedidoDoCupom()} onFechar={vi.fn()} />)
    await usuario.click(botao(AMBOS))

    unmount()
    fimDaImpressao()

    expect(erros).not.toHaveBeenCalled()
    erros.mockRestore()
  })
})
