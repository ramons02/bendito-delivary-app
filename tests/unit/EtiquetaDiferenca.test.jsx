import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import EtiquetaDiferenca from '../../src/components/EtiquetaDiferenca.jsx'

/** Texto da etiqueta com o espaço não separável trocado por espaço comum. */
function textoDe(container) {
  return container.textContent.replace(/ /g, ' ')
}

describe('EtiquetaDiferenca', () => {
  it('mostra a sobra com o valor', () => {
    const { container } = render(<EtiquetaDiferenca diferenca="5.00" situacao="SOBRA" />)

    expect(textoDe(container)).toBe('Sobra de R$ 5,00')
    expect(container.firstChild).toHaveClass('etiqueta', 'dif-sobra')
  })

  it('mostra a falta com o valor sem o sinal', () => {
    const { container } = render(<EtiquetaDiferenca diferenca="-3.00" situacao="FALTA" />)

    expect(textoDe(container)).toBe('Falta de R$ 3,00')
    expect(textoDe(container)).not.toContain('-')
    expect(container.firstChild).toHaveClass('etiqueta', 'dif-falta')
  })

  it('formata valores com milhar sem arredondar', () => {
    const { container } = render(<EtiquetaDiferenca diferenca="-1234.56" situacao="FALTA" />)

    expect(textoDe(container)).toBe('Falta de R$ 1.234,56')
  })

  it('mostra Exato quando a diferença é zero', () => {
    const { container } = render(<EtiquetaDiferenca diferenca="0.00" situacao="EXATO" />)

    expect(textoDe(container)).toBe('Exato')
    expect(container.firstChild).toHaveClass('etiqueta', 'dif-exato')
  })

  it('mostra Sem conferência quando a situação é nula', () => {
    const { container } = render(<EtiquetaDiferenca diferenca={null} situacao={null} />)

    expect(textoDe(container)).toBe('Sem conferência')
    expect(container.firstChild).toHaveClass('etiqueta', 'dif-sem-conferencia')
  })

  it('a identificação está no texto, não só na cor', () => {
    render(<EtiquetaDiferenca diferenca="5.00" situacao="SOBRA" />)

    expect(screen.getByText(/Sobra de/)).toBeInTheDocument()
  })
})
