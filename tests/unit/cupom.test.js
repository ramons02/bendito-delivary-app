import { describe, expect, it } from 'vitest'
import {
  dataHoraCupom,
  linhasDoCupom,
  mostraTroco,
  nomeCanal,
  nomeForma,
} from '../../src/utils/cupom.js'
import { pedidoDoCupom } from './apoioPedido.js'

const semEspacoEspecial = (texto) => !/[  ]/.test(texto)

describe('dataHoraCupom', () => {
  it('recorta dd/mm/aaaa às hh:mm do texto com fuso', () => {
    expect(dataHoraCupom('2026-12-01T12:35:09-03:00')).toBe('01/12/2026 às 12:35')
  })

  it('não muda com o fuso do processo de teste', () => {
    const fusoOriginal = process.env.TZ
    try {
      for (const fuso of ['UTC', 'Asia/Tokyo', 'America/Los_Angeles']) {
        process.env.TZ = fuso
        expect(dataHoraCupom('2026-12-01T23:35:09-03:00')).toBe('01/12/2026 às 23:35')
      }
    } finally {
      process.env.TZ = fusoOriginal
    }
  })

  it('devolve vazio sem a data', () => {
    expect(dataHoraCupom(null)).toBe('')
  })
})

describe('linhasDoCupom', () => {
  it('dá quantidade x nome, o subtotal e o preço cada, também com quantidade 1', () => {
    const linhas = linhasDoCupom(pedidoDoCupom())

    expect(
      linhas.map(({ descricao, subtotal, unitario }) => [descricao, subtotal, unitario])
    ).toEqual([
      ['2 x Marmita grande', 'R$ 56,00', 'R$ 28,00 cada'],
      ['1 x Suco natural', 'R$ 8,00', 'R$ 8,00 cada'],
    ])
  })

  it('mantém a ordem do pedido e chaves distintas', () => {
    const linhas = linhasDoCupom(
      pedidoDoCupom({
        itens: [
          { itemCardapioId: 9, nome: 'B', precoUnitario: '1.00', quantidade: 1, subtotal: '1.00' },
          {
            itemCardapioId: 2,
            nome: 'A',
            precoUnitario: '1234.50',
            quantidade: 3,
            subtotal: '3703.50',
          },
        ],
      })
    )

    expect(linhas.map((linha) => linha.descricao)).toEqual(['1 x B', '3 x A'])
    expect(linhas[1].subtotal).toBe('R$ 3.703,50')
    expect(linhas[1].unitario).toBe('R$ 1.234,50 cada')
    expect(new Set(linhas.map((linha) => linha.chave)).size).toBe(2)
  })

  it('valores com o espaço comum, sem o espaço não separável', () => {
    for (const linha of linhasDoCupom(pedidoDoCupom())) {
      expect(semEspacoEspecial(linha.subtotal)).toBe(true)
      expect(semEspacoEspecial(linha.unitario)).toBe(true)
    }
  })

  it('sem itens devolve lista vazia', () => {
    expect(linhasDoCupom({})).toEqual([])
  })
})

describe('nomes mostrados', () => {
  it('canal e forma pelos nomes de constants/venda.js', () => {
    expect(nomeCanal('WHATSAPP_BALCAO')).toBe('WhatsApp/Balcão')
    expect(nomeCanal('IFOOD')).toBe('iFood')
    expect(nomeForma('PIX')).toBe('PIX')
    expect(nomeForma('DINHEIRO')).toBe('Dinheiro')
    expect(nomeForma('CARTAO_CREDITO')).toBe('Cartão de Crédito')
  })

  it('código desconhecido aparece como veio', () => {
    expect(nomeCanal('OUTRO')).toBe('OUTRO')
    expect(nomeForma(undefined)).toBe('')
  })
})

describe('mostraTroco', () => {
  it('só em dinheiro', () => {
    expect(mostraTroco({ formaPagamento: 'DINHEIRO' })).toBe(true)
    for (const forma of [
      'PIX',
      'CARTAO_CREDITO',
      'CARTAO_DEBITO',
      'VOUCHER_VR',
      'PAGO_ONLINE_APP',
    ]) {
      expect(mostraTroco({ formaPagamento: forma })).toBe(false)
    }
    expect(mostraTroco(null)).toBe(false)
  })
})
