import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import TabelaItensVendidos from '../../src/components/TabelaItensVendidos.jsx'

const ITENS = [
  { nome: 'Marmita grande', quantidade: 3, valor: '84.00' },
  { nome: 'Suco natural', quantidade: 1, valor: '8.00' },
]
const TOTAL = { quantidade: 4, valor: '92.00' }

// O `Intl.NumberFormat` usa o espaço não separável depois do R$; a comparação o normaliza.
const normalizar = (texto) => texto.replace(/ /g, ' ')

function celulas(linha) {
  return [...linha.querySelectorAll('th, td')].map((celula) => normalizar(celula.textContent))
}

describe('TabelaItensVendidos', () => {
  it('mostra o cabeçalho Item, Quantidade e Valor', () => {
    render(<TabelaItensVendidos itens={ITENS} total={TOTAL} />)

    const [cabecalho] = screen.getAllByRole('row')
    expect(celulas(cabecalho)).toEqual(['Item', 'Quantidade', 'Valor'])
  })

  it('mostra uma linha por item, na ordem recebida, com o valor formatado', () => {
    const fora = [
      { nome: 'Suco natural', quantidade: 1, valor: '8.00' },
      { nome: 'Marmita grande', quantidade: 3, valor: '84.00' },
      { nome: 'Feijão tropeiro', quantidade: 2, valor: '1234.50' },
    ]
    render(<TabelaItensVendidos itens={fora} total={TOTAL} />)

    const linhas = screen.getAllByRole('row').slice(1, -1)
    expect(linhas.map(celulas)).toEqual([
      ['Suco natural', '1', 'R$ 8,00'],
      ['Marmita grande', '3', 'R$ 84,00'],
      ['Feijão tropeiro', '2', 'R$ 1.234,50'],
    ])
  })

  it('mostra no rodapé Total de itens com a quantidade e o valor recebidos', () => {
    render(<TabelaItensVendidos itens={ITENS} total={TOTAL} />)

    const rodape = screen.getAllByRole('row').at(-1)
    expect(celulas(rodape)).toEqual(['Total de itens', '4', 'R$ 92,00'])
  })

  it('não soma na tela: o rodapé é o total recebido mesmo diferente da soma das linhas', () => {
    render(<TabelaItensVendidos itens={ITENS} total={{ quantidade: 7, valor: '100.00' }} />)

    const rodape = screen.getAllByRole('row').at(-1)
    expect(celulas(rodape)).toEqual(['Total de itens', '7', 'R$ 100,00'])
    expect(screen.queryByText('R$ 92,00')).toBeNull()
  })

  it('mostra Ainda não há itens vendidos. sem tabela com a lista vazia', () => {
    render(<TabelaItensVendidos itens={[]} total={{ quantidade: 0, valor: '0.00' }} />)

    expect(screen.getByText('Ainda não há itens vendidos.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByText('Total de itens')).toBeNull()
    expect(screen.queryByText('R$ 0,00')).toBeNull()
  })
})
