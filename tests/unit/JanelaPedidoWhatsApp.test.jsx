import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import JanelaPedido from '../../src/components/JanelaPedido.jsx'
import { buscarPedido } from '../../src/services/pedidoService.js'
import { ErroApi } from '../../src/services/api.js'
import { adiado, falhaDeRede, pedidoDoCupom } from './apoioPedido.js'

vi.mock('../../src/services/pedidoService.js', () => ({ buscarPedido: vi.fn() }))
vi.mock('../../src/utils/impressao.js', () => ({ imprimir: vi.fn() }))

const secao = () => screen.queryByRole('region', { name: 'WhatsApp' })
const botao = (nome) => screen.queryByRole('button', { name: nome })
const opcaoRecebido = () => screen.getByRole('radio', { name: 'Pedido recebido' })

const SEGUE = Node.DOCUMENT_POSITION_FOLLOWING

function abrirPelaLeitura(props = {}) {
  return render(<JanelaPedido diaId={17} pedidoId={312} numero={4} onFechar={vi.fn()} {...props} />)
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('seção WhatsApp na JanelaPedido', () => {
  it('com o pedido não cancelado, fica entre a área do modelo e os botões', () => {
    render(<JanelaPedido pedido={pedidoDoCupom()} onFechar={vi.fn()} />)

    const area = screen.getByRole('tabpanel')
    expect(secao()).toBeInTheDocument()
    expect(area.compareDocumentPosition(secao()) & SEGUE).toBeTruthy()
    expect(secao().compareDocumentPosition(botao('Fechar')) & SEGUE).toBeTruthy()
    expect(within(area).queryByRole('region', { name: 'WhatsApp' })).toBeNull()
    expect(buscarPedido).not.toHaveBeenCalled()
  })

  it('com o pedido cancelado, não mostra a seção, o link nem Copiar mensagem', () => {
    render(<JanelaPedido pedido={pedidoDoCupom({ cancelado: true })} onFechar={vi.fn()} />)

    expect(secao()).toBeNull()
    expect(screen.queryByRole('link', { name: 'Abrir no WhatsApp' })).toBeNull()
    expect(botao('Copiar mensagem')).toBeNull()
  })

  it('na leitura, não mostra a seção enquanto carrega e mostra depois do 200 não cancelado', async () => {
    const leitura = adiado()
    buscarPedido.mockReturnValue(leitura.promessa)
    abrirPelaLeitura()

    expect(screen.getByText('Carregando o pedido.')).toBeInTheDocument()
    expect(secao()).toBeNull()

    await act(async () => leitura.resolver(pedidoDoCupom()))

    expect(secao()).toBeInTheDocument()
  })

  it('na falha de leitura e no não encontrado, não mostra a seção', async () => {
    buscarPedido.mockRejectedValueOnce(falhaDeRede())
    const { unmount } = abrirPelaLeitura()
    expect(await screen.findByText('Não foi possível carregar o pedido.')).toBeInTheDocument()
    expect(secao()).toBeNull()
    unmount()

    buscarPedido.mockRejectedValueOnce(new ErroApi(404, { mensagem: 'Pedido não encontrado.' }))
    abrirPelaLeitura()
    expect(await screen.findByText('Pedido não encontrado.')).toBeInTheDocument()
    expect(secao()).toBeNull()
  })

  it('depois de mostrar o pedido, não lê de novo por causa da seção', async () => {
    const usuario = userEvent.setup()
    buscarPedido.mockResolvedValue(pedidoDoCupom())
    abrirPelaLeitura()
    await waitFor(() => expect(secao()).toBeInTheDocument())

    // O pedido cancelado em outro lugar não muda a janela já aberta.
    buscarPedido.mockResolvedValue(pedidoDoCupom({ cancelado: true }))
    await usuario.click(screen.getByRole('radio', { name: 'Saiu para entrega' }))
    await usuario.click(screen.getByRole('radio', { name: 'Pronto para retirada' }))

    expect(buscarPedido).toHaveBeenCalledTimes(1)
    expect(secao()).toBeInTheDocument()
  })

  it('com focoInicial whatsapp, o foco fica em Fechar enquanto carrega e vai para Pedido recebido', async () => {
    const leitura = adiado()
    buscarPedido.mockReturnValue(leitura.promessa)
    abrirPelaLeitura({ focoInicial: 'whatsapp' })

    await waitFor(() => expect(botao('Fechar')).toHaveFocus())

    await act(async () => leitura.resolver(pedidoDoCupom()))

    await waitFor(() => expect(opcaoRecebido()).toHaveFocus())
    expect(opcaoRecebido()).toBeChecked()
  })

  it('com focoInicial whatsapp e o pedido lido cancelado, o foco vai para Imprimir', async () => {
    buscarPedido.mockResolvedValue(pedidoDoCupom({ cancelado: true }))
    abrirPelaLeitura({ focoInicial: 'whatsapp' })

    await waitFor(() => expect(botao('Imprimir')).toHaveFocus())
    expect(secao()).toBeNull()
  })

  it('sem focoInicial, o foco é o da reimpressão, em Imprimir', async () => {
    buscarPedido.mockResolvedValue(pedidoDoCupom())
    abrirPelaLeitura()

    await waitFor(() => expect(botao('Imprimir')).toHaveFocus())
    expect(secao()).toBeInTheDocument()
  })

  it('o Tab circula pelos controles da seção sem sair da janela', async () => {
    const usuario = userEvent.setup()
    buscarPedido.mockResolvedValue(pedidoDoCupom())
    abrirPelaLeitura({ focoInicial: 'whatsapp' })
    await waitFor(() => expect(opcaoRecebido()).toHaveFocus())

    const ordem = [
      opcaoRecebido(),
      screen.getByRole('link', { name: 'Abrir no WhatsApp' }),
      botao('Copiar mensagem'),
      botao('Copiar comanda em texto'),
      botao('Fechar'),
      botao('Imprimir cupom e comanda'),
      botao('Imprimir'),
      screen.getByRole('tab', { name: 'Cupom' }),
    ]
    for (let indice = 1; indice <= ordem.length; indice += 1) {
      await usuario.tab()
      expect(ordem[indice % ordem.length]).toHaveFocus()
    }
    await usuario.tab({ shift: true })
    expect(screen.getByRole('tab', { name: 'Cupom' })).toHaveFocus()
    await usuario.tab({ shift: true })
    expect(botao('Imprimir')).toHaveFocus()
  })

  it('ao fechar, o foco volta ao elemento de origem', async () => {
    buscarPedido.mockResolvedValue(pedidoDoCupom())
    const { rerender } = render(
      <button type="button" id="origem">
        WhatsApp
      </button>
    )
    const origem = document.getElementById('origem')
    const mostrar = (aberta) =>
      rerender(
        <>
          <button type="button" id="origem">
            WhatsApp
          </button>
          {aberta && (
            <JanelaPedido
              diaId={17}
              pedidoId={312}
              numero={4}
              origem={origem}
              focoInicial="whatsapp"
              onFechar={vi.fn()}
            />
          )}
        </>
      )
    mostrar(true)
    await waitFor(() => expect(opcaoRecebido()).toHaveFocus())

    mostrar(false)

    await waitFor(() => expect(origem).toHaveFocus())
  })
})
