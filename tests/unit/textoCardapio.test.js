import { describe, expect, it } from 'vitest'
import { compararItensPorNome } from '../../src/utils/itemCardapio.js'
import { textoCardapio } from '../../src/utils/textoCardapio.js'
import { linkWhatsApp } from '../../src/utils/whatsapp.js'

const item = (id, nome, preco, ativo = true) => ({ id, nome, preco, ativo })

const TITULO = 'Cardápio do Bendito Fogão'
const LEMA = 'Feito no dia, feito com amor!'

/** Massa do guia rápido, na ordem de cadastro. */
const MASSA = [
  item(1, 'Marmita grande', '28.00'),
  item(2, 'Suco natural', '8.50'),
  item(3, 'Água mineral', '4.00'),
  item(4, 'Prato antigo', '30.00', false),
  item(5, 'Bolo de pote', '9.00'),
]

const ESPERADO = [
  TITULO,
  '',
  'Água mineral: R$ 4,00',
  'Bolo de pote: R$ 9,00',
  'Marmita grande: R$ 28,00',
  'Suco natural: R$ 8,50',
  '',
  LEMA,
].join('\n')

const linhasDeItens = (texto) => texto.split('\n').slice(2, -2)

describe('textoCardapio', () => {
  it('monta o texto da massa: título, itens ativos em ordem, lema, sem quebra no fim', () => {
    const texto = textoCardapio(MASSA)
    expect(texto).toBe(ESPERADO)
    expect(texto.endsWith('\n')).toBe(false)
    expect(texto).not.toContain('Prato antigo')
  })

  it('usa espaço comum depois de R$, sem espaço não separável', () => {
    expect(textoCardapio(MASSA)).not.toContain(' ')
  })

  it('formata o preço no teto com milhar e centavos', () => {
    const texto = textoCardapio([item(1, 'Banquete', '99999.99')])
    expect(linhasDeItens(texto)).toEqual(['Banquete: R$ 99.999,99'])
  })

  it('deixa juntos os nomes que só diferem por acento, o de menor id primeiro', () => {
    const texto = textoCardapio([
      item(9, 'Bolo', '9.00'),
      item(7, 'agua mineral', '3.00'),
      item(4, 'Água mineral', '4.00'),
    ])
    expect(linhasDeItens(texto)).toEqual([
      'Água mineral: R$ 4,00',
      'agua mineral: R$ 3,00',
      'Bolo: R$ 9,00',
    ])
  })

  it('põe o nome com acento no início na ordem do português, antes de Bolo', () => {
    const texto = textoCardapio([
      item(1, 'Zebu assado', '20.00'),
      item(2, 'Bolo', '9.00'),
      item(3, 'Água mineral', '4.00'),
    ])
    expect(linhasDeItens(texto)).toEqual([
      'Água mineral: R$ 4,00',
      'Bolo: R$ 9,00',
      'Zebu assado: R$ 20,00',
    ])
  })

  it('leva o nome como está gravado, sem escapar os sinais de formatação', () => {
    const texto = textoCardapio([item(1, '*Prato* do _dia_ ~novo~', '15.00')])
    expect(linhasDeItens(texto)).toEqual(['*Prato* do _dia_ ~novo~: R$ 15,00'])
  })

  it('sem item ativo devolve só o título, sem o lema', () => {
    expect(textoCardapio([])).toBe(TITULO)
    expect(textoCardapio([item(1, 'Prato antigo', '30.00', false)])).toBe(TITULO)
  })

  it('não altera a lista recebida', () => {
    const lista = MASSA.map((linha) => ({ ...linha }))
    const copia = structuredClone(lista)
    textoCardapio(lista)
    expect(lista).toEqual(copia)
  })

  it('não depende do dia: o mesmo texto para a mesma lista', () => {
    expect(textoCardapio(MASSA)).toBe(textoCardapio(MASSA))
  })
})

describe('linkWhatsApp sem número, com o texto do cardápio', () => {
  it('começa com wa.me sem número e leva o texto inteiro', () => {
    const texto = textoCardapio(MASSA)
    const link = linkWhatsApp(null, texto)
    expect(link.startsWith('https://wa.me/?text=')).toBe(true)
    const parte = link.slice('https://wa.me/?text='.length)
    expect(decodeURIComponent(parte)).toBe(texto)
  })

  it('codifica &, #, ?, +, %, acento e quebra de linha', () => {
    const texto = textoCardapio([item(1, 'Pão & café #1? 50% + açaí', '12.00')])
    const link = linkWhatsApp(null, texto)
    const parte = link.slice('https://wa.me/?text='.length)
    expect(parte).not.toMatch(/[&#?+\n ]/)
    expect(parte).not.toMatch(/%(?![0-9A-F]{2})/)
    expect(parte).toContain('%0A')
    expect(parte).toContain('%26')
    expect(parte).toContain('%23')
    expect(parte).toContain('%3F')
    expect(parte).toContain('%2B')
    expect(parte).toContain('%25')
    expect(new URL(link).searchParams.get('text')).toBe(texto)
  })
})

describe('compararItensPorNome', () => {
  const ordenar = (lista) => [...lista].sort(compararItensPorNome).map((linha) => linha.nome)

  it('ordena pelo português sem diferenciar maiúsculas, minúsculas e acentos', () => {
    expect(ordenar([item(1, 'bolo'), item(2, 'Água'), item(3, 'Arroz'), item(4, 'CAFÉ')])).toEqual([
      'Água',
      'Arroz',
      'bolo',
      'CAFÉ',
    ])
  })

  it('no empate, ordena pelo identificador', () => {
    const lista = [item(8, 'agua'), item(3, 'ÁGUA'), item(5, 'Agua')]
    expect([...lista].sort(compararItensPorNome).map((linha) => linha.id)).toEqual([3, 5, 8])
  })
})
