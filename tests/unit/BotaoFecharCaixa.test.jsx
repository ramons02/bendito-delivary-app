import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import BotaoFecharCaixa from '../../src/components/BotaoFecharCaixa.jsx'
import { TEXTOS_FECHAMENTO } from '../../src/constants/fechamento.js'

describe('BotaoFecharCaixa', () => {
  it('fica indisponível com o aviso ligado ao botão quando não há lançamentos', () => {
    render(<BotaoFecharCaixa temLancamentos={false} onFechar={vi.fn()} />)
    const botao = screen.getByRole('button', { name: TEXTOS_FECHAMENTO.BOTAO })
    expect(botao).toBeDisabled()
    expect(botao).toHaveAccessibleDescription(TEXTOS_FECHAMENTO.SEM_LANCAMENTOS)
  })

  it('fica disponível e chama onFechar quando há lançamentos', async () => {
    const onFechar = vi.fn()
    render(<BotaoFecharCaixa temLancamentos onFechar={onFechar} />)
    const botao = screen.getByRole('button', { name: TEXTOS_FECHAMENTO.BOTAO })
    expect(botao).toBeEnabled()
    expect(screen.queryByText(TEXTOS_FECHAMENTO.SEM_LANCAMENTOS)).not.toBeInTheDocument()
    await userEvent.setup().click(botao)
    expect(onFechar).toHaveBeenCalledTimes(1)
  })
})
