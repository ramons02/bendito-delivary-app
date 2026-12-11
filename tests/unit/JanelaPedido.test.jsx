import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import JanelaPedido from '../../src/components/JanelaPedido.jsx'
import { buscarPedido } from '../../src/services/pedidoService.js'
import { pedidoDoCupom, textoDe } from './apoioPedido.js'

vi.mock('../../src/services/pedidoService.js', () => ({ buscarPedido: vi.fn() }))

/** Abre a janela com o pedido do registro, a partir de um botão de origem. */
function abrir({ onFechar = vi.fn() } = {}) {
  const { rerender } = render(
    <button type="button" id="origem">
      Registrar pedido
    </button>
  )
  const origem = document.getElementById('origem')
  const mostrar = (aberta) =>
    rerender(
      <>
        <button type="button" id="origem">
          Registrar pedido
        </button>
        {aberta && <JanelaPedido pedido={pedidoDoCupom()} origem={origem} onFechar={onFechar} />}
      </>
    )
  mostrar(true)
  return { origem, onFechar, fechar: () => mostrar(false) }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('JanelaPedido aberta pelo registro', () => {
  it('é uma janela modal com o nome do pedido e o cupom, sem chamar a API', () => {
    abrir()

    const janela = screen.getByRole('dialog', { name: 'Pedido 4' })
    expect(janela).toHaveAttribute('aria-modal', 'true')
    expect(textoDe(janela)).toContain('2 x Marmita grande')
    expect(textoDe(janela)).toContain('Feito no dia, feito com amor!')
    expect(buscarPedido).not.toHaveBeenCalled()
    expect(within(janela).queryByText('Carregando o pedido.')).toBeNull()
  })

  it('tem Fechar e Imprimir, os dois fora do papel', () => {
    abrir()

    const fechar = screen.getByRole('button', { name: 'Fechar' })
    const imprimir = screen.getByRole('button', { name: 'Imprimir' })
    expect(fechar).toHaveClass('nao-imprimir')
    expect(imprimir).toHaveClass('nao-imprimir')
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull()
  })

  it('abre no cupom, sem a comanda, com a seção WhatsApp e os botões da comanda da cozinha', () => {
    abrir()

    expect(screen.getByRole('tab', { name: 'Cupom' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel').querySelector('.comanda')).toBeNull()
    expect(screen.queryByText('Cozinha')).toBeNull()
    expect(screen.getByRole('region', { name: 'WhatsApp' })).toBeInTheDocument()
    expect(screen.getAllByRole('button').map((botao) => botao.textContent)).toEqual([
      'Registrar pedido',
      'Copiar mensagem',
      'Copiar comanda em texto',
      'Fechar',
      'Imprimir cupom e comanda',
      'Imprimir',
    ])
  })

  it('o foco começa em Imprimir', () => {
    abrir()

    expect(screen.getByRole('button', { name: 'Imprimir' })).toHaveFocus()
  })

  it('o Tab e o Shift+Tab circulam só dentro da janela', async () => {
    const usuario = userEvent.setup()
    abrir()
    const aba = screen.getByRole('tab', { name: 'Cupom' })
    const opcao = screen.getByRole('radio', { name: 'Pedido recebido' })
    const link = screen.getByRole('link', { name: 'Abrir no WhatsApp' })
    const copiar = screen.getByRole('button', { name: 'Copiar mensagem' })
    const comanda = screen.getByRole('button', { name: 'Copiar comanda em texto' })
    const fechar = screen.getByRole('button', { name: 'Fechar' })
    const ambos = screen.getByRole('button', { name: 'Imprimir cupom e comanda' })
    const imprimir = screen.getByRole('button', { name: 'Imprimir' })

    await usuario.tab()
    expect(aba).toHaveFocus()
    await usuario.tab()
    expect(opcao).toHaveFocus()
    await usuario.tab()
    expect(link).toHaveFocus()
    await usuario.tab()
    expect(copiar).toHaveFocus()
    await usuario.tab()
    expect(comanda).toHaveFocus()
    await usuario.tab()
    expect(fechar).toHaveFocus()
    await usuario.tab()
    expect(ambos).toHaveFocus()
    await usuario.tab()
    expect(imprimir).toHaveFocus()
    await usuario.tab()
    expect(aba).toHaveFocus()
    await usuario.tab({ shift: true })
    expect(imprimir).toHaveFocus()
  })

  it('Fechar chama onFechar', async () => {
    const usuario = userEvent.setup()
    const { onFechar } = abrir()

    await usuario.click(screen.getByRole('button', { name: 'Fechar' }))

    expect(onFechar).toHaveBeenCalledTimes(1)
  })

  it('Esc chama onFechar', async () => {
    const usuario = userEvent.setup()
    const { onFechar } = abrir()

    await usuario.keyboard('{Escape}')

    expect(onFechar).toHaveBeenCalledTimes(1)
  })

  it('tocar fora da janela não fecha', () => {
    const { onFechar } = abrir()
    const fundo = document.querySelector('.cupom-fundo')

    fireEvent.mouseDown(fundo)
    fireEvent.click(fundo)

    expect(onFechar).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: 'Pedido 4' })).toBeInTheDocument()
  })

  it('ao fechar, o foco volta ao elemento de origem', () => {
    const { origem, fechar } = abrir()

    fechar()

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(origem).toHaveFocus()
  })
})
