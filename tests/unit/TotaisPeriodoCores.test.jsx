import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import TotaisPeriodo from '../../src/components/TotaisPeriodo.jsx'
import { ROTULOS_TOTAIS, TEXTOS_HISTORICO } from '../../src/constants/historico.js'
import { normalizar } from './apoioHistorico.js'

/**
 * Cor dos valores do cartão de totais, como no protótipo validado: Entradas
 * positiva, Despesas negativa, Dias e Sangrias sem cor e Resultado pelo sinal
 * do texto decimal recebido. As classes são as mesmas do resultado do dia no
 * painel.
 */
const TITULOS = [TEXTOS_HISTORICO.TOTAIS_TUDO, TEXTOS_HISTORICO.TOTAIS_PERIODO]

function totais(extra = {}) {
  return {
    quantidadeDias: 2,
    totalEntradas: '150.00',
    totalDespesas: '160.00',
    totalSangrias: '20.00',
    resultado: '-10.00',
    ...extra,
  }
}

/** Valor do cartão pelo rótulo, com o NBSP da moeda normalizado. */
function valor(rotulo) {
  const cartao = screen.getByRole('region', { name: /^Totais/ })
  const termo = within(cartao).getByText(rotulo, { selector: 'dt' })
  return termo.nextElementSibling
}

function classesDeCor(elemento) {
  return ['positivo', 'negativo'].filter((classe) => elemento.classList.contains(classe))
}

describe.each(TITULOS)('TotaisPeriodo, cores com o título %s', (titulo) => {
  it('mostra o resultado negativo com a classe de valor negativo', () => {
    render(<TotaisPeriodo titulo={titulo} totais={totais()} />)

    const resultado = valor(ROTULOS_TOTAIS.RESULTADO)
    expect(normalizar(resultado.textContent)).toBe('-R$ 10,00')
    expect(classesDeCor(resultado)).toEqual(['negativo'])
  })

  it.each([
    ['0.00', 'R$ 0,00'],
    ['490.00', 'R$ 490,00'],
  ])('mostra o resultado %s com a classe de valor positivo', (decimal, texto) => {
    render(<TotaisPeriodo titulo={titulo} totais={totais({ resultado: decimal })} />)

    const resultado = valor(ROTULOS_TOTAIS.RESULTADO)
    expect(normalizar(resultado.textContent)).toBe(texto)
    expect(classesDeCor(resultado)).toEqual(['positivo'])
  })

  it('colore Entradas e Despesas e deixa Dias e Sangrias sem cor', () => {
    render(<TotaisPeriodo titulo={titulo} totais={totais()} />)

    expect(classesDeCor(valor(ROTULOS_TOTAIS.ENTRADAS))).toEqual(['positivo'])
    expect(classesDeCor(valor(ROTULOS_TOTAIS.DESPESAS))).toEqual(['negativo'])
    expect(classesDeCor(valor(ROTULOS_TOTAIS.DIAS))).toEqual([])
    expect(classesDeCor(valor(ROTULOS_TOTAIS.SANGRIAS))).toEqual([])
  })

  it('não acrescenta texto ao cartão, nem aviso de resultado negativo', () => {
    render(<TotaisPeriodo titulo={titulo} totais={totais()} />)

    const cartao = screen.getByRole('region', { name: titulo })
    const esperado = [
      titulo,
      ROTULOS_TOTAIS.DIAS,
      '2',
      ROTULOS_TOTAIS.ENTRADAS,
      'R$ 150,00',
      ROTULOS_TOTAIS.DESPESAS,
      'R$ 160,00',
      ROTULOS_TOTAIS.SANGRIAS,
      'R$ 20,00',
      ROTULOS_TOTAIS.RESULTADO,
      '-R$ 10,00',
    ].join('')
    expect(normalizar(cartao.textContent)).toBe(esperado)
    expect(within(cartao).queryByText(/Atenção/)).toBeNull()
    expect(within(cartao).queryByRole('alert')).toBeNull()
    expect(within(cartao).queryByRole('status')).toBeNull()
  })
})
