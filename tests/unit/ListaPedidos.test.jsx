import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import ListaPedidos from '../../src/components/ListaPedidos.jsx'
import {
  MENSAGENS_LISTA,
  cancelado,
  linhaDaLista,
  linhasDaLista,
  listaDoDia,
  pedidosDoGuia,
  secaoPedidosDeHoje,
  textoDe,
} from './apoioPedido.js'

function mostrar(props = {}) {
  const acoes = { onTentarDeNovo: vi.fn(), onReimprimir: vi.fn(), onCancelar: vi.fn() }
  render(<ListaPedidos lista={listaDoDia()} {...acoes} {...props} />)
  return acoes
}

const botoesDe = (linha) =>
  within(linha)
    .queryAllByRole('button')
    .map((botao) => botao.textContent)

describe('ListaPedidos', () => {
  it('mostra o título e uma linha por pedido, na ordem recebida', () => {
    mostrar()

    expect(screen.getByRole('heading', { name: 'Pedidos de hoje' })).toBeInTheDocument()
    expect(secaoPedidosDeHoje()).toBeInTheDocument()
    const linhas = linhasDaLista()
    expect(linhas).toHaveLength(3)
    expect(linhas.map((linha) => linha.querySelector('.pedido-num').textContent)).toEqual([
      'Pedido 3',
      'Pedido 2',
      'Pedido 1',
    ])
  })

  it('mostra o cliente, a hora, a quantidade, a forma e o total de cada linha', () => {
    mostrar()

    const [carla, bruno, ana] = linhasDaLista().map(textoDe)
    expect(carla).toContain('Carla')
    expect(carla).toContain('12:58 · 2 itens · Cartão de Débito')
    expect(carla).toContain('R$ 36,00')
    expect(bruno).toContain('Bruno')
    expect(bruno).toContain('12:50 · 1 item · Dinheiro')
    expect(bruno).toContain('R$ 20,00')
    expect(ana).toContain('Ana')
    expect(ana).toContain('12:35 · 2 itens · PIX')
    expect(ana).toContain('R$ 56,00')
    for (const texto of [carla, bruno, ana]) expect(texto).not.toContain('Cancelado')
  })

  it('marca o cancelado em texto e deixa só Reimprimir nele', () => {
    const [carla, bruno, ana] = pedidosDoGuia()
    mostrar({ lista: listaDoDia([carla, cancelado(bruno), ana]) })

    const linha = linhaDaLista(2)
    expect(within(linha).getByText('Cancelado')).toBeInTheDocument()
    expect(linha).toHaveClass('cancelado')
    expect(botoesDe(linha)).toEqual(['Reimprimir'])
    expect(botoesDe(linhaDaLista(3))).toEqual(['Reimprimir', 'WhatsApp', 'Cancelar pedido'])
    expect(botoesDe(linhaDaLista(1))).toEqual(['Reimprimir', 'WhatsApp', 'Cancelar pedido'])
  })

  it('mostra WhatsApp nas linhas não canceladas e nenhum na cancelada', () => {
    const [carla, bruno, ana] = pedidosDoGuia()
    mostrar({ lista: listaDoDia([carla, cancelado(bruno), ana]) })

    expect(within(linhaDaLista(3)).getByRole('button', { name: 'WhatsApp' })).toBeInTheDocument()
    expect(within(linhaDaLista(1)).getByRole('button', { name: 'WhatsApp' })).toBeInTheDocument()
    expect(within(linhaDaLista(2)).queryByRole('button', { name: 'WhatsApp' })).toBeNull()
  })

  it('no dia encerrado mostra as linhas sem Cancelar pedido e com WhatsApp nas não canceladas', () => {
    const [carla, bruno, ana] = pedidosDoGuia()
    mostrar({ lista: listaDoDia([carla, cancelado(bruno), ana], { estado: 'ENCERRADO' }) })

    expect(linhasDaLista()).toHaveLength(3)
    expect(screen.queryByRole('button', { name: 'Cancelar pedido' })).toBeNull()
    expect(screen.getAllByRole('button', { name: 'Reimprimir' })).toHaveLength(3)
    expect(botoesDe(linhaDaLista(3))).toEqual(['Reimprimir', 'WhatsApp'])
    expect(botoesDe(linhaDaLista(2))).toEqual(['Reimprimir'])
    expect(botoesDe(linhaDaLista(1))).toEqual(['Reimprimir', 'WhatsApp'])
  })

  it('Reimprimir chama a ação com o pedido da linha e o botão tocado', async () => {
    const usuario = userEvent.setup()
    const { onReimprimir } = mostrar()

    const botao = within(linhaDaLista(2)).getByRole('button', { name: 'Reimprimir' })
    await usuario.click(botao)

    expect(onReimprimir).toHaveBeenCalledTimes(1)
    expect(onReimprimir.mock.calls[0][0]).toMatchObject({ id: 313, numero: 2 })
    expect(onReimprimir.mock.calls[0][1]).toBe(botao)
  })

  it('os botões têm alvo de toque grande', () => {
    mostrar()
    for (const botao of within(linhaDaLista(1)).getAllByRole('button')) {
      expect(botao).toHaveClass('botao-mini')
    }
  })

  it('com a lista vazia mostra a mensagem própria', () => {
    mostrar({ lista: listaDoDia([]) })

    expect(screen.getByText(MENSAGENS_LISTA.VAZIA)).toBeInTheDocument()
    expect(linhasDaLista()).toEqual([])
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('enquanto a primeira lista não chegou mostra o carregamento, sem linhas', () => {
    mostrar({ lista: null })

    expect(screen.getByRole('status')).toHaveTextContent(MENSAGENS_LISTA.CARREGANDO)
    expect(linhasDaLista()).toEqual([])
    expect(screen.queryByText(MENSAGENS_LISTA.VAZIA)).toBeNull()
  })

  it('na falha mantém as linhas e avisa com Tentar de novo', async () => {
    const usuario = userEvent.setup()
    const { onTentarDeNovo } = mostrar({ falhou: true })

    expect(screen.getByRole('alert')).toHaveTextContent(MENSAGENS_LISTA.FALHA_LISTA)
    expect(linhasDaLista()).toHaveLength(3)
    await usuario.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(onTentarDeNovo).toHaveBeenCalledTimes(1)
  })

  it('na falha com a lista vazia não mostra a mensagem de lista vazia', () => {
    mostrar({ lista: listaDoDia([]), falhou: true })

    expect(screen.getByRole('alert')).toHaveTextContent(MENSAGENS_LISTA.FALHA_LISTA)
    expect(screen.queryByText(MENSAGENS_LISTA.VAZIA)).toBeNull()
  })

  it('na falha da primeira lista mostra só o aviso e o botão', () => {
    mostrar({ lista: null, falhou: true })

    expect(screen.getByRole('alert')).toHaveTextContent(MENSAGENS_LISTA.FALHA_LISTA)
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeEnabled()
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.queryByText(MENSAGENS_LISTA.VAZIA)).toBeNull()
    expect(linhasDaLista()).toEqual([])
  })

  it('Tentar de novo fica indisponível enquanto a lista é pedida', () => {
    mostrar({ falhou: true, pedindo: true })
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeDisabled()
  })
})
