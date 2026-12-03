import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import BlocoTroco from '../../src/components/BlocoTroco.jsx'
import { TEXTOS_TROCO } from '../../src/constants/venda.js'

function Bloco({ valorVenda = '32,50' }) {
  const [recebido, setRecebido] = useState('')
  return (
    <BlocoTroco
      id="recebido"
      valorVenda={valorVenda}
      recebido={recebido}
      onRecebido={setRecebido}
    />
  )
}

describe('BlocoTroco, atalhos', () => {
  it('oferece valor exato e as cinco notas quando o valor da venda é válido', () => {
    render(<Bloco />)

    expect(screen.getByRole('button', { name: TEXTOS_TROCO.VALOR_EXATO })).toBeInTheDocument()
    for (const nota of ['R$ 10,00', 'R$ 20,00', 'R$ 50,00', 'R$ 100,00', 'R$ 200,00']) {
      expect(screen.getByRole('button', { name: nota })).toBeInTheDocument()
    }
  })

  it('esconde o valor exato sem valor da venda válido e mantém as notas', () => {
    const { unmount } = render(<Bloco valorVenda="" />)
    expect(screen.queryByRole('button', { name: TEXTOS_TROCO.VALOR_EXATO })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'R$ 50,00' })).toBeInTheDocument()
    unmount()

    render(<Bloco valorVenda="abc" />)
    expect(screen.queryByRole('button', { name: TEXTOS_TROCO.VALOR_EXATO })).not.toBeInTheDocument()
  })

  it('valor exato preenche o recebido com o valor da venda e o troco fica zero', async () => {
    const user = userEvent.setup()
    render(<Bloco valorVenda="32,5" />)

    await user.click(screen.getByRole('button', { name: TEXTOS_TROCO.VALOR_EXATO }))

    expect(screen.getByLabelText('Valor recebido do cliente')).toHaveValue('32,50')
    expect(screen.getByText(TEXTOS_TROCO.SEM_TROCO)).toBeInTheDocument()
  })

  it('a nota preenche o recebido e recalcula o troco', async () => {
    const user = userEvent.setup()
    render(<Bloco />)

    await user.click(screen.getByRole('button', { name: 'R$ 50,00' }))
    expect(screen.getByLabelText('Valor recebido do cliente')).toHaveValue('50,00')
    expect(screen.getByText('R$ 17,50')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'R$ 100,00' }))
    expect(screen.getByLabelText('Valor recebido do cliente')).toHaveValue('100,00')
    expect(screen.getByText('R$ 67,50')).toBeInTheDocument()
  })

  it('nota menor que a venda mostra quanto falta', async () => {
    const user = userEvent.setup()
    render(<Bloco />)

    await user.click(screen.getByRole('button', { name: 'R$ 20,00' }))

    expect(screen.getByLabelText('Valor recebido do cliente')).toHaveValue('20,00')
    expect(screen.getByText('Faltam R$ 12,50 para cobrir a venda.')).toBeInTheDocument()
  })
})
