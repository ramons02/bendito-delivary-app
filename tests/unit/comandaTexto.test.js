import { describe, expect, it } from 'vitest'
import { textoComanda } from '../../src/utils/comandaTexto.js'
import { itemDoPedido, pedidoDoCupom } from './apoioPedido.js'

/** Pedido do cenário 1 do guia rápido da comanda em texto. */
const pedidoDoGuia = (extra = {}) =>
  pedidoDoCupom({ numero: 1, registradoEm: '2026-12-01T12:35:09-03:00', ...extra })

const TEXTO_DO_GUIA = [
  'COZINHA, PEDIDO 1',
  '01/12/2026 às 12:35, WhatsApp/Balcão',
  'Cliente: Maria',
  '',
  '2 x Marmita grande',
  '1 x Suco natural',
  'OBSERVAÇÃO: sem pimenta',
].join('\n')

/** Roda a função com o fuso do processo trocado e o devolve como estava. */
function comFuso(zona, funcao) {
  const fuso = process.env.TZ
  process.env.TZ = zona
  try {
    return funcao()
  } finally {
    if (fuso === undefined) delete process.env.TZ
    else process.env.TZ = fuso
  }
}

describe('textoComanda', () => {
  it('o pedido do guia dá o texto do modelo de dados, linha a linha', () => {
    const texto = textoComanda(pedidoDoGuia())

    expect(texto).toBe(TEXTO_DO_GUIA)
    expect(texto.split('\n')).toEqual([
      'COZINHA, PEDIDO 1',
      '01/12/2026 às 12:35, WhatsApp/Balcão',
      'Cliente: Maria',
      '',
      '2 x Marmita grande',
      '1 x Suco natural',
      'OBSERVAÇÃO: sem pimenta',
    ])
  })

  it.each([null, ''])('sem observação (%j), termina no último item, sem quebra no fim', (obs) => {
    const texto = textoComanda(
      pedidoDoGuia({
        observacao: obs,
        canal: 'IFOOD',
        itens: [itemDoPedido(7, 'Suco natural', '8.00', 1)],
      })
    )

    expect(texto).not.toContain('OBSERVAÇÃO')
    expect(texto.endsWith('1 x Suco natural')).toBe(true)
    expect(texto.endsWith('\n')).toBe(false)
    expect(texto.split('\n')[1]).toBe('01/12/2026 às 12:35, iFood')
  })

  it('nenhuma linha tem espaço no fim e as linhas são separadas por \\n simples', () => {
    const texto = textoComanda(pedidoDoGuia())

    for (const linha of texto.split('\n')) expect(linha).toBe(linha.trimEnd())
    expect(texto).not.toContain('\r')
  })

  it('leva a observação de 100 caracteres inteira, como foi gravada', () => {
    const observacao = 'Sem pimenta, sem cebola e trocar o arroz por salada'.padEnd(100, '.')
    expect(observacao).toHaveLength(100)

    const linhas = textoComanda(pedidoDoGuia({ observacao })).split('\n')

    expect(linhas.at(-1)).toBe(`OBSERVAÇÃO: ${observacao}`)
  })

  it('nunca traz preço, total, forma, valor recebido, troco, telefone nem lema', () => {
    const texto = textoComanda(pedidoDoGuia())

    for (const proibido of [
      'R$',
      'Total',
      'total',
      'Dinheiro',
      'DINHEIRO',
      'Pagamento',
      'Recebido',
      'Troco',
      '64',
      '100',
      '36',
      '28',
      '98888',
      'Feito no dia, feito com amor!',
    ]) {
      expect(texto).not.toContain(proibido)
    }
  })

  it('mantém os itens na ordem do pedido', () => {
    const pedido = pedidoDoGuia()
    pedido.itens = [...pedido.itens].reverse()

    expect(textoComanda(pedido).split('\n').slice(4, 6)).toEqual([
      '1 x Suco natural',
      '2 x Marmita grande',
    ])
  })

  it('o mesmo pedido dá o mesmo texto em qualquer fuso do aparelho', () => {
    for (const zona of ['America/Belem', 'UTC']) {
      expect(comFuso(zona, () => textoComanda(pedidoDoGuia()))).toBe(TEXTO_DO_GUIA)
      expect(
        comFuso(zona, () =>
          textoComanda(pedidoDoGuia({ registradoEm: '2026-12-01T23:50:00-03:00' }))
        ).split('\n')[1]
      ).toBe('01/12/2026 às 23:50, WhatsApp/Balcão')
    }
  })

  it('usa o nome gravado no pedido e a quantidade 1 como 1 x', () => {
    const texto = textoComanda(
      pedidoDoGuia({ observacao: null, itens: [itemDoPedido(3, 'Marmita grande', '28.00', 1)] })
    )

    expect(texto.split('\n').at(-1)).toBe('1 x Marmita grande')
  })
})
