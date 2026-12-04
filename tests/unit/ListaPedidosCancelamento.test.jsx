import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ListaPedidos from '../../src/components/ListaPedidos.jsx'
import PedidosPage from '../../src/pages/PedidosPage.jsx'
import { listar as listarCardapio } from '../../src/services/cardapioService.js'
import { buscarDiaAtual } from '../../src/services/diaService.js'
import {
  cancelar as cancelarPedido,
  listar as listarPedidos,
} from '../../src/services/pedidoService.js'
import {
  CARDAPIO,
  MENSAGENS,
  MENSAGENS_LISTA,
  adiado,
  cancelado,
  cardapioNaTela,
  dia,
  escolher,
  falhaDeRede,
  linhaDaLista,
  linhasDaLista,
  listaDoDia,
  nomesDoPedido,
  pedidosDoGuia,
  recusaApi,
  relacaoVazia,
} from './apoioPedido.js'
import { obter as obterItensVendidos } from '../../src/services/itensVendidosService.js'

vi.mock('../../src/services/cardapioService.js', () => ({ listar: vi.fn() }))
vi.mock('../../src/services/diaService.js', () => ({ buscarDiaAtual: vi.fn() }))
// A seção de itens vendidos da aba pede a relação; aqui ela vem vazia.
vi.mock('../../src/services/itensVendidosService.js', () => ({ obter: vi.fn() }))
vi.mock('../../src/services/pedidoService.js', () => ({
  registrarPedido: vi.fn(),
  buscarPedido: vi.fn(),
  listar: vi.fn(),
  cancelar: vi.fn(),
}))

const botaoNa = (numero, nome) => within(linhaDaLista(numero)).getByRole('button', { name: nome })
const semBotaoNa = (numero, nome) =>
  within(linhaDaLista(numero)).queryByRole('button', { name: nome })

describe('ListaPedidos, confirmação na linha', () => {
  function mostrar(props = {}) {
    const acoes = {
      onTentarDeNovo: vi.fn(),
      onReimprimir: vi.fn(),
      onCancelar: vi.fn(async (pedido) => ({ pedido: cancelado(pedido) })),
      aoCancelarPedido: vi.fn(),
      onLimparAviso: vi.fn(),
    }
    const resultado = render(<ListaPedidos lista={listaDoDia()} {...acoes} {...props} />)
    return { ...acoes, ...props, ...resultado }
  }

  it('Cancelar pedido mostra Confirmar cancelamento e Voltar, com o foco em Voltar', async () => {
    const usuario = userEvent.setup()
    const { onCancelar, onLimparAviso } = mostrar()

    await usuario.click(botaoNa(2, 'Cancelar pedido'))

    expect(botaoNa(2, 'Confirmar cancelamento')).toBeInTheDocument()
    await waitFor(() => expect(botaoNa(2, 'Voltar')).toHaveFocus())
    expect(semBotaoNa(2, 'Cancelar pedido')).toBeNull()
    expect(onCancelar).not.toHaveBeenCalled()
    expect(onLimparAviso).toHaveBeenCalledTimes(1)
  })

  it('só uma linha fica em confirmação, sem enviar nada', async () => {
    const usuario = userEvent.setup()
    const { onCancelar } = mostrar()

    await usuario.click(botaoNa(3, 'Cancelar pedido'))
    await usuario.click(botaoNa(1, 'Cancelar pedido'))

    expect(screen.getAllByRole('button', { name: 'Confirmar cancelamento' })).toHaveLength(1)
    expect(botaoNa(1, 'Confirmar cancelamento')).toBeInTheDocument()
    expect(botaoNa(3, 'Cancelar pedido')).toBeInTheDocument()
    expect(onCancelar).not.toHaveBeenCalled()
  })

  it('Voltar fecha sem enviar e devolve o foco a Cancelar pedido', async () => {
    const usuario = userEvent.setup()
    const { onCancelar } = mostrar()

    await usuario.click(botaoNa(3, 'Cancelar pedido'))
    await usuario.click(botaoNa(3, 'Voltar'))

    expect(screen.queryByRole('button', { name: 'Confirmar cancelamento' })).toBeNull()
    await waitFor(() => expect(botaoNa(3, 'Cancelar pedido')).toHaveFocus())
    expect(onCancelar).not.toHaveBeenCalled()
  })

  it('desabilita Confirmar cancelamento durante o envio e ignora o segundo toque', async () => {
    const usuario = userEvent.setup()
    const envio = adiado()
    const { onCancelar } = mostrar({ onCancelar: vi.fn(() => envio.promessa) })

    await usuario.click(botaoNa(2, 'Cancelar pedido'))
    const confirmar = botaoNa(2, 'Confirmar cancelamento')
    await act(async () => {
      confirmar.click()
      confirmar.click()
    })

    expect(onCancelar).toHaveBeenCalledTimes(1)
    expect(confirmar).toBeDisabled()
    await act(async () => envio.resolver({}))
    expect(botaoNa(2, 'Confirmar cancelamento')).toBeEnabled()
  })

  it('no sucesso fecha a confirmação, leva o foco a Reimprimir e chama aoCancelarPedido uma vez', async () => {
    const usuario = userEvent.setup()
    const [, bruno] = pedidosDoGuia()
    const { onCancelar, aoCancelarPedido, rerender, ...acoes } = mostrar()

    await usuario.click(botaoNa(2, 'Cancelar pedido'))
    await usuario.click(botaoNa(2, 'Confirmar cancelamento'))

    expect(onCancelar).toHaveBeenCalledWith(expect.objectContaining({ id: 313 }))
    expect(aoCancelarPedido).toHaveBeenCalledTimes(1)
    expect(aoCancelarPedido).toHaveBeenCalledWith(cancelado(bruno))
    expect(screen.queryByRole('button', { name: 'Confirmar cancelamento' })).toBeNull()
    await waitFor(() => expect(botaoNa(2, 'Reimprimir')).toHaveFocus())

    // A página troca a linha pelo pedido devolvido: só Reimprimir, na mesma posição.
    const [carla, , ana] = pedidosDoGuia()
    rerender(
      <ListaPedidos
        lista={listaDoDia([carla, cancelado(bruno), ana])}
        onCancelar={onCancelar}
        aoCancelarPedido={aoCancelarPedido}
        onTentarDeNovo={acoes.onTentarDeNovo}
        onReimprimir={acoes.onReimprimir}
        onLimparAviso={acoes.onLimparAviso}
      />
    )
    expect(linhasDaLista()[1]).toBe(linhaDaLista(2))
    expect(
      within(linhaDaLista(2))
        .getAllByRole('button')
        .map((b) => b.textContent)
    ).toEqual(['Reimprimir'])
    await waitFor(() => expect(botaoNa(2, 'Reimprimir')).toHaveFocus())
  })

  it('com fechar fecha a confirmação sem chamar aoCancelarPedido', async () => {
    const usuario = userEvent.setup()
    const { aoCancelarPedido } = mostrar({ onCancelar: vi.fn(async () => ({ fechar: true })) })

    await usuario.click(botaoNa(2, 'Cancelar pedido'))
    await usuario.click(botaoNa(2, 'Confirmar cancelamento'))

    expect(screen.queryByRole('button', { name: 'Confirmar cancelamento' })).toBeNull()
    expect(aoCancelarPedido).not.toHaveBeenCalled()
  })

  it('sem resultado mantém a confirmação aberta e o botão habilitado', async () => {
    const usuario = userEvent.setup()
    mostrar({ onCancelar: vi.fn(async () => ({})) })

    await usuario.click(botaoNa(2, 'Cancelar pedido'))
    await usuario.click(botaoNa(2, 'Confirmar cancelamento'))

    expect(botaoNa(2, 'Confirmar cancelamento')).toBeEnabled()
  })

  it('a lista do dia encerrado fecha a confirmação aberta', async () => {
    const usuario = userEvent.setup()
    const { rerender, ...acoes } = mostrar()
    await usuario.click(botaoNa(2, 'Cancelar pedido'))

    rerender(
      <ListaPedidos {...acoes} lista={listaDoDia(pedidosDoGuia(), { estado: 'ENCERRADO' })} />
    )

    expect(screen.queryByRole('button', { name: 'Confirmar cancelamento' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Cancelar pedido' })).toBeNull()
  })

  it('mostra o aviso do cancelamento em alerta no topo da seção', () => {
    mostrar({ aviso: MENSAGENS_LISTA.FALHA_CANCELAMENTO })
    const aviso = screen.getByRole('alert')
    expect(aviso).toHaveTextContent(MENSAGENS_LISTA.FALHA_CANCELAMENTO)
    const secao = screen.getByRole('region', { name: 'Pedidos de hoje' })
    expect(secao.querySelector('h2').nextElementSibling).toBe(aviso)
  })
})

function ComAbas() {
  const [aba, setAba] = useState('pedidos')
  return (
    <>
      <button type="button" onClick={() => setAba('pedidos')}>
        Pedidos
      </button>
      <button type="button" onClick={() => setAba('caixa')}>
        Vendas do dia
      </button>
      {aba === 'pedidos' && <PedidosPage />}
    </>
  )
}

describe('PedidosPage, cancelamento', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    obterItensVendidos.mockResolvedValue(relacaoVazia())
    listarCardapio.mockResolvedValue(CARDAPIO)
    buscarDiaAtual.mockResolvedValue(dia())
    listarPedidos.mockResolvedValue(listaDoDia())
  })

  async function abrir(elemento = <PedidosPage />) {
    render(elemento)
    await cardapioNaTela()
    await waitFor(() => expect(linhasDaLista()).toHaveLength(3))
  }

  async function confirmarNa(usuario, numero) {
    await usuario.click(botaoNa(numero, 'Cancelar pedido'))
    await usuario.click(botaoNa(numero, 'Confirmar cancelamento'))
  }

  it('no sucesso troca a linha pelo pedido devolvido, leva o foco a Reimprimir e pede a lista', async () => {
    const usuario = userEvent.setup()
    const [carla, bruno, ana] = pedidosDoGuia()
    cancelarPedido.mockResolvedValue(cancelado(bruno))
    const novaLista = adiado()
    await abrir()
    listarPedidos.mockReturnValueOnce(novaLista.promessa)

    await confirmarNa(usuario, 2)

    expect(cancelarPedido).toHaveBeenCalledWith(17, 313)
    expect(within(linhaDaLista(2)).getByText('Cancelado')).toBeInTheDocument()
    expect(semBotaoNa(2, 'Cancelar pedido')).toBeNull()
    await waitFor(() => expect(botaoNa(2, 'Reimprimir')).toHaveFocus())
    expect(listarPedidos).toHaveBeenCalledTimes(2)

    await act(async () => novaLista.resolver(listaDoDia([carla, cancelado(bruno), ana])))
    expect(within(linhaDaLista(2)).getByText('Cancelado')).toBeInTheDocument()
    await waitFor(() => expect(botaoNa(2, 'Reimprimir')).toHaveFocus())
  })

  it('no sucesso com a nova lista falhando a linha continua cancelada, com o aviso', async () => {
    const usuario = userEvent.setup()
    const [, bruno] = pedidosDoGuia()
    cancelarPedido.mockResolvedValue(cancelado(bruno))
    await abrir()
    listarPedidos.mockRejectedValueOnce(falhaDeRede())

    await confirmarNa(usuario, 2)

    await screen.findByText(MENSAGENS_LISTA.FALHA_LISTA)
    expect(within(linhaDaLista(2)).getByText('Cancelado')).toBeInTheDocument()
    expect(linhasDaLista()).toHaveLength(3)
  })

  it.each([
    ['422 de dia encerrado', 422, MENSAGENS.DIA_ENCERRADO],
    ['404 de dia não encontrado', 404, MENSAGENS.DIA_NAO_ENCONTRADO],
  ])(
    '%s avisa, fecha, relê o dia e mostra a lista do dia novo, mantendo o pedido em montagem',
    async (_, status, mensagem) => {
      const usuario = userEvent.setup()
      cancelarPedido.mockRejectedValue(recusaApi(status, mensagem))
      await abrir()
      await escolher(usuario, 'Marmita grande')
      buscarDiaAtual.mockResolvedValue(dia(18))
      listarPedidos.mockResolvedValue(listaDoDia([], { diaId: 18 }))

      await confirmarNa(usuario, 2)

      const aviso = await screen.findByText(mensagem)
      expect(aviso).toHaveAttribute('role', 'alert')
      await screen.findByText(MENSAGENS_LISTA.VAZIA)
      expect(listarPedidos).toHaveBeenLastCalledWith(18)
      expect(screen.queryByRole('button', { name: 'Confirmar cancelamento' })).toBeNull()
      expect(nomesDoPedido()).toEqual(['Marmita grande'])
      expect(screen.getByText(mensagem)).toBeInTheDocument()
    }
  )

  it.each([
    ['404 de pedido não encontrado', 404, MENSAGENS_LISTA.PEDIDO_NAO_ENCONTRADO],
    ['422 de pedido já cancelado', 422, MENSAGENS_LISTA.PEDIDO_JA_CANCELADO],
  ])('%s avisa, fecha a confirmação e pede a lista de novo', async (_, status, mensagem) => {
    const usuario = userEvent.setup()
    const [carla, bruno, ana] = pedidosDoGuia()
    cancelarPedido.mockRejectedValue(recusaApi(status, mensagem))
    await abrir()
    listarPedidos.mockResolvedValue(listaDoDia([carla, cancelado(bruno), ana]))

    await confirmarNa(usuario, 2)

    expect(await screen.findByRole('alert')).toHaveTextContent(mensagem)
    expect(screen.queryByRole('button', { name: 'Confirmar cancelamento' })).toBeNull()
    expect(listarPedidos).toHaveBeenCalledTimes(2)
    await waitFor(() => expect(within(linhaDaLista(2)).getByText('Cancelado')).toBeInTheDocument())
    expect(buscarDiaAtual).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['500', () => recusaApi(500, 'Erro interno. Tente novamente em instantes.')],
    ['falha de rede', falhaDeRede],
  ])('%s avisa que não foi possível cancelar e mantém a confirmação aberta', async (_, falha) => {
    const usuario = userEvent.setup()
    cancelarPedido.mockRejectedValue(falha())
    await abrir()

    await confirmarNa(usuario, 2)

    expect(await screen.findByRole('alert')).toHaveTextContent(MENSAGENS_LISTA.FALHA_CANCELAMENTO)
    expect(botaoNa(2, 'Confirmar cancelamento')).toBeEnabled()
    expect(semBotaoNa(2, 'Reimprimir')).not.toHaveFocus()
    expect(listarPedidos).toHaveBeenCalledTimes(1)
    expect(within(linhaDaLista(2)).queryByText('Cancelado')).toBeNull()
  })

  it('o aviso não move o foco e some ao tocar em Cancelar pedido de qualquer linha', async () => {
    const usuario = userEvent.setup()
    cancelarPedido.mockRejectedValue(falhaDeRede())
    await abrir()
    await usuario.click(botaoNa(2, 'Cancelar pedido'))
    const confirmar = botaoNa(2, 'Confirmar cancelamento')
    await usuario.click(confirmar)
    await screen.findByText(MENSAGENS_LISTA.FALHA_CANCELAMENTO)
    await waitFor(() => expect(confirmar).toHaveFocus())

    await usuario.click(botaoNa(1, 'Cancelar pedido'))

    expect(screen.queryByText(MENSAGENS_LISTA.FALHA_CANCELAMENTO)).toBeNull()
  })

  it('trocar de aba fecha a confirmação e apaga o aviso', async () => {
    const usuario = userEvent.setup()
    cancelarPedido.mockRejectedValue(falhaDeRede())
    await abrir(<ComAbas />)
    await confirmarNa(usuario, 2)
    await screen.findByText(MENSAGENS_LISTA.FALHA_CANCELAMENTO)

    await usuario.click(screen.getByRole('button', { name: 'Vendas do dia' }))
    await usuario.click(screen.getByRole('button', { name: 'Pedidos' }))
    await cardapioNaTela()
    await waitFor(() => expect(linhasDaLista()).toHaveLength(3))

    expect(screen.queryByText(MENSAGENS_LISTA.FALHA_CANCELAMENTO)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Confirmar cancelamento' })).toBeNull()
  })
})
