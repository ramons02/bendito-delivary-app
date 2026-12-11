import { describe, expect, it } from 'vitest'
import { TEXTOS_LISTA_PEDIDOS } from '../../src/constants/listaPedidos.js'
import { botoesDaLinha, quantidadeItens, textoLinhaPedido } from '../../src/utils/listaPedidos.js'

const item = (quantidade) => ({ itemCardapioId: 1, nome: 'X', quantidade })
const pedido = (extra = {}) => ({
  registradoEm: '2026-12-01T12:35:09-03:00',
  formaPagamento: 'PIX',
  cancelado: false,
  itens: [item(1)],
  ...extra,
})

describe('quantidadeItens', () => {
  it('soma as quantidades de todos os itens', () => {
    expect(quantidadeItens(pedido({ itens: [item(2), item(1), item(4)] }))).toBe(7)
  })

  it('é zero sem itens', () => {
    expect(quantidadeItens(pedido({ itens: [] }))).toBe(0)
    expect(quantidadeItens({})).toBe(0)
  })
})

describe('textoLinhaPedido', () => {
  it('usa o singular com um item', () => {
    expect(textoLinhaPedido(pedido())).toBe('12:35 · 1 item · PIX')
  })

  it('usa o plural com a soma das quantidades', () => {
    const texto = textoLinhaPedido(
      pedido({ formaPagamento: 'DINHEIRO', itens: [item(2), item(1)] })
    )
    expect(texto).toBe('12:35 · 3 itens · Dinheiro')
  })

  it('mostra o nome da forma como na venda', () => {
    expect(textoLinhaPedido(pedido({ formaPagamento: 'CARTAO_DEBITO' }))).toBe(
      '12:35 · 1 item · Cartão de Débito'
    )
    expect(textoLinhaPedido(pedido({ formaPagamento: 'PAGO_ONLINE_APP' }))).toBe(
      '12:35 · 1 item · Pago Online no App'
    )
  })

  it('recorta o horário do texto, sem depender do fuso do aparelho', () => {
    expect(textoLinhaPedido(pedido({ registradoEm: '2026-12-01T23:59:59-03:00' }))).toBe(
      '23:59 · 1 item · PIX'
    )
    expect(textoLinhaPedido(pedido({ registradoEm: '2026-12-02T00:05:00+09:00' }))).toBe(
      '00:05 · 1 item · PIX'
    )
  })

  it('não tem travessão', () => {
    expect(textoLinhaPedido(pedido())).not.toMatch(/[–—]/)
  })
})

describe('botoesDaLinha', () => {
  it('mostra Reimprimir, WhatsApp e Cancelar pedido no pedido ativo do dia em andamento', () => {
    expect(botoesDaLinha(pedido(), 'EM_ANDAMENTO')).toEqual(['REIMPRIMIR', 'WHATSAPP', 'CANCELAR'])
  })

  it('mostra só Reimprimir no pedido cancelado', () => {
    expect(botoesDaLinha(pedido({ cancelado: true }), 'EM_ANDAMENTO')).toEqual(['REIMPRIMIR'])
  })

  it('no dia encerrado mostra Reimprimir e, no pedido não cancelado, WhatsApp', () => {
    expect(botoesDaLinha(pedido(), 'ENCERRADO')).toEqual(['REIMPRIMIR', 'WHATSAPP'])
    expect(botoesDaLinha(pedido({ cancelado: true }), 'ENCERRADO')).toEqual(['REIMPRIMIR'])
  })
})

describe('textos da lista', () => {
  it('não têm emoji, travessão nem código de história', () => {
    for (const texto of Object.values(TEXTOS_LISTA_PEDIDOS)) {
      expect(texto).not.toMatch(/[–—]|\p{Extended_Pictographic}|HU-?\d/u)
    }
  })
})
