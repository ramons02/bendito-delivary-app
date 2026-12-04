import { describe, expect, it } from 'vitest'
import { montarComanda } from '../../src/utils/comanda.js'
import { pedidoDoCupom } from './apoioPedido.js'

describe('montarComanda', () => {
  it('devolve só o conteúdo da cozinha, com a data e o canal já formatados', () => {
    expect(montarComanda(pedidoDoCupom())).toStrictEqual({
      numero: 4,
      dataHora: '01/12/2026 às 12:35',
      canal: 'WhatsApp/Balcão',
      cliente: 'Maria',
      itens: [
        { quantidade: 2, nome: 'Marmita grande' },
        { quantidade: 1, nome: 'Suco natural' },
      ],
      observacao: 'sem pimenta',
      cancelado: false,
    })
  })

  it('não tem nenhuma outra chave', () => {
    expect(Object.keys(montarComanda(pedidoDoCupom())).sort()).toEqual(
      ['cancelado', 'canal', 'cliente', 'dataHora', 'itens', 'numero', 'observacao'].sort()
    )
  })

  it.each([null, '', '   '])('observação nula quando o pedido traz %j', (observacao) => {
    expect(montarComanda(pedidoDoCupom({ observacao })).observacao).toBeNull()
  })

  it('copia o cancelado do pedido', () => {
    const comanda = montarComanda(
      pedidoDoCupom({ cancelado: true, canceladoEm: '2026-12-01T13:02:00-03:00' })
    )
    expect(comanda.cancelado).toBe(true)
  })

  it('mantém os itens na ordem recebida', () => {
    const pedido = pedidoDoCupom()
    pedido.itens = [...pedido.itens].reverse()

    expect(montarComanda(pedido).itens).toEqual([
      { quantidade: 1, nome: 'Suco natural' },
      { quantidade: 2, nome: 'Marmita grande' },
    ])
  })

  it('a data e a hora vêm do registro, sem depender do fuso do processo', () => {
    const fuso = process.env.TZ
    try {
      for (const zona of ['UTC', 'Asia/Tokyo', 'America/Sao_Paulo']) {
        process.env.TZ = zona
        expect(montarComanda(pedidoDoCupom()).dataHora).toBe('01/12/2026 às 12:35')
        expect(
          montarComanda(pedidoDoCupom({ registradoEm: '2026-12-01T23:50:00-03:00' })).dataHora
        ).toBe('01/12/2026 às 23:50')
      }
    } finally {
      if (fuso === undefined) delete process.env.TZ
      else process.env.TZ = fuso
    }
  })

  it('nenhum valor da comanda contém R$, nem em dinheiro com troco e telefone', () => {
    const texto = JSON.stringify(montarComanda(pedidoDoCupom()))
    expect(texto).not.toContain('R$')
    expect(texto).not.toMatch(/Dinheiro|100|36|64|98888/)
  })
})
