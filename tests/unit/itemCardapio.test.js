import { describe, expect, it } from 'vitest'
import { MENSAGENS_CARDAPIO } from '../../src/constants/cardapio.js'
import { ordenarItens, precoParaEnvio, validarItem } from '../../src/utils/itemCardapio.js'

const ITENS = [
  { id: 1, nome: 'Marmita grande', preco: '28.00', ativo: true },
  { id: 2, nome: 'Refrigerante lata', preco: '6.00', ativo: false },
]

const valido = { nome: 'Suco natural', preco: '8,00' }

describe('validarItem', () => {
  it('aceita o item válido sem mensagem', () => {
    expect(validarItem(valido, ITENS)).toEqual({})
  })

  it.each([[''], ['   '], [null], [undefined]])('recusa o nome %j como vazio', (nome) => {
    expect(validarItem({ ...valido, nome }, ITENS).nome).toBe(MENSAGENS_CARDAPIO.NOME_OBRIGATORIO)
  })

  it('aceita 60 caracteres e recusa 61, contados depois de aparar as pontas', () => {
    expect(validarItem({ ...valido, nome: `  ${'a'.repeat(60)}  ` }, ITENS)).toEqual({})
    expect(validarItem({ ...valido, nome: 'a'.repeat(61) }, ITENS).nome).toBe(
      MENSAGENS_CARDAPIO.NOME_LONGO
    )
  })

  it('conta os caracteres fora do plano básico como um só, como o banco', () => {
    expect(validarItem({ ...valido, nome: '\u{1D538}'.repeat(60) }, ITENS)).toEqual({})
  })

  it('recusa o nome repetido com espaços nas pontas e outras maiúsculas', () => {
    expect(validarItem({ ...valido, nome: '  marmita GRANDE ' }, ITENS).nome).toBe(
      MENSAGENS_CARDAPIO.NOME_REPETIDO
    )
  })

  it('recusa o nome de um item inativo', () => {
    expect(validarItem({ ...valido, nome: 'refrigerante lata' }, ITENS).nome).toBe(
      MENSAGENS_CARDAPIO.NOME_REPETIDO
    )
  })

  it('não conta o próprio item como repetido', () => {
    expect(validarItem({ ...valido, nome: 'MARMITA GRANDE' }, ITENS, 1)).toEqual({})
    expect(validarItem({ ...valido, nome: 'MARMITA GRANDE' }, ITENS, 2).nome).toBe(
      MENSAGENS_CARDAPIO.NOME_REPETIDO
    )
  })

  it('considera nomes com e sem acento como diferentes', () => {
    const itens = [{ id: 3, nome: 'Água mineral', preco: '4.00', ativo: true }]
    expect(validarItem({ ...valido, nome: 'Agua mineral' }, itens)).toEqual({})
  })

  it.each([[''], [null], ['abc'], ['1e3'], ['+5'], ['.5'], ['5,00,0'], ['R$ 5']])(
    'recusa o preço %j como inválido',
    (preco) => {
      expect(validarItem({ ...valido, preco }, ITENS).preco).toBe(MENSAGENS_CARDAPIO.PRECO_INVALIDO)
    }
  )

  it.each([['10.555'], ['10,555']])('recusa %j por ter mais de duas casas', (preco) => {
    expect(validarItem({ ...valido, preco }, ITENS).preco).toBe(
      MENSAGENS_CARDAPIO.PRECO_CASAS_DECIMAIS
    )
  })

  it.each([['0'], ['0.00'], ['0,00'], ['-5.00'], ['-5,00']])(
    'recusa %j por não ser maior que zero',
    (preco) => {
      expect(validarItem({ ...valido, preco }, ITENS).preco).toBe(
        MENSAGENS_CARDAPIO.PRECO_MAIOR_QUE_ZERO
      )
    }
  )

  it('recusa acima do teto e aceita o próprio teto', () => {
    expect(validarItem({ ...valido, preco: '100000.00' }, ITENS).preco).toBe(
      MENSAGENS_CARDAPIO.PRECO_ACIMA_DO_LIMITE
    )
    expect(validarItem({ ...valido, preco: '99999,99' }, ITENS)).toEqual({})
    expect(validarItem({ ...valido, preco: '99.999,99' }, ITENS)).toEqual({})
  })

  it.each([['28,50'], ['28.50'], [' 8 '], ['8,5'], ['5.00']])('aceita o preço %j', (preco) => {
    expect(validarItem({ ...valido, preco }, ITENS)).toEqual({})
  })

  it('devolve as mensagens dos dois campos de uma vez', () => {
    expect(validarItem({ nome: '', preco: '0' }, ITENS)).toEqual({
      nome: MENSAGENS_CARDAPIO.NOME_OBRIGATORIO,
      preco: MENSAGENS_CARDAPIO.PRECO_MAIOR_QUE_ZERO,
    })
  })

  it('sem lista de itens, não acusa nome repetido', () => {
    expect(validarItem({ ...valido, nome: 'Marmita grande' })).toEqual({})
  })
})

describe('precoParaEnvio', () => {
  it.each([
    ['28,50', '28.50'],
    ['28.50', '28.50'],
    [' 8 ', '8'],
    ['1.234,50', '1234.50'],
    ['', ''],
    [null, ''],
  ])('converte %j em %j', (entrada, esperado) => {
    expect(precoParaEnvio(entrada)).toBe(esperado)
  })
})

describe('ordenarItens', () => {
  it('põe os ativos primeiro e ordena o nome em ordem alfabética do português', () => {
    const itens = [
      { id: 1, nome: 'Bolo', ativo: true },
      { id: 2, nome: 'Zebra', ativo: false },
      { id: 3, nome: 'Água mineral', ativo: true },
      { id: 4, nome: 'arroz', ativo: false },
      { id: 5, nome: 'Café', ativo: true },
    ]
    expect(ordenarItens(itens).map((item) => item.nome)).toEqual([
      'Água mineral',
      'Bolo',
      'Café',
      'arroz',
      'Zebra',
    ])
  })

  it('desempata pelo identificador e não muda a lista recebida', () => {
    const itens = [
      { id: 9, nome: 'Agua mineral', ativo: true },
      { id: 4, nome: 'Água mineral', ativo: true },
    ]
    expect(ordenarItens(itens).map((item) => item.id)).toEqual([4, 9])
    expect(itens.map((item) => item.id)).toEqual([9, 4])
  })
})
