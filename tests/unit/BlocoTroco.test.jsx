import { render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import BlocoTroco from '../../src/components/BlocoTroco.jsx'
import { TEXTOS_TROCO } from '../../src/constants/venda.js'

function Bloco({ valorVenda = '32,50', recebidoInicial = '', erro }) {
  const [recebido, setRecebido] = useState(recebidoInicial)
  return (
    <BlocoTroco
      id="recebido"
      valorVenda={valorVenda}
      recebido={recebido}
      onRecebido={setRecebido}
      erro={erro}
    />
  )
}

describe('BlocoTroco', () => {
  it('mostra o troco a devolver em destaque', () => {
    render(<Bloco recebidoInicial="50,00" />)

    expect(screen.getByText(TEXTOS_TROCO.TROCO_A_DEVOLVER)).toBeInTheDocument()
    expect(screen.getByText('R$ 17,50').tagName).toBe('STRONG')
  })

  it('indica que não há troco quando o recebido é igual ao valor', () => {
    render(<Bloco recebidoInicial="32,50" />)

    expect(screen.getByText(TEXTOS_TROCO.SEM_TROCO)).toBeInTheDocument()
    expect(screen.queryByText(TEXTOS_TROCO.TROCO_A_DEVOLVER)).not.toBeInTheDocument()
  })

  it('mostra quanto falta quando o recebido é insuficiente', () => {
    render(<Bloco recebidoInicial="20,00" />)

    expect(screen.getByText('Faltam R$ 12,50 para cobrir a venda.')).toBeInTheDocument()
  })

  it('mostra a orientação quando falta o valor da venda ou o recebido', () => {
    const { unmount } = render(<Bloco valorVenda="" recebidoInicial="50,00" />)
    expect(screen.getByText(TEXTOS_TROCO.ORIENTACAO)).toBeInTheDocument()
    expect(screen.queryByText(TEXTOS_TROCO.TROCO_A_DEVOLVER)).not.toBeInTheDocument()
    unmount()

    render(<Bloco recebidoInicial="" />)
    expect(screen.getByText(TEXTOS_TROCO.ORIENTACAO)).toBeInTheDocument()
  })

  it('anuncia o resultado para leitor de tela', () => {
    render(<Bloco recebidoInicial="50,00" />)

    const aviso = screen.getByRole('status')
    expect(aviso).toHaveAttribute('aria-live', 'polite')
    expect(aviso).toHaveTextContent('Troco a devolver')
    expect(aviso).toHaveTextContent('R$ 17,50')
  })

  it('usa teclado numérico no campo e mostra o erro junto dele', () => {
    render(<Bloco erro="O valor recebido é menor que o valor da venda." />)

    const campo = screen.getByLabelText('Valor recebido do cliente')
    expect(campo).toHaveAttribute('inputmode', 'decimal')
    expect(campo).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('O valor recebido é menor que o valor da venda.')).toBeInTheDocument()
  })
})
